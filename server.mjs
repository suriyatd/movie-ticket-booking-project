// Import Required Modules
import Fastify from "fastify"; // Fastify → a fast web framework for Node.js (like express)
import path from "path"; // path → helps with file paths (module)
import { fileURLToPath } from "url"; // fileURLToPath → converts module URLs to file paths (since using ES modules)
import dotenv from "dotenv"; // dotenv → loads environment variables from .env file
import mysql from "mysql2/promise"; // mysql2/promise → connects to MySQL using promises
import fastifyStatic from "@fastify/static"; // @fastify/static → serves static files (HTML, CSS, JS)
import fastifyFormbody from "@fastify/formbody"; // @fastify/formbody → allows reading reading POST from data
import fastifyCors from "@fastify/cors"; // @fastify/cors → enables CORS (cross-origin resource sharing)
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

// Setup Paths and Environment
dotenv.config(); // loads environment variables from .env
const __filename = fileURLToPath(import.meta.url); // defines __dirname manually (not available by default in ES modules)
const __dirname = path.dirname(__filename);
const PORT = process.env.PORT || 9090; // sets the serve port (defualt 8077)

// Build Fastify Server
async function buildServer() {
  const fastify = Fastify({ logger: true });

  // Register Plugins
  fastify.register(fastifyFormbody); // Formbody → HTML form submissions
  fastify.register(fastifyCors, { origin: "*" }); // CORS → allows frontend requests from any domain
  fastify.register(fastifyStatic, {
    // Static → serves files (like HTML pages) from the public folder
    root: path.join(__dirname, "public"),
    prefix: "/",
  });

  // Database Setup
  // pulls DB credentials from .env or uses defaults
  const host = process.env.DB_HOST || "localhost";
  const user = process.env.DB_USER || "root";
  const password = process.env.DB_PASS || "password";
  const dbName = process.env.DB_NAME || "ticket_db";

  // this ensures the database exists, then closes the connection
  const conn = await mysql.createConnection({ host, user, password });
  await conn.query(
    `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await conn.end();

  // then creates connection pool
  // a pool keeps multiple reusable connections for performance
  const pool = mysql.createPool({
    host,
    user,
    password,
    database: dbName,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  });

  // Create Tables
  // → movies table: stores movie names and available ticket count
  await pool.query(`                                
    CREATE TABLE IF NOT EXISTS movies (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      available_tickets INT DEFAULT 100 )`);

  // → bookings table: stores each ticket booking
  await pool.query(`
    CREATE TABLE IF NOT EXISTS bookings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(100),
      email VARCHAR(200),
      mobile VARCHAR(50),
      movie VARCHAR(200),
      show_time VARCHAR(50),
      tickets INT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP )`);

  // Inside buildServer() after other tables:
  await pool.query(`
  CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) UNIQUE,
    password VARCHAR(255),
    firstname VARCHAR(100),
    lastname VARCHAR(100),
    emailid VARCHAR(255) )`);

  // Signup route
  fastify.post("/signup", async (req, reply) => {
    try {
      const { username, password, firstname, lastname, emailid } = req.body;
      const hashed = await bcrypt.hash(password, 10);
      await pool.query("INSERT INTO users (username, password, firstname, lastname, emailid) VALUES (?, ?, ?, ?, ?)", [username, hashed, firstname, lastname, emailid]);
      reply.send({ success: true, message: "Signup successful! You can now log in.", });
    } catch (err) {
      if (err.code === "ER_DUP_ENTRY") {
        reply.send({ success: false, message: "Username already exists." });
      } else {
        reply.send({ success: false, message: "Signup failed. Try again." });
      }
    }
  });

// Login route (with emailid verification + JWT)
fastify.post("/login", async (req, reply) => {
  try {
    const { username, password, emailid } = req.body;

    const [rows] = await pool.query("SELECT * FROM users WHERE username = ? AND emailid = ?",   [username, emailid]);

    if (rows.length === 0)
      return reply.send({ success: false, message: "Invalid username or email.", });

    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password);
    if (!valid)
      return reply.send({ success: false, message: "Invalid password.", });

    // Generate JWT Token with username + emailid
    const token = jwt.sign({ username: user.username, emailid: user.emailid }, process.env.JWT_SECRET || "supersecretkey", { expiresIn: "2h" });

    // Send token and username/email to frontend
    reply.send({ success: true, message: `Welcome ${user.firstname || user.username}! Login successful.`, token, username: user.firstname || user.username, emailid: user.emailid, });
  } catch (err) {
    fastify.log.error(err);
    reply.send({ success: false, message: "Login failed. Try again." });
  }
});


  // Verify JWT Token (used by frontend on reload)
  fastify.get("/verify-token", async (req, reply) => {
    try {
      const auth = req.headers.authorization;
      if (!auth) return reply.send({ valid: false });

      const token = auth.split(" ")[1];
      const decoded = jwt.verify( token, process.env.JWT_SECRET || "supersecretkey" );

      reply.send({ valid: true, username: decoded.username, emailid: decoded.emailid, });
    } catch (err) {
      reply.send({ valid: false });
    }
  });

  // Serve Satic HTML Pages
  // server the main pages from the public folder
  fastify.get("/", async (req, reply) => reply.sendFile("home.html"));
  fastify.get("/ticket-book", async (req, reply) =>
    reply.sendFile("ticket-booking.html")
  );
  fastify.get("/history", async (req, reply) => reply.sendFile("history.html"));

  // API: Get Available Tickets
  // returns all movies and their remaining tickets as a JSON object
  fastify.get("/api/tickets", async (req, reply) => {
    try {
      const [rows] = await pool.query( "SELECT name, available_tickets FROM movies" );
      const data = {};
      rows.forEach((row) => (data[row.name] = row.available_tickets));
      reply.send(data);
    } catch (err) {
      fastify.log.error(err);
      reply.code(500).send({ error: "Database error" });
    }
  });

  // API: Get Booking History
  // fetches all past bookings and formats them like a downloadable text report per user
  fastify.get("/api/history", async (req, reply) => {
    try {
      const [rows] = await pool.query( "SELECT * FROM bookings ORDER BY created_at DESC" );
      const formatted = rows.map((row) => ({ 
        filename: `${row.username}.txt`,
        content: `
User Name: ${row.username}
Email: ${row.email}
Mobile: ${row.mobile}
Movie: ${row.movie}
Time: ${row.show_time}
Tickets: ${row.tickets}
Date: ${row.created_at}
---------------------------`,
      }));
      reply.send(formatted);
    } catch (err) {
      fastify.log.error(err);
      reply.code(500).send({ error: "Database error" });
    }
  });

  // Movie Selection
  // redirects the user to the booking page with selected movie/time/ticket count in the URL
  fastify.post("/select-movie", async (req, reply) => {
    const { movie, time, ticketcount } = req.body;
    reply.redirect(`/ticket-book?movie=${encodeURIComponent(movie)}&time=${encodeURIComponent(time)}&ticketcount=${encodeURIComponent(ticketcount)}`);
  });

  // Book Ticket
  fastify.post("/book-ticket", async (req, reply) => {
    try {
      // extract data from request, reads form input fields sent by the user
      const { movie, time, tickets, username, email, mobile } = req.body;
      // queries the movies table to get how many tickets are still available for that movie
      const [result] = await pool.query( "SELECT available_tickets FROM movies WHERE name = ?", [movie] );

      // if no movie matches → shows an alert ("Movie not found") and redirect user back to home
      if (result.length === 0)
        return reply.type("text/html").send(`<script>alert('Movie not found!'); window.location='/';</script>`);

      // check ticket availability
      const available = result[0].available_tickets;
      if (available < parseInt(tickets))
        return reply.type("text/html").send(`<script>alert('Only ${available} tickets left!'); window.location='/';</script>`);

      // update ticket count
      // subtracts booked tickets from available tickets
      const newCount = available - parseInt(tickets);

      // updates the movie’s record in movies table
      await pool.query("UPDATE movies SET available_tickets = ? WHERE name = ?", [newCount, movie]);

      // inserts a new record into the bookings table
      await pool.query("INSERT INTO bookings (username, email, mobile, movie, show_time, tickets) VALUES (?, ?, ?, ?, ?, ?)", [username, email, mobile, movie, time, tickets] );

      // shows a popup message "Booking Confirmed!"
      reply.type("text/html").send(`<script>alert('Booking Confirmed!'); window.location='/history';</script>`);
    } catch (err) {
      // if any error occurs (DB connection issue, invalid data, etc..)
      // sends a failure alert and redirects back to home
      fastify.log.error(err);
      reply.type("text/html").send(`<script>alert('Booking failed!'); window.location='/';</script>`);
    }
  });

  return fastify;
}

// Start the Server
// calls the async function that creates
buildServer()
  // .then() runs if buildServer() completes successfully
  .then((fastify) => {
    // server listens on all network interfaces so it can be accessed locally (localhost) and from other devices on the same Wi-Fi or LAN
    fastify.listen({ port: PORT, host: "0.0.0.0" }, (err, address) => {
      // if any error occurs while starting the server (for example, port already in use)
      if (err) {
        fastify.log.error(err);
        process.exit(1);
      }

      // if the server starts successfully: it prints something like: Server running at http://0.0.0.0:8077
      fastify.log.info(`Server running at ${address}`);
    });
  })

  // this runs if the buildServer() promise itself fails
  // for example: database connection failed, syntax or runtime error in setup
  // logs the error and stops the process
  .catch((err) => {
    console.error("Server start failed", err);
    process.exit(1);
  });

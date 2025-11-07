// home.js

// ========== MODAL CONTROLS ==========
function openModal(id) {
  document.getElementById(id).style.display = "block";
}

function closeModal(id) {
  document.getElementById(id).style.display = "none";
}

// ========== SIGNUP / LOGIN ==========
document.getElementById("signupForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const formData = Object.fromEntries(new FormData(e.target).entries());
  const res = await fetch("/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(formData),
  });
  const data = await res.json();
  alert(data.message);
  if (data.success) closeModal("signupModal");
});

document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const formData = Object.fromEntries(new FormData(e.target).entries());
  const res = await fetch("/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(formData),
  });
  const data = await res.json();
  alert(data.message);
  if (data.success && data.token) {
    localStorage.setItem("authToken", data.token);
    localStorage.setItem("userEmail", data.emailid);
    localStorage.setItem("userName", data.username);
    updateUI();
    closeModal("loginModal");
  }
});

function logout() {
  localStorage.removeItem("authToken");
  if (window.modal && localStorage.getItem("walletAddress")) {
    window.modal.disconnect?.();
  }
  localStorage.removeItem("walletAddress");
  updateUI();
}

// ========== UPDATE UI ==========
async function updateUI() {
  const token = localStorage.getItem("authToken");
  const loginBtn = document.getElementById("loginBtn");
  const signupBtn = document.getElementById("signupBtn");
  const logoutBtn = document.getElementById("logoutBtn");
  const userInfo = document.getElementById("userInfo");
  const disconnectWalletBtn = document.getElementById("disconnectWalletBtn");

  if (!token) {
    loginBtn.style.display = "inline-block";
    signupBtn.style.display = "inline-block";
    logoutBtn.style.display = "none";
    userInfo.style.display = "none";
    if (disconnectWalletBtn) disconnectWalletBtn.style.display = "none";
    return;
  }

  try {
    const res = await fetch("/verify-token", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();

    if (data.valid) {
      loginBtn.style.display = "none";
      signupBtn.style.display = "none";
      logoutBtn.style.display = "inline-block";
      userInfo.style.display = "inline-block";
      userInfo.textContent = `Hello ${data.username}`;
      if (disconnectWalletBtn && localStorage.getItem("walletAddress")) {
        disconnectWalletBtn.style.display = "inline-block";
      }
    } else {
      logout();
    }
  } catch {
    logout();
  }
}

// ========== MOVIES ==========
const movies = [
  { name: "Kantara Movie", img: "img/kantara-movie-img.jpg" },
  { name: "Idli Kadai Movie", img: "img/idli-kadai-movie-img.jpg" },
  { name: "Madharaasi Movie", img: "img/madharaasi-movie-img.jpg" },
  { name: "Lokah Movie", img: "img/lokah-movie-img.jpg" },
  { name: "Sakthi Thirumagan Movie", img: "img/sakthi-thirumagan-movie-img.jpg" },
  { name: "Kiss Movie", img: "img/kiss-movie-img.jpg" },
];

async function loadMovies() {
  const res = await fetch("/api/tickets");
  const tickets = await res.json();
  const container = document.getElementById("movieContainer");
  container.innerHTML = "";

  for (const movie of movies) {
    const available = tickets[movie.name] || 0;
    const div = document.createElement("div");
    div.className = "movie";

    let content = `
            <img src="${movie.img}" alt="${movie.name}">
            <h2>${movie.name}</h2>
            <p><b>Available Tickets:</b> ${available}</p>
        `;

    if (available > 0) {
      content += `
                <label>Show Time:</label>
                <select id="time-${movie.name}">
                    <option>01:00 PM</option>
                    <option>04:30 PM</option>
                    <option>09:00 PM</option>
                </select><br><br>
                <label>Tickets:</label>
                <input type="number" id="count-${movie.name}" min="1" max="${available}" placeholder="Enter tickets"><br><br>
                <button onclick="bookMovie('${movie.name}')">Book Now</button>`;
    } else {
      content += `<button disabled>Sold Out</button>`;
    }

    div.innerHTML = content;
    container.appendChild(div);
  }
}

async function bookMovie(movieName) {
  const time = document.getElementById(`time-${movieName}`).value;
  const count = document.getElementById(`count-${movieName}`).value;

  if (!count || count <= 0) {
    alert("Enter valid ticket count.");
    return;
  }

  const form = document.createElement("form");
  form.method = "POST";
  form.action = "/select-movie";

  const fields = { movie: movieName, time, ticketcount: count };
  for (const key in fields) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = key;
    input.value = fields[key];
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
}

// ========== SIGN MESSAGE BUTTON HANDLER ==========
document.getElementById("signMessageBtn")?.addEventListener("click", async () => {
  try {
    if (typeof window.signMessage !== "function") {
      alert("Signing helper not available yet. Please connect wallet or reload the page.");
      return;
    }
    // call the global signMessage helper exposed by wallet.js
    const signature = await window.signMessage();
    // signatureOutput updated by wallet.js already, but we keep this for safety
    document.getElementById("signatureOutput").textContent = `✅ Signature:\n${signature}`;
  } catch (err) {
    console.error("Error signing message:", err);
    alert("Signature request was cancelled or failed. See console for details.");
  }
});

// Initialize
loadMovies();
updateUI();

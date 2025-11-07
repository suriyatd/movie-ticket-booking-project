import { defineConfig } from 'vite'

export default defineConfig({
    server: {
        proxy: {
            // Any request starting with /api will be sent to your Fastify server
            '/api': {
                target: 'http://localhost:3000', // Your Fastify server address
                changeOrigin: true,
            }
        }
    }
})
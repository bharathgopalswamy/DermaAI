import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/setupTests.js",
    // The API has its own tests (node --test in server/).
    include: ["src/**/*.test.{js,jsx}"],
  },
  plugins: [
    react(),
    tailwindcss(),
  ],

  // jest.config.js

})
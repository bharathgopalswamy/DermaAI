const path = require("path");

const DEFAULT_ORIGINS = ["http://localhost:5173", "https://derma-ai-psi.vercel.app"];

/**
 * Reads settings from environment variables once, at start-up, so a missing
 * secret stops the server immediately instead of failing on the first sign-in.
 */
function loadConfig(env = process.env) {
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret) {
    throw new Error("JWT_SECRET is not set. Add a long random value to server/.env (see .env.example).");
  }
  if (jwtSecret.length < 32) {
    console.warn("Warning: JWT_SECRET is shorter than 32 characters. Use a long random value in production.");
  }

  return {
    jwtSecret,
    jwtExpiresIn: env.JWT_EXPIRES_IN || "7d",
    port: Number(env.PORT) || 5000,
    mongoUri: env.MONGO_URI,
    uploadDir: path.resolve(env.UPLOAD_DIR || path.join(__dirname, "uploads")),
    corsOrigins: env.CORS_ORIGINS
      ? env.CORS_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean)
      : DEFAULT_ORIGINS,
    // Render and most hosts sit behind one proxy; needed for correct client IPs in rate limiting.
    trustProxy: env.TRUST_PROXY === undefined ? 1 : Number(env.TRUST_PROXY),
  };
}

module.exports = { loadConfig, DEFAULT_ORIGINS };

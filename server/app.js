const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const multer = require("multer");
const mongoose = require("mongoose");
const { ZodError } = require("zod");
const { HttpError } = require("./lib/errors");
const createAuthRoutes = require("./routes/authRoutes");
const createAppointmentRoutes = require("./routes/appointmentRoutes");
const { createScanRoutes } = require("./routes/scanRoutes");
const doctorRoutes = require("./routes/doctorRoutes");

/**
 * Builds the Express app without connecting to MongoDB or listening, so
 * tests can run it against an in-memory database.
 */
function createApp(config, { authRateLimit } = {}) {
  const app = express();
  app.set("trust proxy", config.trustProxy);
  app.disable("x-powered-by");

  // Security headers. The images are fetched by the front end (another
  // origin), so cross-origin reads of responses must stay allowed.
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(
    cors({
      origin: config.corsOrigins,
      methods: ["GET", "POST", "PUT", "DELETE"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );
  app.use(express.json({ limit: "100kb" }));

  // Uploaded images are no longer served as public files: see GET /api/scans/:id/image.
  app.use("/api/auth", createAuthRoutes(config, { limit: authRateLimit }));
  app.use("/api/appointments", createAppointmentRoutes(config));
  app.use("/api/scans", createScanRoutes(config));
  app.use("/api/doctors", doctorRoutes);

  app.get("/", (req, res) => res.send("DermaCure API is running"));
  app.get("/api/health", (req, res) => res.json({ status: "ok" }));
  app.use("/api", (req, res) => res.status(404).json({ message: "Not found" }));

  // One error handler: known errors keep their status and message; anything
  // else is logged and answered with a generic 500 (no internal details).
  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    if (error instanceof HttpError) return res.status(error.status).json({ message: error.message });
    if (error instanceof ZodError) {
      const details = error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`);
      return res.status(400).json({ message: `Please check the form. ${details.join("; ")}` });
    }
    if (error instanceof multer.MulterError) {
      const tooBig = error.code === "LIMIT_FILE_SIZE";
      return res.status(tooBig ? 413 : 400).json({ message: tooBig ? "The image must be 5 MB or smaller." : "Upload one image only." });
    }
    if (error instanceof mongoose.Error.CastError) return res.status(404).json({ message: "Not found" });
    if (error?.type === "entity.parse.failed") return res.status(400).json({ message: "Malformed JSON." });
    if (error?.type === "entity.too.large") return res.status(413).json({ message: "Request is too large." });
    console.error(error);
    return res.status(500).json({ message: "Something went wrong. Please try again." });
  });

  return app;
}

module.exports = { createApp };

const express = require("express");
const fs = require("fs/promises");
const mongoose = require("mongoose");
const { z } = require("zod");
const Scan = require("../models/Scan");
const { HttpError } = require("../lib/errors");
const { isOwner } = require("../lib/policies");
const { requireAuth, requireRole } = require("../middleware/auth");
const { receiveImage, saveImage, storedImagePath } = require("../middleware/upload");

/** JSON array of short strings sent as a form field (suggestions, products). */
const stringList = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}, z.array(z.string().trim().max(300)).max(20).default([]));

// The analysis currently runs in the browser and is sent with the image.
const scanFieldsSchema = z.object({
  condition: z.string().trim().min(1).max(100),
  confidence: z.coerce.number().min(0).max(100),
  severity: z.enum(["Mild", "Moderate", "Severe"]),
  affectedPercentage: z.coerce.number().min(0).max(100).optional(),
  suggestions: stringList,
  products: stringList,
  doctorRecommended: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
  disclaimer: z.string().trim().max(300).optional(),
});

function createScanRoutes(config) {
  const router = express.Router();
  router.use(requireAuth(config));

  /** The scan if it belongs to the signed-in user. Someone else's scan is a 404, so ids can't be probed. */
  async function ownScan(req) {
    const scan = mongoose.isValidObjectId(req.params.id) ? await Scan.findById(req.params.id) : null;
    if (!scan || !isOwner(req.user, scan)) throw new HttpError(404, "Scan not found");
    return scan;
  }

  // Patients upload scans; the owner is always the signed-in user, whatever the form says.
  router.post("/upload", requireRole("user"), receiveImage, async (req, res) => {
    const fields = scanFieldsSchema.parse(req.body);
    const imageFile = await saveImage(req.file, config.uploadDir);
    try {
      const scan = await Scan.create({ ...fields, userId: req.user.id, imageFile });
      res.status(201).json({ message: "Scan completed successfully", scan });
    } catch (error) {
      await fs.rm(storedImagePath(config.uploadDir, { imageFile }), { force: true });
      throw error;
    }
  });

  // Your own scans, newest first.
  router.get("/", async (req, res) => {
    res.json(await Scan.find({ userId: req.user.id }).sort({ createdAt: -1 }));
  });

  // Your latest scan. The optional :userId is kept for older clients and must be your own id.
  router.get("/latest{/:userId}", async (req, res) => {
    if (req.params.userId && req.params.userId !== req.user.id) throw new HttpError(404, "No scan found");
    const scan = await Scan.findOne({ userId: req.user.id }).sort({ createdAt: -1 });
    if (!scan) throw new HttpError(404, "No scan found");
    res.json(scan);
  });

  router.get("/:id", async (req, res) => {
    res.json(await ownScan(req));
  });

  // The image itself, only to its owner, never cached by shared caches.
  router.get("/:id/image", async (req, res) => {
    const file = storedImagePath(config.uploadDir, await ownScan(req));
    await sendPrivateFile(res, file);
  });

  // Delete a scan and its image (the patient's right to remove their data).
  router.delete("/:id", async (req, res) => {
    const scan = await ownScan(req);
    await scan.deleteOne();
    const file = storedImagePath(config.uploadDir, scan);
    if (file) await fs.rm(file, { force: true });
    res.json({ message: "Scan deleted" });
  });

  return router;
}

/** Sends a stored image with headers that keep it out of shared caches. */
async function sendPrivateFile(res, file) {
  if (!file) throw new HttpError(404, "Image not found");
  try {
    await fs.access(file);
  } catch {
    throw new HttpError(404, "Image not found");
  }
  res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  res.sendFile(file);
}

module.exports = { createScanRoutes, sendPrivateFile };

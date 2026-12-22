const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const multer = require("multer");
const { HttpError } = require("../lib/errors");
const { imageTypeOf } = require("../lib/policies");

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];

/** Accepts one image (JPEG, PNG or WebP, up to 5 MB) into memory; nothing is written yet. */
const receiveImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 20 },
  fileFilter: (req, file, cb) =>
    ALLOWED_MIME.includes(file.mimetype)
      ? cb(null, true)
      : cb(new HttpError(400, "Upload a JPEG, PNG or WebP image.")),
}).single("image");

/**
 * Saves an uploaded image under a random name. The bytes are checked as
 * well as the declared type, and the user's original file name (which can
 * contain their name or a path) is never used.
 */
async function saveImage(file, uploadDir) {
  if (!file) throw new HttpError(400, "Choose an image to upload.");
  const ext = imageTypeOf(file.buffer);
  if (!ext) throw new HttpError(400, "That file isn't a valid JPEG, PNG or WebP image.");
  await fs.mkdir(uploadDir, { recursive: true });
  const name = `${crypto.randomUUID()}.${ext}`;
  await fs.writeFile(path.join(uploadDir, name), file.buffer, { flag: "wx" });
  return name;
}

/**
 * The stored file for a record: the new `imageFile` field, or the last part
 * of an older public `/uploads/...` URL. Only a plain file name inside the
 * upload folder is ever returned (no "../" tricks).
 */
function storedImagePath(uploadDir, record, fileField = "imageFile", legacyUrlField = "imageUrl") {
  let raw = record?.[fileField] || "";
  if (!raw && record?.[legacyUrlField]) {
    try {
      raw = decodeURIComponent(String(record[legacyUrlField]).split("?")[0].split("/").pop());
    } catch {
      return null;
    }
  }
  // basename drops any folder part, so the result is always inside uploadDir.
  const name = path.basename(String(raw));
  if (!name || name.startsWith(".")) return null;
  return path.join(uploadDir, name);
}

module.exports = { receiveImage, saveImage, storedImagePath, MAX_IMAGE_BYTES };

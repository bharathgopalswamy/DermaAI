const mongoose = require("mongoose");

const scanSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    // Random file name in the upload folder. Images are only served through
    // GET /api/scans/:id/image to the signed-in owner, never as public files.
    imageFile: String,
    imageUrl: String, // older scans: a public /uploads/... URL (no longer served)
    condition: String,
    confidence: Number,
    severity: String,
    affectedPercentage: Number,
    suggestions: [String],
    products: [String],
    doctorRecommended: Boolean,
    disclaimer: String,
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        const hasImage = !!(ret.imageFile || ret.imageUrl);
        ret.imageUrl = hasImage ? `/api/scans/${ret._id}/image` : null;
        delete ret.imageFile;
        return ret;
      },
    },
  }
);

module.exports = mongoose.model("Scan", scanSchema);

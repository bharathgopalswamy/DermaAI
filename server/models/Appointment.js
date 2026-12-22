const mongoose = require("mongoose");

const appointmentSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true }, // the patient
    doctorId: { type: String, required: true, index: true },
    doctorName: String,
    specialization: String,
    clinic: String,
    patientName: String,
    email: String,
    reason: String,
    date: String,
    time: String,

    allowDoctorToViewScan: {
      type: Boolean,
      default: false,
    },
    sharedScanId: String, // the patient's scan shared with the doctor
    sharedScanImage: String, // older appointments: a public /uploads/... URL (no longer served)
    sharedCondition: String,
    sharedSeverity: String,
    sharedConfidence: Number,

    status: {
      type: String,
      default: "Pending Review",
    },

    doctorRecommendation: {
      type: String,
      default: "",
    },

    reviewedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        // The image is served through an endpoint that checks who is asking.
        const shared = ret.allowDoctorToViewScan && (ret.sharedScanId || ret.sharedScanImage);
        ret.sharedScanImage = shared ? `/api/appointments/${ret._id}/scan-image` : "";
        return ret;
      },
    },
  },
);

module.exports = mongoose.model("Appointment", appointmentSchema);

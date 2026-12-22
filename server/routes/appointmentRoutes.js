const express = require("express");
const mongoose = require("mongoose");
const { z } = require("zod");
const Appointment = require("../models/Appointment");
const Scan = require("../models/Scan");
const User = require("../models/User");
const { HttpError } = require("../lib/errors");
const {
  APPOINTMENT_STATUSES, cancelDenied, canViewAppointment, canViewSharedScan, isAppointmentDoctor,
} = require("../lib/policies");
const { requireAuth, requireRole } = require("../middleware/auth");
const { storedImagePath } = require("../middleware/upload");
const { sendPrivateFile } = require("./scanRoutes");

const bookingSchema = z.object({
  doctorId: z.string().refine(mongoose.isValidObjectId, "not a valid doctor"),
  patientName: z.string().trim().min(2).max(80),
  email: z.email().max(120),
  reason: z.string().trim().min(3).max(1000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD"),
  time: z.string().trim().min(1).max(20),
  // The patient's choice; the server attaches their own latest scan.
  allowDoctorToViewScan: z.boolean().default(false),
});

const statusSchema = z.object({ status: z.enum(APPOINTMENT_STATUSES) });
const reviewSchema = z.object({
  doctorRecommendation: z.string().trim().min(1).max(2000),
  status: z.enum(APPOINTMENT_STATUSES).default("Completed"),
});

function createAppointmentRoutes(config) {
  const router = express.Router();
  router.use(requireAuth(config));

  /** The appointment if the signed-in user is its patient or its doctor; otherwise 404. */
  async function visibleAppointment(req) {
    const appointment = mongoose.isValidObjectId(req.params.id) ? await Appointment.findById(req.params.id) : null;
    if (!appointment || !canViewAppointment(req.user, appointment)) throw new HttpError(404, "Appointment not found");
    return appointment;
  }

  async function doctorsAppointment(req) {
    const appointment = await visibleAppointment(req);
    if (!isAppointmentDoctor(req.user, appointment)) {
      throw new HttpError(403, "Only the doctor this appointment is booked with can update it.");
    }
    return appointment;
  }

  // Patients book. Who booked, and the doctor's details, come from the server, not the form.
  router.post("/", requireRole("user"), async (req, res) => {
    const input = bookingSchema.parse(req.body);
    const doctor = await User.findOne({ _id: input.doctorId, role: "doctor" });
    if (!doctor) throw new HttpError(400, "That doctor doesn't exist.");

    let shared = {};
    if (input.allowDoctorToViewScan) {
      const scan = await Scan.findOne({ userId: req.user.id }).sort({ createdAt: -1 });
      if (scan) {
        shared = {
          sharedScanId: String(scan._id),
          sharedCondition: scan.condition,
          sharedSeverity: scan.severity,
          sharedConfidence: scan.confidence,
        };
      }
    }

    const appointment = await Appointment.create({
      ...input,
      ...shared,
      userId: req.user.id,
      doctorId: String(doctor._id),
      doctorName: doctor.name,
      specialization: "Dermatologist",
      clinic: "DermaCure Clinic",
      status: "Pending Review",
    });
    res.status(201).json({ message: "Appointment booked successfully", appointment });
  });

  // A patient's own appointments.
  router.get("/", async (req, res) => {
    res.json(await Appointment.find({ userId: req.user.id }).sort({ createdAt: -1 }));
  });

  // A doctor's appointments. The optional :doctorId is kept for older clients and must be the doctor's own id.
  router.get("/doctor{/:doctorId}", requireRole("doctor"), async (req, res) => {
    if (req.params.doctorId && req.params.doctorId !== req.user.id) {
      throw new HttpError(403, "You can only see your own appointments.");
    }
    res.json(await Appointment.find({ doctorId: req.user.id }).sort({ createdAt: -1 }));
  });

  router.delete("/:id", async (req, res) => {
    const appointment = await visibleAppointment(req);
    const denied = cancelDenied(req.user, appointment);
    if (denied) throw new HttpError(403, denied);
    await appointment.deleteOne();
    res.json({ message: "Appointment cancelled successfully" });
  });

  router.put("/:id/status", async (req, res) => {
    const appointment = await doctorsAppointment(req);
    appointment.status = statusSchema.parse(req.body).status;
    await appointment.save();
    res.json({ message: "Appointment status updated successfully", appointment });
  });

  router.put("/:id/review", async (req, res) => {
    const appointment = await doctorsAppointment(req);
    const { doctorRecommendation, status } = reviewSchema.parse(req.body);
    Object.assign(appointment, { doctorRecommendation, status, reviewedAt: new Date() });
    await appointment.save();
    res.json({ message: "Doctor review saved successfully", appointment });
  });

  // The scan image the patient chose to share: only for that patient and that doctor.
  router.get("/:id/scan-image", async (req, res) => {
    const appointment = await visibleAppointment(req);
    if (!canViewSharedScan(req.user, appointment)) throw new HttpError(404, "Image not found");
    let file;
    if (appointment.sharedScanId && mongoose.isValidObjectId(appointment.sharedScanId)) {
      const scan = await Scan.findOne({ _id: appointment.sharedScanId, userId: appointment.userId });
      file = storedImagePath(config.uploadDir, scan);
    } else {
      file = storedImagePath(config.uploadDir, appointment, "sharedScanFile", "sharedScanImage");
    }
    await sendPrivateFile(res, file);
  });

  return router;
}

module.exports = createAppointmentRoutes;

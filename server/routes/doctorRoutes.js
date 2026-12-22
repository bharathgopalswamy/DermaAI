const express = require("express");
const mongoose = require("mongoose");
const User = require("../models/User");
const { HttpError } = require("../lib/errors");

// Public: the doctor directory. Only the fields the booking pages show.
const DOCTOR_FIELDS = "name role createdAt";

const router = express.Router();

router.get("/", async (req, res) => {
  res.json(await User.find({ role: "doctor" }, DOCTOR_FIELDS).sort({ name: 1 }));
});

router.get("/:id", async (req, res) => {
  const doctor = mongoose.isValidObjectId(req.params.id)
    ? await User.findOne({ _id: req.params.id, role: "doctor" }, DOCTOR_FIELDS)
    : null;
  if (!doctor) throw new HttpError(404, "Doctor not found");
  res.json(doctor);
});

module.exports = router;

/**
 * Who may do what. Pure functions (no database), so every rule has a unit
 * test and the routes stay short.
 *
 *   user (patient)  scans their skin, sees only their own scans and
 *                   appointments, books and cancels their own appointments
 *   doctor          sees appointments booked with them, and a patient's scan
 *                   image only when the patient chose to share it
 *   admin           can't be created through sign-up
 */

/** Roles anyone may choose when signing up. "admin" is never one of them. */
const SIGNUP_ROLES = ["user", "doctor"];

/** Statuses a doctor can set on an appointment. */
const APPOINTMENT_STATUSES = ["Pending Review", "Pending Confirmation", "Under Review", "Completed"];

const sameId = (a, b) => a != null && b != null && String(a) === String(b);

/** The user fields that may leave the server (never the password hash). */
function safeUser(user) {
  if (!user) return null;
  return {
    _id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function isOwner(user, record) {
  return !!user && !!record && sameId(user.id, record.userId);
}

/** The doctor an appointment was booked with. */
function isAppointmentDoctor(user, appointment) {
  return !!user && user.role === "doctor" && !!appointment && sameId(user.id, appointment.doctorId);
}

function canViewAppointment(user, appointment) {
  return isOwner(user, appointment) || isAppointmentDoctor(user, appointment);
}

/** Only the patient cancels, and not after the consultation is completed. */
function cancelDenied(user, appointment) {
  if (!isOwner(user, appointment)) return "Only the patient who booked this appointment can cancel it.";
  if (appointment.status === "Completed") return "A completed consultation can't be cancelled.";
  return null;
}

/** A shared scan image is visible to the patient and to the appointment's doctor, only if sharing was allowed. */
function canViewSharedScan(user, appointment) {
  return !!appointment?.allowDoctorToViewScan && canViewAppointment(user, appointment);
}

/**
 * Checks the first bytes of an upload, so a renamed .exe or HTML file can't
 * be stored as an "image". Returns the file extension to use, or null.
 */
function imageTypeOf(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

module.exports = {
  SIGNUP_ROLES,
  APPOINTMENT_STATUSES,
  safeUser,
  isOwner,
  isAppointmentDoctor,
  canViewAppointment,
  cancelDenied,
  canViewSharedScan,
  imageTypeOf,
};

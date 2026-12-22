const test = require("node:test");
const assert = require("node:assert/strict");
const {
  SIGNUP_ROLES, APPOINTMENT_STATUSES, safeUser, isOwner, isAppointmentDoctor, canViewAppointment,
  cancelDenied, canViewSharedScan, imageTypeOf,
} = require("../lib/policies");
const { storedImagePath } = require("../middleware/upload");
const { loadConfig } = require("../config");

const patient = { id: "p1", role: "user" };
const other = { id: "p2", role: "user" };
const doctor = { id: "d1", role: "doctor" };
const otherDoctor = { id: "d2", role: "doctor" };
const appt = { userId: "p1", doctorId: "d1", status: "Pending Review", allowDoctorToViewScan: true };

test("sign-up can never create an admin", () => {
  assert.deepEqual(SIGNUP_ROLES, ["user", "doctor"]);
});

test("safeUser leaves out the password hash", () => {
  const user = { _id: "abc", name: "Ana", email: "ana@example.com", role: "user", password: "$2b$hash", createdAt: "x" };
  assert.deepEqual(safeUser(user), { _id: "abc", name: "Ana", email: "ana@example.com", role: "user", createdAt: "x" });
  assert.equal(safeUser(null), null);
});

test("records belong to the user whose id they carry", () => {
  assert.equal(isOwner(patient, { userId: "p1" }), true);
  assert.equal(isOwner(other, { userId: "p1" }), false);
  assert.equal(isOwner(null, { userId: "p1" }), false);
  assert.equal(isOwner(patient, null), false);
});

test("an appointment is visible to its patient and its doctor only", () => {
  assert.deepEqual([patient, other, doctor, otherDoctor].map((u) => canViewAppointment(u, appt)), [true, false, true, false]);
  // A patient whose id happens to equal the doctorId is still not "the doctor".
  assert.equal(isAppointmentDoctor({ id: "d1", role: "user" }, appt), false);
});

test("only the patient cancels, and not after completion", () => {
  assert.equal(cancelDenied(patient, appt), null);
  assert.match(cancelDenied(doctor, appt), /Only the patient/);
  assert.match(cancelDenied(other, appt), /Only the patient/);
  assert.match(cancelDenied(patient, { ...appt, status: "Completed" }), /completed/);
});

test("a shared scan needs the patient's permission", () => {
  assert.equal(canViewSharedScan(doctor, appt), true);
  assert.equal(canViewSharedScan(doctor, { ...appt, allowDoctorToViewScan: false }), false);
  assert.equal(canViewSharedScan(otherDoctor, appt), false);
});

test("doctors can only set known statuses", () => {
  assert.ok(APPOINTMENT_STATUSES.includes("Completed"));
  assert.ok(!APPOINTMENT_STATUSES.includes("Paid"));
});

test("image type comes from the file's bytes, not its name", () => {
  const pad = Buffer.alloc(16);
  assert.equal(imageTypeOf(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), pad])), "jpg");
  assert.equal(imageTypeOf(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pad])), "png");
  assert.equal(imageTypeOf(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), pad])), "webp");
  assert.equal(imageTypeOf(Buffer.from("<html><script>alert(1)</script></html>")), null);
  assert.equal(imageTypeOf(Buffer.from("MZ executable header....")), null);
  assert.equal(imageTypeOf(Buffer.alloc(3)), null);
  assert.equal(imageTypeOf("not a buffer"), null);
});

test("stored image paths can't leave the upload folder", () => {
  const dir = "/srv/uploads";
  assert.equal(storedImagePath(dir, { imageFile: "a1b2.jpg" }), "/srv/uploads/a1b2.jpg");
  assert.equal(storedImagePath(dir, { imageFile: "../../etc/passwd" }), "/srv/uploads/passwd");
  assert.equal(storedImagePath(dir, { imageUrl: "https://api.example.com/uploads/1779-photo%201.jpeg" }), "/srv/uploads/1779-photo 1.jpeg");
  assert.equal(storedImagePath(dir, { imageUrl: "https://x/uploads/..%2F..%2Fsecret" }), "/srv/uploads/secret");
  assert.equal(storedImagePath(dir, { imageUrl: "https://x/uploads/%E0%A4%A" }), null); // malformed encoding
  assert.equal(storedImagePath(dir, { imageFile: ".env" }), null);
  assert.equal(storedImagePath(dir, {}), null);
  assert.equal(storedImagePath(dir, null), null);
});

test("the server refuses to start without a JWT secret", () => {
  assert.throws(() => loadConfig({}), /JWT_SECRET is not set/);
  const config = loadConfig({ JWT_SECRET: "x".repeat(40), CORS_ORIGINS: "https://a.example, https://b.example" });
  assert.deepEqual(config.corsOrigins, ["https://a.example", "https://b.example"]);
  assert.equal(config.trustProxy, 1);
});

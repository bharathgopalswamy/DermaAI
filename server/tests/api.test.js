const test = require("node:test");
const { describe, before, after, beforeEach } = test;
const assert = require("node:assert/strict");
const fs = require("fs");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const { startApp, PASSWORD, JPEG } = require("./helpers");
const User = require("../models/User");
const Scan = require("../models/Scan");
const Appointment = require("../models/Appointment");

let ctx;
let ana; // patient
let ben; // another patient
let drLee; // doctor
let drKim; // another doctor

before(async () => {
  ctx = await startApp();
});
after(async () => ctx.stop());

beforeEach(async () => {
  await ctx.reset();
  ana = await ctx.signIn({ name: "Ana Patel", email: "ana@example.com", role: "user" });
  ben = await ctx.signIn({ name: "Ben Ross", email: "ben@example.com", role: "user" });
  drLee = await ctx.signIn({ name: "Grace Lee", email: "lee@example.com", role: "doctor" });
  drKim = await ctx.signIn({ name: "Min Kim", email: "kim@example.com", role: "doctor" });
});

const api = () => request(ctx.app);

function uploadScan(who, fields = {}, file = JPEG, filename = "Ana's arm (WhatsApp).jpg", contentType = "image/jpeg") {
  const req = api().post("/api/scans/upload").set(who.auth);
  const values = { condition: "Acne", confidence: "72", severity: "Moderate", suggestions: '["Wash gently"]', products: '["Gentle cleanser"]', ...fields };
  for (const [k, v] of Object.entries(values)) req.field(k, v);
  return req.attach("image", file, { filename, contentType });
}

function book(who, body = {}) {
  return api().post("/api/appointments").set(who.auth).send({
    doctorId: drLee.id, patientName: "Ana Patel", email: "ana@example.com", reason: "Itchy rash on arm",
    date: "2027-01-10", time: "10:00 AM", ...body,
  });
}

describe("sign-up and login", () => {
  test("register never returns the password hash, and can't create an admin", async () => {
    const res = await api().post("/api/auth/register").send({ name: "Cara Diaz", email: "Cara@Example.com", password: "long-enough-1", role: "user" });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.email, "cara@example.com");
    assert.equal(res.body.user.password, undefined);
    assert.ok(!JSON.stringify(res.body).includes("$2"));

    const admin = await api().post("/api/auth/register").send({ name: "Eve", email: "eve@example.com", password: "long-enough-1", role: "admin" });
    assert.equal(admin.status, 400);
    assert.equal(await User.exists({ email: "eve@example.com" }), null);
  });

  test("register validates input and rejects duplicates", async () => {
    const weak = await api().post("/api/auth/register").send({ name: "Cara", email: "not-an-email", password: "short" });
    assert.equal(weak.status, 400);
    assert.match(weak.body.message, /email/);
    assert.match(weak.body.message, /password/i);
    const dup = await api().post("/api/auth/register").send({ name: "Ana Again", email: "ANA@example.com", password: "long-enough-1" });
    assert.equal(dup.status, 400);
    assert.match(dup.body.message, /already registered/);
  });

  test("login: same answer for unknown email and wrong password; no hash in the response", async () => {
    const unknown = await api().post("/api/auth/login").send({ email: "nobody@example.com", password: PASSWORD });
    const wrong = await api().post("/api/auth/login").send({ email: "ana@example.com", password: "wrong-password" });
    assert.equal(unknown.status, 400);
    assert.equal(wrong.status, 400);
    assert.deepEqual(unknown.body, wrong.body);

    const ok = await api().post("/api/auth/login").send({ email: "ANA@example.com", password: PASSWORD });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.user.password, undefined);
    assert.equal(ok.body.user.role, "user");
  });

  test("/me needs a valid token; expired, forged or deleted-user tokens are refused", async () => {
    assert.equal((await api().get("/api/auth/me")).status, 401);
    assert.equal((await api().get("/api/auth/me").set(ana.auth)).body.user.email, "ana@example.com");

    const forged = jwt.sign({ id: ana.id, role: "admin" }, "some-other-secret");
    assert.equal((await api().get("/api/auth/me").set({ Authorization: `Bearer ${forged}` })).status, 401);
    const expired = jwt.sign({ id: ana.id, role: "user" }, ctx.config.jwtSecret, { expiresIn: -10 });
    assert.equal((await api().get("/api/auth/me").set({ Authorization: `Bearer ${expired}` })).status, 401);
    const none = jwt.sign({ id: ana.id, role: "user" }, "", { algorithm: "none" });
    assert.equal((await api().get("/api/auth/me").set({ Authorization: `Bearer ${none}` })).status, 401);

    await User.deleteOne({ _id: ana.id });
    assert.equal((await api().get("/api/auth/me").set(ana.auth)).status, 401);
  });

  test("login is rate limited", async () => {
    const { createApp } = require("../app");
    const limited = createApp(ctx.config, { authRateLimit: 3 });
    for (let i = 0; i < 3; i++) await request(limited).post("/api/auth/login").send({ email: "x@example.com", password: "nope" });
    const res = await request(limited).post("/api/auth/login").send({ email: "x@example.com", password: "nope" });
    assert.equal(res.status, 429);
  });
});

describe("scans", () => {
  test("every scan route needs a login", async () => {
    for (const path of ["/api/scans", "/api/scans/latest", "/api/scans/000000000000000000000000/image"]) {
      assert.equal((await api().get(path)).status, 401, path);
    }
    assert.equal((await uploadScan({ auth: {} })).status, 401);
  });

  test("upload: owner comes from the token, file gets a random name, image is private", async () => {
    const res = await uploadScan(ana, { userId: ben.id });
    assert.equal(res.status, 201);
    const scan = await Scan.findById(res.body.scan._id).lean();
    assert.equal(scan.userId, ana.id);
    assert.match(scan.imageFile, /^[0-9a-f-]{36}\.jpg$/);
    assert.ok(!scan.imageFile.includes("WhatsApp"));
    assert.ok(fs.existsSync(`${ctx.uploadDir}/${scan.imageFile}`));
    assert.equal(res.body.scan.imageUrl, `/api/scans/${scan._id}/image`);
    assert.equal(res.body.scan.imageFile, undefined);

    const img = await api().get(res.body.scan.imageUrl).set(ana.auth);
    assert.equal(img.status, 200);
    assert.equal(img.headers["cache-control"], "private, no-store");
    assert.equal((await api().get(res.body.scan.imageUrl).set(ben.auth)).status, 404);
    assert.equal((await api().get(res.body.scan.imageUrl).set(drLee.auth)).status, 404);
    // The old public folder is gone.
    assert.equal((await api().get(`/uploads/${scan.imageFile}`)).status, 404);
  });

  test("upload rejects non-images, fake images, big files and doctors", async () => {
    const html = await uploadScan(ana, {}, Buffer.from("<html><script>alert(1)</script></html>"), "x.html", "text/html");
    assert.equal(html.status, 400);
    const disguised = await uploadScan(ana, {}, Buffer.from("<html><script>alert(1)</script></html>"), "x.jpg", "image/jpeg");
    assert.equal(disguised.status, 400);
    assert.match(disguised.body.message, /valid JPEG/);
    const big = await uploadScan(ana, {}, Buffer.concat([JPEG, Buffer.alloc(5 * 1024 * 1024)]));
    assert.equal(big.status, 413);
    assert.equal((await uploadScan(drLee)).status, 403);
    const badFields = await uploadScan(ana, { confidence: "250", severity: "Extreme" });
    assert.equal(badFields.status, 400);
    assert.equal(await Scan.countDocuments(), 0);
    assert.deepEqual(fs.readdirSync(ctx.uploadDir), []);
  });

  test("users only ever see their own scans", async () => {
    await uploadScan(ana);
    await uploadScan(ben, { condition: "Eczema" });
    const mine = await api().get("/api/scans").set(ana.auth);
    assert.deepEqual(mine.body.map((s) => s.userId), [ana.id]);

    assert.equal((await api().get("/api/scans/latest").set(ana.auth)).body.condition, "Acne");
    assert.equal((await api().get(`/api/scans/latest/${ana.id}`).set(ana.auth)).status, 200);
    assert.equal((await api().get(`/api/scans/latest/${ben.id}`).set(ana.auth)).status, 404);
    const bens = (await api().get("/api/scans").set(ben.auth)).body[0];
    assert.equal((await api().get(`/api/scans/${bens._id}`).set(ana.auth)).status, 404);
    assert.equal((await api().get("/api/scans/not-an-id").set(ana.auth)).status, 404);
  });

  test("a patient can delete their scan and its image file", async () => {
    const { body } = await uploadScan(ana);
    assert.equal((await api().delete(`/api/scans/${body.scan._id}`).set(ben.auth)).status, 404);
    assert.equal((await api().delete(`/api/scans/${body.scan._id}`).set(ana.auth)).status, 200);
    assert.equal(await Scan.countDocuments(), 0);
    assert.deepEqual(fs.readdirSync(ctx.uploadDir), []);
  });

  test("older scans with a public /uploads URL are served privately from the same folder", async () => {
    fs.writeFileSync(`${ctx.uploadDir}/1779-old photo.jpeg`, JPEG);
    const old = await Scan.create({ userId: ana.id, imageUrl: "https://api.example.com/uploads/1779-old%20photo.jpeg", condition: "Acne", confidence: 60, severity: "Moderate" });
    assert.equal((await api().get(`/api/scans/${old._id}/image`).set(ana.auth)).status, 200);
    assert.equal((await api().get(`/api/scans/${old._id}/image`).set(ben.auth)).status, 404);
  });
});

describe("appointments", () => {
  test("booking: patient and doctor details come from the server", async () => {
    const res = await book(ana, { userId: ben.id, doctorName: "Fake Name", status: "Completed" });
    assert.equal(res.status, 201);
    assert.equal(res.body.appointment.userId, ana.id);
    assert.equal(res.body.appointment.doctorName, "Grace Lee");
    assert.equal(res.body.appointment.status, "Pending Review");

    assert.equal((await book(ana, { doctorId: ben.id })).status, 400); // not a doctor
    assert.equal((await book(drKim)).status, 403); // doctors don't book
    assert.equal((await book(ana, { date: "next tuesday" })).status, 400);
  });

  test("sharing attaches the patient's own latest scan; the image is visible to that doctor only", async () => {
    await uploadScan(ana);
    const { body } = await book(ana, { allowDoctorToViewScan: true, sharedScanImage: "https://evil.example/x.jpg" });
    const appt = body.appointment;
    assert.equal(appt.sharedCondition, "Acne");
    assert.equal(appt.sharedScanImage, `/api/appointments/${appt._id}/scan-image`);

    assert.equal((await api().get(appt.sharedScanImage).set(drLee.auth)).status, 200);
    assert.equal((await api().get(appt.sharedScanImage).set(ana.auth)).status, 200);
    assert.equal((await api().get(appt.sharedScanImage).set(drKim.auth)).status, 404);
    assert.equal((await api().get(appt.sharedScanImage).set(ben.auth)).status, 404);

    const notShared = (await book(ana)).body.appointment;
    assert.equal(notShared.sharedScanImage, "");
    assert.equal((await api().get(`/api/appointments/${notShared._id}/scan-image`).set(drLee.auth)).status, 404);
  });

  test("lists: patients see their own, doctors see theirs", async () => {
    await book(ana);
    await book(ben, { patientName: "Ben Ross", email: "ben@example.com", doctorId: drKim.id });
    assert.deepEqual((await api().get("/api/appointments").set(ana.auth)).body.map((a) => a.userId), [ana.id]);
    assert.deepEqual((await api().get("/api/appointments/doctor").set(drLee.auth)).body.map((a) => a.doctorId), [drLee.id]);
    assert.equal((await api().get(`/api/appointments/doctor/${drLee.id}`).set(drLee.auth)).status, 200);
    assert.equal((await api().get(`/api/appointments/doctor/${drKim.id}`).set(drLee.auth)).status, 403);
    assert.equal((await api().get("/api/appointments/doctor").set(ana.auth)).status, 403);
  });

  test("only the patient cancels; only the booked doctor updates and reviews", async () => {
    const appt = (await book(ana)).body.appointment;
    assert.equal((await api().delete(`/api/appointments/${appt._id}`).set(ben.auth)).status, 404);
    assert.equal((await api().delete(`/api/appointments/${appt._id}`).set(drLee.auth)).status, 403);

    assert.equal((await api().put(`/api/appointments/${appt._id}/status`).set(ana.auth).send({ status: "Completed" })).status, 403);
    assert.equal((await api().put(`/api/appointments/${appt._id}/status`).set(drKim.auth).send({ status: "Completed" })).status, 404);
    assert.equal((await api().put(`/api/appointments/${appt._id}/status`).set(drLee.auth).send({ status: "Paid" })).status, 400);
    const ok = await api().put(`/api/appointments/${appt._id}/status`).set(drLee.auth).send({ status: "Under Review" });
    assert.equal(ok.body.appointment.status, "Under Review");

    const review = await api().put(`/api/appointments/${appt._id}/review`).set(drLee.auth).send({ doctorRecommendation: "Use a fragrance-free moisturiser." });
    assert.equal(review.body.appointment.status, "Completed");
    assert.ok(review.body.appointment.reviewedAt);
    assert.equal((await api().delete(`/api/appointments/${appt._id}`).set(ana.auth)).status, 403); // completed

    const other = (await book(ana)).body.appointment;
    assert.equal((await api().delete(`/api/appointments/${other._id}`).set(ana.auth)).status, 200);
    assert.equal(await Appointment.countDocuments({ _id: other._id }), 0);
  });
});

describe("doctors directory and general behaviour", () => {
  test("public doctor list has no emails or hashes", async () => {
    const res = await api().get("/api/doctors");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.map((d) => d.name), ["Grace Lee", "Min Kim"]);
    assert.ok(res.body.every((d) => d.email === undefined && d.password === undefined));
    assert.equal((await api().get(`/api/doctors/${ana.id}`)).status, 404);
    assert.equal((await api().get("/api/doctors/nope")).status, 404);
  });

  test("security headers, CORS allow-list, JSON 404s and no internal error details", async () => {
    const res = await api().get("/api/health").set("Origin", "https://derma-ai-psi.vercel.app");
    assert.equal(res.headers["access-control-allow-origin"], "https://derma-ai-psi.vercel.app");
    assert.equal(res.headers["x-content-type-options"], "nosniff");
    assert.equal(res.headers["x-powered-by"], undefined);
    const evil = await api().get("/api/health").set("Origin", "https://evil.example");
    assert.equal(evil.headers["access-control-allow-origin"], undefined);
    assert.equal((await api().get("/api/nothing-here")).status, 404);
    const bad = await api().post("/api/auth/login").set("Content-Type", "application/json").send("{bad json");
    assert.equal(bad.status, 400);
  });
});

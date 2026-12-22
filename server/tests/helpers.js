const fs = require("fs");
const os = require("os");
const path = require("path");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { createApp } = require("../app");
const { loadConfig } = require("../config");
const User = require("../models/User");

const PASSWORD = "correct-horse-1";

/** A tiny valid JPEG/PNG header plus padding: enough for the byte check. */
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);

/**
 * Starts an in-memory MongoDB and the app with a temporary upload folder.
 * Call `stop()` when the test file is done.
 */
async function startApp() {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "dermaai-uploads-"));
  const config = loadConfig({ JWT_SECRET: "test-secret-".padEnd(48, "x"), UPLOAD_DIR: uploadDir });
  const app = createApp(config, { authRateLimit: 1000 });

  async function stop() {
    await mongoose.disconnect();
    await mongo.stop();
    fs.rmSync(uploadDir, { recursive: true, force: true });
  }

  // Each test starts with an empty database and an empty upload folder.
  async function reset() {
    await mongoose.connection.db.dropDatabase();
    for (const name of fs.readdirSync(uploadDir)) fs.rmSync(path.join(uploadDir, name), { force: true });
  }

  /** Creates a user directly in the database and logs in through the API. Returns { user, token, auth }. */
  async function signIn({ name, email, role }) {
    const user = await User.create({ name, email, role, password: await bcrypt.hash(PASSWORD, 4) });
    const res = await request(app).post("/api/auth/login").send({ email, password: PASSWORD });
    if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
    return { user, id: String(user._id), token: res.body.token, auth: { Authorization: `Bearer ${res.body.token}` } };
  }

  return { app, config, uploadDir, stop, reset, signIn };
}

module.exports = { startApp, PASSWORD, JPEG };

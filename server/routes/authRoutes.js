const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const { z } = require("zod");
const User = require("../models/User");
const { HttpError } = require("../lib/errors");
const { SIGNUP_ROLES, safeUser } = require("../lib/policies");
const { requireAuth } = require("../middleware/auth");

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.email().max(120).transform((e) => e.toLowerCase()),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
  // "admin" can't be chosen here; admins are created by hand in the database.
  role: z.enum(SIGNUP_ROLES).default("user"),
});

const loginSchema = z.object({
  email: z.string().trim().max(120).transform((e) => e.toLowerCase()),
  password: z.string().min(1).max(128),
});

// Compared against when the email is unknown, so both failures take the same time.
const DECOY_HASH = bcrypt.hashSync("not-a-real-password", 10);

function createAuthRoutes(config, { limit = 10 } = {}) {
  const router = express.Router();

  // Slows down password guessing and mass sign-ups: 10 tries per 15 minutes per IP.
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message: "Too many attempts. Please wait 15 minutes and try again." },
  });

  router.post("/register", limiter, async (req, res) => {
    const input = registerSchema.parse(req.body);
    if (await User.exists({ email: input.email })) throw new HttpError(400, "Email already registered");

    const user = await User.create({ ...input, password: await bcrypt.hash(input.password, 10) });
    res.status(201).json({ message: "User registered successfully", user: safeUser(user) });
  });

  router.post("/login", limiter, async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const user = await User.findOne({ email });
    const isMatch = await bcrypt.compare(password, user?.password || DECOY_HASH);
    // Same message for an unknown email and a wrong password.
    if (!user || !isMatch) throw new HttpError(400, "Invalid email or password");

    const token = jwt.sign({ id: String(user._id), role: user.role }, config.jwtSecret, {
      expiresIn: config.jwtExpiresIn,
      algorithm: "HS256",
    });
    res.json({ message: "Login successful", token, user: safeUser(user) });
  });

  router.get("/me", requireAuth(config), async (req, res) => {
    res.json({ user: safeUser(await User.findById(req.user.id)) });
  });

  return router;
}

module.exports = createAuthRoutes;

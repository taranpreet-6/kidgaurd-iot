/**
 * Auth routes — signup / login
 * All DB operations are guarded by requireDB middleware.
 * Validation runs before the DB check so bad input gets a 422
 * without ever touching the database.
 */
const express  = require("express");
const router   = express.Router();
const jwt      = require("jsonwebtoken");
const { body, validationResult } = require("express-validator");
const { isConnected } = require("../utils/db");
const User = require("../models/User");

// ── Middleware ────────────────────────────────────────────

/** Reject immediately if DB is not connected — prevents request hangs */
function requireDB(req, res, next) {
  if (!isConnected()) {
    return res.status(503).json({
      error: "Service temporarily unavailable — database is reconnecting, please try again in a moment",
    });
  }
  next();
}

/** Return first validation error as a 422 */
function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ error: errors.array()[0].msg });
  }
  next();
}

// ── Validation rules ──────────────────────────────────────
const signupRules = [
  body("name")
    .trim().notEmpty().withMessage("Name is required")
    .isLength({ max: 80 }).withMessage("Name too long"),
  body("email")
    .trim().isEmail().withMessage("Valid email required")
    .normalizeEmail(),
  body("password")
    .isLength({ min: 6 }).withMessage("Password must be at least 6 characters")
    .isLength({ max: 128 }).withMessage("Password too long"),
  body("childName")
    .trim().notEmpty().withMessage("Child name is required")
    .isLength({ max: 80 }).withMessage("Child name too long"),
];

const loginRules = [
  body("email").trim().isEmail().withMessage("Valid email required").normalizeEmail(),
  body("password").notEmpty().withMessage("Password is required"),
];

// ── Token helper ──────────────────────────────────────────
function signToken(userId) {
  return jwt.sign(
    { id: userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

// ── POST /api/auth/signup ─────────────────────────────────
router.post("/signup", signupRules, validate, requireDB, async (req, res, next) => {
  try {
    const { name, email, password, childName } = req.body;

    if (await User.findOne({ email })) {
      return res.status(409).json({ error: "Email already registered" });
    }

    const user  = await User.create({ name, email, password, childName });
    const token = signToken(user._id);

    res.status(201).json({
      token,
      user: { name: user.name, email: user.email, childName: user.childName },
    });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/auth/login ──────────────────────────────────
router.post("/login", loginRules, validate, requireDB, async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select("+password");

    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const token = signToken(user._id);

    res.json({
      token,
      user: { name: user.name, email: user.email, childName: user.childName },
    });
  } catch (err) {
    next(err);
  }
});

// ── PUT /api/auth/profile ─────────────────────────────────
// Update parent name and/or child name
router.put("/profile",
  [
    body("name").optional().trim().notEmpty().withMessage("Name cannot be empty").isLength({ max: 80 }),
    body("childName").optional().trim().notEmpty().withMessage("Child name cannot be empty").isLength({ max: 80 }),
  ],
  validate,
  requireDB,
  async (req, res, next) => {
    try {
      // Get token from Authorization header
      const header = req.headers.authorization;
      if (!header || !header.startsWith("Bearer ")) {
        return res.status(401).json({ error: "No token provided" });
      }
      const token = header.split(" ")[1];
      let decoded;
      try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
      } catch {
        return res.status(401).json({ error: "Invalid or expired token" });
      }

      const updates = {};
      if (req.body.name)      updates.name      = req.body.name.trim();
      if (req.body.childName) updates.childName = req.body.childName.trim();

      if (Object.keys(updates).length === 0) {
        return res.status(422).json({ error: "Nothing to update" });
      }

      const user = await User.findByIdAndUpdate(
        decoded.id,
        { $set: updates },
        { new: true, runValidators: true }
      );

      if (!user) return res.status(404).json({ error: "User not found" });

      res.json({
        message: "Profile updated successfully",
        user: { name: user.name, email: user.email, childName: user.childName },
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;

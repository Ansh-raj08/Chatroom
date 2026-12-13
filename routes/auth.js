import express from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import eventBus from "../events/eventBus.js";
import { verifyToken } from "../middleware/auth.js";

const router = express.Router();

function getCookieOptions(req) {
  const isHttps =
    req.secure || req.headers["x-forwarded-proto"] === "https";
  const requestOrigin = req.headers.origin;
  const host = req.headers["x-forwarded-host"]?.split(",")[0]?.trim() || req.headers.host;

  let isCrossSite = false;
  if (requestOrigin && host) {
    try {
      isCrossSite = new URL(requestOrigin).host !== host;
    } catch {
      isCrossSite = false;
    }
  }

  const requestedSameSite = process.env.COOKIE_SAMESITE?.toLowerCase();
  let sameSite = "lax";
  if (isHttps && (requestedSameSite === "none" || isCrossSite)) {
    sameSite = "none";
  } else if (requestedSameSite === "strict" || requestedSameSite === "lax") {
    sameSite = requestedSameSite;
  }

  return {
    httpOnly: true,
    sameSite,
    secure: isHttps,
    path: "/",
  };
}

// POST /api/auth/signup
router.post("/signup", async (req, res) => {
  try {
    const { username, email, password, role } = req.body ?? {};

    if (
      typeof username !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "username, email, and password are required",
      });
    }

    if (role !== undefined && !["user", "admin"].includes(role)) {
      return res.status(400).json({
        message: "Invalid role. Must be 'user' or 'admin'",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const trimmedUsername = username.trim();

    const existingUser = await User.findOne({
      $or: [{ email: normalizedEmail }, { username: trimmedUsername }],
    });

    if (existingUser) {
      return res.status(409).json({
        message: "Username or email already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      username: trimmedUsername,
      email: normalizedEmail,
      password: hashedPassword,
      role: role || "user",
    });

    eventBus.emit("userRegistered", {
      id: user._id.toString(),
      username: user.username,
      email: user.email,
      role: user.role,
    });

    return res.status(201).json({
      message: "User registered",
      id: user._id.toString(),
      username: user.username,
      email: user.email,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        message: "Username or email already exists",
      });
    }
    console.error("[auth:signup] error:", error.message);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body ?? {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "email and password are required",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = jwt.sign(
      {
        id: user._id.toString(),
        username: user.username,
        role: user.role,
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
    );

    res.cookie("token", token, {
      ...getCookieOptions(req),
      maxAge: 24 * 60 * 60 * 1000,
    });

    eventBus.emit("userLoggedIn", {
      id: user._id.toString(),
      username: user.username,
      role: user.role,
    });

    return res.status(200).json({
      message: "Login successful",
      token,
    });
  } catch (error) {
    console.error("[auth:login] error:", error.message);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// GET /api/auth/me
router.get("/me", verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    return res.status(200).json({
      id: user._id.toString(),
      username: user.username,
      email: user.email,
      role: user.role,
    });
  } catch (error) {
    console.error("[auth:me] error:", error.message);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// POST /api/auth/logout
router.post("/logout", (req, res) => {
  res.clearCookie("token", getCookieOptions(req));
  return res.status(200).json({ message: "Logged out" });
});

export default router;

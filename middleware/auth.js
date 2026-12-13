import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { connectDB } from "../config/db.js";

/**
 * Parses a raw Cookie header string into a key/value map.
 * @param {string | undefined} cookieHeader
 * @returns {Record<string, string>}
 */
export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;

  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

/**
 * Verifies a JWT string using JWT_SECRET.
 * @param {string} token
 */
export function verifyJwtToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET);
}

/**
 * Verifies a JWT supplied via httpOnly cookie (`req.cookies.token`)
 * or `Authorization: Bearer <token>` header.
 */
export function verifyToken(req, res, next) {
  let token = req.cookies?.token;

  if (!token) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    }
  }

  if (!token) {
    return res.status(403).json({ message: "No token provided" });
  }

  try {
    req.user = verifyJwtToken(token);
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }
}

/**
 * Socket.IO middleware enforcing JWT auth from httpOnly cookie or handshake auth token.
 * Also confirms the user still exists in MongoDB.
 */
export async function verifySocketToken(socket, next) {
  const cookies = parseCookies(socket.handshake.headers?.cookie);
  const token = cookies.token || socket.handshake.auth?.token;

  if (!token) {
    return next(new Error("Authentication required"));
  }

  try {
    await connectDB();
    const decoded = verifyJwtToken(token);
    const user = await User.findById(decoded.id)
      .select("_id username role")
      .lean();

    if (!user) {
      return next(new Error("Invalid token"));
    }

    socket.user = {
      id: user._id.toString(),
      username: user.username,
      role: user.role,
    };
    return next();
  } catch {
    return next(new Error("Invalid token"));
  }
}

/**
 * Restricts access to users whose `req.user.role` is included in `roles`.
 */
export function authorizeRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        message: "Access denied: insufficient permissions",
      });
    }
    return next();
  };
}

import express from "express";
import User from "../models/User.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";

const router = express.Router();

// GET /api/admin/users (Admin-only demonstration of RBAC)
router.get("/users", verifyToken, authorizeRoles("admin"), async (req, res) => {
  try {
    const users = await User.find().select("-password").sort({ createdAt: -1 });
    return res.status(200).json(users);
  } catch (error) {
    console.error("[admin:users] error:", error.message);
    return res.status(500).json({ message: "Internal server error" });
  }
});

export default router;

import express from "express";
import Message from "../models/Message.js";
import { verifyToken } from "../middleware/auth.js";

const router = express.Router();

router.use(verifyToken);

// GET /api/chat/messages/:room
router.get("/messages/:room", async (req, res) => {
  try {
    const room = req.params.room?.trim();
    if (!room || room.length > 64) {
      return res.status(400).json({
        message: "Room name is required and must be at most 64 characters",
      });
    }

    const messages = await Message.find({ room })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json(messages.reverse());
  } catch (error) {
    console.error("[chat:messages] error:", error.message);
    return res.status(500).json({ message: "Internal server error" });
  }
});

export default router;

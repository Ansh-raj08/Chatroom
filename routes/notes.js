import express from "express";
import mongoose from "mongoose";
import Note from "../models/Note.js";
import { verifyToken } from "../middleware/auth.js";
import eventBus from "../events/eventBus.js";

const router = express.Router();

// Protect all /api/notes routes
router.use(verifyToken);

// POST /api/notes
router.post("/", async (req, res) => {
  try {
    const { title, content } = req.body ?? {};

    if (!title || !content) {
      return res.status(400).json({
        message: "title and content are required",
      });
    }

    const note = await Note.create({
      title: title.trim(),
      content,
      owner: req.user.id,
    });

    eventBus.emit("noteCreated", {
      id: note._id.toString(),
      title: note.title,
      owner: note.owner.toString(),
    });

    return res.status(201).json({
      _id: note._id,
      title: note.title,
      content: note.content,
      owner: note.owner,
      createdAt: note.createdAt,
      updatedAt: note.updatedAt,
    });
  } catch (error) {
    console.error("[notes:create] error:", error.message);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// GET /api/notes
router.get("/", async (req, res) => {
  try {
    const filter = req.user.role === "admin" ? {} : { owner: req.user.id };
    const notes = await Note.find(filter).sort({ createdAt: -1 });
    return res.status(200).json(notes);
  } catch (error) {
    console.error("[notes:list] error:", error.message);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// PUT /api/notes/:id
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid note ID" });
    }

    const note = await Note.findById(id);
    if (!note) {
      return res.status(404).json({ message: "Note not found" });
    }

    if (note.owner.toString() !== req.user.id && req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { title, content } = req.body ?? {};
    if (title === undefined && content === undefined) {
      return res.status(400).json({
        message: "Provide title or content to update",
      });
    }

    if (title !== undefined) note.title = title.trim();
    if (content !== undefined) note.content = content;

    await note.save();

    return res.status(200).json({
      _id: note._id,
      title: note.title,
      content: note.content,
      owner: note.owner,
      createdAt: note.createdAt,
      updatedAt: note.updatedAt,
    });
  } catch (error) {
    console.error("[notes:update] error:", error.message);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// DELETE /api/notes/:id
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid note ID" });
    }

    const note = await Note.findById(id);
    if (!note) {
      return res.status(404).json({ message: "Note not found" });
    }

    if (note.owner.toString() !== req.user.id && req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    await note.deleteOne();

    return res.status(200).json({
      message: "Note deleted",
      id: note._id,
    });
  } catch (error) {
    console.error("[notes:delete] error:", error.message);
    return res.status(500).json({ message: "Internal server error" });
  }
});

export default router;

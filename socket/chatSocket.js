import eventBus from "../events/eventBus.js";
import Message from "../models/Message.js";
import { verifySocketToken } from "../middleware/auth.js";

const MAX_ROOM_LENGTH = 64;
const MAX_MESSAGE_LENGTH = 2000;

function normalizeRoom(data) {
  const raw = typeof data === "string" ? data : data?.room;
  if (typeof raw !== "string") return "";
  const clean = raw.trim();
  if (!clean || clean.length > MAX_ROOM_LENGTH) return "";
  return clean;
}

/**
 * Collects unique authenticated users currently in a namespace room.
 * @param {import("socket.io").Namespace} chatIo
 * @param {string} room
 */
function emitRoomUsers(chatIo, room) {
  const socketIds = chatIo.adapter.rooms.get(room);
  const uniqueUsers = new Map();

  if (socketIds) {
    for (const sid of socketIds) {
      const s = chatIo.sockets.get(sid);
      if (s?.user) {
        uniqueUsers.set(s.user.id, {
          id: s.user.id,
          username: s.user.username,
          role: s.user.role,
        });
      }
    }
  }

  chatIo.to(room).emit("roomUsers", {
    room,
    users: Array.from(uniqueUsers.values()),
  });
}

/**
 * Registers Socket.IO handlers:
 * - Default `/` namespace for the basic lab test client (`test-chat.html`).
 * - Authenticated `/chat` namespace for the production chat client (`chat.html`).
 * @param {import("socket.io").Server} io
 */
export function registerChatSocket(io) {
  // 1. Basic lab namespace (`/`)
  io.on("connection", (socket) => {
    console.log(`User connected: ${socket.id}`);

    socket.on("joinRoom", (data) => {
      const cleanRoom = normalizeRoom(data);
      if (!cleanRoom) return;
      socket.join(cleanRoom);
      console.log(`${socket.id} joined room ${cleanRoom}`);
    });

    socket.on("sendMessage", ({ room, sender, message } = {}) => {
      const cleanRoom = normalizeRoom(room);
      const cleanSender = typeof sender === "string" ? sender.trim() : "";
      const cleanMessage = typeof message === "string" ? message.trim() : "";
      if (!cleanRoom || !cleanSender || !cleanMessage) return;

      const payload = {
        room: cleanRoom,
        sender: cleanSender,
        message: cleanMessage.slice(0, MAX_MESSAGE_LENGTH),
        timestamp: new Date().toISOString(),
      };

      io.to(cleanRoom).emit("receiveMessage", payload);
      eventBus.emit("chatMessage", {
        room: cleanRoom,
        sender: cleanSender,
        message: payload.message,
      });
      console.log(`[${cleanRoom}] ${cleanSender}: ${payload.message}`);
    });

    socket.on("disconnect", (reason) => {
      console.log(`User disconnected: ${socket.id} (${reason})`);
    });
  });

  // 2. Production authenticated namespace (`/chat`)
  const chatIo = io.of("/chat");
  chatIo.use(verifySocketToken);

  chatIo.on("connection", (socket) => {
    console.log(
      `[chat] authenticated user connected: ${socket.user.username} (${socket.id})`
    );

    socket.on("joinRoom", (data) => {
      const cleanRoom = normalizeRoom(data);
      if (!cleanRoom) return;

      const previousRoom = socket.data.currentRoom;
      if (previousRoom && previousRoom !== cleanRoom) {
        socket.leave(previousRoom);
        emitRoomUsers(chatIo, previousRoom);
      }

      socket.join(cleanRoom);
      socket.data.currentRoom = cleanRoom;
      console.log(`${socket.id} (${socket.user.username}) joined room ${cleanRoom}`);

      emitRoomUsers(chatIo, cleanRoom);
      if (previousRoom !== cleanRoom) {
        socket.to(cleanRoom).emit("roomNotice", {
          room: cleanRoom,
          text: `${socket.user.username} joined #${cleanRoom}`,
          timestamp: new Date().toISOString(),
        });
      }
    });

    socket.on("sendMessage", async ({ room, message } = {}, ack) => {
      try {
        const cleanRoom = normalizeRoom(room);
        const cleanMessage = typeof message === "string" ? message.trim() : "";

        if (!cleanRoom || !cleanMessage) {
          if (typeof ack === "function") {
            ack({ ok: false, error: "Room and message are required" });
          }
          return;
        }

        if (cleanMessage.length > MAX_MESSAGE_LENGTH) {
          if (typeof ack === "function") {
            ack({
              ok: false,
              error: `Message must be at most ${MAX_MESSAGE_LENGTH} characters`,
            });
          }
          return;
        }

        const saved = await Message.create({
          room: cleanRoom,
          sender: socket.user.id,
          senderName: socket.user.username,
          senderRole: socket.user.role,
          message: cleanMessage,
        });

        const payload = {
          _id: saved._id.toString(),
          room: saved.room,
          sender: saved.sender.toString(),
          senderName: saved.senderName,
          senderRole: saved.senderRole,
          message: saved.message,
          createdAt: saved.createdAt,
        };

        chatIo.to(cleanRoom).emit("receiveMessage", payload);
        eventBus.emit("chatMessage", {
          room: cleanRoom,
          sender: socket.user.username,
          message: cleanMessage,
        });
        console.log(`[${cleanRoom}] ${socket.user.username}: ${cleanMessage}`);

        if (typeof ack === "function") ack({ ok: true, message: payload });
      } catch (error) {
        console.error("[chat:sendMessage] error:", error.message);
        if (typeof ack === "function") {
          ack({ ok: false, error: "Failed to send message" });
        }
      }
    });

    socket.on("typing", ({ room, isTyping } = {}) => {
      const cleanRoom = normalizeRoom(room);
      if (!cleanRoom) return;
      socket.to(cleanRoom).emit("userTyping", {
        room: cleanRoom,
        username: socket.user.username,
        isTyping: Boolean(isTyping),
      });
    });

    socket.on("disconnect", (reason) => {
      const lastRoom = socket.data.currentRoom;
      if (lastRoom) {
        emitRoomUsers(chatIo, lastRoom);
      }
      console.log(
        `[chat] user disconnected: ${socket.user.username} (${socket.id}) (${reason})`
      );
    });
  });
}

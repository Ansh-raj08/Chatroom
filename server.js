import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import express from "express";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import { Server } from "socket.io";

import { connectDB } from "./config/db.js";
import authRoutes from "./routes/auth.js";
import notesRoutes from "./routes/notes.js";
import adminRoutes from "./routes/admin.js";
import chatRoutes from "./routes/chat.js";
import { registerChatSocket } from "./socket/chatSocket.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 5050;

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is not defined in environment variables");
}

const vercelOrigins = [
  process.env.VERCEL_URL,
  process.env.VERCEL_BRANCH_URL,
  process.env.VERCEL_PROJECT_PRODUCTION_URL,
]
  .filter(Boolean)
  .map((host) => (host.startsWith("http") ? host : `https://${host}`));

    const configuredOrigins = [
      ...(process.env.CLIENT_ORIGIN || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      ...vercelOrigins,
    ];

    function matchesOriginPattern(origin, pattern) {
      if (pattern === "*" || pattern === origin) return true;
      if (!pattern.includes("*")) return false;
      try {
        const originUrl = new URL(origin);
        const [scheme, hostPattern] = pattern.split("://");
        if (!scheme || !hostPattern || `${originUrl.protocol}` !== `${scheme}:`) {
          return false;
        }
        if (hostPattern.startsWith("*.")) {
          const suffix = hostPattern.slice(1); // ".vercel.app"
          return (
            originUrl.hostname.endsWith(suffix) &&
            originUrl.hostname.length > suffix.length
          );
        }
      } catch {
        return false;
      }
      return false;
    }

    function isAllowedOrigin(origin, req) {
      if (!origin || origin === "null") return true;
      if (configuredOrigins.some((pattern) => matchesOriginPattern(origin, pattern))) {
        return true;
      }
      try {
        const parsed = new URL(origin);
        const hostHeader = req?.headers?.host;
        const forwardedHost = req?.headers?.["x-forwarded-host"]
          ?.split(",")[0]
          ?.trim();
        if (
          (hostHeader && parsed.host === hostHeader) ||
          (forwardedHost && parsed.host === forwardedHost)
        ) {
          return true;
        }
          if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
            return true;
          }
        } catch {
          return false;
        }
        return false;
      }

      const app = express();
      app.set("trust proxy", 1);
      app.disable("x-powered-by");

      const httpServer = http.createServer(app);
      const io = new Server(httpServer, {
        cors: (req, callback) => {
          const origin = req.headers.origin;
          const allowed = isAllowedOrigin(origin, req);
          callback(null, {
            origin: allowed ? origin || true : false,
            credentials: true,
            methods: ["GET", "POST"],
          });
        },
      });

        // Security headers & credential-aware CORS
        app.use((req, res, next) => {
          res.setHeader("X-Content-Type-Options", "nosniff");
          res.setHeader("X-Frame-Options", "DENY");
          res.setHeader("Referrer-Policy", "no-referrer");

          const origin = req.headers.origin;
          if (origin && isAllowedOrigin(origin, req)) {
            res.setHeader("Access-Control-Allow-Origin", origin);
            res.setHeader("Access-Control-Allow-Credentials", "true");
            res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
            res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
            res.setHeader("Vary", "Origin");
          }

        if (req.method === "OPTIONS") {
          return res.sendStatus(204);
        }
        return next();
      });

      // Core middleware
      app.use(express.json({ limit: "1mb" }));
      app.use(cookieParser());

      // Ensure MongoDB connection on serverless cold starts
      async function ensureDatabaseConnection(req, res, next) {
        if (mongoose.connection.readyState === 1) {
          return next();
        }
        try {
          await connectDB();
          return next();
        } catch (error) {
          console.error("[db] connection failed:", error.message);
          return res.status(503).json({ message: "Database unavailable" });
        }
      }

        // Health checks & HTML clients
        app.get("/", (req, res) => {
          res.status(200).json({
            message: "Secure Connect and Communication Platform API is running",
          });
        });

          app.get("/health", ensureDatabaseConnection, (req, res) => {
            const dbConnected = mongoose.connection.readyState === 1;
            res.status(dbConnected ? 200 : 503).json({
              status: dbConnected ? "ok" : "degraded",
              db: dbConnected ? "connected" : "disconnected",
              uptime: Math.floor(process.uptime()),
            });
          });

          function resolveTestChatPath() {
            const localPath = path.join(__dirname, "test-chat.html");
            if (fs.existsSync(localPath)) return localPath;
            return path.join(process.cwd(), "test-chat.html");
          }

          app.get(["/test-chat", "/test-chat.html"], (req, res) => {
            res.setHeader("Cache-Control", "no-store");
            const target = resolveTestChatPath();
            if (!fs.existsSync(target)) {
              return res.status(404).json({ message: "test-chat.html not found" });
            }
            return res.sendFile(target);
          });

          const clientDistDir = path.join(__dirname, "client", "dist");
          const clientIndexPath = path.join(clientDistDir, "index.html");

          app.use(express.static(clientDistDir, { index: false }));

          app.get(["/chat", "/chat.html"], (req, res) => {
            res.setHeader("Cache-Control", "no-store");
            if (!fs.existsSync(clientIndexPath)) {
              return res.status(503).json({
                message: "React client build not found. Run: npm run client:build",
              });
            }
            return res.sendFile(clientIndexPath);
          });

          // API routes
          app.use("/api", ensureDatabaseConnection);
          app.use("/api/auth", authRoutes);
          app.use("/api/notes", notesRoutes);
          app.use("/api/admin", adminRoutes);
          app.use("/api/chat", chatRoutes);

          // API 404 handler
          app.use("/api", (req, res) => {
            res.status(404).json({ message: "API endpoint not found" });
          });

          // Global JSON error handler
          app.use((err, req, res, next) => {
            if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
              return res.status(400).json({ message: "Invalid JSON payload" });
            }
            console.error("[server] unhandled error:", err.message);
            return res.status(500).json({ message: "Internal server error" });
          });

          // Socket.IO handlers (attached to httpServer for persistent servers & Vercel Fluid Compute)
          registerChatSocket(io);

              // Connect to MongoDB and start HTTP + Socket.IO server when not running on Vercel Serverless
              async function startServer() {
                try {
                  await connectDB();
                  httpServer.listen(PORT, () => {
                    console.log(`[server] listening on http://localhost:${PORT}`);
                  });
                } catch (error) {
                  console.error("[server] startup failed:", error.message);
                  process.exit(1);
                }
              }

              async function shutdown(signal) {
                console.log(`[server] ${signal} received, shutting down gracefully...`);
                io.close();
                httpServer.close(async () => {
                  await mongoose.connection.close();
                  process.exit(0);
                });
              }

              if (!process.env.VERCEL) {
                process.on("SIGINT", () => shutdown("SIGINT"));
                process.on("SIGTERM", () => shutdown("SIGTERM"));
                startServer();
              }

              export { app, httpServer };
              export default httpServer;

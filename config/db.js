import mongoose from "mongoose";

let listenersRegistered = false;
let connectionPromise = null;

/**
 * Connects the application to MongoDB using MONGO_URI from environment variables.
 * Reuses an existing or in-flight connection for serverless environments like Vercel.
 */
export async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error("MONGO_URI is not defined in environment variables");
  }

  if (!listenersRegistered) {
    listenersRegistered = true;
    mongoose.connection.on("error", (err) => {
      console.error("[db] connection error:", err.message);
    });
    mongoose.connection.on("disconnected", () => {
      connectionPromise = null;
      console.warn("[db] disconnected from MongoDB");
    });
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(mongoUri, {
        serverSelectionTimeoutMS: 10000,
        maxPoolSize: 10,
      })
      .then((m) => {
        console.log("[db] connected to MongoDB");
        return m.connection;
      })
      .catch((err) => {
        connectionPromise = null;
        throw err;
      });
  }

  return connectionPromise;
}

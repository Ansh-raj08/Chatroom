import mongoose from "mongoose";

let listenersRegistered = false;

/**
 * Connects the application to MongoDB using MONGO_URI from environment variables.
 */
export async function connectDB() {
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
      console.warn("[db] disconnected from MongoDB");
    });
  }

  await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 10000,
    maxPoolSize: 10,
  });
  console.log("[db] connected to MongoDB");
}

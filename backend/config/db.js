import mongoose from "mongoose";

const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/bizlens";

export async function connectDB(customUri = uri) {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  await mongoose.connect(customUri, {
    serverSelectionTimeoutMS: 5000,
  });
  return mongoose.connection;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export function isConnected() {
  return mongoose.connection.readyState === 1;
}

export { mongoose };

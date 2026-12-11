import { connectDB, disconnectDB, mongoose } from "./db.js";
import "../models/schemas.js";

try {
  await connectDB();
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.syncIndexes()),
  );
  console.log("MongoDB ready and indexes synced.");
} finally {
  await disconnectDB();
}

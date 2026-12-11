import { createApp } from "./app.js";
import { connectDB, disconnectDB } from "./config/db.js";

const port = Number(process.env.PORT || 4000);
await connectDB();

const server = createApp().listen(port, process.env.HOST || "0.0.0.0", () =>
  console.log(`BizLens API listening on ${port}`),
);

function shutdown() {
  server.close(async () => {
    await disconnectDB();
  });
}

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);

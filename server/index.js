import "dotenv/config";
import { createApp } from "./app.js";
import { closeDb, getDb } from "./db/database.js";

const PORT = Number(process.env.PORT || process.env.API_PORT || 4000);
const HOST = process.env.HOST || "0.0.0.0";

// Initialize database & seed master tables before accepting traffic
getDb();

const app = createApp();
const server = app.listen(PORT, HOST, () => {
  console.log(`[V TAXI Server] Listening on http://localhost:${PORT}`);
});

function shutdown(signal) {
  console.log(`[V TAXI Server] Received ${signal}, shutting down gracefully...`);
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

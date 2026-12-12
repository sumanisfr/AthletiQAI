import http from "node:http";
import { Server as SocketIOServer } from "socket.io";
import { createApp } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { verifyAccessToken } from "./middleware/auth.js";
import { ConversationModel } from "./models/DiscoveryAndNetworking.js";
import { setSocketIO } from "./services/auditService.js";
import { closeJobQueue, initJobQueue } from "./services/jobQueueService.js";
import { runMigrations } from "./scripts/migrate.js";
import { seedDatabase } from "./scripts/seed.js";

async function startServer() {
  await connectDatabase();
  await runMigrations();
  initJobQueue();

  // In zero-dependency in-memory dev mode, automatically seed synthetic demo data once
  if (env.useInMemoryDb && env.allowDemoSeed) {
    await seedDatabase({ silent: false });
  }

  const app = createApp();
  const server = http.createServer(app);

  const io = new SocketIOServer(server, {
    cors: {
      origin: env.corsOrigin,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        socket.handshake.headers.authorization?.replace("Bearer ", "");
      if (!token) {
        return next(new Error("Authentication required"));
      }
      const payload = verifyAccessToken(token);
      socket.data.userId = payload.sub;
      socket.data.role = payload.role;
      next();
    } catch {
      next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    const userId = String(socket.data.userId);
    void socket.join(`user:${userId}`);

    socket.on("join_conversation", async (conversationId: string) => {
      try {
        const conv = await ConversationModel.findById(conversationId).lean();
        if (conv && conv.participants.some((p) => p.toString() === userId)) {
          await socket.join(`conversation:${conversationId}`);
        } else {
          socket.emit("error", { message: "Unauthorized conversation room" });
        }
      } catch {
        socket.emit("error", { message: "Invalid conversation ID" });
      }
    });
  });

  setSocketIO(io);

  server.listen(env.apiPort, () => {
    logger.info({ port: env.apiPort }, "AthletiQ AI backend API listening");
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down gracefully");
    io.close();
    server.close();
    await closeJobQueue();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

startServer().catch((err) => {
  logger.error({ err }, "Failed to start backend server");
  process.exit(1);
});

const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

let io = null;

const getAllowedOrigins = () => {
  const raw = process.env.CLIENT_URL || "http://localhost:5173";
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
};

const initSocket = (httpServer) => {
  const allowedOrigins = getAllowedOrigins();

  io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  // Authenticate socket connections using JWT without logging tokens
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;

      if (!token || typeof token !== "string") {
        return next(new Error("Authentication required"));
      }

      if (!process.env.JWT_SECRET) {
        return next(new Error("Authentication configuration error"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      if (!decoded || !decoded.id) {
        return next(new Error("Invalid authentication token"));
      }

      socket.userId = String(decoded.id);
      next();
    } catch (error) {
      next(new Error("Invalid authentication token"));
    }
  });

  io.on("connection", (socket) => {
    const userRoom = `user:${socket.userId}`;
    socket.join(userRoom);

    if (process.env.NODE_ENV !== "test") {
      console.log(`Socket connected for user ${socket.userId}`);
    }

    socket.on("error", (err) => {
      console.error(`Socket error for user ${socket.userId}:`, err.message);
    });

    socket.on("disconnect", (reason) => {
      if (process.env.NODE_ENV !== "test") {
        console.log(`Socket disconnected for user ${socket.userId} (${reason})`);
      }
    });
  });

  return io;
};

const getIO = () => {
  if (!io) {
    throw new Error("Socket.IO has not been initialized");
  }

  return io;
};

/**
 * Emit an event to a specific user's private room.
 * Safely no-ops when Socket.IO is not initialized (e.g., in HTTP-only tests).
 */
const emitToUser = (userId, event, payload) => {
  if (!io || !userId) {
    return false;
  }

  io.to(`user:${userId.toString()}`).emit(event, payload);
  return true;
};

module.exports = { initSocket, getIO, emitToUser, getAllowedOrigins };
require("dotenv").config();

const http = require("http");
const app = require("./app");
const connectDB = require("./config/db");

const { initSocket } = require("./config/socket");
const { startMonitoringJob } = require("./jobs/monitoringJob");

const PORT = process.env.PORT || 5000;

const httpServer = http.createServer(app);

const startServer = async () => {
  try {
    await connectDB();

    // Initialize Socket.IO
    initSocket(httpServer);

    httpServer.listen(PORT, () => {
      console.log(`API Sentinel running on port ${PORT}`);
      console.log(`Health check: http://localhost:${PORT}/api/health`);

      startMonitoringJob();
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();
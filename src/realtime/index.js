const { Server } = require("socket.io");
const quizService = require("../services/quiz.service");
const { verifyToken } = require("../services/auth.service");

let io;

function broadcastDeploymentConnectionCount(deploymentId) {
  const room = `deployment:${deploymentId}`;
  const count = io.sockets.adapter.rooms.get(room)?.size || 0;
  io.to("admins").emit("deployment-connection-count", { deploymentId, count });
}
function initialise(server) {
  io = new Server(server);
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next();
    }
    try {
      const user = verifyToken(token);
      if (!["admin", "superuser"].includes(user.role)) {
        return next(new Error("Unauthorised"));
      }
      socket.data.user = user;
      next();
    } catch (err) {
      next(new Error("Unauthorised"));
    }
  });
  io.on("connection", (socket) => {
    console.log(`Real-time client connected: ${socket.id}`);
    if (socket.data.user) {
      socket.join("admins");
      if (socket.data.user.role === "admin") {
        socket.join(`admin:${socket.data.user.sub}`);
      } else if (socket.data.user.role === "superuser") {
        socket.join("superusers");
      }
      for (const [room, clients] of io.sockets.adapter.rooms) {
        if (room.startsWith("deployment:")) {
          socket.emit("deployment-connection-count", {
            deploymentId: room.slice("deployment:".length),
            count: clients.size,
          });
        }
      }
    }
    socket.on("get-deployment-connection-counts", () => {
      if (!socket.data.user) return;
      for (const [room, clients] of io.sockets.adapter.rooms) {
        if (room.startsWith("deployment:")) {
          socket.emit("deployment-connection-count", {
            deploymentId: room.slice("deployment:".length),
            count: clients.size,
          });
        }
      }
    });
    socket.on(
      "join-deployment",
      async ({ deploymentId, submissionId } = {}) => {
        if (typeof deploymentId !== "string" || !deploymentId) {
          return;
        }
        try {
          const deployment = await quizService.getActiveDeployment(
            deploymentId,
            false,
            submissionId || null,
          );
          if (!deployment) {
            return;
          }
          socket.join(`deployment:${deploymentId}`);
          broadcastDeploymentConnectionCount(deploymentId);
          console.log(`Client ${socket.id} joined deployment ${deploymentId}`);
        } catch (err) {
          console.error("Deployment room access check failed:", err.message);
        }
      },
    );
    socket.on("disconnecting", () => {
      for (const room of socket.rooms) {
        if (room.startsWith("deployment:")) {
          const deploymentId = room.slice("deployment:".length);
          const count = Math.max(
            0,
            (io.sockets.adapter.rooms.get(room)?.size || 1) - 1,
          );
          io.to("admins").emit("deployment-connection-count", {
            deploymentId,
            count,
          });
        }
      }
    });
    socket.on("disconnect", () => {
      console.log(`Real-time client disconnected: ${socket.id}`);
    });
  });
  console.log("Socket.IO initialised");
  return io;
}

function getIO() {
  if (!io) {
    throw new Error("Socket.IO has not been initialised");
  }
  return io;
}

module.exports = {
  initialise,
  getIO,
};

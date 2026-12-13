const { Server } = require("socket.io");
const { verifyToken } = require("./auth");

let io = null;

function attach(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: [
        "https://renzo7998.github.io",
        "https://manufaa.pages.dev",
        ...(process.env.APP_ORIGINS || "").split(",").map(origin => origin.trim()).filter(Boolean)
      ],
      methods: ["GET", "POST"]
    }
  });

  // Only logged-in users may connect
  io.use((socket, next) => {
    try {
      socket.user = verifyToken(socket.handshake.auth.token);
      next();
    } catch (err) {
      next(new Error("Not logged in"));
    }
  });

  io.on("connection", (socket) => {
    socket.join("user:" + socket.user.id);
  });
}

function notifyUser(userId, event, payload) {
  if (io) io.to("user:" + userId).emit(event, payload);
}

module.exports = { attach, notifyUser };

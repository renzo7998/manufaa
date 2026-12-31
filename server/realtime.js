const { Server } = require("socket.io");
const { verifyToken } = require("./auth");
const db = require("./db");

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
  io.use(async (socket, next) => {
    try {
      const user = verifyToken(socket.handshake.auth.token);
      const account = await db.prepare("SELECT account_type,is_suspended,deleted_at,auth_version FROM users WHERE id=?").get(user.id);
      if (!account || account.is_suspended || account.deleted_at || !["brand","manufacturer"].includes(account.account_type) || Number(account.auth_version || 0) !== Number(user.authVersion || 0) || account.account_type !== user.accountType) return next(new Error("Not logged in"));
      socket.user = user;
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

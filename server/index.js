
import { createServer } from "node:http";
import { Server } from "socket.io";

const PORT = Number(process.env.PORT || 3001);

const httpServer = createServer((req, res) => {
  res.writeHead(200, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*"
  });

  res.end(JSON.stringify({
    app: "ETS2 Wi-Fi Controller",
    status: "online"
  }));
});

const io = new Server(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  },
  transports: ["websocket", "polling"]
});

const neutral = {
  steering: 0,
  throttle: 0,
  brake: 0,
  handbrake: false,
  gearUp: false,
  gearDown: false,
  left: false,
  right: false,
  hazards: false,
  lights: false,
  horn: false,
  camera: false
};

let bridgeSocket = null;

function clamp(value, min, max) {
  const n = Number(value);
  return Number.isFinite(n)
    ? Math.max(min, Math.min(max, n))
    : 0;
}

function sendToBridge(state) {
  if (bridgeSocket?.connected) {
    bridgeSocket.emit("controller:input", {
      ...neutral,
      ...state,
      ts: Date.now()
    });
  }
}

function updatePhoneStatus() {
  io.to("phones").emit("controller:status", {
    connected: !!bridgeSocket?.connected
  });
}

io.on("connection", (socket) => {
  const role = socket.handshake.auth?.role;

  // Windows Python bridge
  if (role === "bridge") {
    bridgeSocket = socket;

    console.log("Windows Python bridge connected:", socket.id);

    updatePhoneStatus();

    socket.on("disconnect", () => {
      console.log("Python bridge disconnected:", socket.id);

      if (bridgeSocket?.id === socket.id) {
        bridgeSocket = null;
      }

      updatePhoneStatus();
    });

    return;
  }

  // Mobile controller
  socket.join("phones");

  console.log("Phone connected:", socket.id);

  socket.emit("controller:status", {
    connected: !!bridgeSocket?.connected
  });

  socket.on("controller:input", (input) => {
    if (!input || typeof input !== "object") return;

    const clean = {
      steering: clamp(input.steering, -1, 1),
      throttle: clamp(input.throttle, 0, 1),
      brake: clamp(input.brake, 0, 1),
      handbrake: !!input.handbrake,
      gearUp: !!input.gearUp,
      gearDown: !!input.gearDown,
      left: !!input.left,
      right: !!input.right,
      hazards: !!input.hazards,
      lights: !!input.lights,
      horn: !!input.horn,
      camera: !!input.camera
    };

    sendToBridge(clean);
  });

  socket.on("disconnect", () => {
    console.log("Phone disconnected:", socket.id);

    sendToBridge(neutral);
  });
});

setInterval(() => {
  if (io.sockets.adapter.rooms.get("phones")?.size === 0) {
    sendToBridge(neutral);
  }
}, 250);

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`ETS2 Controller server listening on port ${PORT}`);
});

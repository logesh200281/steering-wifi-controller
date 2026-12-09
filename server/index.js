
import { createServer } from "node:http";
import { Server } from "socket.io";

const PORT = Number(process.env.PORT || 3001);

const httpServer = createServer((req, res) => {
  res.writeHead(200, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*"
  });

  res.end(JSON.stringify({
    app: "TruckPilot Universal Controller",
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
  controllerMode: "wheel",

  steering: 0,
  throttle: 0,
  brake: 0,

  leftStickX: 0,
  leftStickY: 0,
  rightStickX: 0,
  rightStickY: 0,

  lt: 0,
  rt: 0,

  handbrake: false,
  gearUp: false,
  gearDown: false,

  left: false,
  right: false,
  hazards: false,
  lights: false,
  horn: false,
  camera: false,

  a: false,
  b: false,
  x: false,
  y: false,

  lb: false,
  rb: false,

  l3: false,
  r3: false,

  start: false,
  back: false,

  dpadUp: false,
  dpadDown: false,
  dpadLeft: false,
  dpadRight: false
};

let bridgeSocket = null;

function clamp(value, min, max) {
  const n = Number(value);

  return Number.isFinite(n)
    ? Math.max(min, Math.min(max, n))
    : 0;
}

function cleanInput(input) {
  return {
    controllerMode:
      input.controllerMode === "gamepad"
        ? "gamepad"
        : "wheel",

    steering: clamp(input.steering, -1, 1),
    throttle: clamp(input.throttle, 0, 1),
    brake: clamp(input.brake, 0, 1),

    leftStickX: clamp(input.leftStickX, -1, 1),
    leftStickY: clamp(input.leftStickY, -1, 1),
    rightStickX: clamp(input.rightStickX, -1, 1),
    rightStickY: clamp(input.rightStickY, -1, 1),

    lt: clamp(input.lt ?? input.brake, 0, 1),
    rt: clamp(input.rt ?? input.throttle, 0, 1),

    handbrake: !!input.handbrake,
    gearUp: !!input.gearUp,
    gearDown: !!input.gearDown,

    left: !!input.left,
    right: !!input.right,
    hazards: !!input.hazards,
    lights: !!input.lights,
    horn: !!input.horn,
    camera: !!input.camera,

    a: !!input.a,
    b: !!input.b,
    x: !!input.x,
    y: !!input.y,

    lb: !!input.lb,
    rb: !!input.rb,

    l3: !!input.l3,
    r3: !!input.r3,

    start: !!input.start,
    back: !!input.back,

    dpadUp: !!input.dpadUp,
    dpadDown: !!input.dpadDown,
    dpadLeft: !!input.dpadLeft,
    dpadRight: !!input.dpadRight
  };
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

  socket.join("phones");

  console.log("Phone connected:", socket.id);

  socket.emit("controller:status", {
    connected: !!bridgeSocket?.connected
  });

  socket.on("controller:input", (input) => {
    if (!input || typeof input !== "object") return;

    sendToBridge(cleanInput(input));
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
  console.log(`TruckPilot server listening on port ${PORT}`);
});

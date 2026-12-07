import { createServer } from "node:http";
import { Server } from "socket.io";
import dgram from "node:dgram";

const PORT = Number(process.env.PORT || 3001);
const UDP_PORT = Number(process.env.UDP_PORT || 41235);
const httpServer = createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ app: "ETS2 Wi-Fi Controller", status: "online" }));
});
const io = new Server(httpServer, {
  cors: { origin: "*", methods: ["GET", "POST"] },
  transports: ["websocket", "polling"]
});
const udp = dgram.createSocket("udp4");

const neutral = {
  steering: 0, throttle: 0, brake: 0, handbrake: false,
  gearUp: false, gearDown: false, left: false, right: false,
  hazards: false, lights: false, horn: false, camera: false
};

function sendToBridge(state) {
  const payload = Buffer.from(JSON.stringify({ ...neutral, ...state, ts: Date.now() }));
  udp.send(payload, UDP_PORT, "127.0.0.1", (err) => {
    if (err) console.error("UDP bridge error:", err.message);
  });
}

io.on("connection", (socket) => {
  console.log(`Phone connected: ${socket.id}`);
  socket.emit("controller:status", { connected: true });
  socket.on("controller:input", (input) => {
    if (!input || typeof input !== "object") return;
    const clean = {
      steering: clamp(input.steering, -1, 1),
      throttle: clamp(input.throttle, 0, 1),
      brake: clamp(input.brake, 0, 1),
      handbrake: !!input.handbrake,
      gearUp: !!input.gearUp, gearDown: !!input.gearDown,
      left: !!input.left, right: !!input.right,
      hazards: !!input.hazards, lights: !!input.lights,
      horn: !!input.horn, camera: !!input.camera
    };
    sendToBridge(clean);
  });
  socket.on("disconnect", () => {
    console.log(`Phone disconnected: ${socket.id}`);
    sendToBridge(neutral);
  });
});

function clamp(value, min, max) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : 0;
}

setInterval(() => {
  if (io.engine.clientsCount === 0) sendToBridge(neutral);
}, 250);

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`Controller server listening on http://0.0.0.0:${PORT}`);
  console.log("Open the Vite page on your phone using the PC's LAN IP.");
});
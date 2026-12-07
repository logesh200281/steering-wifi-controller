
import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import steeringImage from "../public/Steering.png";
import {
  Wifi,
  WifiOff,
  Settings2,
  Hand,
  Smartphone,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Lightbulb,
  Camera,
  Volume2,
  Zap,
  Compass
} from "lucide-react";

const SERVER_URL =
  import.meta.env.VITE_SERVER_URL ||
  "https://steering-wifi-controller-server.onrender.com";

const initial = {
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

// ==========================================
// HOLD BUTTON
// ==========================================

function HoldButton({ children, className = "", onHold, title }) {
  const active = useRef(false);

  const down = (e) => {
    e.preventDefault();

    if (active.current) return;

    active.current = true;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}

    onHold(true);
  };

  const up = (e) => {
    if (!active.current) return;

    e?.preventDefault?.();

    active.current = false;
    onHold(false);
  };

  return (
    <button
      type="button"
      title={title}
      className={`control-btn ${className}`}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

// ==========================================
// TOGGLE BUTTON
// ==========================================

function ToggleButton({
  children,
  active,
  onClick,
  title,
  className = ""
}) {
  return (
    <button
      type="button"
      title={title}
      className={`control-btn toggle ${active ? "active" : ""} ${className}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

// ==========================================
// REALISTIC STEERING WHEEL
// ==========================================


function SteeringWheel({ value, onChange, onRelease }) {
  const ref = useRef(null);
  const dragging = useRef(false);
  const startAngle = useRef(0);
  const startValue = useRef(0);

  const pointerAngle = (e) => {
    const rect = ref.current.getBoundingClientRect();

    return (
      Math.atan2(
        e.clientY - (rect.top + rect.height / 2),
        e.clientX - (rect.left + rect.width / 2)
      ) * 180 / Math.PI
    );
  };

  const down = (e) => {
    e.preventDefault();
    dragging.current = true;
    ref.current.setPointerCapture(e.pointerId);
    startAngle.current = pointerAngle(e);
    startValue.current = value;
  };

  const move = (e) => {
    if (!dragging.current) return;

    let delta = pointerAngle(e) - startAngle.current;

    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;

    const next = Math.max(
      -1,
      Math.min(1, startValue.current + delta / 90)
    );

    onChange(next);
  };

  const up = () => {
    if (!dragging.current) return;

    dragging.current = false;
    onRelease();
  };

  return (
    <div className="wheel-area">
      <div
        ref={ref}
        className="steering-wheel"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={up}
        style={{
          transform: `rotate(${value * 450}deg)`
        }}
      >
        <img
          className="wheel-image"
          src={steeringImage}
          alt="Steering Wheel"
          draggable="false"
        />
      </div>

      <div className="wheel-caption">
        <span>◀</span>
        <strong>STEERING</strong>
        <span>▶</span>
      </div>

      <div className="wheel-subcaption">
        TOUCH AND ROTATE
      </div>
    </div>
  );
}


// ==========================================
// MAIN APP
// ==========================================

export default function App() {
  const [connected, setConnected] = useState(false);

  const [mode, setMode] = useState("touch");

  const [state, setState] = useState(initial);

  const [gyroReady, setGyroReady] = useState(false);

  const [gyroAllowed, setGyroAllowed] = useState(false);

  const [showHelp, setShowHelp] = useState(false);

  const socketRef = useRef(null);

  const stateRef = useRef(state);

  const calibrationRef = useRef(0);

  const lastGammaRef = useRef(null);

  // ========================================
  // STATE SYNC
  // ========================================

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // ========================================
  // SOCKET CONNECTION
  // ========================================

  
useEffect(() => {
  const socket = io(SERVER_URL, {
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 2000,
    timeout: 60000
  });

  socketRef.current = socket;

  // Backend connection established
  socket.on("connect", () => {
    console.log("Connected to Render backend:", socket.id);
    setConnected(false);
  });

  // Actual Python bridge connection status
  socket.on("controller:status", (data) => {
    console.log("Python bridge status:", data.connected);
    setConnected(!!data.connected);
  });

  socket.on("disconnect", () => {
    console.log("Disconnected from Render backend");
    setConnected(false);
  });

  socket.on("connect_error", (error) => {
    console.error("Socket connection error:", error.message);
    setConnected(false);
  });

  // Send controller inputs every 35ms
  const timer = window.setInterval(() => {
    if (socket.connected) {
      socket.emit("controller:input", stateRef.current);
    }
  }, 35);

  const releaseAll = () => {
    stateRef.current = initial;
    setState(initial);

    if (socket.connected) {
      socket.emit("controller:input", initial);
    }
  };

  const visibilityHandler = () => {
    if (document.hidden) {
      releaseAll();
    }
  };

  window.addEventListener("blur", releaseAll);
  document.addEventListener("visibilitychange", visibilityHandler);

  return () => {
    window.clearInterval(timer);

    window.removeEventListener("blur", releaseAll);
    document.removeEventListener("visibilitychange", visibilityHandler);

    socket.disconnect();
    socketRef.current = null;
  };
}, []);


  // ========================================
  // UPDATE CONTROLLER STATE
  // ========================================

  const update = useCallback((key, value) => {
    setState((prev) => ({
      ...prev,
      [key]: value
    }));
  }, []);

  const hold = (key) => (value) => {
    update(key, value);
  };

  // ========================================
  // GEAR BUTTON PULSE
  // ========================================

  const gearTimers = useRef({});

  const gearPulse = (key) => {
    if (gearTimers.current[key]) {
      window.clearTimeout(gearTimers.current[key]);
    }

    update(key, true);

    gearTimers.current[key] = window.setTimeout(() => {
      update(key, false);
      delete gearTimers.current[key];
    }, 180);
  };

  useEffect(() => {
    return () => {
      Object.values(gearTimers.current).forEach(
        window.clearTimeout
      );
    };
  }, []);

  // ========================================
  // ENABLE GYROSCOPE
  // ========================================

  const enableGyro = async () => {
    try {
      if (
        typeof DeviceOrientationEvent !== "undefined" &&
        typeof DeviceOrientationEvent.requestPermission === "function"
      ) {
        const permission =
          await DeviceOrientationEvent.requestPermission();

        if (permission !== "granted") {
          alert("Motion permission was not granted.");
          return;
        }
      }

      setGyroAllowed(true);
      setMode("gyro");

    } catch {
      alert(
        "Could not enable motion sensors. Use HTTPS or touch steering."
      );
    }
  };

  // ========================================
  // GYROSCOPE INPUT
  // ========================================

  useEffect(() => {
    if (!gyroAllowed || mode !== "gyro") return;

    const handleOrientation = (event) => {
      if (event.gamma == null) return;

      lastGammaRef.current = event.gamma;

      setGyroReady(true);

      const raw =
        (event.gamma - calibrationRef.current) / 30;

      update(
        "steering",
        Math.max(-1, Math.min(1, raw))
      );
    };

    window.addEventListener(
      "deviceorientation",
      handleOrientation,
      true
    );

    return () => {
      window.removeEventListener(
        "deviceorientation",
        handleOrientation,
        true
      );
    };
  }, [gyroAllowed, mode, update]);

  // ========================================
  // CALIBRATE GYRO
  // ========================================

  const calibrate = () => {
    if (lastGammaRef.current !== null) {
      calibrationRef.current = lastGammaRef.current;

      update("steering", 0);

      return;
    }

    const once = (event) => {
      if (event.gamma == null) return;

      calibrationRef.current = event.gamma;

      lastGammaRef.current = event.gamma;

      update("steering", 0);

      window.removeEventListener(
        "deviceorientation",
        once,
        true
      );
    };

    window.addEventListener(
      "deviceorientation",
      once,
      true
    );
  };

  // ========================================
  // RENDER
  // ========================================

  return (
    <main className="app-shell">

      {/* HEADER */}

      <header className="topbar">

        <div className="brand">
          <div className="brand-mark">R</div>

          <div>
            <strong>
              ROADLINK <span>ETS2</span>
            </strong>

            <small>WIRELESS TRUCK CONTROLLER</small>
          </div>
        </div>

        <div
          className={`connection ${
            connected ? "online" : "offline"
          }`}
        >
          {connected ? (
            <Wifi size={15} />
          ) : (
            <WifiOff size={15} />
          )}

          <span>
            {connected ? "PC CONNECTED" : "WAITING FOR PC"}
          </span>
        </div>

        <button
          className="icon-btn"
          onClick={() => setShowHelp((v) => !v)}
          aria-label="Connection help"
        >
          <Settings2 size={19} />
        </button>

      </header>

      {/* HELP PANEL */}

      {showHelp && (
        <aside className="help-panel">

          <strong>Connection help</strong>

          <p>
            Connect your phone and PC to the same Wi-Fi.
            Start the Node server and Python bridge on your PC.
          </p>

          <p>
            In ETS2, select the Xbox controller and configure
            the axes and buttons.
          </p>

          <button onClick={() => setShowHelp(false)}>
            CLOSE
          </button>

        </aside>
      )}

      {/* MAIN DRIVING AREA */}

      <section className="drive-layout">

        {/* STEERING */}

        <section className="steering-panel">

          <div className="section-top">

            <span>DRIVING CONTROL</span>

            <div className="mode-switch">

              <button
                className={
                  mode === "touch" ? "selected" : ""
                }
                onClick={() => {
                  setMode("touch");
                }}
              >
                <Hand size={14} />
                TOUCH
              </button>

              <button
                className={
                  mode === "gyro" ? "selected" : ""
                }
                onClick={enableGyro}
              >
                <Smartphone size={14} />
                GYRO
              </button>

            </div>

          </div>

          {mode === "touch" ? (

            <SteeringWheel
              value={state.steering}
              onChange={(v) => update("steering", v)}
              onRelease={() => update("steering", 0)}
            />

          ) : (

            <div className="gyro-card">

              <Compass size={42} />

              <strong>GYROSCOPE STEERING</strong>

              <span>
                Tilt your phone left or right
              </span>

              <button
                className="calibrate"
                onClick={calibrate}
              >
                <RotateCcw size={15} />
                CALIBRATE CENTRE
              </button>

              <small>
                {gyroReady
                  ? "MOTION SENSOR ACTIVE"
                  : "WAITING FOR SENSOR"}
              </small>

            </div>

          )}

          <div className="steering-status">

            <span>LEFT</span>

            <div className="steering-track">
              <i
                style={{
                  left: `${(state.steering + 1) * 50}%`
                }}
              />
            </div>

            <span>RIGHT</span>

          </div>

        </section>

        {/* BRAKE AND ACCELERATOR */}

        <section className="right-panel">

          <div className="pedal-heading">
            <span>PEDALS</span>
            <small>PRESS AND HOLD</small>
          </div>

          <div className="pedals">

            {/* BRAKE */}

            <HoldButton
              className="brake-pedal"
              onHold={hold("brake")}
              title="Hold to brake"
            >

              <div className="pedal-metal">
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>

              <strong>BRAKE</strong>

              <small>LEFT TRIGGER</small>

            </HoldButton>

            {/* ACCELERATOR */}

            <HoldButton
              className="throttle-pedal"
              onHold={hold("throttle")}
              title="Hold to accelerate"
            >

              <div className="pedal-metal">
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>

              <strong>ACCELERATOR</strong>

              <small>RIGHT TRIGGER</small>

            </HoldButton>

          </div>

          {/* PEDAL LEVELS */}

          <div className="pedal-levels">

            <div>
              <span>BRAKE</span>

              <div className="level-track">
                <i
                  style={{
                    width: `${state.brake * 100}%`
                  }}
                />
              </div>
            </div>

            <div>
              <span>THROTTLE</span>

              <div className="level-track throttle-level">
                <i
                  style={{
                    width: `${state.throttle * 100}%`
                  }}
                />
              </div>
            </div>

          </div>

        </section>

      </section>

      {/* BOTTOM CONTROLS */}

      <section className="bottom-controls">

        <div className="gear-control">

          <span className="bottom-label">GEAR</span>

          <button
            onClick={() => gearPulse("gearDown")}
            title="Gear down"
          >
            <ArrowDown size={19} />
            <small>DOWN</small>
          </button>

          <button
            onClick={() => gearPulse("gearUp")}
            title="Gear up"
          >
            <ArrowUp size={19} />
            <small>UP</small>
          </button>

        </div>

        <div className="utility-controls">

          <ToggleButton
            active={state.left}
            onClick={() => update("left", !state.left)}
          >
            <ArrowLeft />
            <span>LEFT</span>
          </ToggleButton>

          <ToggleButton
            active={state.right}
            onClick={() => update("right", !state.right)}
          >
            <ArrowRight />
            <span>RIGHT</span>
          </ToggleButton>

          <ToggleButton
            active={state.hazards}
            onClick={() =>
              update("hazards", !state.hazards)
            }
          >
            <Zap />
            <span>HAZARD</span>
          </ToggleButton>

          <ToggleButton
            active={state.lights}
            onClick={() =>
              update("lights", !state.lights)
            }
          >
            <Lightbulb />
            <span>LIGHTS</span>
          </ToggleButton>

          <HoldButton onHold={hold("horn")}>
            <Volume2 />
            <span>HORN</span>
          </HoldButton>

          <ToggleButton
            active={state.camera}
            onClick={() =>
              update("camera", !state.camera)
            }
          >
            <Camera />
            <span>CAMERA</span>
          </ToggleButton>

          <ToggleButton
            active={state.handbrake}
            onClick={() =>
              update("handbrake", !state.handbrake)
            }
          >
            <Hand />
            <span>HANDBRAKE</span>
          </ToggleButton>

        </div>

      </section>

      {/* FOOTER */}

      <footer className="footer">

        <span>
          <i
            className={
              connected
                ? "status-dot connected"
                : "status-dot"
            }
          />

          {connected
            ? "WI-FI LINK ACTIVE"
            : "CHECK PC SERVER"}
        </span>

        <span>
          ROADLINK CONTROLLER · v1.0
        </span>

      </footer>

    </main>
  );
}

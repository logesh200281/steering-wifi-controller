
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { io } from "socket.io-client";
import {
  Wifi,
  WifiOff,
  Settings2,
  RotateCcw,
  Smartphone,
  Hand,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Lightbulb,
  Camera,
  Volume2,
  Zap,
  Compass,
  Maximize2,
  Minus,
  Plus,
  Gamepad2,
  Gauge,
} from "lucide-react";

const SERVER_URL =
  import.meta.env.VITE_SERVER_URL ||
  "https://steering-wifi-controller-server.onrender.com";

const steeringImage = "/Steering.png";

const initial = {
  controllerMode: "wheel",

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
  camera: false,

  leftStickX: 0,
  leftStickY: 0,
  rightStickX: 0,
  rightStickY: 0,

  lt: 0,
  rt: 0,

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
  dpadRight: false,
};

const defaultLayouts = {
  wheel: {
    steering: { left: 25, top: 58, width: 260 },
    pedals: { left: 78, top: 55, width: 340 },
    gears: { left: 50, top: 91, width: 210 },
    utilities: { left: 50, top: 13, width: 330 },
  },

  joystick: {
    leftStick: { left: 22, top: 70, width: 170 },
    rightStick: { left: 78, top: 70, width: 170 },
    dpad: { left: 20, top: 28, width: 145 },
    buttons: { left: 80, top: 28, width: 145 },
    shoulders: { left: 50, top: 9, width: 310 },
    menu: { left: 50, top: 46, width: 160 },
  },
};

function loadLayouts() {
  try {
    const saved = localStorage.getItem("truckpilot-layouts");

    if (saved) {
      const parsed = JSON.parse(saved);

      return {
        wheel: {
          ...defaultLayouts.wheel,
          ...(parsed.wheel || {}),
        },
        joystick: {
          ...defaultLayouts.joystick,
          ...(parsed.joystick || {}),
        },
      };
    }
  } catch (error) {
    console.warn("Could not load controller layout", error);
  }

  return defaultLayouts;
}

// --------------------------------------------------
// HOLD BUTTON
// --------------------------------------------------

function HoldButton({
  children,
  className = "",
  onHold,
  title,
  disabled = false,
}) {
  const activeRef = useRef(false);

  const release = useCallback(() => {
    if (!activeRef.current) return;

    activeRef.current = false;
    onHold?.(false);
  }, [onHold]);

  const press = (event) => {
    if (disabled) return;

    event.preventDefault();

    activeRef.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);

    onHold?.(true);
  };

  useEffect(() => {
    return () => {
      if (activeRef.current) {
        onHold?.(false);
      }
    };
  }, [onHold]);

  return (
    <button
      type="button"
      className={className}
      title={title}
      disabled={disabled}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

// --------------------------------------------------
// TOGGLE BUTTON
// --------------------------------------------------

function ToggleButton({
  children,
  active,
  onClick,
  title,
  className = "",
}) {
  return (
    <button
      type="button"
      title={title}
      className={`${className} ${active ? "active" : ""}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

// --------------------------------------------------
// PROGRESSIVE PEDAL
// --------------------------------------------------

function PressurePedal({
  label,
  value,
  color,
  onChange,
}) {
  const pedalRef = useRef(null);
  const pointerRef = useRef(null);

  const updateValue = (clientY) => {
    if (!pedalRef.current) return;

    const rect = pedalRef.current.getBoundingClientRect();

    const percentage =
      1 - (clientY - rect.top) / rect.height;

    const nextValue = Math.max(
      0,
      Math.min(1, percentage)
    );

    onChange(Number(nextValue.toFixed(3)));
  };

  const handlePointerDown = (event) => {
    event.preventDefault();

    pointerRef.current = event.pointerId;

    event.currentTarget.setPointerCapture(event.pointerId);

    updateValue(event.clientY);
  };

  const handlePointerMove = (event) => {
    if (pointerRef.current !== event.pointerId) return;

    updateValue(event.clientY);
  };

  const handlePointerUp = (event) => {
    if (pointerRef.current !== event.pointerId) return;

    pointerRef.current = null;
    onChange(0);
  };

  const percentage = Math.round(value * 100);

  return (
    <div
      ref={pedalRef}
      className="tp-pedal"
      style={{
        "--pedal-color": color,
        "--pedal-fill": `${percentage}%`,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={() => {
        pointerRef.current = null;
        onChange(0);
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="tp-pedal-fill" />

      <div className="tp-pedal-content">
        <div className="tp-pedal-metal">
          {[1, 2, 3, 4, 5].map((item) => (
            <span key={item} />
          ))}
        </div>

        <strong>{label}</strong>

        <div className="tp-pedal-percent">
          {percentage}%
        </div>

        <small>TOUCH AND SLIDE</small>
      </div>
    </div>
  );
}

// --------------------------------------------------
// STEERING WHEEL
// --------------------------------------------------

function SteeringWheel({
  value,
  onChange,
  onRelease,
  editing,
}) {
  const wheelRef = useRef(null);
  const pointerRef = useRef(null);
  const angleRef = useRef(0);

  const getAngle = (event) => {
    const rect = wheelRef.current.getBoundingClientRect();

    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    return (
      Math.atan2(
        event.clientY - centerY,
        event.clientX - centerX
      ) *
      (180 / Math.PI)
    );
  };

  const handleDown = (event) => {
    if (editing) return;

    event.preventDefault();

    pointerRef.current = event.pointerId;
    angleRef.current = getAngle(event);

    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleMove = (event) => {
    if (pointerRef.current !== event.pointerId) return;

    const currentAngle = getAngle(event);

    let difference = currentAngle - angleRef.current;

    if (difference > 180) difference -= 360;
    if (difference < -180) difference += 360;

    angleRef.current = currentAngle;

    onChange(
      Math.max(
        -1,
        Math.min(1, value + difference / 180)
      )
    );
  };

  const handleUp = (event) => {
    if (pointerRef.current !== event.pointerId) return;

    pointerRef.current = null;
    onRelease();
  };

  return (
    <div
      ref={wheelRef}
      className="tp-wheel"
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        touchAction: editing ? "auto" : "none",
      }}
    >
      <img
        src={steeringImage}
        alt="Steering wheel"
        draggable="false"
        style={{
          transform: `rotate(${value * 450}deg)`,
        }}
      />

      <div className="tp-wheel-center">
        <span>TRUCK</span>
        <small>PILOT</small>
      </div>
    </div>
  );
}

// --------------------------------------------------
// ANALOG STICK
// --------------------------------------------------

function AnalogStick({
  label,
  x,
  y,
  onChange,
  onRelease,
}) {
  const stickRef = useRef(null);
  const pointerRef = useRef(null);

  const moveStick = (event) => {
    const rect = stickRef.current.getBoundingClientRect();

    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const radius = rect.width * 0.34;

    let dx = (event.clientX - centerX) / radius;
    let dy = (event.clientY - centerY) / radius;

    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance > 1) {
      dx /= distance;
      dy /= distance;
    }

    if (Math.abs(dx) < 0.08) dx = 0;
    if (Math.abs(dy) < 0.08) dy = 0;

    onChange(
      Number(dx.toFixed(3)),
      Number((-dy).toFixed(3))
    );
  };

  const handleDown = (event) => {
    event.preventDefault();

    pointerRef.current = event.pointerId;

    event.currentTarget.setPointerCapture(event.pointerId);

    moveStick(event);
  };

  const handleMove = (event) => {
    if (pointerRef.current !== event.pointerId) return;

    moveStick(event);
  };

  const handleUp = (event) => {
    if (pointerRef.current !== event.pointerId) return;

    pointerRef.current = null;
    onRelease();
  };

  return (
    <div className="tp-stick-wrap">
      <div
        ref={stickRef}
        className="tp-stick"
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        onLostPointerCapture={handleUp}
      >
        <div
          className="tp-stick-thumb"
          style={{
            transform: `translate(calc(-50% + ${x * 30}%), calc(-50% - ${y * 30}%))`,
          }}
        >
          <span />
        </div>
      </div>

      <strong>{label}</strong>
    </div>
  );
}

// --------------------------------------------------
// ADJUSTABLE CONTROL
// --------------------------------------------------

function AdjustableControl({
  id,
  editing,
  position,
  onChange,
  stageRef,
  children,
}) {
  const dragRef = useRef(null);
  const resizeRef = useRef(null);

  // Resize from any of the eight handles (top, bottom, sides, corners).
  const handleResizeDown = (event, horizontal, vertical) => {
    if (!editing) return;
    event.preventDefault();
    event.stopPropagation();
    const content = event.currentTarget.parentElement.parentElement;
    const contentRect = content.getBoundingClientRect();
    resizeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      width: position.width,
      heightScale: position.heightScale ?? 1,
      contentHeight: Math.max(40, contentRect.height),
      horizontal,
      vertical,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleResizeMove = (event) => {
    const resize = resizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const dx = event.clientX - resize.startX;
    const dy = event.clientY - resize.startY;
    onChange({
      ...position,
      width: Math.max(70, Math.min(900, resize.width + dx * resize.horizontal)),
      heightScale: Math.max(0.35, Math.min(3, resize.heightScale + (dy * resize.vertical) / resize.contentHeight)),
    });
  };

  const handleResizeUp = (event) => {
    if (resizeRef.current?.pointerId === event.pointerId) resizeRef.current = null;
  };

  const handlePointerDown = (event) => {
    if (!editing) return;

    if (event.target.closest(".tp-resize")) return;

    event.preventDefault();
    event.stopPropagation();

    const rect = stageRef.current.getBoundingClientRect();

    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: position.left,
      top: position.top,
      width: position.width,
      stageWidth: rect.width,
      stageHeight: rect.height,
    };

    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;

    if (!editing || !drag) return;
    if (drag.pointerId !== event.pointerId) return;

    const deltaX =
      ((event.clientX - drag.startX) / drag.stageWidth) * 100;

    const deltaY =
      ((event.clientY - drag.startY) / drag.stageHeight) * 100;

    onChange({
      ...position,
      left: Math.max(3, Math.min(97, drag.left + deltaX)),
      top: Math.max(4, Math.min(96, drag.top + deltaY)),
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div
      className={`tp-adjustable ${editing ? "tp-editing" : ""}`}
      style={{
        left: `${position.left}%`,
        top: `${position.top}%`,
        width: `${position.width}px`,
        transform: `translate(-50%, -50%) rotate(${position.rotation || 0}deg) scale(var(--tp-control-scale, 1))`,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {editing && (
        <div className="tp-edit-label">
          {id}
        </div>
      )}

      <div
  className="tp-adjustable-content"
  style={{
    pointerEvents: editing ? "none" : "auto",
    transform: `scale(${position.heightScale ?? 1})`,
    transformOrigin: "center center",
    width: "100%",
  }}
>
  {children}
</div>

      {editing && (
        <>
          <div className="tp-resize-handles" aria-label="Drag a handle to resize in any direction">
            {[
              ["n", 0, -1], ["s", 0, 1], ["e", 1, 0], ["w", -1, 0],
              ["ne", 1, -1], ["nw", -1, -1], ["se", 1, 1], ["sw", -1, 1],
            ].map(([name, horizontal, vertical]) => (
              <div
                key={name}
                className={`tp-resize-handle tp-handle-${name}`}
                title={`Resize ${name.toUpperCase()}`}
                onPointerDown={(event) => handleResizeDown(event, horizontal, vertical)}
                onPointerMove={handleResizeMove}
                onPointerUp={handleResizeUp}
                onPointerCancel={handleResizeUp}
              />
            ))}
          </div>
          <div className="tp-resize" onPointerDown={(e) => e.stopPropagation()}>
            <button type="button" title="Decrease width" onClick={() => onChange({ ...position, width: Math.max(70, position.width - 15) })}>
              <Minus size={13} /><span>W</span>
            </button>
            <button type="button" title="Increase width" onClick={() => onChange({ ...position, width: Math.min(900, position.width + 15) })}>
              <Plus size={13} /><span>W</span>
            </button>
            <button type="button" title="Decrease height" onClick={() => onChange({ ...position, heightScale: Math.max(0.35, (position.heightScale ?? 1) - 0.1) })}>
              <Minus size={13} /><span>H</span>
            </button>
            <button type="button" title="Increase height" onClick={() => onChange({ ...position, heightScale: Math.min(3, (position.heightScale ?? 1) + 0.1) })}>
              <Plus size={13} /><span>H</span>
            </button>
            <button type="button" title="Rotate left" onClick={() => onChange({ ...position, rotation: (position.rotation || 0) - 5 })}>
              <RotateCcw size={13} /><span>5°</span>
            </button>
            <button type="button" title="Rotate right" onClick={() => onChange({ ...position, rotation: (position.rotation || 0) + 5 })}>
              <RotateCcw size={13} style={{ transform: "scaleX(-1)" }} /><span>5°</span>
            </button>
            <button type="button" title="Reset size and rotation" onClick={() => onChange({ ...position, heightScale: 1, rotation: 0 })}>
              <RotateCcw size={13} /><span>RESET</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// --------------------------------------------------
// MAIN APP
// --------------------------------------------------

export default function App() {
  const [mode, setMode] = useState("wheel");

  const [state, setState] = useState(initial);

  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(true);

  const [editingLayout, setEditingLayout] = useState(false);

  const [layouts, setLayouts] = useState(loadLayouts);

  const [gyroAvailable, setGyroAvailable] = useState(false);
  const [gyroEnabled, setGyroEnabled] = useState(false);
  const [gyroPermission, setGyroPermission] = useState(false);

  const [showHelp, setShowHelp] = useState(false);

  const socketRef = useRef(null);
  const stateRef = useRef(initial);
  const modeRef = useRef("wheel");

  const stageRef = useRef(null);
  const calibrationRef = useRef(null);

  // ----------------------------------------------
  // STATE UPDATE
  // ----------------------------------------------

  const update = useCallback((key, value) => {
    const next = {
      ...stateRef.current,
      [key]: value,
    };

    stateRef.current = next;
    setState(next);
  }, []);

  const releaseAll = useCallback(() => {
    const next = {
      ...initial,
      controllerMode:
        modeRef.current === "joystick" ? "gamepad" : "wheel",
    };

    stateRef.current = next;
    setState(next);
  }, []);

  // ----------------------------------------------
  // MODE
  // ----------------------------------------------

  const changeMode = (nextMode) => {
    releaseAll();

    modeRef.current = nextMode;
    setMode(nextMode);

    const next = {
      ...initial,
      controllerMode:
        nextMode === "joystick" ? "gamepad" : "wheel",
    };

    stateRef.current = next;
    setState(next);
  };

  // ----------------------------------------------
  // LAYOUT SAVE
  // ----------------------------------------------

  useEffect(() => {
    try {
      localStorage.setItem(
        "truckpilot-layouts",
        JSON.stringify(layouts)
      );
    } catch (error) {
      console.warn("Could not save layout", error);
    }
  }, [layouts]);

  const updateLayout = (key, position) => {
    setLayouts((previous) => ({
      ...previous,
      [mode]: {
        ...previous[mode],
        [key]: position,
      },
    }));
  };

  const resetLayout = () => {
    setLayouts((previous) => ({
      ...previous,
      [mode]: {
        ...defaultLayouts[mode],
      },
    }));
  };

  // ----------------------------------------------
  // SOCKET.IO
  // ----------------------------------------------

  useEffect(() => {
    const socket = io(SERVER_URL, {
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 10000,
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      setConnecting(false);
    });

    socket.on("disconnect", () => {
      setConnected(false);
      setConnecting(false);
      releaseAll();
    });

    socket.on("connect_error", () => {
      setConnected(false);
      setConnecting(false);
    });

    socket.on("controller:status", (data) => {
      if (data?.connected !== undefined) {
        setConnected(Boolean(data.connected));
      }
    });

    const sendInterval = setInterval(() => {
      if (!socket.connected) return;

      socket.emit("controller:input", {
        ...stateRef.current,
        controllerMode:
          modeRef.current === "joystick"
            ? "gamepad"
            : "wheel",
      });
    }, 20);

    const handleBlur = () => releaseAll();

    const handleVisibility = () => {
      if (document.hidden) releaseAll();
    };

    window.addEventListener("blur", handleBlur);

    document.addEventListener(
      "visibilitychange",
      handleVisibility
    );

    return () => {
      clearInterval(sendInterval);

      window.removeEventListener("blur", handleBlur);

      document.removeEventListener(
        "visibilitychange",
        handleVisibility
      );

      socket.disconnect();
    };
  }, [releaseAll]);

  // ----------------------------------------------
  // GYROSCOPE
  // ----------------------------------------------

  useEffect(() => {
    const supported =
      typeof window !== "undefined" &&
      "DeviceOrientationEvent" in window;

    setGyroAvailable(supported);
  }, []);

  const enableGyro = async () => {
    try {
      if (
        typeof DeviceOrientationEvent !== "undefined" &&
        typeof DeviceOrientationEvent.requestPermission === "function"
      ) {
        const permission =
          await DeviceOrientationEvent.requestPermission();

        if (permission !== "granted") {
          setGyroPermission(false);
          return;
        }
      }

      setGyroPermission(true);
      setGyroEnabled(true);
    } catch (error) {
      console.error("Gyroscope permission error", error);
    }
  };

  useEffect(() => {
    if (!gyroEnabled || mode !== "gyro") return;

    const handleOrientation = (event) => {
      if (event.gamma == null) return;

      if (calibrationRef.current === null) {
        calibrationRef.current = event.gamma;
      }

      const difference =
        event.gamma - calibrationRef.current;

      const steering = Math.max(
        -1,
        Math.min(1, difference / 35)
      );

      update("steering", Number(steering.toFixed(3)));
    };

    window.addEventListener(
      "deviceorientation",
      handleOrientation
    );

    return () => {
      window.removeEventListener(
        "deviceorientation",
        handleOrientation
      );
    };
  }, [gyroEnabled, mode, update]);

  const calibrateGyro = () => {
    calibrationRef.current = null;
    update("steering", 0);
  };

  // ----------------------------------------------
  // HOLD HELPERS
  // ----------------------------------------------

  const hold = (key) => (pressed) => {
    update(key, pressed);
  };

  const pulse = (key) => {
    update(key, true);

    setTimeout(() => {
      update(key, false);
    }, 180);
  };

  // ----------------------------------------------
  // RENDER
  // ----------------------------------------------

  const currentLayout = layouts[mode === "joystick" ? "joystick" : "wheel"];

  return (
    <main className="tp-app">

      {/* HEADER */}

      <header className="tp-header">
        <div className="tp-brand">
          <div className="tp-brand-icon">
            <Gamepad2 size={25} />
          </div>

          <div>
            <h1>Logesh</h1>
            <span>GAME CONTROLLER</span>
          </div>
        </div>

        <div className="tp-header-actions">
          <div className={`tp-connection ${connected ? "online" : ""}`}>
            {connected ? (
              <Wifi size={16} />
            ) : (
              <WifiOff size={16} />
            )}

            <span>
              {connected
                ? "CONNECTED"
                : connecting
                  ? "CONNECTING"
                  : "OFFLINE"}
            </span>
          </div>

          <button
            className="tp-icon-button"
            onClick={() => setShowHelp(!showHelp)}
            title="Help"
          >
            <Hand size={19} />
          </button>
        </div>
      </header>

      {/* HELP */}

      {showHelp && (
        <div className="tp-help">
          <button
            className="tp-help-close"
            onClick={() => setShowHelp(false)}
          >
            ×
          </button>

          <strong>logesh controls</strong>

          <p>
            Wheel mode: Drag the wheel to steer.
          </p>

          <p>
            Gyro mode: Tilt your phone to steer.
          </p>

          <p>
            Pedals: Touch the bottom for low pressure,
            middle for 50%, and top for 100%. Slide your
            finger to adjust.
          </p>

          <p>
            Joystick mode: Use the two sticks, D-pad,
            buttons and triggers.
          </p>

          <p>
            Edit Layout: Drag controls and use + / −
            to resize them.
          </p>
        </div>
      )}

      {/* MODE SWITCH */}

      <section className="tp-toolbar">
        <div className="tp-mode-switch">
          <button
            className={mode === "wheel" ? "selected" : ""}
            onClick={() => changeMode("wheel")}
          >
            <Compass size={17} />
            WHEEL
          </button>

          <button
            className={mode === "gyro" ? "selected" : ""}
            onClick={() => changeMode("gyro")}
          >
            <Smartphone size={17} />
            GYRO
          </button>

          <button
            className={mode === "joystick" ? "selected" : ""}
            onClick={() => changeMode("joystick")}
          >
            <Gamepad2 size={17} />
            JOYSTICK
          </button>
        </div>

        <div className="tp-layout-actions">
          <button
            className={editingLayout ? "editing" : ""}
            onClick={() => setEditingLayout(!editingLayout)}
          >
            <Settings2 size={16} />
            {editingLayout ? "DONE" : "EDIT LAYOUT"}
          </button>

          <button
            onClick={resetLayout}
            title="Reset layout"
          >
            <RotateCcw size={16} />
          </button>
        </div>
      </section>

      {/* EDIT MESSAGE */}

      {editingLayout && (
        <div className="tp-edit-notice">
          <Maximize2 size={15} />
          DRAG TO MOVE · W = WIDTH · H = HEIGHT · ARROWS = ROTATE
        </div>
      )}

      {/* GYRO SETTINGS */}

      {mode === "gyro" && (
        <div className="tp-gyro-panel">
          <div>
            <Smartphone size={21} />

            <div>
              <strong>Gyroscope Steering</strong>
              <small>
                {gyroEnabled
                  ? "Tilt your device to steer"
                  : "Enable motion steering on your phone"}
              </small>
            </div>
          </div>

          <div className="tp-gyro-actions">
            <button onClick={enableGyro}>
              {gyroEnabled ? "ENABLED" : "ENABLE GYRO"}
            </button>

            <button onClick={calibrateGyro}>
              CALIBRATE
            </button>
          </div>

          {!gyroAvailable && (
            <small>Device orientation is not supported.</small>
          )}
        </div>
      )}

      {/* CONTROLLER STAGE */}

      <section
        ref={stageRef}
        className={`tp-stage tp-stage-${mode} ${
          editingLayout ? "tp-stage-editing" : ""
        }`}
      >

        {/* WHEEL MODE */}

        {mode === "wheel" && (
          <>
            {/* STEERING */}

            <AdjustableControl
              id="STEERING"
              editing={editingLayout}
              position={currentLayout.steering}
              onChange={(p) => updateLayout("steering", p)}
              stageRef={stageRef}
            >
              <div className="tp-wheel-control">
                <SteeringWheel
                  value={state.steering}
                  onChange={(v) => update("steering", v)}
                  onRelease={() => update("steering", 0)}
                  editing={editingLayout}
                />

                <div className="tp-steering-value">
                  STEERING {Math.round(state.steering * 100)}%
                </div>
              </div>
            </AdjustableControl>

            {/* PEDALS */}

            <AdjustableControl
              id="PEDALS"
              editing={editingLayout}
              position={currentLayout.pedals}
              onChange={(p) => updateLayout("pedals", p)}
              stageRef={stageRef}
            >
              <div className="tp-pedals-control">
                <PressurePedal
                  label="BRAKE"
                  value={state.brake}
                  color="#e04450"
                  onChange={(v) => update("brake", v)}
                />

                <PressurePedal
                  label="ACCELERATOR"
                  value={state.throttle}
                  color="#19b879"
                  onChange={(v) => update("throttle", v)}
                />
              </div>
            </AdjustableControl>

            {/* GEARS */}

            <AdjustableControl
              id="GEARS"
              editing={editingLayout}
              position={currentLayout.gears}
              onChange={(p) => updateLayout("gears", p)}
              stageRef={stageRef}
            >
              <div className="tp-gear-control">
                <HoldButton
                  className="tp-gear-button"
                  onHold={hold("gearDown")}
                >
                  <ArrowDown size={19} />
                  <span>GEAR DOWN</span>
                </HoldButton>

                <HoldButton
                  className="tp-gear-button"
                  onHold={hold("gearUp")}
                >
                  <ArrowUp size={19} />
                  <span>GEAR UP</span>
                </HoldButton>

                <ToggleButton
                  className="tp-handbrake"
                  active={state.handbrake}
                  onClick={() =>
                    update("handbrake", !state.handbrake)
                  }
                >
                  HANDBRAKE
                </ToggleButton>
              </div>
            </AdjustableControl>

            {/* UTILITIES */}

            <AdjustableControl
              id="UTILITIES"
              editing={editingLayout}
              position={currentLayout.utilities}
              onChange={(p) => updateLayout("utilities", p)}
              stageRef={stageRef}
            >
              <div className="tp-utilities">
                <ToggleButton
                  active={state.left}
                  onClick={() => update("left", !state.left)}
                >
                  <ArrowLeft size={18} />
                  LEFT
                </ToggleButton>

                <ToggleButton
                  active={state.right}
                  onClick={() => update("right", !state.right)}
                >
                  <ArrowRight size={18} />
                  RIGHT
                </ToggleButton>

                <ToggleButton
                  active={state.hazards}
                  onClick={() =>
                    update("hazards", !state.hazards)
                  }
                >
                  <Zap size={18} />
                  HAZARD
                </ToggleButton>

                <ToggleButton
                  active={state.lights}
                  onClick={() => update("lights", !state.lights)}
                >
                  <Lightbulb size={18} />
                  LIGHTS
                </ToggleButton>

                <HoldButton
                  className="tp-utility-button"
                  onHold={hold("horn")}
                >
                  <Volume2 size={18} />
                  HORN
                </HoldButton>

                <ToggleButton
                  active={state.camera}
                  onClick={() =>
                    update("camera", !state.camera)
                  }
                >
                  <Camera size={18} />
                  CAMERA
                </ToggleButton>
              </div>
            </AdjustableControl>
          </>
        )}


        {/* GYRO MODE DISPLAY */}
        {mode === "gyro" && (
          <div className="tp-gyro-steering">
            <div className="tp-gyro-icon">
              <Smartphone size={52} />
            </div>
            <h2>GYRO STEERING</h2>
            <p>Tilt your phone left or right to steer</p>
            <div className="tp-gyro-meter">
              <div className="tp-gyro-center" />
              <div
                className="tp-gyro-indicator"
                style={{ left: `${50 + state.steering * 45}%` }}
              />
            </div>
            <div className="tp-gyro-value">
              {Math.round(state.steering * 100)}%
            </div>
            <button
              className="tp-gyro-calibrate"
              onClick={calibrateGyro}
            >
              <RotateCcw size={15} />
              CALIBRATE CENTER
            </button>
            {!gyroEnabled && (
              <small className="tp-gyro-hint">
                Press ENABLE GYRO above to start motion steering.
              </small>
            )}
          </div>
        )}

        {/* JOYSTICK MODE */}

        {mode === "joystick" && (
          <>
            {/* LEFT ANALOG */}

            <AdjustableControl
              id="LEFT STICK"
              editing={editingLayout}
              position={currentLayout.leftStick}
              onChange={(p) => updateLayout("leftStick", p)}
              stageRef={stageRef}
            >
              <div className="tp-stick-control">
                <AnalogStick
                  label="L STICK"
                  x={state.leftStickX}
                  y={state.leftStickY}
                  onChange={(x, y) => {
                    update("leftStickX", x);
                    update("leftStickY", y);
                  }}
                  onRelease={() => {
                    update("leftStickX", 0);
                    update("leftStickY", 0);
                  }}
                />

                <HoldButton
                  className={`tp-stick-click ${state.l3 ? "pressed" : ""}`}
                  onHold={hold("l3")}
                >
                  L3
                </HoldButton>
              </div>
            </AdjustableControl>

            {/* RIGHT ANALOG */}

            <AdjustableControl
              id="RIGHT STICK"
              editing={editingLayout}
              position={currentLayout.rightStick}
              onChange={(p) => updateLayout("rightStick", p)}
              stageRef={stageRef}
            >
              <div className="tp-stick-control">
                <AnalogStick
                  label="R STICK"
                  x={state.rightStickX}
                  y={state.rightStickY}
                  onChange={(x, y) => {
                    update("rightStickX", x);
                    update("rightStickY", y);
                  }}
                  onRelease={() => {
                    update("rightStickX", 0);
                    update("rightStickY", 0);
                  }}
                />

                <HoldButton
                  className={`tp-stick-click ${state.r3 ? "pressed" : ""}`}
                  onHold={hold("r3")}
                >
                  R3
                </HoldButton>
              </div>
            </AdjustableControl>

            {/* D-PAD */}

            <AdjustableControl
              id="D-PAD"
              editing={editingLayout}
              position={currentLayout.dpad}
              onChange={(p) => updateLayout("dpad", p)}
              stageRef={stageRef}
            >
              <div className="tp-dpad">
                <HoldButton
                  className="tp-dpad-button tp-dpad-up"
                  onHold={hold("dpadUp")}
                >
                  <ArrowUp />
                </HoldButton>

                <HoldButton
                  className="tp-dpad-button tp-dpad-down"
                  onHold={hold("dpadDown")}
                >
                  <ArrowDown />
                </HoldButton>

                <HoldButton
                  className="tp-dpad-button tp-dpad-left"
                  onHold={hold("dpadLeft")}
                >
                  <ArrowLeft />
                </HoldButton>

                <HoldButton
                  className="tp-dpad-button tp-dpad-right"
                  onHold={hold("dpadRight")}
                >
                  <ArrowRight />
                </HoldButton>

                <div className="tp-dpad-center" />
              </div>
            </AdjustableControl>

            {/* ABXY */}

            <AdjustableControl
              id="ABXY"
              editing={editingLayout}
              position={currentLayout.buttons}
              onChange={(p) => updateLayout("buttons", p)}
              stageRef={stageRef}
            >
              <div className="tp-face-buttons">
                <HoldButton
                  className="tp-face tp-y"
                  onHold={hold("y")}
                >
                  Y
                </HoldButton>

                <HoldButton
                  className="tp-face tp-x"
                  onHold={hold("x")}
                >
                  X
                </HoldButton>

                <HoldButton
                  className="tp-face tp-b"
                  onHold={hold("b")}
                >
                  B
                </HoldButton>

                <HoldButton
                  className="tp-face tp-a"
                  onHold={hold("a")}
                >
                  A
                </HoldButton>
              </div>
            </AdjustableControl>

            {/* SHOULDERS AND TRIGGERS */}

            <AdjustableControl
              id="SHOULDERS"
              editing={editingLayout}
              position={currentLayout.shoulders}
              onChange={(p) => updateLayout("shoulders", p)}
              stageRef={stageRef}
            >
              <div className="tp-shoulders">
                <HoldButton
                  className="tp-shoulder"
                  onHold={(v) => update("lb", v)}
                >
                  LB
                </HoldButton>

                <HoldButton
                  className="tp-trigger tp-trigger-left"
                  onHold={(v) => update("lt", v ? 1 : 0)}
                >
                  LT
                </HoldButton>

                <HoldButton
                  className="tp-trigger tp-trigger-right"
                  onHold={(v) => update("rt", v ? 1 : 0)}
                >
                  RT
                </HoldButton>

                <HoldButton
                  className="tp-shoulder"
                  onHold={(v) => update("rb", v)}
                >
                  RB
                </HoldButton>
              </div>
            </AdjustableControl>

            {/* START / BACK */}

            <AdjustableControl
              id="MENU"
              editing={editingLayout}
              position={currentLayout.menu}
              onChange={(p) => updateLayout("menu", p)}
              stageRef={stageRef}
            >
              <div className="tp-menu-buttons">
                <HoldButton
                  className="tp-menu-button"
                  onHold={hold("back")}
                >
                  BACK
                </HoldButton>

                <HoldButton
                  className="tp-menu-button"
                  onHold={hold("start")}
                >
                  START
                </HoldButton>
              </div>
            </AdjustableControl>
          </>
        )}

      </section>

      {/* STATUS FOOTER */}

      <footer className="tp-footer">
        <div>
          <span className={`tp-status-dot ${connected ? "online" : ""}`} />
          {connected ? "SERVER CONNECTED" : "WAITING FOR SERVER"}
        </div>

        <div>
          <Gauge size={15} />
          {mode === "joystick"
            ? "GAMEPAD MODE"
            : mode === "gyro"
              ? "GYRO STEERING"
              : "WHEEL MODE"}
        </div>
      </footer>

      {/* STYLES */}

      <style>{`
        * {
          box-sizing: border-box;
        }

        .tp-app {
          min-height: 100vh;
          padding: 16px;
          background: #0a1019;
          color: #eef4ff;
          font-family: Inter, system-ui, sans-serif;
          overflow-x: hidden;
        }

        .tp-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          max-width: 1500px;
          margin: auto;
          padding: 8px 4px 20px;
        }

        .tp-brand {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .tp-brand-icon {
          width: 45px;
          height: 45px;
          display: grid;
          place-items: center;
          border-radius: 13px;
          background: #183452;
          color: #62b6ff;
        }

        .tp-brand h1 {
          margin: 0;
          font-size: 23px;
          font-weight: 900;
          letter-spacing: -0.8px;
        }

        .tp-brand span {
          font-size: 9px;
          color: #8395ac;
          letter-spacing: 1.3px;
        }

        .tp-header-actions {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .tp-connection {
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 9px 12px;
          border-radius: 30px;
          background: #202b3b;
          color: #f1a5a5;
          font-size: 10px;
          font-weight: 800;
        }

        .tp-connection.online {
          color: #56dda1;
          background: #143528;
        }

        .tp-icon-button,
        .tp-layout-actions button {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          min-height: 38px;
          padding: 8px 12px;
          border: 1px solid #34445b;
          border-radius: 10px;
          background: #172233;
          color: #dce8f7;
          cursor: pointer;
        }

        .tp-help {
          position: relative;
          max-width: 1500px;
          margin: 0 auto 15px;
          padding: 18px;
          border: 1px solid #31455f;
          border-radius: 14px;
          background: #142033;
          color: #b7c7dc;
          font-size: 13px;
        }

        .tp-help strong {
          color: white;
        }

        .tp-help p {
          margin: 8px 0;
        }

        .tp-help-close {
          position: absolute;
          right: 12px;
          top: 8px;
          border: 0;
          background: none;
          color: white;
          font-size: 25px;
          cursor: pointer;
        }

        .tp-toolbar {
          max-width: 1500px;
          margin: 0 auto 15px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
        }

        .tp-mode-switch {
          display: flex;
          padding: 4px;
          gap: 4px;
          border: 1px solid #27384d;
          border-radius: 12px;
          background: #111b2a;
        }

        .tp-mode-switch button {
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 10px 15px;
          border: 0;
          border-radius: 8px;
          background: transparent;
          color: #94a6bd;
          font-size: 11px;
          font-weight: 800;
          cursor: pointer;
        }

        .tp-mode-switch button.selected {
          color: white;
          background: #2367a5;
        }

        .tp-layout-actions {
          display: flex;
          gap: 8px;
        }

        .tp-layout-actions button {
          font-size: 10px;
          font-weight: 800;
        }

        .tp-layout-actions button.editing {
          background: #8b5b16;
          border-color: #d99c38;
          color: white;
        }

        .tp-edit-notice {
          max-width: 1500px;
          margin: 0 auto 12px;
          display: flex;
          align-items: center;
          gap: 8px;
          color: #f4c46e;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: .6px;
        }

        .tp-gyro-panel {
          max-width: 1500px;
          margin: 0 auto 14px;
          padding: 13px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
          border: 1px solid #2c435d;
          border-radius: 13px;
          background: #142033;
        }

        .tp-gyro-panel > div:first-child {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .tp-gyro-panel strong,
        .tp-gyro-panel small {
          display: block;
        }

        .tp-gyro-panel small {
          margin-top: 4px;
          color: #8fa2b9;
          font-size: 10px;
        }

        .tp-gyro-actions {
          display: flex;
          gap: 8px;
        }

        .tp-gyro-actions button {
          border: 1px solid #36516f;
          border-radius: 8px;
          padding: 9px 12px;
          background: #1b4266;
          color: white;
          font-size: 10px;
          font-weight: 800;
        }

        .tp-stage {
          position: relative;
          width: 100%;
          max-width: 1500px;
          height: min(74vh, 760px);
          min-height: 540px;
          margin: auto;
          overflow: hidden;
          border: 1px solid #27384d;
          border-radius: 19px;
          background:
            radial-gradient(ellipse at center, #172538 0%, #101a29 70%);
          touch-action: pan-y;
        }

        .tp-stage-editing {
          border: 2px dashed #d99c38;
          touch-action: none;
        }

        .tp-adjustable {
          position: absolute;
          transform: translate(-50%, -50%);
          z-index: 2;
        }

        .tp-editing {
          outline: 1px dashed #f4c46e;
          outline-offset: 5px;
          cursor: move;
          touch-action: none;
          z-index: 10;
        }

        .tp-adjustable-content {
          width: 100%;
          display: flex;
          justify-content: center;
        }

        .tp-edit-label {
          position: absolute;
          z-index: 20;
          top: -23px;
          left: 0;
          padding: 4px 7px;
          border-radius: 5px;
          background: #b77a20;
          color: white;
          font-size: 9px;
          font-weight: 900;
          white-space: nowrap;
        }

        .tp-resize {
          position: absolute;
          left: 50%;
          bottom: -43px;
          transform: translateX(-50%);
          z-index: 30;
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 4px;
          width: max-content;
          max-width: min(94vw, 430px);
          padding: 5px;
          border: 1px solid #9a712e;
          border-radius: 9px;
          background: #101b2b;
          box-shadow: 0 4px 12px #0008;
        }

        .tp-resize button {
          min-width: 34px;
          height: 29px;
          padding: 0 5px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 2px;
          border: 1px solid #e6b04f;
          border-radius: 6px;
          background: #80551a;
          color: white;
          font-size: 9px;
          font-weight: 800;
          cursor: pointer;
          touch-action: manipulation;
        }

        .tp-resize button span { font-size: 9px; }

        /* WHEEL */

        .tp-wheel-control {
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
        }

        .tp-wheel {
          position: relative;
          width: min(100%, 260px);
          aspect-ratio: 1;
          touch-action: none;
          user-select: none;
        }

        .tp-wheel img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          pointer-events: none;
          user-select: none;
          filter: drop-shadow(0 10px 15px #0009);
        }

        .tp-wheel-center {
          position: absolute;
          left: 50%;
          top: 50%;
          transform: translate(-50%, -50%);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          width: 24%;
          aspect-ratio: 1;
          border-radius: 50%;
          background: #151d29;
          border: 2px solid #526278;
          pointer-events: none;
          font-size: 10px;
          font-weight: 900;
        }

        .tp-wheel-center small {
          color: #7daedb;
          font-size: 8px;
        }

        .tp-steering-value {
          color: #8ea4bd;
          font-size: 10px;
          font-weight: 800;
        }

        /* PEDALS */

        .tp-pedals-control {
          width: 100%;
          display: flex;
          justify-content: center;
          align-items: stretch;
          gap: 12px;
        }

        .tp-pedal {
          position: relative;
          flex: 1;
          min-width: 0;
          max-width: 165px;
          height: 265px;
          overflow: hidden;
          border: 2px solid #43546a;
          border-radius: 17px;
          background: linear-gradient(145deg, #29384d, #111a28);
          touch-action: none;
          user-select: none;
          cursor: pointer;
        }

        .tp-pedal-fill {
          position: absolute;
          bottom: 0;
          left: 0;
          width: 100%;
          height: var(--pedal-fill);
          background: var(--pedal-color);
          opacity: .38;
          transition: height 45ms linear;
          pointer-events: none;
        }

        .tp-pedal-content {
          position: relative;
          z-index: 1;
          height: 100%;
          padding: 17px 9px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: space-between;
          pointer-events: none;
        }

        .tp-pedal-metal {
          width: 65%;
          display: flex;
          flex-direction: column;
          gap: 8px;
          margin-top: 8px;
        }

        .tp-pedal-metal span {
          width: 100%;
          height: 8px;
          border-radius: 5px;
          background: linear-gradient(90deg, #58697d, #d3dce7, #58697d);
        }

        .tp-pedal strong {
          font-size: 13px;
          font-weight: 900;
          text-align: center;
          letter-spacing: .5px;
        }

        .tp-pedal-percent {
          font-size: 25px;
          font-weight: 900;
        }

        .tp-pedal small {
          font-size: 8px;
          color: #b7c5d5;
          font-weight: 800;
          text-align: center;
        }

        /* GEARS */

        .tp-gear-control {
          width: 100%;
          display: flex;
          justify-content: center;
          flex-wrap: wrap;
          gap: 8px;
        }

        .tp-gear-button,
        .tp-handbrake {
          min-height: 43px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          padding: 9px 12px;
          border: 1px solid #40536c;
          border-radius: 9px;
          background: #25364c;
          color: white;
          font-size: 10px;
          font-weight: 900;
          touch-action: none;
        }

        .tp-handbrake {
          background: #572d34;
        }

        .tp-handbrake.active {
          background: #a93442;
        }

        /* UTILITIES */

        .tp-utilities {
          width: 100%;
          display: flex;
          justify-content: center;
          flex-wrap: wrap;
          gap: 7px;
        }

        .tp-utilities button {
          min-height: 39px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          padding: 8px 10px;
          border: 1px solid #354961;
          border-radius: 9px;
          background: #1b2a3d;
          color: #c8d8e9;
          font-size: 9px;
          font-weight: 900;
          touch-action: none;
        }

        .tp-utilities button.active {
          background: #1c684c;
          border-color: #37bb87;
          color: white;
        }

        /* ANALOG STICKS */

        .tp-stick-control {
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 10px;
        }

        .tp-stick-wrap {
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
        }

        .tp-stick {
          position: relative;
          width: 145px;
          max-width: 100%;
          aspect-ratio: 1;
          border-radius: 50%;
          border: 7px solid #35475d;
          background:
            radial-gradient(circle, #34465c 0%, #172335 70%);
          box-shadow:
            inset 0 5px 15px #0009,
            0 8px 15px #0006;
          touch-action: none;
        }

        .tp-stick-thumb {
          position: absolute;
          left: 50%;
          top: 50%;
          width: 48%;
          height: 48%;
          border: 3px solid #8496ac;
          border-radius: 50%;
          background: linear-gradient(145deg, #596c84, #202d40);
          box-shadow: 0 5px 12px #0009;
          pointer-events: none;
        }

        .tp-stick-thumb span {
          position: absolute;
          left: 50%;
          top: 50%;
          width: 28%;
          height: 28%;
          transform: translate(-50%, -50%);
          border-radius: 50%;
          background: #a7b8cc;
        }

        .tp-stick-wrap strong {
          font-size: 10px;
          letter-spacing: 1px;
          color: #a7bad1;
        }

        .tp-stick-click {
          min-width: 53px;
          min-height: 30px;
          border: 1px solid #52647b;
          border-radius: 20px;
          background: #27394f;
          color: white;
          font-size: 10px;
          font-weight: 900;
          touch-action: none;
        }

        .tp-stick-click.pressed {
          background: #1c8d68;
        }

        /* D-PAD */

        .tp-dpad {
          position: relative;
          width: 135px;
          height: 135px;
          margin: auto;
        }

        .tp-dpad-button {
          position: absolute;
          width: 43px;
          height: 43px;
          display: grid;
          place-items: center;
          border: 1px solid #52647a;
          border-radius: 8px;
          background: linear-gradient(145deg, #42536a, #1c293a);
          color: white;
          touch-action: none;
        }

        .tp-dpad-up {
          top: 0;
          left: 46px;
        }

        .tp-dpad-down {
          bottom: 0;
          left: 46px;
        }

        .tp-dpad-left {
          top: 46px;
          left: 0;
        }

        .tp-dpad-right {
          top: 46px;
          right: 0;
        }

        .tp-dpad-center {
          position: absolute;
          top: 46px;
          left: 46px;
          width: 43px;
          height: 43px;
          background: #27364a;
        }

        /* ABXY */

        .tp-face-buttons {
          position: relative;
          width: 140px;
          height: 140px;
          margin: auto;
        }

        .tp-face {
          position: absolute;
          width: 49px;
          height: 49px;
          border: 2px solid #ffffff35;
          border-radius: 50%;
          color: white;
          font-size: 17px;
          font-weight: 900;
          box-shadow: 0 5px 10px #0007;
          touch-action: none;
        }

        .tp-y {
          top: 0;
          left: 45px;
          background: #c29b25;
        }

        .tp-x {
          top: 45px;
          left: 0;
          background: #2875c5;
        }

        .tp-b {
          top: 45px;
          right: 0;
          background: #c23c4b;
        }

        .tp-a {
          bottom: 0;
          left: 45px;
          background: #299b69;
        }

        /* SHOULDERS */

        .tp-shoulders {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }

        .tp-shoulder,
        .tp-trigger {
          flex: 1;
          min-width: 0;
          height: 43px;
          border: 1px solid #4b607a;
          border-radius: 10px;
          background: linear-gradient(145deg, #3c5069, #1d2a3c);
          color: white;
          font-weight: 900;
          touch-action: none;
        }

        .tp-trigger {
          background: #253d58;
          border-color: #4d79a6;
        }

        .tp-menu-buttons {
          display: flex;
          justify-content: center;
          gap: 14px;
        }

        .tp-menu-button {
          min-width: 65px;
          padding: 9px 14px;
          border: 1px solid #53657b;
          border-radius: 20px;
          background: #2b3c52;
          color: white;
          font-size: 9px;
          font-weight: 900;
          touch-action: none;
        }

        /* FOOTER */

        .tp-footer {
          max-width: 1500px;
          margin: 14px auto 0;
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 10px;
          color: #8295ac;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: .5px;
        }

        .tp-footer > div {
          display: flex;
          align-items: center;
          gap: 7px;
        }

        .tp-status-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #bd5961;
        }

        .tp-status-dot.online {
          background: #35ce91;
          box-shadow: 0 0 9px #35ce91;
        }

        button {
          -webkit-tap-highlight-color: transparent;
          user-select: none;
        }

        button:active {
          filter: brightness(1.3);
        }

        /* RESPONSIVE */

        @media (max-width: 700px) {
          .tp-app {
            padding: 10px;
          }

          .tp-header {
            padding-bottom: 13px;
          }

          .tp-brand h1 {
            font-size: 19px;
          }

          .tp-brand span {
            font-size: 7px;
          }

          .tp-connection {
            padding: 8px;
            font-size: 8px;
          }

          .tp-mode-switch {
            width: 100%;
            justify-content: space-between;
          }

          .tp-mode-switch button {
            flex: 1;
            justify-content: center;
            padding: 10px 5px;
            font-size: 9px;
          }

          .tp-toolbar {
            gap: 9px;
          }

          .tp-layout-actions {
            width: 100%;
            justify-content: flex-end;
          }

          .tp-stage {
            height: 70vh;
            min-height: 560px;
            border-radius: 13px;
          }

          .tp-wheel {
            width: min(100%, 200px);
          }

          .tp-pedal {
            height: 220px;
          }

          .tp-pedal-content {
            padding: 12px 5px;
          }

          .tp-pedal strong {
            font-size: 11px;
          }

          .tp-pedal-percent {
            font-size: 21px;
          }

          .tp-stick {
            width: 115px;
          }

          .tp-dpad {
            transform: scale(.86);
            transform-origin: center;
          }

          .tp-face-buttons {
            transform: scale(.86);
            transform-origin: center;
          }

          .tp-footer {
            font-size: 8px;
          }
        }

        @media (max-width: 380px) {
          .tp-stage {
            min-height: 520px;
          }

          .tp-stick {
            width: 100px;
          }

          .tp-pedal {
            height: 195px;
          }

          .tp-pedal small {
            font-size: 7px;
          }
        }

        /* --------------------------------------------------
           RESPONSIVE AUTO-FIT OVERRIDES
           Scale the complete control groups to the available
           stage width and height instead of clipping them.
        -------------------------------------------------- */

        .tp-app {
          min-height: 100vh;
          min-height: 100dvh;
          padding: clamp(7px, 1.2vw, 16px);
          overflow-x: clip;
        }

        .tp-stage {
          height: clamp(300px, calc(100dvh - 255px), 760px);
          min-height: 0;
          max-height: 760px;
          isolation: isolate;
        }

        .tp-adjustable {
          transform: translate(-50%, -50%) scale(var(--tp-control-scale, 1));
          transform-origin: center;
          max-width: calc(100% - 8px);
        }

        .tp-wheel-mode {
          --tp-control-scale: 1;
        }

        .tp-joystick-mode {
          --tp-control-scale: 1;
        }

        .tp-gyro-steering {
          position: absolute;
          inset: 0;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          gap: clamp(10px, 2.5vh, 22px);
          padding: 14px;
          text-align: center;
        }

        .tp-gyro-icon {
          width: clamp(66px, 12vw, 108px);
          aspect-ratio: 1;
          display: grid;
          place-items: center;
          border-radius: 25px;
          background: #193b5b;
          color: #69baff;
        }

        .tp-gyro-steering h2 {
          margin: 0;
          font-size: clamp(17px, 3vw, 24px);
          font-weight: 900;
        }

        .tp-gyro-steering p,
        .tp-gyro-hint {
          margin: 0;
          color: #94a8bf;
          font-size: clamp(10px, 1.6vw, 13px);
        }

        .tp-gyro-meter {
          position: relative;
          width: min(80%, 420px);
          height: 13px;
          border-radius: 20px;
          background: #29394d;
        }

        .tp-gyro-center {
          position: absolute;
          left: 50%;
          top: 0;
          height: 100%;
          width: 3px;
          background: white;
        }

        .tp-gyro-indicator {
          position: absolute;
          top: 50%;
          width: 18px;
          height: 24px;
          border-radius: 7px;
          background: #40b8ff;
          transform: translate(-50%, -50%);
          transition: left 60ms linear;
        }

        .tp-gyro-value {
          color: #69baff;
          font-size: clamp(22px, 4vw, 30px);
          font-weight: 900;
        }

        .tp-gyro-calibrate {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 40px;
          padding: 9px 16px;
          border: 1px solid #426384;
          border-radius: 10px;
          background: #193b5b;
          color: white;
          font-size: 11px;
          font-weight: 800;
        }

        /* Compact laptops and tablets */
        @media (max-width: 900px) {
          .tp-stage-wheel {
            --tp-control-scale: .78;
          }

          .tp-stage-joystick {
            --tp-control-scale: .82;
          }

          .tp-stage {
            height: clamp(300px, calc(100dvh - 235px), 680px);
          }
        }

        /* Phones in portrait orientation */
        @media (max-width: 600px) {
          .tp-app {
            padding: 7px;
          }

          .tp-header {
            padding: 5px 2px 10px;
          }

          .tp-stage {
            height: clamp(285px, calc(100dvh - 225px), 620px);
            border-radius: 12px;
          }

          .tp-stage-wheel {
            --tp-control-scale: .52;
          }

          .tp-stage-joystick {
            --tp-control-scale: .68;
          }

          .tp-wheel {
            width: min(100%, 260px);
          }

          .tp-pedal {
            height: 265px;
          }

          .tp-stick {
            width: 145px;
          }

          .tp-dpad,
          .tp-face-buttons {
            transform: none;
          }

          .tp-gyro-panel {
            padding: 10px;
            gap: 8px;
          }

          .tp-gyro-actions button {
            padding: 8px 9px;
            font-size: 9px;
          }
        }

        /* Very narrow phones */
        @media (max-width: 390px) {
          .tp-stage-wheel {
            --tp-control-scale: .48;
          }

          .tp-stage-joystick {
            --tp-control-scale: .62;
          }

          .tp-brand {
            gap: 7px;
          }

          .tp-brand-icon {
            width: 37px;
            height: 37px;
          }

          .tp-brand h1 {
            font-size: 17px;
          }

          .tp-connection span {
            display: none;
          }

          .tp-mode-switch button {
            gap: 4px;
            padding: 9px 3px;
            font-size: 8px;
          }

          .tp-stage {
            height: clamp(270px, calc(100dvh - 215px), 560px);
          }
        }

        /* Landscape phones: use the available short height */
        @media (max-height: 520px) {
          .tp-app {
            padding: 5px 8px;
          }

          .tp-header {
            padding: 3px 2px 6px;
          }

          .tp-toolbar {
            margin-bottom: 7px;
            gap: 6px;
          }

          .tp-stage {
            height: max(230px, calc(100dvh - 175px));
            min-height: 0;
          }

          .tp-stage-wheel {
            --tp-control-scale: .55;
          }

          .tp-stage-joystick {
            --tp-control-scale: .58;
          }

          .tp-footer {
            margin-top: 6px;
          }
        }

        /* Keep controls usable while editing on touch screens */
        @media (pointer: coarse) {
          .tp-adjustable {
            -webkit-user-select: none;
            user-select: none;
          }

          .tp-resize button {
            min-width: 30px;
            min-height: 30px;
          }
        }


        /* Eight resize handles: drag edges for width/height and corners for both. */
        .tp-resize-handles {
          position: absolute;
          inset: -7px;
          z-index: 28;
          pointer-events: none;
        }
        .tp-resize-handle {
          position: absolute;
          width: 15px;
          height: 15px;
          border: 2px solid #fff;
          border-radius: 4px;
          background: #d99c38;
          box-shadow: 0 1px 5px #000b;
          pointer-events: auto;
          touch-action: none;
          z-index: 29;
        }
        .tp-handle-n { left: 50%; top: 0; transform: translate(-50%, -50%); cursor: ns-resize; }
        .tp-handle-s { left: 50%; bottom: 0; transform: translate(-50%, 50%); cursor: ns-resize; }
        .tp-handle-e { right: 0; top: 50%; transform: translate(50%, -50%); cursor: ew-resize; }
        .tp-handle-w { left: 50; top: 50%; transform: translate(-50%, -50%); cursor: ew-resize; }
        .tp-handle-ne { right: 0; top: 0; transform: translate(50%, -50%); cursor: nesw-resize; }
        .tp-handle-nw { left: 0; top: 0; transform: translate(-50%, -50%); cursor: nwse-resize; }
        .tp-handle-se { right: 0; bottom: 0; transform: translate(50%, 50%); cursor: nwse-resize; }
        .tp-handle-sw { left: 0; bottom: 0; transform: translate(-50%, 50%); cursor: nesw-resize; }
        .tp-stage-editing .tp-adjustable-content { overflow: visible; }

      `}</style>
    </main>
  );
}

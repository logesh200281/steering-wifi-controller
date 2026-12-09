
import sys
import time
import socketio
import vgamepad as vg

SERVER_URL = "https://steering-wifi-controller-server.onrender.com"

sio = socketio.Client(
    reconnection=True,
    reconnection_attempts=0,
    reconnection_delay=2,
    reconnection_delay_max=10,
    logger=False,
    engineio_logger=False
)

try:
    gamepad = vg.VX360Gamepad()
    print("Virtual Xbox 360 controller initialized.")

except Exception as error:
    print("Could not initialize virtual Xbox controller:", error)
    print("Check ViGEmBus installation.")
    sys.exit(1)


NEUTRAL_STATE = {
    "controllerMode": "wheel",
    "steering": 0,
    "throttle": 0,
    "brake": 0,

    "leftStickX": 0,
    "leftStickY": 0,
    "rightStickX": 0,
    "rightStickY": 0,

    "lt": 0,
    "rt": 0,

    "handbrake": False,
    "gearUp": False,
    "gearDown": False,

    "left": False,
    "right": False,
    "hazards": False,
    "lights": False,
    "horn": False,
    "camera": False,

    "a": False,
    "b": False,
    "x": False,
    "y": False,

    "lb": False,
    "rb": False,

    "l3": False,
    "r3": False,

    "start": False,
    "back": False,

    "dpadUp": False,
    "dpadDown": False,
    "dpadLeft": False,
    "dpadRight": False
}


BUTTONS = {
    "a": vg.XUSB_BUTTON.XUSB_GAMEPAD_A,
    "b": vg.XUSB_BUTTON.XUSB_GAMEPAD_B,
    "x": vg.XUSB_BUTTON.XUSB_GAMEPAD_X,
    "y": vg.XUSB_BUTTON.XUSB_GAMEPAD_Y,

    "lb": vg.XUSB_BUTTON.XUSB_GAMEPAD_LEFT_SHOULDER,
    "rb": vg.XUSB_BUTTON.XUSB_GAMEPAD_RIGHT_SHOULDER,

    "l3": vg.XUSB_BUTTON.XUSB_GAMEPAD_LEFT_THUMB,
    "r3": vg.XUSB_BUTTON.XUSB_GAMEPAD_RIGHT_THUMB,

    "start": vg.XUSB_BUTTON.XUSB_GAMEPAD_START,
    "back": vg.XUSB_BUTTON.XUSB_GAMEPAD_BACK,

    "dpadUp": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_UP,
    "dpadDown": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_DOWN,
    "dpadLeft": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_LEFT,
    "dpadRight": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_RIGHT
}


last_packet_time = time.monotonic()
connected = False


def clamp(value, minimum, maximum):
    try:
        value = float(value)

        if value != value:
            return 0.0

        return max(minimum, min(maximum, value))

    except (TypeError, ValueError):
        return 0.0


def press_or_release(name, pressed):
    button = BUTTONS[name]

    if pressed:
        gamepad.press_button(button=button)
    else:
        gamepad.release_button(button=button)


def apply_state(state):
    mode = state.get("controllerMode", "wheel")

    # WHEEL MODE
    if mode == "wheel":
        left_x = clamp(state.get("steering", 0), -1, 1)
        left_y = 0.0

        right_x = 0.0
        right_y = 0.0

        left_trigger = clamp(state.get("brake", 0), 0, 1)
        right_trigger = clamp(state.get("throttle", 0), 0, 1)

    # UNIVERSAL GAMEPAD MODE
    else:
        left_x = clamp(state.get("leftStickX", 0), -1, 1)
        left_y = clamp(state.get("leftStickY", 0), -1, 1)

        right_x = clamp(state.get("rightStickX", 0), -1, 1)
        right_y = clamp(state.get("rightStickY", 0), -1, 1)

        left_trigger = clamp(state.get("lt", 0), 0, 1)
        right_trigger = clamp(state.get("rt", 0), 0, 1)

    # Analog sticks
    gamepad.left_joystick_float(
        x_value_float=left_x,
        y_value_float=left_y
    )

    gamepad.right_joystick_float(
        x_value_float=right_x,
        y_value_float=right_y
    )

    # Analog triggers
    gamepad.left_trigger(
        value=int(left_trigger * 255)
    )

    gamepad.right_trigger(
        value=int(right_trigger * 255)
    )

    # Standard Xbox buttons
    button_states = {
        "a": state.get("a", False) or state.get("gearUp", False),
        "b": state.get("b", False) or state.get("handbrake", False),
        "x": state.get("x", False) or state.get("gearDown", False),
        "y": state.get("y", False) or state.get("hazards", False),

        "lb": state.get("lb", False) or state.get("left", False),
        "rb": state.get("rb", False) or state.get("right", False),

        "l3": state.get("l3", False),
        "r3": state.get("r3", False) or state.get("camera", False),

        "start": state.get("start", False) or state.get("lights", False),
        "back": state.get("back", False) or state.get("horn", False),

        "dpadUp": state.get("dpadUp", False),
        "dpadDown": state.get("dpadDown", False),
        "dpadLeft": state.get("dpadLeft", False),
        "dpadRight": state.get("dpadRight", False)
    }

    for name, pressed in button_states.items():
        press_or_release(name, pressed)

    gamepad.update()


def release_all():
    try:
        apply_state(NEUTRAL_STATE)
        print("All controller inputs released.")

    except Exception as error:
        print("Release error:", error)


@sio.event
def connect():
    global connected

    connected = True

    print("")
    print("================================")
    print(" CONNECTED TO TRUCKPILOT SERVER")
    print("================================")

    release_all()


@sio.event
def disconnect():
    global connected

    connected = False

    print("Disconnected from server.")
    release_all()


@sio.event
def connect_error(data):
    print("Connection error:", data)


@sio.on("controller:input")
def on_controller_input(state):
    global last_packet_time

    if not isinstance(state, dict):
        return

    try:
        last_packet_time = time.monotonic()
        apply_state(state)

    except Exception as error:
        print("Input error:", error)
        release_all()


def watchdog():
    global last_packet_time

    while True:
        time.sleep(0.1)

        if not connected:
            continue

        if time.monotonic() - last_packet_time > 1.0:
            release_all()
            last_packet_time = time.monotonic()


def main():
    print("")
    print("================================")
    print("   TRUCKPILOT UNIVERSAL BRIDGE")
    print("================================")
    print("Backend:", SERVER_URL)
    print("Connecting...")

    try:
        sio.connect(
            SERVER_URL,
            transports=["websocket"],
            auth={"role": "bridge"},
            wait_timeout=60
        )

        print("Bridge connected successfully.")

        watchdog()

    except KeyboardInterrupt:
        print("Stopping bridge...")

    except Exception as error:
        print("Bridge error:", error)

    finally:
        release_all()

        if sio.connected:
            sio.disconnect()

        print("Bridge stopped.")


if __name__ == "__main__":
    main()

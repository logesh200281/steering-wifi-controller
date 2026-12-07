
import sys
import time
import socketio
import vgamepad as vg

# =====================================================
# RENDER BACKEND CONFIGURATION
# =====================================================

SERVER_URL = "https://steering-wifi-controller-server.onrender.com"

# =====================================================
# INITIALIZE SOCKET.IO CLIENT
# =====================================================

sio = socketio.Client(
    reconnection=True,
    reconnection_attempts=0,
    reconnection_delay=2,
    reconnection_delay_max=10,
    logger=False,
    engineio_logger=False
)

# =====================================================
# INITIALIZE VIRTUAL XBOX CONTROLLER
# =====================================================

try:
    gamepad = vg.VX360Gamepad()
    print("Virtual Xbox 360 controller initialized.")

except Exception as error:
    print("ERROR: Could not initialize virtual Xbox controller.")
    print(error)
    print("Check that ViGEmBus is installed.")
    sys.exit(1)

# =====================================================
# CONTROLLER BUTTON MAPPING
# =====================================================

BUTTONS = {
    "handbrake": vg.XUSB_BUTTON.XUSB_GAMEPAD_B,
    "gearUp": vg.XUSB_BUTTON.XUSB_GAMEPAD_A,
    "gearDown": vg.XUSB_BUTTON.XUSB_GAMEPAD_X,
    "left": vg.XUSB_BUTTON.XUSB_GAMEPAD_LEFT_SHOULDER,
    "right": vg.XUSB_BUTTON.XUSB_GAMEPAD_RIGHT_SHOULDER,
    "hazards": vg.XUSB_BUTTON.XUSB_GAMEPAD_Y,
    "lights": vg.XUSB_BUTTON.XUSB_GAMEPAD_START,
    "horn": vg.XUSB_BUTTON.XUSB_GAMEPAD_BACK,
    "camera": vg.XUSB_BUTTON.XUSB_GAMEPAD_RIGHT_THUMB,
}

# =====================================================
# DEFAULT CONTROLLER STATE
# =====================================================

NEUTRAL_STATE = {
    "steering": 0.0,
    "throttle": 0.0,
    "brake": 0.0,
    "handbrake": False,
    "gearUp": False,
    "gearDown": False,
    "left": False,
    "right": False,
    "hazards": False,
    "lights": False,
    "horn": False,
    "camera": False,
}

last_packet_time = time.monotonic()
connected = False

# =====================================================
# HELPER FUNCTIONS
# =====================================================

def clamp(value, minimum, maximum):
    try:
        value = float(value)

        if value != value:  # NaN check
            return 0.0

        return max(minimum, min(maximum, value))

    except (TypeError, ValueError):
        return 0.0


def release_all():
    global last_packet_time

    try:
        apply_state(NEUTRAL_STATE)
        print("Controller inputs released.")

    except Exception as error:
        print("Release error:", error)


# =====================================================
# APPLY INPUTS TO VIRTUAL XBOX CONTROLLER
# =====================================================

def apply_state(state):
    steering = clamp(
        state.get("steering", 0),
        -1.0,
        1.0
    )

    throttle = clamp(
        state.get("throttle", 0),
        0.0,
        1.0
    )

    brake = clamp(
        state.get("brake", 0),
        0.0,
        1.0
    )

    # Steering
    gamepad.left_joystick_float(
        x_value_float=steering,
        y_value_float=0.0
    )

    # Accelerator
    gamepad.right_trigger(
        value=int(throttle * 255)
    )

    # Brake
    gamepad.left_trigger(
        value=int(brake * 255)
    )

    # Buttons
    for name, button in BUTTONS.items():

        if state.get(name, False):
            gamepad.press_button(button=button)

        else:
            gamepad.release_button(button=button)

    # Update virtual controller
    gamepad.update()


# =====================================================
# SOCKET.IO EVENTS
# =====================================================

@sio.event
def connect():
    global connected

    connected = True

    print("")
    print("======================================")
    print(" CONNECTED TO RENDER BACKEND")
    print("======================================")

    release_all()


@sio.event
def disconnect():
    global connected

    connected = False

    print("")
    print("DISCONNECTED FROM RENDER BACKEND")

    release_all()


@sio.event
def connect_error(data):
    print("Connection error:", data)


# =====================================================
# RECEIVE CONTROLLER INPUT FROM RENDER
# =====================================================

@sio.on("controller:input")
def on_controller_input(state):
    global last_packet_time

    if not isinstance(state, dict):
        return

    try:
        last_packet_time = time.monotonic()

        apply_state(state)

    except Exception as error:
        print("Controller input error:", error)
        release_all()


# =====================================================
# WATCHDOG
# RELEASE INPUTS IF CONNECTION OR DATA STOPS
# =====================================================

def watchdog():
    global last_packet_time

    while True:
        time.sleep(0.1)

        if not connected:
            continue

        if time.monotonic() - last_packet_time > 1.0:
            release_all()

            # Avoid repeated release messages.
            last_packet_time = time.monotonic()


# =====================================================
# START BRIDGE
# =====================================================

def main():

    print("")
    print("======================================")
    print("     ETS2 WIFI CONTROLLER BRIDGE")
    print("======================================")

    print("Backend:", SERVER_URL)
    print("Status: Connecting...")
    print("")

    try:

        sio.connect(
            SERVER_URL,
            transports=["websocket"],
            auth={
                "role": "bridge"
            },
            wait_timeout=60
        )

        print("Bridge connection established.")

        watchdog()

    except KeyboardInterrupt:

        print("")
        print("Stopping controller bridge...")

    except Exception as error:

        print("")
        print("BRIDGE ERROR:")
        print(error)

    finally:

        release_all()

        if sio.connected:
            sio.disconnect()

        print("Bridge stopped.")
        print("All controller inputs released.")


# =====================================================
# RUN
# =====================================================

if __name__ == "__main__":
    main()

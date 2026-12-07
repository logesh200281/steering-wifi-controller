"""
Receives controller state from the Node.js server over localhost UDP and
exposes it as an Xbox 360 controller through vgamepad / ViGEmBus.
"""
import json
import socket
import time
import sys

try:
    import vgamepad as vg
except ImportError:
    print("Missing dependency. Run: py -m pip install -r bridge/requirements.txt")
    sys.exit(1)

HOST = "127.0.0.1"
PORT = 41235
STALE_AFTER = 1.0

gamepad = vg.VX360Gamepad()
sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
sock.bind((HOST, PORT))
sock.settimeout(0.1)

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

def apply_state(s):
    steering = max(-1.0, min(1.0, float(s.get("steering", 0))))
    throttle = max(0.0, min(1.0, float(s.get("throttle", 0))))
    brake = max(0.0, min(1.0, float(s.get("brake", 0))))

    gamepad.left_joystick_float(x_value_float=steering, y_value_float=0.0)
    gamepad.right_trigger(value=int(throttle * 255))
    gamepad.left_trigger(value=int(brake * 255))

    for name, button in BUTTONS.items():
        if s.get(name, False):
            gamepad.press_button(button=button)
        else:
            gamepad.release_button(button=button)
    gamepad.update()

def release_all():
    apply_state({})

print("ETS2 virtual Xbox bridge is running.")
print("Keep this window open. Press Ctrl+C to stop.")
last_packet = time.monotonic()
last_state = {}

try:
    while True:
        try:
            data, _ = sock.recvfrom(8192)
            last_state = json.loads(data.decode("utf-8"))
            last_packet = time.monotonic()
            apply_state(last_state)
        except socket.timeout:
            if time.monotonic() - last_packet > STALE_AFTER:
                release_all()
                last_packet = time.monotonic()
except KeyboardInterrupt:
    print("\nStopping bridge and releasing controller inputs...")
finally:
    release_all()
    sock.close()

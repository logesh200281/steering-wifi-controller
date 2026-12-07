# Roadlink ETS2 — Wi-Fi Mobile Controller

A local-network controller: Android/iPhone browser → React dashboard → Node.js Socket.IO server → localhost UDP → Python `vgamepad` bridge → virtual Xbox 360 controller → Euro Truck Simulator 2.

## What you need

- Windows 10/11 PC and phone on the **same Wi-Fi network**.
- Node.js 18+ (20 LTS recommended).
- Python 3.10+.
- ViGEmBus-compatible virtual gamepad driver and the Python `vgamepad` package.
- ETS2 configured to accept an Xbox/game controller.

> Driver note: `vgamepad` relies on the ViGEm virtual gamepad driver. The original ViGEmBus project has been retired. Use a trusted, compatible installation source and install drivers at your own discretion. If the virtual device does not appear, do not download drivers from random websites.

## 1. Install dependencies on the PC

Open PowerShell in this project folder:

```powershell
npm install
py -m venv .venv
.\.venv\Scripts\Activate.ps1
py -m pip install -r bridge\requirements.txt
```

If PowerShell blocks activation, use this in the current terminal:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

Install a compatible ViGEmBus driver before running the Python bridge. Reboot Windows if the driver installer requests it.

## 2. Start all three parts

Use **three PowerShell windows**, all opened in the project folder.

**Window 1 — Node controller server**
```powershell
npm run server
```

**Window 2 — Python virtual Xbox bridge**
```powershell
.\.venv\Scripts\Activate.ps1
py bridge\bridge.py
```

**Window 3 — React web app**
```powershell
npm run dev
```

The Vite terminal prints a Network URL similar to `http://192.168.1.20:5173`.
Open that address on your phone. The server runs on port `3001`; the bridge uses localhost UDP port `41235`.

If Windows Firewall asks, allow Node.js on **Private networks**. Do not expose these ports to public networks or forward them on your router.

## 3. Connect to ETS2

1. Keep all three terminal windows running.
2. Connect phone and PC to the same Wi-Fi.
3. Open the Vite Network URL on your phone.
4. Wait for the top-right status to say **PC CONNECTED**.
5. In Windows, open `joy.cpl` (Win+R → `joy.cpl`) and check that an Xbox 360 controller appears. You may need to install the compatible virtual bus driver first.
6. Start ETS2 → Options → Controls.
7. Set controller type to gamepad/controller (wording varies by game version).
8. Bind the virtual Xbox axes and buttons as described below. ETS2 may need a restart after the virtual controller first appears.

## 4. Suggested ETS2 bindings

The bridge presents a standard Xbox 360 controller. Bind controls inside ETS2 rather than assuming the game has a universal default mapping.

| Mobile control | Virtual Xbox output | Bind in ETS2 |
|---|---|---|
| Steering | Left stick X | Steering axis |
| Accelerator | Right trigger (RT) | Acceleration |
| Brake | Left trigger (LT) | Brake |
| Handbrake | B | Parking brake |
| Gear up | A (brief press) | Shift up |
| Gear down | X (brief press) | Shift down |
| Left indicator | LB | Left indicator |
| Right indicator | RB | Right indicator |
| Hazards | Y | Hazard warning |
| Lights | Start | Lights (if supported by binding) |
| Horn | Back | Horn |
| Camera | Right-stick click | Change camera (if supported) |

Some ETS2 versions or controller profiles may not expose every function in the same way. Reassign any button from the game's Controls screen. The lights/camera button mappings are suggestions and can be changed.

## 5. Steering modes

- **TOUCH:** drag the steering wheel around its center. Release returns steering to center.
- **GYRO:** tap GYRO and grant motion permission. Tilt left/right to steer.
- Tap **CALIBRATE CENTER** while holding the phone in your normal driving position.
- Gyroscope access may require a secure context (HTTPS) on some mobile browsers. Touch mode works over the local HTTP address.

## Troubleshooting

**Phone says WAITING FOR PC**
- Check both devices are on the same Wi-Fi.
- Confirm `npm run server` is running.
- Allow Node.js through Windows Firewall on Private networks.
- Open the Vite Network URL, not `localhost`, on the phone.

**No Xbox controller in `joy.cpl`**
- Confirm the virtual gamepad bus driver is installed and supported.
- Run the bridge using the project's virtual environment.
- Check the bridge terminal for Python errors.

**Controller connects but ETS2 does not respond**
- Check the virtual device in `joy.cpl` first.
- Bind the axes/buttons manually in ETS2 Controls.
- Disconnect other gamepads temporarily to avoid selecting the wrong device.
- Try restarting ETS2 after the virtual controller is running.

**Inputs stick**
- The bridge releases all controls when no packet arrives for one second.
- The Node server sends neutral input when the phone disconnects.
- Stop the bridge with Ctrl+C; it sends a final neutral state.

## Network and safety notes

This is intended for a trusted home LAN. The development server and Socket.IO server have no authentication or encryption. Do not port-forward them or use them on public/shared Wi-Fi. The app sends only controller input; it does not read game memory or modify game files.

## Project structure

```text
ets2-wifi-controller/
├── bridge/
│   ├── bridge.py
│   └── requirements.txt
├── server/
│   └── index.js
├── src/
│   ├── App.jsx
│   ├── main.jsx
│   └── style.css
├── .env.example
├── index.html
├── package.json
├── vite.config.js
└── README.md
```

## Customization

- Change server port: set `PORT` before `npm run server`.
- Change UDP port: set `UDP_PORT` for Node and `PORT` in `bridge.py` to the same value.
- Button mapping: edit `BUTTONS` in `bridge.py`.
- Sensitivity: change `/30` in the gyroscope calculation in `src/App.jsx`.

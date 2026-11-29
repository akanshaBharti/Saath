# Saath prototype

Saath is a voice-first location safety assistant for India. This hackathon prototype is a browser-based React + Vite mobile experience so judges can open it immediately without Android Studio, a simulator, or native build tools. It includes demo authentication, first-run setup, fictional contact numbers, contact selection, working Trusted people and Activity tabs, armed voice mode, English/Hindi/Hinglish recipient matching, browser location capture, a WhatsApp handoff demo, a sharing timer, and voice stop-sharing. The WhatsApp connection is represented as a no-key demo connector.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000 for the browser preview. The UI is sized and styled as a mobile app, and browser speech recognition is enabled where the browser supports it. The demo command remains available as a reliable fallback for judge presentations.

## Run with Docker

```bash
docker compose up --build
```

Open http://localhost:3000. The app does not require an `.env` file or secret keys.

## Judge demo script

1. If the app has already been used, click the small `↻` button in the Home header to restart the demo. A fresh browser opens directly at authentication setup.
2. Enter the prefilled demo number `9876543210`, choose `Send demo code`, and verify with OTP `123456`.
3. Choose Hindi or Hinglish, continue, import the four fictional contacts, select `Didi` and `Amma`, then connect the three demo tools.
4. On Home, click `Arm Saath` and say: `मेरी live location दीदी को 5 minute के लिए भेजिए` or `send my current location to Didi for 5 minutes`. Saath waits for the location phrase, contact, and explicit duration, then waits for 2 seconds of silence before sending; it never silently falls back to 30 minutes. Corrections such as `Amma ko nahi, Didi ko 5 minute ke liye bhejo` resolve to Didi. In browsers without speech recognition, click `Run demo command` for the English happy path.
5. Allow location when prompted. The Home card should show only the recipient and the live-location handoff, then `Stop sharing` should end it. If a judge browser blocks location, use the clearly labeled fictional `Use demo location` fallback. The Activity tab records the handoff and remains after a browser refresh.
6. Open Trusted people to add/remove contacts. To show safe clarification, select both Asha contacts, say `Hey Saath, send my live location to Asha for 30 minutes`, then listen for Saath to speak the candidate names and say `Asha Sharma` when it asks for clarification. Name mismatches, missing durations, and unknown contacts are handled by voice; browsers without speech output keep the visual clarification fallback.
7. To test expiry quickly, start a request for `1 minute`, wait for the timer to end, and show `Location sharing expired` in Activity. A denied location permission can be retried with `Try again`.

## Reset instructions

From Home, click the small `↻` button in the header. It clears authentication, setup choices, selected contacts, and Activity history, then returns to demo authentication. The reset is local to the current browser; it does not contact a backend.

## Clean Docker verification

```bash
docker compose down --volumes --remove-orphans
docker compose build --no-cache
docker compose up -d
curl -fsS http://localhost:3000/ >/dev/null
docker compose down --volumes --remove-orphans
```

The prototype intentionally excludes real authentication/SMS, real phone contacts, the real WhatsApp API, background voice activation while closed, and production backend/cloud security infrastructure.

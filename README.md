# Codex Office

![Codex Office banner](./github_banner.png)

Codex Office turns local Codex sessions into animated characters in a small Three.js office. Agents walk to a desk while working and visually indicate approval requests, completion, and errors. All session data stays on your machine.

## Features

- Angular 21 and Three.js
- Two animated GLB characters and standing desks
- Live task status, runtime, current action, and activity log
- Local Codex lifecycle integration through project hooks
- Demo mode and a responsive UI

## Run locally

Requires Node.js 22 or newer and npm.

```powershell
npm install
npm run dev
```

Open `http://localhost:4200`. For a production build served at `http://127.0.0.1:4600`, run `npm start`.

## Connect Codex

1. Start Codex Office with `npm run dev` or `npm start`.
2. Open a new Codex session in this repository.
3. Run `/hooks`, review `.codex/hooks.json`, and trust the project hooks.
4. Restart the Codex session if requested, then submit a task.

The hooks send lifecycle events only to the local bridge at `127.0.0.1:4600`. If the bridge is unavailable, Codex continues normally. The details panel shows prompts, tool activity, and short event summaries; common credential patterns are masked.

Use **Start demo** to explore the UI without a Codex session. Drag to rotate the camera, scroll to zoom, and click an agent for details.

## Commands

```powershell
npm run dev    # frontend with live reload and local bridge
npm start      # production build and local server
npm run build
npm test
```

Set `CODEX_OFFICE_PORT` to change the server port. During development, update `proxy.conf.json` to match.

## Copyright and attribution

Assets from [Poly Pizza](https://poly.pizza/).

No project license is currently included. Confirm the applicable asset licenses and add the intended project license before treating this repository as open source.

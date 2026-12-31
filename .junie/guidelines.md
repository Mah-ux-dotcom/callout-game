# Guidelines for Junie on Callout

Callout is a two-player booth game: the Caller's phone shows the enemy zone, and the Striker at the big screen hits it. Follow these rules for every task.

## Rules that must never break

1. **The server is the referee.** Only the Caller's phone may receive the target zone. Never send the target to the big screen (`/screen.html`) or put it in its page data, even hidden. `test/server.test.mjs` checks this on every frame.
2. **Zero dependencies.** Don't add npm packages or CDN scripts. Use Node.js built-ins on the server and plain browser JavaScript in `public/js/`.
3. **Tests pass before you finish.** Run `npm test`. Add a test for any new game rule in `test/engine.test.mjs`.

## Where things live

- `public/js/engine.js`: game rules (phases, scoring, combos, friendly fire). Shared by the server and solo mode, so keep it free of DOM code.
- `server/server.js`: HTTP server, rooms, server-sent events.
- `public/js/screen.js`, `caller.js`, `solo.js`: the three views. `ui.js` holds shared helpers, including sound (`blip`) and the Sound On/Off setting.

## Style

- ES modules, `const` by default, 2-space indent, double quotes, as in the existing files.
- Short functions with a one-line comment saying why, not what.
- Booth-first UI: big readable text, works with sound off, no tiny tap targets.
- Use `localStorage` only for small per-device settings, inside `try/catch`.

## When you finish a task

Summarise what you changed and which files, confirm `npm test` passes, and add one line to the "Who built what" table in `AI_SHOWCASE.md`.

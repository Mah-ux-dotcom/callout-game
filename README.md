# Callout

**A two-player booth game about esports comms.** The Caller holds a phone that shows the radar but has no controls. The Striker has the controls on the big screen but can't see the enemy. Words are the only link between them.

It is an entry to the Cloud9 x JetBrains "Sky's the Limit" hackathon, Category 3: Event Mini Game.

**Play it live:**

- Big screen: https://callout-game.onrender.com/screen.html
- Solo practice: https://callout-game.onrender.com/solo.html

It's hosted on a free plan, so the first visit after a quiet spell can take about a minute to wake up.

## Why it fits a booth

- **Quick to start:** it takes 10 seconds. The Caller scans a QR code on the big screen, with no app and no account.
- **Short rounds:** a match lasts 90 seconds, so the queue keeps moving. Kiosk mode goes back to the lobby on its own after each match.
- **Fun to watch:** the crowd hears the shouting and sees the hits land.
- **About real teamwork:** it rewards what makes pro teams win, which is short, clear callouts under pressure.

## How a match plays

| Phase | Map | Twist |
| --- | --- | --- |
| 1. Warm-up | 3×3 zones | Learn the callouts: Sky, Nest, Tower, Long, Mid… |
| 2. Rotate | 3×3 | Targets disappear faster |
| 3. Expand | 4×3 | New zone names, ×1.5 points |
| 4. Friendly fire | 4×3 | The Caller sees a teammate, and hitting it costs 150 |
| 5. Overtime | 4×4 | Sixteen zones, ×2 points |

- **Scoring:**
  - Faster calls score more.
  - A streak builds a combo, up to ×8.
  - A wrong zone costs 25 and breaks the combo.
- **After the match:** the duo gets a rank (Radio Silent → Comms Online → In Sync → Shotcaller → Clutch Duo), a result card they can save as a PNG, and a place on today's leaderboard.
- **Solo practice:** a synthetic voice is the Caller, and you strike by ear. There is an optional text cue for noisy halls or players who can't hear the voice.

## Fair by design

The match runs on the server. The big screen never receives the enemy's position, only the Caller's phone does. Tests check this on every frame (`test/engine.test.mjs`, `test/server.test.mjs`).

## Run it

You need Node 20 or newer. There are no dependencies to install.

```bash
npm start            # http://localhost:8787
npm test             # engine + server tests
```

- **Big screen:** open `/screen.html`, or `/screen.html?kiosk` for a booth.
- **Caller:** scan the QR code, or open `/caller.html` and type the code.
- **Solo:** open `/solo.html`.

**Deploy:** any Node host works. `render.yaml` sets it up on Render as a free web service with a health check at `/healthz`. The `keep-awake` workflow pings it only while judges may be playing. To turn it on, put the public URL in `.github/ping-url.txt`.

**At the booth:** the Caller's phone screen stays on during a match. The big screen plays short synthesized sounds for hits and misses, with no audio files, and they switch on with the Start click. The lobby shows today's top duos to draw in the next pair.

## Layout

```
public/js/engine.js   match rules (pure, shared by server and solo mode)
server/server.js      rooms, Server-Sent Events, the authoritative game loop
public/               big screen, caller phone, solo practice, result card
test/                 engine and server tests
```

## How it was built: an AI-assisted workflow

The full story, including who built what and where the AI got it wrong, is in **[AI_SHOWCASE.md](AI_SHOWCASE.md)**. Junie follows the project rules in [`.junie/guidelines.md`](.junie/guidelines.md).

Callout was made by one developer, Alhaji Mahmoud Fawaz, directing AI tools and checking their work. He was honest about which tool did what:

- **Planning and the core build:** an AI assistant (Claude) helped with the idea research, the game design, the engine, the server and the tests. Before building, the research looked at past winners so the game would be different from them. The first idea, a reaction game, was dropped because last year's winner had one.
- **JetBrains WebStorm with Junie:** the project is opened and maintained in **WebStorm**, which is where `.idea/` comes from. The big screen's **Sound: On/Off** button was given to **Junie**, JetBrains' coding agent, as a single task: add the toggle, remember the choice safely in `localStorage`, make every sound respect it, keep the code style, and run the tests. Junie changed `public/screen.html`, `public/js/screen.js` and `public/js/ui.js`, and the change was committed and pushed from WebStorm (commit `609ee86`).
- **Checked, not trusted:** every AI change goes through the same checks. That means `npm test` (17 tests, including the rule that the big screen never receives the enemy's position, the keyboard mappings, and a check that no page imports a missing file) and a scripted browser run of two players. For Junie's first change, the check confirmed that sound off means zero sounds, sound on means sounds again, and the choice survives a reload.
- **Audits after each milestone** caught real problems that were then fixed:
  - Ranks were tuned for bots, not people.
  - A score popup covered the Caller's zone name.
  - The phone screen dimmed mid-match.
  - "Today's" leaderboard was really all-time.

## Credits

- The QR codes use [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase, under the MIT licence (`public/js/vendor/qrcode.LICENSE`).

## Licence

MIT. See [LICENSE](LICENSE).

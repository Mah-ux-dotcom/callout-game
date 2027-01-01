# How Callout was built with AI

Callout is a two-player booth game for Cloud9 events. It was made by one developer, Alhaji Mahmoud Fawaz, with AI tools doing most of the typing. This file explains the workflow honestly: what the AI did, what JetBrains' Junie did, how every change was checked, and where the AI got it wrong.

## The workflow in one picture

```
Idea research ──> Design rules ──> Build in small steps ──> Check ──> Audit ──> Fix ──> Ship
   (Claude)          (human)        (Claude / Junie)      (tests +    (human +    │
                                                            browser)    Claude)    └─> repeat each milestone
```

The developer acts as director and reviewer: he sets the rules, the AI writes the code, and nothing ships until the checks pass.

## 1. Research before code

Before writing anything, Claude researched past Cloud9 × JetBrains winners. The first idea was a solo reaction game, and it was **dropped** because last year's winner already had one. The new brief came from asking what pro teams win on that booth games never test. The answer was communication, so Callout makes two players talk to win.

## 2. Rules the AI had to follow

These went into every request and are now in [`.junie/guidelines.md`](.junie/guidelines.md) so Junie follows them too:

- **The server is the referee.** Only the Caller's phone is ever told the target. The big screen must never receive it, not even hidden in the page's data.
- **Zero dependencies.** Plain Node.js and browser code, nothing to install, so the booth can run it on any machine.
- **Every rule has a test.** A change isn't done until `npm test` passes.
- **Made for a noisy booth:** big text, sound that can be turned off, phones that don't sleep mid-match.

## 3. Who built what

| Part | Built by | How it was checked |
|---|---|---|
| Game engine: phases, scoring, combos, friendly fire | Claude | Automated tests (`npm test`) |
| Server with live updates (server-sent events) | Claude | Tests, plus a live run with 6 hits in a row over the internet |
| Caller's phone radar, big screen, solo practice, kiosk mode | Claude | Scripted browser runs with two simulated players |
| **Sound On/Off switch on the big screen** | **Junie in WebStorm** | Browser check: off means zero sounds, on means sounds again, and the choice survives a reload |
| **Big-screen high-contrast mode toggle** | **Junie in WebStorm** | `npm test` and review of saved setting and screen-only palette |
| **Keyboard play on the big screen: keys 1–9 for the top-left 3×3, Q–U for the other zones, a key label in the corner of each zone, and a lobby that fits a 1080p screen** (two Junie tasks) | **Junie in WebStorm** | Unit tests of the 3×3, 4×3 and 4×4 mappings, plus a browser run that scored four hits in a row with the keyboard alone |
| **Big-screen lobby: three-step How to play card** | **Junie in WebStorm** | `npm test` and review of large-type responsive layout |
| Project setup, review, commits and pushes | Developer, in WebStorm | — |

Each Junie task was one short written brief, with the rules in `.junie/guidelines.md` applied every time. The first was the sound switch: add the toggle, remember the choice safely in `localStorage`, make every sound respect it, keep the code style, and run the tests. Junie changed three files (`public/screen.html`, `public/js/screen.js`, `public/js/ui.js`). The change was reviewed and pushed from WebStorm as commit `609ee86`.

## 4. Where the AI got it wrong, and how it was caught

An audit after each milestone found real problems that tests alone didn't:

| Problem | How it was found | Fix |
|---|---|---|
| Ranks were tuned to a bot's speed, so humans always got the lowest rank | Playing it as a person | Ranks rescaled to human scores (8k / 18k / 30k / 45k) |
| A score popup covered the zone name on the Caller's phone | Screenshot of the phone view | Popup moved to the bottom of the phone screen |
| The Caller's phone dimmed and locked in the middle of a match | Thinking through a real booth | Screen wake lock while a match runs |
| "Today's" leaderboard actually showed all-time scores | Reading the code during the audit | Leaderboard now resets each day |
| The keyboard brief was written without noticing the game already had keys for all 16 zones, so Junie's first keyboard change left the bigger maps unreachable by keyboard | Reviewing Junie's diff | A second Junie task restored every zone and added on-screen key labels |
| Junie's keyboard commit left out its new file, `keyboard.js`: it worked on the developer's PC but broke the live big screen | Pulling the commit into a clean copy during the audit | File committed within minutes, and a new test now fails if any page imports a file that isn't in the repository |
| Junie's summary said tests covered the key mappings, but no such test existed | Checking the claim against the test folder | The tests were written, so the claim is now true |

## 5. What made the workflow work

- **Small, testable steps.** Each request was one feature with a check attached, never "build the whole game".
- **The fairness rule lives in a test, not a prompt.** A prompt can be forgotten; a test fails every time someone breaks the rule.
- **Honest credit.** This file and the README say exactly which tool did what.

## Try it

- Big screen: https://callout-game.onrender.com/screen.html
- Code: this repository (MIT licence). Run `npm test` for the 17 tests.

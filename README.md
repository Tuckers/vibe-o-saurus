# Vibe-o-saurus

Chaotic multiplayer draw-and-guess. Svelte 5 front end, one Cloudflare Worker, and one Durable Object per room.

## How it plays

- Someone creates a room and shares the 5-letter code (or the URL). The host picks rounds and draw time.
- Each turn the drawer picks 1 of 3 words (auto-picked after 30s), then draws with brush, eraser, fill bucket, 4 sizes, 16 colors, undo and clear.
- Guessers see a keycap per letter. Hint letters are revealed at 50% and 75% of the time on longer words.
- **Spelling is lenient**: case, spaces and punctuation are ignored, plurals are OK, and 1–3 typos are forgiven depending on word length. A guess that is itself a *different* dictionary word (e.g. "horse" for "house") must be exact. Near misses get a private "SO close!" nudge.
- **Wrong guesses** get splattered across everyone's screen in huge letters.
- **Correct guesses** are never shown. The guesser gets 100–500 points by speed (plus a first-guess bonus), and the drawer earns 30% of each.
- Up to 32 players per room. A turn ends early only once every connected guesser has it right; otherwise it runs until the timer is up.
- **Inactive players**: after 60s without any input a player is marked 💤. The host can boot them (anyone can boot an inactive host), so they stop holding up the turn. Booted players can rejoin with a fresh score.
- **Kid mode**: a switch on the name screen, chosen before joining and fixed during play. They pick from short, easy words (5 letters or fewer) when they draw, and get a free power-up when each round starts and another after they finish drawing. The setting is remembered on the device, and a 🧸 shows next to their name.
- **Talk to guess**: tap 🎤 and say your guesses. Each one is sent when you pause, and the keyboard never opens. It uses the browser's speech recognition, so it needs HTTPS (or localhost), and the button is hidden where that isn't supported. The mic switches itself off when you get the word or the turn ends.
- **Small screens**: while the on-screen keyboard is open, the room shrinks to the picture, the word, the clock and the guess box so they all stay visible.
- **Sound effects** are synthesized in the browser (no audio files). 🔊 in the header mutes them, and the choice is remembered.
- Everyone's cursor is live on everyone's screen. Positions are mapped relative to the canvas, so they line up on any screen size.

## Develop

```bash
npm install
npm run dev        # Vite + the Worker + the Durable Object, all local via @cloudflare/vite-plugin
```

Open http://localhost:5173 in several tabs. Each tab is a separate player (the identity lives in sessionStorage).

```bash
npm run check      # svelte-check
```

## Deploy

```bash
npx cf login       # first time only
npm run deploy     # vite build && cf deploy
```

Worker config lives in `cloudflare.config.ts` (the new `cf` config format; there is no `wrangler.jsonc`).

## Layout

| Path | What |
| --- | --- |
| `worker/index.ts` | Routes `/api/room/:code/ws` to the room's Durable Object; everything else is static assets |
| `worker/room.ts` | `Room` Durable Object: players, turn/round flow, timers, scoring, draw-op log, relays |
| `worker/words.ts` | Word list |
| `shared/protocol.ts` | Client/server message types |
| `shared/fuzzy.ts` | Lenient guess matching (edit distance + plural handling) |
| `src/lib/game.svelte.ts` | Client game store (WebSocket, reconnects, reactive state) |
| `src/lib/sfx.svelte.ts` | Synthesized sound effects and the mute setting |
| `src/lib/voice.svelte.ts` | Speech recognition for spoken guesses |
| `src/lib/viewport.svelte.ts` | Tracks the visible area and the on-screen keyboard |
| `src/lib/draw.ts` | Canvas rendering, flood fill, replay |
| `src/components/` | Home, KidToggle, Room, GuessBar, Canvas, Toolbar, Players, StageOverlay, Chaos (cursors, floating guesses, banners) |

Game state is kept in memory in the Durable Object while anyone is connected. When the last player leaves, the room resets.

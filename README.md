# Chess Tactical Arena

**Chess Tactical Arena (CTA)** is a turn-based tactical chess game that combines familiar chess-piece movement with unit health, combat abilities, status effects, and tactical team-building.

It is built with **vanilla JavaScript (ES modules)** and **Canvas**, with no runtime framework or third-party package dependencies. The project is designed as an installable, offline-capable Progressive Web App (PWA).

> The repository contains the public-facing game implementation and its supporting assets. Internal design documents and development-only planning material are intentionally not included in this README.

## Overview

CTA keeps the recognizable chessboard and piece roles, but changes the objective and decision-making layer. Units have health, can use abilities, and can interact through combat effects. A match is therefore about more than controlling squares: positioning, timing, survivability, ability selection, and team composition all matter.

The game uses deterministic combat resolution. Outcomes are governed by the game rules and selected actions rather than random combat rolls.

## Features

### Match modes

- **Campaign** — progress through a sequence of levels with selectable difficulty.
- **Custom match** — configure a match and its starting conditions.
- **Hot-seat** — play a local two-player match by sharing one device.
- **Random Skill** — play a match with randomized ability choices.
- **Tutorial** — learn the basic controls and match flow.
- **Tactical lessons** — solve focused situations designed to teach specific strategic ideas.

### Tactical gameplay

- Chess-inspired movement on an 8×8 board.
- Unit health and damage values.
- Basic and special abilities with individual cooldowns.
- Defensive, offensive, healing, movement, area, and control effects.
- Status effects that can change how units interact.
- Unit promotion based on combat progress.
- Match-ending conditions involving the King and total team health.
- Sudden Death pressure that changes the playable area as a match progresses.
- Optional turn timers and in-game chat.

### Loadouts and customization

- Configure unit abilities and team formations.
- Choose from available loadout presets.
- Validate loadouts against common tactical threats.
- Unlockable piece variants and board skins.
- Custom match settings for different play styles.

### Progression and review

- Daily and special missions.
- Points and rank progression.
- Match statistics.
- Saved match replays.
- Move annotations in match history and replay review.
- Tactical tips that evaluate the current position and suggest a useful action.
- An in-game encyclopedia covering units, abilities, statuses, and strategy.

### Interface and device options

- Responsive portrait and landscape layouts.
- Board and piece visual assets in SVG format.
- Sound effects and background music.
- Optional haptic feedback where supported.
- Fullscreen support where available.
- Text-size, color-vision, and reduced-motion settings.
- Indonesian and English interface text.

### Offline-capable PWA

- Installable through browsers that support PWA installation.
- Service-worker caching for offline use after the required resources have been cached.
- Local game data and settings stored in the browser.
- Save export and import options.

Offline availability can depend on the browser, storage permissions, and whether the app has completed its initial resource caching.

## Getting started

### Requirements

- Node.js with ES module support.
- A modern browser with JavaScript enabled.

No package installation is required for the current project scripts.

### Run locally

From the project directory:

```bash
npm run serve
```

Then open the local address printed by the server in your browser. The default server port is `8080`, so the usual address is:

```text
http://localhost:8080
```

You can also provide a port explicitly:

```bash
node tools/serve.js 8080
```

Use `localhost` or HTTPS when testing browser features that require a secure context, such as service workers.

## Development commands

| Command | Description |
| --- | --- |
| `npm test` | Run the automated test suite. |
| `npm run validate` | Validate game data and referenced asset paths. |
| `npm run sim -- 20 30 10 150` | Run headless match simulations. |
| `npm run tempo -- 30 25 60` | Compare configured tempo and fairness scenarios. |
| `npm run build:sw` | Regenerate the service-worker precache manifest after changing files or assets. |
| `npm run serve` | Start the local development server. |

The simulation command accepts the parameters used by the simulation tool: number of games, White-side level, Black-side level, and the time budget in milliseconds.

After changing files or assets, regenerate the precache manifest before testing or publishing the PWA:

```bash
npm run build:sw
```

## Tests and validation

The project includes automated tests for core game rules, combat and abilities, AI behavior, replay determinism, mission progression, tactical lessons, and other gameplay features.

Run:

```bash
npm test
npm run validate
```

The current source archive was checked during README preparation:

- **38 automated tests passed.**
- **Game data validation passed:** 43 abilities, 15 statuses, and 50 levels.

These figures describe the checked archive and may change as the project evolves.

## Project structure

```text
.
├── assets/
│   ├── chess_tactical_assets/
│   └── chess-tactical-skill-icons/
├── css/
├── icons/
├── src/
│   ├── ai/          # Computer-player logic and position analysis
│   ├── core/        # Game state, rules, movement, combat, and effects
│   ├── data/        # Units, abilities, statuses, levels, and configuration
│   ├── platform/    # Browser storage, audio, haptics, and device features
│   └── ui/          # Screens, board rendering, menus, and interface logic
├── tests/           # Automated tests
├── tools/           # Local development and validation utilities
├── index.html
├── manifest.webmanifest
├── package.json
├── precache.js
└── sw.js
```

### Architecture notes

- **Core engine:** game rules and state transitions are kept separate from the interface.
- **Data-driven content:** units, abilities, statuses, levels, and configuration are represented in structured data files.
- **AI:** computer-player evaluation and search logic live separately from the game interface.
- **UI and platform layer:** rendering, screens, audio, storage, and device integrations are organized outside the core rules.
- **Automated checks:** tests and validation tools help catch regressions in gameplay logic and data references.

## Technology

- JavaScript (ES modules)
- HTML5
- CSS
- Canvas
- Web Audio API
- Service Workers
- Web App Manifest
- Node.js test runner

No frontend framework or runtime package dependency is required by the current project.

## Data and privacy

CTA stores local game progress and settings in the browser. The current project does not require an account or a project-operated backend for its core gameplay.

Clearing browser site data may remove locally stored progress. Export important saves before clearing browser storage or moving to another device.

## License

The source code is distributed under the **MIT License**. See [`LICENSE`](LICENSE) for the full license text.

Game artwork, icons, audio, and other bundled creative assets may have separate ownership or usage terms. The MIT license for the source code should not be interpreted as automatically granting permission to redistribute every asset independently. Check the relevant asset rights before reusing or republishing them.

## Credits

Created by **[iyann99](https://github.com/iyann99)**.

---

*Chess Tactical Arena is an independent project. Features and balance may change during development.*

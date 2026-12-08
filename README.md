# Amber Pantograph

A no-dependency browser puzzle game set in an amber-lit fossil cavern. Guide a tracer across miniature blueprints, lock the rune's nodes, and use the pantograph's pulse to reverse conveyor belts every third activation. Thirty phases introduce new shapes, resin hazards, belt layouts, and linkage mechanics.

## Run locally

Serve this folder over HTTP so the browser can load each phase module:

```powershell
python -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000). No package installation or build step is required.

## Deploy

The `Deploy to GitHub Pages` workflow publishes the site on every push to `main`. Once its first run succeeds, open the live game at [https://prathakshan.github.io/G0804-Amber-Pantograph/](https://prathakshan.github.io/G0804-Amber-Pantograph/). In the repository's **Settings → Pages**, select **GitHub Actions** as the build and deployment source if Pages has not been enabled yet.

## Controls

| Input | Action |
| --- | --- |
| `W`, `A`, `S`, `D` or arrow keys | Move the tracer |
| `E` | Lock the next glowing node when nearby |
| `Space` | Activate the pantograph without locking a node |
| `R` | Restart the current phase |
| On touch screens | Use the on-screen direction pad, lock button, and pulse button |

Each node lock and each standalone activation advances the shared three-pulse cycle. On the third activation, all conveyors reverse. Falling resin hardens into moving obstacles; avoid them and keep the tracer moving. Finishing a phase records local progress in the browser.

## Expedition

### Act I — Calibration & Core Linkages

1. First Engraving
2. The Third Pulse
3. Amber Drip Intro
4. Belt-Driven Carriage
5. Resin Shielding
6. Mirrored Ratio (1:3)
7. Dual Conveyor Junction
8. Hardening Bottleneck
9. Counter-Cycle Alignment
10. The Amber Sluice

### Act II — Mechanical Interplay & Timing

11. Split Blueprint
12. Viscous Drag
13. Crushing Amber
14. Pendulum Linkage
15. Step-Ladder Resin
16. Cross-Cavern Scale (1:4)
17. Reverse-Trace Constraint
18. Amber Jam
19. Twin Tracer Nodes
20. Fossilized Gearworks

### Act III — Complex Cavern Architecture

21. Cascade Conveyors
22. Precision Cornering
23. Mobile Drafting Table
24. Amber Dam
25. Asynchronous Belts
26. Hollow Prism
27. The Gauntlet Sluice
28. Zero-Waste Cycle
29. Collapse of the Upper Seam
30. The Grand Amber Monolith

Phase content lives in `phases/phase-NN.js`; the shared canvas renderer and mechanics are in `script.js`.

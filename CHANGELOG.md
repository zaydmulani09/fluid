## v0.1.0 — 2026-07-20

Initial release.

- Real-time 2D Navier-Stokes solver running entirely on the GPU via WebGL2
- 8-pass shader pipeline: advection, curl, vorticity confinement, divergence, pressure solve, gradient subtraction, obstacle masking, display
- Semi-Lagrangian advection (Stam 1999) — unconditionally stable at any timestep
- Jacobi pressure solver — 30 iterations per frame at SIM_RESOLUTION=256
- Multi-color dye injection with rainbow cycling hue
- Bloom post-processing: 4-level Gaussian pyramid + ACES filmic tonemapping + vignette
- Toggleable visualization overlays: velocity, pressure, vorticity, obstacles (keys 0–4)
- Live parameter control panel: 8 sliders, 3 presets (Wind Tunnel, Turbulence, Calm)
- Obstacle placement via right-click; von Kármán vortex street default scene
- DPR-aware canvas for retina displays (capped at 2×)
- Exponential dt smoothing — prevents velocity spikes after tab-switch

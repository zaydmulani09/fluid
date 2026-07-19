# fluid

Real-time 2D Navier-Stokes fluid simulator running entirely on the GPU via WebGL2

---

> 📹 [demo gif coming soon — clone and run locally]

---

## What this is

This simulator solves the incompressible Navier-Stokes equations in real time using WebGL2 fragment shaders as compute kernels — no GPGPU framework, no compute shaders, just fragment programs blitting into float32 framebuffers. Every frame executes 8 distinct shader passes that together enforce mass conservation, add vorticity, and project the velocity field into a divergence-free state. There are no libraries, no build step, and no bundler — open `index.html` and it runs.

## Try it

```bash
git clone https://github.com/zaydmulani09/fluid
cd fluid
python -m http.server 8080
# open http://localhost:8080
```

## Controls

| Input | Action |
|-------|--------|
| Click + drag | Inject velocity and dye |
| Right-click | Place obstacle |
| Double right-click | Clear all obstacles |
| `0`–`4` | Switch visualization overlay |
| `H` | Toggle UI panel |
| `R` | Reset simulation |

---

## How it works — the solver pipeline

Each frame runs these passes in order. All simulation fields live in ping-pong double framebuffers at `SIM_RESOLUTION = 256`. Dye runs at `DYE_RESOLUTION = 1024` for visual quality.

### 1. External forces — Gaussian splat

```glsl
float splat = exp(-dot(p, p) / uRadius);
fragColor = existing + vec4(uColor * splat, 0.0);
```

Mouse drag and the background rightward flow inject velocity and dye using a Gaussian kernel centered on the cursor. Velocity is scaled by `SPLAT_FORCE = 6000` before injection; dye uses a `3×` larger radius for visible color trails. Aspect-ratio correction (`p.x *= uAspectRatio`) keeps splats circular on non-square canvases.

### 2. Advection — `q(x, t+dt) = q(x − u·dt, t)`

```glsl
vec2 coord = vUv - uDt * vel * texelSize;
fragColor = uDissipation * texture(uSource, coord);
```

Semi-Lagrangian backtrace (Stam 1999). For each texel, trace back along the velocity field and sample whatever was there. Unconditionally stable at any timestep. Runs twice per frame — once for velocity (self-advection) and once for dye. The dye pass uses `uDyeTexelSize = 1/1024` for the backtrace so color stays sharp at high resolution. A dissipation factor slightly below 1.0 prevents unbounded energy growth.

### 3. Curl — `ω = ∂v/∂x − ∂u/∂y`

```glsl
float curl = (R - L - T + B) * 0.5;
```

Discrete 2D curl via central differences. `R`, `L` are the y-component of velocity at right/left neighbors; `T`, `B` are the x-component at top/bottom neighbors. Positive values are counter-clockwise vortices, negative are clockwise. The result is stored in a single-channel R32F framebuffer and read by the next pass.

### 4. Vorticity confinement — `F = ε·h·(N × ω)`

```glsl
vec2 force = normalize(grad_magnitude) * curl * uConfinement * uTexelSize;
vel += force * uDt;
```

Numerical diffusion from bilinear sampling slowly kills vortices. Vorticity confinement counteracts this by computing the normalized gradient of curl magnitude (`N = ∇|ω| / |∇|ω||`) and applying a force perpendicular to it, proportional to the local curl. The texel size `h` serves as the grid cell width. Higher `ε` (the `Vorticity` slider) produces more aggressive, turbulent swirling.

### 5. Divergence — `∇·u = ∂u/∂x + ∂v/∂y`

```glsl
float div = 0.5 * (R - L + T - B);
```

Measures how much fluid is being created or destroyed at each cell. A divergence-free field (`∇·u = 0`) enforces mass conservation — the defining property of incompressible flow. No-slip walls: if a neighbor UV falls outside `[0,1]`, the normal velocity component is negated (reflecting flow at boundaries) before computing the divergence.

### 6. Pressure solve — `p = (L + R + T + B − ∇·u) / 4`

```glsl
float pressure = (L + R + T + B - div) / 4.0;
```

Solves the Poisson equation `∇²p = ∇·u` via Jacobi iteration. This is the most expensive pass: 30 iterations × one full-screen quad per iteration = 30 draw calls per frame at 256×256. Neumann boundary conditions (copy ghost cells at walls rather than negate) enforce zero normal pressure gradient at boundaries. Both ping-pong FBOs are cleared to zero before each solve to prevent pressure from the previous frame bleeding in.

### 7. Gradient subtraction — `u = u − ∇p`

```glsl
vec2 gradient = vec2(R - L, T - B) * 0.5;
vel -= gradient;
```

Helmholtz decomposition: any vector field can be written as `u = w + ∇p` where `w` is divergence-free. Subtracting the pressure gradient projects `u` onto the space of divergence-free fields. After this pass, the velocity field satisfies `∇·u ≈ 0` and the physics is correct for the frame. No-slip conditions zero out the normal velocity component at walls.

### 8. Obstacle masking

```glsl
float mask = texture(uObstacle, vUv).r;
if (mask > 0.5) fragColor = vec4(0.0);
else            fragColor = vel;
```

Solid obstacles are rasterized into a 512×512 RGBA8 mask using a circle SDF shader. The mask apply pass reads this texture and zeros velocity inside solid regions, enforcing no-slip boundary conditions on arbitrary shapes. Right-click places a new cylinder; double right-click clears all obstacles. The default scene has a single cylinder at `(0.35, 0.5)` that produces a von Kármán vortex street in the background flow.

---

## Architecture

| Concern | Approach |
|---------|----------|
| Compute | WebGL2 fragment shaders blitting into float32 FBOs |
| Field storage | Ping-pong double framebuffers (`{ read, write, swap() }`) |
| Sim resolution | 256×256 for velocity, pressure, divergence, curl |
| Dye resolution | 1024×1024 for visual quality |
| Obstacle mask | 512×512 RGBA8 single FBO |
| Float textures | `EXT_color_buffer_float` (required) |
| Dye sampling | `OES_texture_float_linear` for bilinear interpolation |
| Post-processing | ACES filmic tonemapping + 4-level bloom pyramid + vignette |
| Neighbor UVs | Precomputed in vertex shader (`vL`, `vR`, `vT`, `vB`) — reused by all frag shaders |
| DPR | Canvas scaled by `min(devicePixelRatio, 2)` for retina displays |
| dt | Exponential smoothing (`0.9·prev + 0.1·raw`) prevents tab-switch spikes |

All GLSL is inlined as JS template literals in `src/programs.js` — no fetch, no async, no build step.

---

## Parameters

| Parameter | Range | Default | Physical effect |
|-----------|-------|---------|----------------|
| Vorticity | 0–80 | 30 | Vorticity confinement strength — higher values restore swirling that numerical diffusion would destroy |
| Pressure Iters | 5–50 | 30 | Jacobi iterations per frame — more iterations = more accurate incompressibility, lower fps |
| Velocity Dissip | 0.90–1.00 | 0.98 | Per-frame velocity decay — values below 1.0 prevent unbounded energy accumulation |
| Dye Dissip | 0.90–1.00 | 0.97 | Per-frame dye fade — lower values clear color faster |
| Splat Radius | 0.001–0.02 | 0.0025 | Gaussian kernel radius for force/dye injection |
| Brightness | 0.5–5.0 | 2.5 | Pre-tonemap exposure multiplier applied before ACES |
| Sim Speed | 0.1–3.0 | 1.0 | Multiplies `dt` — values above 1 speed up physics at the cost of stability |
| Bloom | 0.0–1.0 | 0.30 | Bloom intensity — additive blend of the 4-level Gaussian pyramid over the dye field |

---

## File structure

```
fluid/
├── index.html
└── src/
    ├── main.js        — canvas, FBO allocation, render loop, R/H key handlers
    ├── solver.js      — advect, curl, vorticity, divergence, pressure, gradient, splat
    ├── programs.js    — all GLSL shaders inlined as template literals
    ├── webgl.js       — createShader, createProgram, createFBO, createDoubleFBO, blit
    ├── quad.js        — VAO/VBO for fullscreen quad
    ├── input.js       — mouse/touch → UV coords, right-click obstacle placement
    ├── obstacles.js   — obstacle FBO, addObstacle, clearObstacles
    ├── overlay.js     — mode state (0–4), H key, getOverlayMode/getHudVisible
    ├── ui.js          — glass control panel, 8 sliders, 3 presets
    └── bloom.js       — prefilter → 4-level downsample → upsample → combine
```

---

## References

- Stam, J. (1999). *Stable Fluids*. SIGGRAPH Proceedings.
- Harris, M. (2004). *Fast Fluid Dynamics Simulation on the GPU*. GPU Gems, Chapter 38.
- Bridson, R. (2008). *Fluid Simulation for Computer Graphics*. A K Peters/CRC Press.

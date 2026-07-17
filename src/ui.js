const params = {
  vorticity:           30,
  pressureIterations:  30,
  velocityDissipation: 0.98,
  dyeDissipation:      0.97,
  splatRadius:         0.0025,
  brightness:          2.5,
  simSpeed:            1.0,
  bloomIntensity:      0.3,
};

let panelVisible = true;
let panel        = null;
const sliderEls  = {};
const valueEls   = {};

const SLIDER_DEFS = [
  { key: 'vorticity',           label: 'Vorticity',       min: 0,     max: 80,   step: 1     },
  { key: 'pressureIterations',  label: 'Pressure Iters',  min: 5,     max: 50,   step: 1     },
  { key: 'velocityDissipation', label: 'Velocity Dissip', min: 0.90,  max: 1.00, step: 0.001 },
  { key: 'dyeDissipation',      label: 'Dye Dissip',      min: 0.90,  max: 1.00, step: 0.001 },
  { key: 'splatRadius',         label: 'Splat Radius',    min: 0.001, max: 0.02, step: 0.001 },
  { key: 'brightness',          label: 'Brightness',      min: 0.5,   max: 5.0,  step: 0.1   },
  { key: 'simSpeed',            label: 'Sim Speed',       min: 0.1,   max: 3.0,  step: 0.1   },
  { key: 'bloomIntensity',      label: 'Bloom',           min: 0.0,   max: 1.0,  step: 0.05  },
];

const PRESETS = {
  'Wind Tunnel': { vorticity: 45, pressureIterations: 35, velocityDissipation: 0.995, dyeDissipation: 0.99,  splatRadius: 0.003, brightness: 3.0, simSpeed: 0.8, bloomIntensity: 0.3 },
  'Turbulence':  { vorticity: 75, pressureIterations: 20, velocityDissipation: 0.999, dyeDissipation: 0.999, splatRadius: 0.008, brightness: 2.0, simSpeed: 1.5, bloomIntensity: 0.4 },
  'Calm':        { vorticity: 10, pressureIterations: 40, velocityDissipation: 0.96,  dyeDissipation: 0.95,  splatRadius: 0.005, brightness: 2.0, simSpeed: 0.5, bloomIntensity: 0.2 },
};

function fmtVal(val, step) {
  if (step >= 1)    return val.toFixed(0);
  if (step >= 0.1)  return val.toFixed(1);
  if (step >= 0.01) return val.toFixed(2);
  return val.toFixed(3);
}

function applyPreset(preset) {
  for (const { key, step } of SLIDER_DEFS) {
    params[key] = preset[key];
    sliderEls[key].value = preset[key];
    valueEls[key].textContent = fmtVal(preset[key], step);
  }
}

export function initUI() {
  panel = document.createElement('div');
  panel.style.cssText = [
    'position:fixed',
    'bottom:12px',
    'right:12px',
    'width:220px',
    'background:rgba(0,0,0,0.75)',
    'border:1px solid rgba(255,255,255,0.1)',
    'border-radius:8px',
    'padding:12px',
    'font:12px monospace',
    'color:#ccc',
    'backdrop-filter:blur(8px)',
    '-webkit-backdrop-filter:blur(8px)',
    'pointer-events:auto',
    'z-index:1000',
    'box-sizing:border-box',
  ].join(';');

  // Section header
  const header = document.createElement('div');
  header.textContent = 'FLUID CONTROLS';
  header.style.cssText = 'color:#4af;font-size:10px;letter-spacing:2px;margin-bottom:10px;';
  panel.appendChild(header);

  // Sliders
  for (const { key, label, min, max, step } of SLIDER_DEFS) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'margin-bottom:8px;';

    const row = document.createElement('div');
    row.style.cssText = 'display:flex;justify-content:space-between;margin-bottom:2px;';

    const lbl = document.createElement('span');
    lbl.textContent = label;

    const valEl = document.createElement('span');
    valEl.style.color = '#4af';
    valEl.textContent = fmtVal(params[key], step);
    valueEls[key] = valEl;

    row.appendChild(lbl);
    row.appendChild(valEl);

    const input = document.createElement('input');
    input.type  = 'range';
    input.min   = min;
    input.max   = max;
    input.step  = step;
    input.value = params[key];
    input.style.cssText = 'width:100%;accent-color:#4af;display:block;cursor:pointer;';
    sliderEls[key] = input;

    input.addEventListener('input', () => {
      params[key] = parseFloat(input.value);
      valEl.textContent = fmtVal(params[key], step);
    });

    wrap.appendChild(row);
    wrap.appendChild(input);
    panel.appendChild(wrap);
  }

  // Divider
  const divider = document.createElement('div');
  divider.style.cssText = 'border-top:1px solid rgba(255,255,255,0.1);margin:10px 0;';
  panel.appendChild(divider);

  // Preset buttons
  for (const [name, preset] of Object.entries(PRESETS)) {
    const btn = document.createElement('button');
    btn.textContent = name;
    btn.style.cssText = [
      'width:100%',
      'background:#1a1a2e',
      'color:#4af',
      'border:1px solid #4af',
      'border-radius:4px',
      'padding:6px',
      'margin-bottom:6px',
      'font:12px monospace',
      'cursor:pointer',
      'display:block',
      'box-sizing:border-box',
    ].join(';');
    btn.addEventListener('mouseover', () => { btn.style.background = '#0d0d1f'; });
    btn.addEventListener('mouseout',  () => { btn.style.background = '#1a1a2e'; });
    btn.addEventListener('click', () => applyPreset(preset));
    panel.appendChild(btn);
  }

  document.body.appendChild(panel);

  // H key toggles panel visibility
  window.addEventListener('keydown', e => {
    if (e.key === 'h' || e.key === 'H') {
      panelVisible = !panelVisible;
      panel.style.display = panelVisible ? 'block' : 'none';
    }
  });
}

export function getParams() { return params; }

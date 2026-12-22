// What is this computer? Read the graphics chip, renderer, cores, memory and screen, pick a quality level that
// will run smoothly, and show it on the loading screen like a game's system-requirements check.
import * as THREE from 'three/webgpu';

const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|microsoft basic|software/i;
const INTEGRATED = /intel|uhd|iris|mali|adreno|powervr|videocore|radeon\(tm\) graphics|radeon graphics|vega \d+ graphics/i;
const DISCRETE = /nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|arc a\d|arc b\d/i;

function webglName() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
    if (!gl) return { name: '', webgl: false };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    let name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    // "ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x...) Direct3D11 vs_5_0 ps_5_0, D3D11)" -> "NVIDIA GeForce RTX 4070"
    const m = /ANGLE \(([^,]+), ([^,(]+)/.exec(name); if (m) name = m[2].trim();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { name: String(name || '').replace(/\s+/g, ' ').trim(), webgl: true };
  } catch { return { name: '', webgl: false }; }
}

export async function detect() {
  const dpr = devicePixelRatio || 1, sw = screen.width || innerWidth || 1920, sh = screen.height || innerHeight || 1080;
  const hw = {
    cores: navigator.hardwareConcurrency || 0, mem: navigator.deviceMemory || 0,
    mobile: /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || matchMedia('(pointer:coarse)').matches,
    screen: `${Math.round(sw * dpr)} x ${Math.round(sh * dpr)}`, pixels: sw * sh * dpr * dpr,
    api: 'WebGL 2', gpu: '', kind: 'unknown', fallback: false,
  };
  const wg = webglName(); hw.gpu = wg.name;
  if (navigator.gpu) {
    try {
      const a = await Promise.race([navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }), new Promise(r => setTimeout(() => r(null), 2500))]);
      if (a) { hw.api = 'WebGPU'; const i = a.info || {}; hw.fallback = !!(a.isFallbackAdapter || i.isFallbackAdapter); if (!hw.gpu) hw.gpu = i.description || [i.vendor, i.architecture].filter(Boolean).join(' '); }
    } catch { /* WebGL 2 it is */ }
  }
  if (!wg.webgl && hw.api !== 'WebGPU') hw.api = 'none';
  const g = hw.gpu;
  hw.kind = hw.fallback || SOFTWARE.test(g) ? 'software' : /apple m\d|apple gpu/i.test(g) ? 'apple' : DISCRETE.test(g) ? 'discrete' : INTEGRATED.test(g) ? 'integrated' : 'unknown';
  // the level: start from the graphics chip, then let CPU, memory and a very large screen pull it down
  const lvl = { software: 0, integrated: 1, unknown: 1, apple: 2, discrete: 3 }[hw.kind];
  let t = hw.mobile ? Math.min(lvl, 1) : lvl;
  if (hw.cores && hw.cores < 6) t = Math.min(t, 1);
  if (hw.cores && hw.cores < 4) t = 0;
  if (hw.mem && hw.mem < 4) t = Math.min(t, 0); else if (hw.mem && hw.mem < 8) t = Math.min(t, 1);
  if (t === 3 && (hw.cores < 12 || hw.pixels > 9e6)) t = 2; // ultra wants lots of cores; 4K+ screens drop a level for frame rate
  if (hw.api !== 'WebGPU') t = Math.min(t, 1);
  // Macs: the base and Air chips (and Safari, which only says "Apple GPU") run a Retina screen; start them on medium so
  // loading never stalls. Pro, Max and Ultra chips keep high. Anyone can raise it in the settings.
  if (hw.kind === 'apple' && !/\b(pro|max|ultra)\b/i.test(g)) t = Math.min(t, 1);
  if (/Macintosh|Mac OS X/.test(navigator.userAgent) && hw.pixels > 4e6) t = Math.min(t, 2);
  hw.score = t; hw.tier = ['low', 'medium', 'high', 'ultra'][t];
  return hw;
}

// ---------- the loading screen
const KIND = { discrete: 'dedicated graphics', integrated: 'built-in graphics', apple: 'Apple silicon', software: 'software rendering (slow)', unknown: 'graphics' };
export function showCheck(hw, chosen) {
  const rows = document.getElementById('sysRows'); if (!rows) return;
  const li = (k, v, ok = true) => `<li class="${ok ? '' : 'warn'}"><span>${k}</span><b>${v}</b></li>`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  rows.innerHTML = [
    li('Graphics', esc(hw.gpu || 'Unknown chip') + ` <small>${KIND[hw.kind]}</small>`, hw.kind !== 'software'),
    li('Renderer', hw.api === 'none' ? 'Not supported' : hw.api, hw.api !== 'none'),
    li('Processor', hw.cores ? `${hw.cores} threads` : 'Unknown', !hw.cores || hw.cores >= 4),
    li('Memory', hw.mem ? (hw.mem >= 8 ? '8 GB or more' : `${hw.mem} GB`) : 'Not reported', !hw.mem || hw.mem >= 4),
    li('Screen', hw.screen),
  ].join('');
  const bar = document.getElementById('tierBar'), i = ['low', 'medium', 'high', 'ultra'].indexOf(chosen);
  if (bar) { bar.style.setProperty('--lvl', i); bar.querySelectorAll('span').forEach((s, k) => s.classList.toggle('on', k === i)); }
  const v = document.getElementById('sysVerdict');
  if (v) v.textContent = hw.api === 'none' ? 'This browser cannot draw 3D. Try Chrome, Edge or Firefox.'
    : `Running at ${chosen}${chosen !== hw.tier ? ` (your choice; this computer suits ${hw.tier})` : ''}. Change it any time in the settings.`;
}

// real loading progress: every model, texture and HDR goes through three's default loading manager
export function trackLoading() {
  const fill = document.getElementById('lprog'), pct = document.getElementById('lpct'); let shown = 0, floor = 0;
  const set = p => { shown = Math.max(shown, Math.min(100, p)); if (fill) fill.style.width = shown + '%'; if (pct) pct.textContent = Math.round(shown) + '%'; };
  THREE.DefaultLoadingManager.onProgress = (_, done, total) => set(floor + (100 - floor) * 0.85 * done / Math.max(total, 1));
  return { stage(p) { floor = p; set(p); }, done() { set(100); } };
}

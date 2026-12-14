const TAU = Math.PI * 2;
const CAM = 4.2;
const C45 = Math.SQRT1_2;

const CONFIG = {
  colorA: '#ff3d81',
  colorB: '#6d5bff',
  morph: 1.6,
  dwell: 1.05,
  depth: 0.26,
  round: 0.18,
};

type Vec3 = [number, number, number];
type Mode = 'rest' | 'morph' | 'dwell';

interface Face {
  kind: number;
  i: number;
  a: number;
  b: number;
  c: number;
  d: number;
  depth: number;
  col: string;
}

function hex(value: string): { r: number; g: number; b: number } {
  return {
    r: parseInt(value.slice(1, 3), 16),
    g: parseInt(value.slice(3, 5), 16),
    b: parseInt(value.slice(5, 7), 16),
  };
}

function norm3(x: number, y: number, z: number): Vec3 {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

const L = norm3(-0.45, 0.65, 0.75);
const RIM = norm3(0.7, -0.25, -0.6);
const HV = norm3(-0.45, 0.65, -0.25);

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function spinEnd(start: number): number {
  let d = (((TAU - (start % TAU)) % TAU) + TAU) % TAU;
  if (d < Math.PI) d += TAU;
  return start + d;
}

function buildTable(k: number, phi0: number, R: number, rho: number, n: number): Float32Array {
  const out = new Float32Array(n);
  if (k === 0) {
    out.fill(1);
    return out;
  }

  const pts: Array<[number, number]> = [];
  const half = ((k - 2) * Math.PI) / (2 * k);
  const t = rho / Math.sin(half);
  const span = Math.PI / k;
  const AS = 26;
  for (let j = 0; j < k; j += 1) {
    const a = phi0 + (j * TAU) / k;
    const cx = Math.cos(a) * (R - t);
    const cy = Math.sin(a) * (R - t);
    for (let s = 0; s <= AS; s += 1) {
      const psi = a - span + (2 * span * s) / AS;
      pts.push([cx + Math.cos(psi) * rho, cy + Math.sin(psi) * rho]);
    }
  }

  const M = pts.length;
  for (let i = 0; i < n; i += 1) {
    const th = (i / n) * TAU;
    const ux = Math.cos(th);
    const uy = Math.sin(th);
    let best = Infinity;
    for (let j = 0; j < M; j += 1) {
      const a = pts[j]!;
      const b = pts[(j + 1) % M]!;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const den = ux * dy - uy * dx;
      if (Math.abs(den) < 1e-9) continue;
      const tRay = (a[0] * dy - a[1] * dx) / den;
      if (tRay <= 0 || tRay >= best) continue;
      const s = (a[0] * uy - a[1] * ux) / den;
      if (s >= -1e-6 && s <= 1 + 1e-6) best = tRay;
    }
    out[i] = Number.isFinite(best) ? best : 1;
  }
  return out;
}

function resample(old: Float32Array, n: number): Float32Array {
  const m = old.length;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const x = (i * m) / n;
    const j = Math.floor(x);
    const f = x - j;
    out[i] = old[j % m]! * (1 - f) + old[(j + 1) % m]! * f;
  }
  return out;
}

function shade(
  br: number,
  bg: number,
  bb: number,
  nx: number,
  ny: number,
  nz: number,
  bevel: boolean,
): string {
  const d = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
  let sp = Math.max(0, nx * HV[0] + ny * HV[1] + nz * HV[2]);
  sp = Math.pow(sp, 24);
  let rim = Math.max(0, nx * RIM[0] + ny * RIM[1] + nz * RIM[2]);
  rim = rim * rim * rim;
  let k = 0.26 + 0.8 * d;
  if (bevel) k *= 1.3;
  return `rgb(${Math.min(255, br * k + sp * 170 + rim * 56) | 0},${
    Math.min(255, bg * k + sp * 170 + rim * 10) | 0
  },${Math.min(255, bb * k + sp * 170 + rim * 33) | 0})`;
}

function sortDepth(a: Face, b: Face): number {
  return b.depth - a.depth;
}

export interface MorphLogoController {
  setActive(active: boolean, freezeOnStop: boolean): void;
  destroy(): void;
}

export function createMorphLogo(
  container: HTMLElement,
  canvas: HTMLCanvasElement,
): MorphLogoController {
  const context = canvas.getContext('2d');
  if (!context) {
    return { setActive: () => undefined, destroy: () => undefined };
  }
  const ctx: CanvasRenderingContext2D = context;

  const RM =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rgbA = hex(CONFIG.colorA);
  const rgbB = hex(CONFIG.colorB);

  let W = 2;
  let H = 2;
  let DPR = 1;
  let SIZE = 2;
  let N = 0;
  let tables: Float32Array<ArrayBufferLike>[] = [];
  let cosA: Float32Array<ArrayBufferLike> = new Float32Array(0);
  let sinA: Float32Array<ArrayBufferLike> = new Float32Array(0);
  let cosM: Float32Array<ArrayBufferLike> = new Float32Array(0);
  let sinM: Float32Array<ArrayBufferLike> = new Float32Array(0);
  let nxt: Uint16Array<ArrayBufferLike> = new Uint16Array(0);
  let PX: Float32Array<ArrayBufferLike> = new Float32Array(0);
  let PY: Float32Array<ArrayBufferLike> = new Float32Array(0);
  let VX: Float32Array<ArrayBufferLike> = new Float32Array(0);
  let VY: Float32Array<ArrayBufferLike> = new Float32Array(0);
  let VZ: Float32Array<ArrayBufferLike> = new Float32Array(0);
  let eff: Float32Array<ArrayBufferLike> = new Float32Array(0);
  let faces: Face[] = [];
  const visible: Face[] = [];
  let cur: Float32Array<ArrayBufferLike> = new Float32Array(0);
  let from: Float32Array<ArrayBufferLike> = new Float32Array(0);
  let to: Float32Array<ArrayBufferLike> = new Float32Array(0);

  let active = false;
  let frozen = false;
  let mode: Mode = 'rest';
  let idx = 0;
  let target = 0;
  let returning = false;
  let phaseT = 0;
  let rX = 0;
  let rY = 0;
  let rSX = 0;
  let rEX = 0;
  let rSY = 0;
  let rEY = 0;
  let pulse = 0;
  let timeNow = 0;

  let running = false;
  let rafId = 0;
  let lastT = 0;
  let inView = true;
  let destroyed = false;
  let resizeObserver: ResizeObserver | null = null;
  let intersectionObserver: IntersectionObserver | null = null;

  function buildFaces(): void {
    faces = [
      { kind: 0, i: 0, a: 0, b: 0, c: 0, d: 0, depth: 0, col: '' },
      { kind: 1, i: 0, a: 0, b: 0, c: 0, d: 0, depth: 0, col: '' },
    ];
    for (let i = 0; i < N; i += 1) {
      const j = nxt[i]!;
      faces.push({
        kind: 2,
        i,
        a: i,
        b: j,
        c: N + j,
        d: N + i,
        depth: 0,
        col: '',
      });
      faces.push({
        kind: 3,
        i,
        a: N + i,
        b: N + j,
        c: 2 * N + j,
        d: 2 * N + i,
        depth: 0,
        col: '',
      });
      faces.push({
        kind: 4,
        i,
        a: 2 * N + i,
        b: 2 * N + j,
        c: 3 * N + j,
        d: 3 * N + i,
        depth: 0,
        col: '',
      });
    }
  }

  function buildGeometry(n: number): void {
    const oldCur = cur;
    const oldFrom = from;
    N = n;

    const Rt = Math.sqrt((4 * Math.PI) / (3 * Math.sqrt(3)));
    const Rs = Math.sqrt(Math.PI / 2);
    tables = [
      buildTable(3, -Math.PI / 2, Rt, 0.3, N),
      buildTable(4, Math.PI / 4, Rs, 0.2, N),
      buildTable(4, 0, Rs, 0.2, N),
      buildTable(0, 0, 1, 0, N),
    ];
    cosA = new Float32Array(N);
    sinA = new Float32Array(N);
    cosM = new Float32Array(N);
    sinM = new Float32Array(N);
    nxt = new Uint16Array(N);
    for (let i = 0; i < N; i += 1) {
      const a = (i / N) * TAU;
      const m = ((i + 0.5) / N) * TAU;
      cosA[i] = Math.cos(a);
      sinA[i] = Math.sin(a);
      cosM[i] = Math.cos(m);
      sinM[i] = Math.sin(m);
      nxt[i] = (i + 1) % N;
    }
    PX = new Float32Array(4 * N);
    PY = new Float32Array(4 * N);
    VX = new Float32Array(4 * N);
    VY = new Float32Array(4 * N);
    VZ = new Float32Array(4 * N);
    eff = new Float32Array(N);
    cur = oldCur.length ? resample(oldCur, N) : tables[0]!.slice();
    from = oldFrom.length ? resample(oldFrom, N) : tables[0]!.slice();
    to = tables[target]!;
    buildFaces();
  }

  function startMorph(nextTarget: number, isReturning: boolean): void {
    frozen = false;
    from = cur.slice();
    to = tables[nextTarget]!;
    target = nextTarget;
    returning = isReturning;
    rSX = rX;
    rEX = spinEnd(rX);
    rSY = rY;
    rEY = spinEnd(rY);
    mode = 'morph';
    phaseT = 0;
  }

  function completeMorph(): void {
    idx = target;
    cur = to.slice();
    rX = 0;
    rY = 0;
    pulse = returning ? 0.6 : 1;
    if (returning) {
      mode = 'rest';
      returning = false;
    } else {
      mode = 'dwell';
      phaseT = 0;
    }
  }

  function tick(dt: number): void {
    pulse *= Math.exp(-4.2 * dt);

    if (mode === 'morph') {
      phaseT += dt / Math.max(0.1, CONFIG.morph);
      const e = ease(Math.min(1, phaseT));
      for (let i = 0; i < N; i += 1) {
        cur[i] = from[i]! + (to[i]! - from[i]!) * e;
      }
      rX = rSX + (rEX - rSX) * e;
      rY = rSY + (rEY - rSY) * e;
      if (phaseT >= 1) completeMorph();
    } else if (mode === 'dwell' && active) {
      phaseT += dt / Math.max(0.05, CONFIG.dwell);
      if (phaseT >= 1) startMorph((idx + 1) % 4, false);
    }
  }

  function render(): void {
    if (W <= 2 || H <= 2) return;
    ctx.clearRect(0, 0, W, H);

    const moving = active || (mode !== 'rest' && !frozen);
    const breath = RM || !moving ? 0 : Math.sin(timeNow * 1.5) * 0.012;
    const wx = RM || !moving ? 0 : Math.sin(timeNow * 0.5) * 0.028;
    const wy = RM || !moving ? 0 : Math.cos(timeNow * 0.42) * 0.034;
    const rx = rX + wx;
    const ry = rY + wy;
    const scale = 1 + breath + (moving ? 0.035 * pulse : 0);
    const f = Math.min(W, H) * 1.12 * scale;
    const cx0 = W / 2;
    const cy0 = H / 2;

    const cyr = Math.cos(ry);
    const syr = Math.sin(ry);
    const cxr = Math.cos(rx);
    const sxr = Math.sin(rx);
    const m00 = cyr;
    const m02 = syr;
    const m10 = sxr * syr;
    const m11 = cxr;
    const m12 = -sxr * cyr;
    const m20 = -cxr * syr;
    const m21 = sxr;
    const m22 = cxr * cyr;

    const gR = CONFIG.round;
    for (let i = 0; i < N; i += 1) eff[i] = cur[i]! * (1 - gR) + gR;
    const dep = CONFIG.depth;
    const bv = Math.min(0.055, dep * 0.32);
    const h2 = dep / 2;
    const zR = [h2, h2 - bv, -h2 + bv, -h2];

    let mnx0 = 1e9;
    let mxx0 = -1e9;
    let mny0 = 1e9;
    let mxy0 = -1e9;
    let mnx3 = 1e9;
    let mxx3 = -1e9;
    let mny3 = 1e9;
    let mxy3 = -1e9;
    let sx0 = 0;
    let sy0 = 0;
    let sz0 = 0;
    let sx3 = 0;
    let sy3 = 0;
    let sz3 = 0;

    for (let r = 0; r < 4; r += 1) {
      const off = r * N;
      const z = zR[r]!;
      const inset = r === 0 || r === 3;
      for (let i = 0; i < N; i += 1) {
        const rr = inset ? Math.max(0.04, eff[i]! - bv) : eff[i]!;
        const x = rr * cosA[i]!;
        const y = rr * sinA[i]!;
        const X = m00 * x + m02 * z;
        const Y = m10 * x + m11 * y + m12 * z;
        const Z = m20 * x + m21 * y + m22 * z;
        const vz = Z + CAM;
        const s = f / vz;
        const k = off + i;
        VX[k] = X;
        VY[k] = Y;
        VZ[k] = vz;
        PX[k] = cx0 + X * s;
        PY[k] = cy0 - Y * s;
        if (r === 0) {
          sx0 += X;
          sy0 += Y;
          sz0 += vz;
          if (PX[k]! < mnx0) mnx0 = PX[k]!;
          if (PX[k]! > mxx0) mxx0 = PX[k]!;
          if (PY[k]! < mny0) mny0 = PY[k]!;
          if (PY[k]! > mxy0) mxy0 = PY[k]!;
        } else if (r === 3) {
          sx3 += X;
          sy3 += Y;
          sz3 += vz;
          if (PX[k]! < mnx3) mnx3 = PX[k]!;
          if (PX[k]! > mxx3) mxx3 = PX[k]!;
          if (PY[k]! < mny3) mny3 = PY[k]!;
          if (PY[k]! > mxy3) mxy3 = PY[k]!;
        }
      }
    }
    const cF = { x: sx0 / N, y: sy0 / N, z: sz0 / N };
    const cB = { x: sx3 / N, y: sy3 / N, z: sz3 / N };
    const capNx = m02;
    const capNy = m12;
    const capNz = m22;

    visible.length = 0;
    for (const fc of faces) {
      const k = fc.kind;
      let nx = 0;
      let ny = 0;
      let nz = 0;
      let cxv = 0;
      let cyv = 0;
      let czv = 0;
      if (k === 0) {
        nx = capNx;
        ny = capNy;
        nz = capNz;
        cxv = cF.x;
        cyv = cF.y;
        czv = cF.z;
      } else if (k === 1) {
        nx = -capNx;
        ny = -capNy;
        nz = -capNz;
        cxv = cB.x;
        cyv = cB.y;
        czv = cB.z;
      } else {
        const i = fc.i;
        const cm = cosM[i]!;
        const sm = sinM[i]!;
        if (k === 3) {
          nx = m00 * cm;
          ny = m10 * cm + m11 * sm;
          nz = m20 * cm + m21 * sm;
        } else {
          const zc = k === 2 ? C45 : -C45;
          nx = m00 * cm * C45 + m02 * zc;
          ny = m10 * cm * C45 + m11 * sm * C45 + m12 * zc;
          nz = m20 * cm * C45 + m21 * sm * C45 + m22 * zc;
        }
        cxv = (VX[fc.a]! + VX[fc.b]! + VX[fc.c]! + VX[fc.d]!) * 0.25;
        cyv = (VY[fc.a]! + VY[fc.b]! + VY[fc.c]! + VY[fc.d]!) * 0.25;
        czv = (VZ[fc.a]! + VZ[fc.b]! + VZ[fc.c]! + VZ[fc.d]!) * 0.25;
      }
      if (nx * cxv + ny * cyv + nz * czv >= -1e-6) continue;
      fc.depth = czv;
      if (k >= 2) {
        const tt = (cosM[fc.i]! + 1) * 0.5;
        fc.col = shade(
          rgbA.r + (rgbB.r - rgbA.r) * tt,
          rgbA.g + (rgbB.g - rgbA.g) * tt,
          rgbA.b + (rgbB.b - rgbA.b) * tt,
          nx,
          ny,
          nz,
          k !== 3,
        );
      }
      visible.push(fc);
    }
    visible.sort(sortDepth);

    const dF = Math.max(0, capNx * L[0] + capNy * L[1] + capNz * L[2]);
    let spF = Math.max(0, capNx * HV[0] + capNy * HV[1] + capNz * HV[2]);
    spF = Math.pow(spF, 24);
    const kF = 0.35 + 0.75 * dF;
    const litA = `rgb(${Math.min(255, rgbA.r * kF + spF * 140) | 0},${
      Math.min(255, rgbA.g * kF + spF * 140) | 0
    },${Math.min(255, rgbA.b * kF + spF * 140) | 0})`;
    const litB = `rgb(${Math.min(255, rgbB.r * kF + spF * 140) | 0},${
      Math.min(255, rgbB.g * kF + spF * 140) | 0
    },${Math.min(255, rgbB.b * kF + spF * 140) | 0})`;
    const dB = Math.max(0, -capNx * L[0] - capNy * L[1] - capNz * L[2]);
    const kBF = (0.3 + 0.7 * dB) * 0.8;
    const litAb = `rgb(${Math.min(255, rgbA.r * kBF) | 0},${Math.min(255, rgbA.g * kBF) | 0},${
      Math.min(255, rgbA.b * kBF) | 0
    })`;
    const litBb = `rgb(${Math.min(255, rgbB.r * kBF) | 0},${Math.min(255, rgbB.g * kBF) | 0},${
      Math.min(255, rgbB.b * kBF) | 0
    })`;

    for (const fc of visible) {
      const k = fc.kind;
      if (k === 0 || k === 1) {
        const off = k === 0 ? 0 : 3 * N;
        ctx.beginPath();
        for (let i = 0; i < N; i += 1) {
          const j = off + i;
          if (i === 0) ctx.moveTo(PX[j]!, PY[j]!);
          else ctx.lineTo(PX[j]!, PY[j]!);
        }
        ctx.closePath();
        const cg = ctx.createLinearGradient(
          k === 0 ? mnx0 : mnx3,
          k === 0 ? mny0 : mny3,
          k === 0 ? mxx0 : mxx3,
          k === 0 ? mxy0 : mxy3,
        );
        cg.addColorStop(0, k === 0 ? litA : litAb);
        cg.addColorStop(1, k === 0 ? litB : litBb);
        ctx.fillStyle = cg;
        ctx.fill();
        if (k === 0 && spF > 0.02) {
          ctx.fillStyle = `rgba(255,255,255,${(spF * 0.4).toFixed(3)})`;
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(10,6,20,.22)';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(PX[fc.a]!, PY[fc.a]!);
        ctx.lineTo(PX[fc.b]!, PY[fc.b]!);
        ctx.lineTo(PX[fc.c]!, PY[fc.c]!);
        ctx.lineTo(PX[fc.d]!, PY[fc.d]!);
        ctx.closePath();
        ctx.fillStyle = fc.col;
        ctx.fill();
        ctx.strokeStyle = fc.col;
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
    }
  }

  function loop(ts: number): void {
    if (!running) return;
    const dt = lastT === 0 ? 0 : Math.min(0.05, Math.max(0, (ts - lastT) / 1000));
    lastT = ts;
    timeNow = ts / 1000;
    tick(dt);
    render();
    if (!active && (mode === 'rest' || frozen)) {
      running = false;
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(loop);
  }

  function startLoop(): void {
    if (running || destroyed || !inView || document.hidden) return;
    running = true;
    lastT = 0;
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop(): void {
    if (rafId) cancelAnimationFrame(rafId);
    running = false;
    rafId = 0;
  }

  function sync(): void {
    if (destroyed) return;
    const shouldRun = inView && !document.hidden && (active || (mode !== 'rest' && !frozen));
    if (shouldRun) startLoop();
    else {
      stopLoop();
      render();
    }
  }

  function resize(): void {
    if (destroyed) return;
    const r = container.getBoundingClientRect();
    W = Math.max(2, Math.round(r.width));
    H = Math.max(2, Math.round(r.height));
    SIZE = Math.min(W, H);
    DPR = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx!.setTransform(DPR, 0, 0, DPR, 0, 0);
    const n = SIZE >= 380 ? 220 : SIZE >= 200 ? 150 : 96;
    if (n !== N) buildGeometry(n);
    render();
  }

  function setActive(nextActive: boolean, freezeOnStop: boolean): void {
    if (destroyed) return;
    const wasActive = active;
    active = nextActive;

    if (!nextActive && wasActive) {
      if (freezeOnStop) {
        frozen = true;
        stopLoop();
        render();
        return;
      }
      if (mode === 'rest' || (mode === 'dwell' && idx === 0)) {
        mode = 'rest';
        rX = 0;
        rY = 0;
        stopLoop();
        render();
        return;
      }
      startMorph(0, true);
      sync();
      return;
    }

    if (nextActive && !wasActive) {
      frozen = false;
      if (mode === 'rest') startMorph(1, false);
      else if (mode === 'morph' && returning) startMorph(1, false);
      else if (mode === 'dwell') startMorph((idx + 1) % 4, false);
      sync();
    }
  }

  buildGeometry(150);
  resize();

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
  }
  if (typeof IntersectionObserver !== 'undefined') {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
        sync();
      },
      { threshold: 0 },
    );
    intersectionObserver.observe(container);
  }
  const onVisibility = () => sync();
  const onWindowResize = () => resize();
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('resize', onWindowResize);

  return {
    setActive,
    destroy() {
      destroyed = true;
      stopLoop();
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', onWindowResize);
    },
  };
}

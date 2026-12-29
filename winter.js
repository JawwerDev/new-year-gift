(function () {
  const COLS = 132;
  const ROWS = 58;
  const SHADE = ' .:-=+*#%@';

  const canvas = document.getElementById('asciiCanvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const glowCanvas = document.createElement('canvas');
  const glowCtx = glowCanvas.getContext('2d');

  const magicWindow = document.getElementById('magicWindow');
  const replayBtn = document.getElementById('replayBtn');
  const fullscreenBtn = document.getElementById('fullscreenBtn');

  const SIZE = COLS * ROWS;
  const chars = new Array(SIZE);
  const colors = new Array(SIZE);
  const emissive = new Uint8Array(SIZE);
  const zbuf = new Float32Array(SIZE);

  const bgChars = new Array(SIZE);
  const bgColors = new Array(SIZE);
  const bgEmissive = new Uint8Array(SIZE);

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function rgb(r, g, b) {
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }

  function pick(lum) {
    const idx = Math.round(clamp(lum, 0.05, 1) * (SHADE.length - 1));
    return SHADE[idx];
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildBackground() {
    bgChars.fill(' ');
    bgColors.fill(null);
    bgEmissive.fill(0);

    const rng = mulberry32(20261216);

    function setBg(x, y, ch, col, glow = 0) {
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return;
      const idx = y * COLS + x;
      bgChars[idx] = ch;
      bgColors[idx] = col;
      bgEmissive[idx] = glow;
    }

    function drawForest(count, minW, maxW, baseY, minH, maxH, baseRgb) {
      for (let i = 0; i < count; i++) {
        const tx = (i + 0.25 + rng() * 0.5) * (COLS / count);
        const h = minH + rng() * (maxH - minH);
        const w = minW + rng() * (maxW - minW);
        const topY = baseY - h;

        for (let row = Math.floor(topY); row <= Math.ceil(baseY); row++) {
          if (row < 0 || row >= ROWS) continue;
          const p = (row - topY) / h;
          const halfSpan = p * w * (0.78 + 0.22 * Math.sin(p * 14));
          for (let col = Math.floor(tx - halfSpan); col <= Math.ceil(tx + halfSpan); col++) {
            if (col < 0 || col >= COLS) continue;
            const d = Math.abs(col - tx) / Math.max(0.5, halfSpan);
            const shade = 0.72 + 0.36 * (1 - d) + 0.15 * (1 - p);
            const ch = d > 0.78 ? ':' : p > 0.5 ? '+' : '^';
            setBg(
              col,
              row,
              ch,
              rgb(baseRgb[0] * 255 * shade, baseRgb[1] * 255 * shade, baseRgb[2] * 255 * shade),
              0
            );
          }
        }
      }
    }

    const moonX = 22;
    const moonY = 9.5;
    for (let y = 0; y < 22; y++) {
      for (let x = 4; x < 42; x++) {
        const dx = (x - moonX) / 1.85;
        const dy = y - moonY;
        const d = Math.hypot(dx, dy);
        if (d <= 2.95) {
          const lum = 0.78 + 0.22 * (1 - d / 3.0);
          const ch = d < 1.9 ? '@' : d < 2.5 ? '#' : '*';
          setBg(x, y, ch, rgb(225 * lum, 238 * lum, 255), 1);
        } else if (d <= 6.8) {
          const halo = 1 - (d - 2.95) / 3.85;
          if (rng() < halo * 0.55) {
            setBg(x, y, halo > 0.55 ? '+' : '.', rgb(90 + 110 * halo, 140 + 90 * halo, 220 + 35 * halo), 1);
          }
        }
      }
    }

    drawForest(22, 2.2, 4.2, 44.5, 6.5, 13.0, [0.09, 0.15, 0.34]);
    drawForest(28, 2.0, 3.8, 46.5, 4.8, 10.5, [0.05, 0.09, 0.23]);

    for (let x = 0; x < COLS; x++) {
      const ridge =
        44.5 +
        Math.sin(x * 0.075) * 1.4 +
        Math.cos(x * 0.032 + 1.1) * 1.1;
      for (let y = Math.floor(ridge); y < ROWS; y++) {
        const depth = (y - ridge) / (ROWS - ridge);
        const wave = Math.sin(x * 0.16 + y * 0.55) * 0.5 + 0.5;
        const isCrest = y - ridge < 1.15;
        const ch = isCrest ? '~' : wave > 0.68 ? '=' : wave > 0.35 ? '-' : ':';
        const b = clamp(0.45 + (1 - depth) * 0.45 + wave * 0.14, 0.35, 1.0);
        setBg(x, y, ch, rgb(32 * b, 72 * b, 155 * b), isCrest ? 1 : 0);
      }
    }
  }

  function clearFrame() {
    for (let i = 0; i < SIZE; i++) {
      chars[i] = bgChars[i];
      colors[i] = bgColors[i];
      emissive[i] = bgEmissive[i];
      zbuf[i] = -100;
    }
  }

  function plot(x, y, z, ch, col, glow = 0) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= COLS || iy < 0 || iy >= ROWS) return;
    const idx = iy * COLS + ix;
    if (z >= zbuf[idx]) {
      zbuf[idx] = z;
      chars[idx] = ch;
      colors[idx] = col;
      emissive[idx] = glow;
    }
  }

  const skyRng = mulberry32(9911);
  const SKY_STARS = Array.from({ length: 75 }, () => ({
    x: Math.floor(skyRng() * COLS),
    y: Math.floor(skyRng() * 34),
    phase: skyRng() * Math.PI * 2,
    speed: 1.3 + skyRng() * 2.4,
    tint: skyRng(),
  }));

  const snowRng = mulberry32(4455);
  const SNOWFLAKES = Array.from({ length: 150 }, () => ({
    x: snowRng() * COLS,
    y: snowRng() * ROWS,
    speed: 3.4 + snowRng() * 5.2,
    swayAmp: 0.7 + snowRng() * 1.4,
    swayFreq: 0.8 + snowRng() * 1.5,
    phase: snowRng() * Math.PI * 2,
    depth: snowRng(),
  }));

  const ORNAMENT_COLORS = [
    [248, 70, 82],
    [253, 224, 71], 
    [56, 189, 248],
    [244, 114, 182],
    [255, 250, 220],
  ];

  const FIREWORK_PRESETS = [
    { x: 96, y: 17, r: 17, c1: [255, 245, 190], c2: [245, 158, 11] },
    { x: 31, y: 18, r: 16, c1: [255, 210, 130], c2: [249, 115, 22] },
    { x: 100, y: 19, r: 16, c1: [224, 247, 255], c2: [56, 189, 248] },
    { x: 28, y: 16, r: 17, c1: [255, 220, 225], c2: [239, 68, 68] },
    { x: 94, y: 15, r: 15, c1: [243, 232, 255], c2: [168, 85, 247] },
    { x: 34, y: 20, r: 15, c1: [254, 249, 195], c2: [250, 204, 21] },
  ];

  const fwRng = mulberry32(7788);
  const FW_RAYS = Array.from({ length: 130 }, (_, i) => {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / 130);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i + fwRng() * 0.22;
    return {
      dx: Math.sin(phi) * Math.cos(theta),
      dy: Math.cos(phi),
      dz: Math.sin(phi) * Math.sin(theta),
      speedMul: 0.72 + fwRng() * 0.38,
    };
  });

  function drawSkyStars(t) {
    for (const s of SKY_STARS) {
      const idx = s.y * COLS + s.x;
      if (bgChars[idx] !== ' ') continue;
      const b = 0.5 + 0.5 * Math.sin(t * s.speed + s.phase);
      if (b < 0.25) continue;
      const ch = b > 0.88 ? '*' : b > 0.62 ? '+' : '·';
      const intensity = 120 + 130 * b;
      const col = s.tint > 0.75
        ? rgb(intensity, intensity * 0.94, intensity * 0.72)
        : rgb(intensity * 0.85, intensity * 0.92, intensity);
      plot(s.x, s.y, -10, ch, col, b > 0.8 ? 1 : 0);
    }
  }

  function drawTree(t) {
    const cx = COLS / 2;
    const topY = 9.0;
    const bottomY = 46.5;
    const height = bottomY - topY;
    const maxR = 17.5;

    for (let y = bottomY - 1.5; y <= bottomY + 2.2; y += 0.5) {
      for (let dx = -2.2; dx <= 2.2; dx += 0.5) {
        const shade = 1 - Math.abs(dx) / 3.0;
        plot(cx + dx, y, 1.5, Math.abs(dx) < 0.8 ? '#' : '|', rgb(125 * shade, 72 * shade, 36 * shade), 0);
      }
    }

    const ornamentFade = clamp((t - 0.5) / 1.4, 0, 1);

    for (let y = topY; y <= bottomY; y += 0.42) {
      const p = (y - topY) / height;
      const tierWave = 0.86 + 0.16 * Math.pow(Math.abs(Math.sin(p * Math.PI * 5.2)), 0.75);
      const radius = (0.9 + p * maxR) * tierWave;

      for (let a = 0; a <= Math.PI; a += 0.038) {
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const x = cx + cosA * radius;
        const z = 4.0 + sinA * radius * 0.55;

        const tex = Math.sin(x * 0.8 + y * 1.3) * 0.12;
        const light = clamp(0.28 + 0.58 * sinA - 0.18 * cosA + tex, 0.16, 1.0);

        const spiralAngle = p * Math.PI * 10.5 - t * 0.9;
        const garlandDist = Math.abs(Math.sin((a - spiralAngle) * 0.5));
        const isGarland = ornamentFade > 0.05 && p > 0.09 && p < 0.94 && garlandDist < 0.085;

        const cellHash = Math.abs(Math.sin(Math.round(p * 28) * 12.9898 + Math.round(a * 14) * 78.233) * 43758.5453) % 1;
        const isBulb = ornamentFade > 0.05 && p > 0.1 && p < 0.95 && cellHash > 0.942;

        if (isBulb) {
          const ci = Math.floor(cellHash * 100) % ORNAMENT_COLORS.length;
          const base = ORNAMENT_COLORS[ci];
          const twinkle = 0.65 + 0.35 * Math.sin(t * 4.5 + cellHash * 40);
          const mix = ornamentFade * twinkle;
          const col = rgb(
            25 + (base[0] - 25) * mix,
            135 + (base[1] - 135) * mix,
            55 + (base[2] - 55) * mix
          );
          plot(x, y, z + 0.45, twinkle > 0.82 ? '@' : 'o', col, 1);
        } else if (isGarland) {
          const shimmer = 0.72 + 0.28 * Math.sin(t * 5.0 + p * 18);
          const col = rgb(
            30 + 225 * ornamentFade * shimmer,
            150 + 85 * ornamentFade * shimmer,
            60 + 70 * ornamentFade * shimmer
          );
          plot(x, y, z + 0.35, shimmer > 0.8 ? '*' : '+', col, 1);
        } else {
          const isSnowTip = tierWave > 0.985 && sinA > 0.45 && Math.sin(x * 1.7 + y) > 0.4;
          if (isSnowTip) {
            plot(x, y, z + 0.15, '*', rgb(210, 232, 255), 0);
          } else {
            const ch = pick(light);
            const g = 75 + 175 * light;
            const r = 18 + 65 * Math.pow(light, 2.2);
            const b = 34 + 62 * Math.pow(light, 1.8);
            plot(x, y, z, ch, rgb(r, g, b), light > 0.88 ? 1 : 0);
          }
        }
      }
    }

    const sx = cx;
    const sy = topY - 1.5;
    const pulse = 0.8 + 0.2 * Math.sin(t * 3.8);
    const starPts = [
      [0, 0, '@'],
      [-1, 0, '*'], [1, 0, '*'], [0, -1, '|'], [0, 1, '|'],
      [-2, 0, '-'], [2, 0, '-'], [0, -2, '.'],
      [-1.3, -1, '\\'], [1.3, -1, '/'], [-1.3, 1, '/'], [1.3, 1, '\\'],
    ];
    for (const [dx, dy, ch] of starPts) {
      const dist = Math.hypot(dx, dy);
      const b = clamp((1.15 - dist * 0.25) * pulse, 0.45, 1.0);
      plot(sx + dx * 1.15, sy + dy, 12, ch, rgb(255 * b, 235 * b, 110 * b), 1);
    }
  }

  function drawGiftBox(cx, baseY, w, h, zBase, boxRgb, ribbonRgb, fade) {
    const halfW = w / 2;
    const bowY = baseY - h;

    for (let dy = 0; dy <= h; dy += 0.45) {
      for (let dx = -halfW; dx <= halfW; dx += 0.5) {
        const isRibbonV = Math.abs(dx) < 1.15;
        const isRibbonH = Math.abs(dy - h * 0.48) < 0.75;
        const isLidEdge = dy < 0.85;
        const shade = (0.72 + 0.28 * (1 - (dx + halfW) / w) + (isLidEdge ? 0.14 : 0)) * fade;
        const colSrc = (isRibbonV || isRibbonH) ? ribbonRgb : boxRgb;
        const ch = (isRibbonV || isRibbonH) ? '@' : isLidEdge ? '=' : '#';
        plot(
          cx + dx,
          baseY - h + dy,
          zBase + (isRibbonV || isRibbonH ? 0.35 : 0),
          ch,
          rgb(colSrc[0] * shade, colSrc[1] * shade, colSrc[2] * shade),
          (isRibbonV || isRibbonH) && fade > 0.5 ? 1 : 0
        );
      }
    }

    plot(cx - 1.5, bowY - 0.7, zBase + 0.5, '(', rgb(ribbonRgb[0] * fade, ribbonRgb[1] * fade, ribbonRgb[2] * fade), 1);
    plot(cx - 0.6, bowY - 0.7, zBase + 0.6, '*', rgb(255 * fade, 250 * fade, 180 * fade), 1);
    plot(cx + 0.6, bowY - 0.7, zBase + 0.6, '*', rgb(255 * fade, 250 * fade, 180 * fade), 1);
    plot(cx + 1.5, bowY - 0.7, zBase + 0.5, ')', rgb(ribbonRgb[0] * fade, ribbonRgb[1] * fade, ribbonRgb[2] * fade), 1);
  }

  function drawGifts(t) {
    const show = clamp((t - 0.8) / 0.8, 0, 1);
    if (show <= 0) return;

    const red = [232, 46, 56];
    const crimson = [195, 28, 45];
    const coral = [245, 78, 66];
    const gold = [253, 224, 71];
    const amber = [251, 191, 36];

    drawGiftBox(38, 48.2, 9.0, 5.2, 11.0, red, gold, show);
    drawGiftBox(46.5, 48.6, 6.6, 3.8, 12.2, crimson, amber, show);

    drawGiftBox(85, 48.6, 9.4, 5.0, 12.0, red, gold, show);
    drawGiftBox(94, 48.2, 7.6, 4.4, 11.2, coral, gold, show);
    drawGiftBox(101.5, 48.8, 6.0, 3.3, 12.5, crimson, amber, show);
  }

  function drawFireworks(t) {
    if (t < 1.3) return;
    const cyclePeriod = 2.05;
    const baseIdx = Math.floor((t - 1.3) / cyclePeriod);

    for (let k = Math.max(0, baseIdx - 1); k <= baseIdx; k++) {
      const startTime = 1.3 + k * cyclePeriod;
      const age = t - startTime;
      if (age < 0 || age > 3.1) continue;

      const fw = FIREWORK_PRESETS[k % FIREWORK_PRESETS.length];

      if (age < 0.42) {
        const p = age / 0.42;
        const ry = 42 - (42 - fw.y) * p;
        for (let tail = 0; tail < 5; tail++) {
          const ty = ry + tail * 0.85;
          const fade = 1 - tail / 5;
          plot(
            fw.x,
            ty,
            -2,
            tail === 0 ? '@' : '|',
            rgb(fw.c1[0] * fade, fw.c1[1] * fade, fw.c1[2] * fade),
            1
          );
        }
      } else {
        const bAge = age - 0.42;
        const life = 2.68;
        const prog = clamp(bAge / life, 0, 1);
        const expand = 1 - Math.pow(1 - Math.min(1, bAge / 1.15), 2.5);
        const fade = prog < 0.55 ? 1 : 1 - (prog - 0.55) / 0.45;
        const gravity = bAge * bAge * 1.15;

        for (let i = 0; i < FW_RAYS.length; i++) {
          const ray = FW_RAYS[i];
          const rad = fw.r * expand * ray.speedMul;

          const steps = prog < 0.45 ? 3 : 2;
          for (let s = 0; s < steps; s++) {
            const frac = 1 - s * 0.14;
            const px = fw.x + ray.dx * rad * frac * 1.25;
            const py = fw.y + ray.dy * rad * frac * 0.68 + gravity * (1 - s * 0.2);
            const pz = -3 + ray.dz * 2;
            const localFade = fade * (1 - s * 0.32);
            if (localFade <= 0.12) continue;

            const isCore = s === 0 && prog < 0.35;
            const c = isCore ? fw.c1 : fw.c2;
            const ch = s === 0
              ? (localFade > 0.72 ? '@' : localFade > 0.45 ? '*' : '+')
              : (localFade > 0.5 ? ':' : '.');

            plot(px, py, pz, ch, rgb(c[0] * localFade, c[1] * localFade, c[2] * localFade), localFade > 0.35 ? 1 : 0);
          }
        }
      }
    }
  }

  function drawSnow(t) {
    for (const f of SNOWFLAKES) {
      const y = (f.y + t * f.speed) % ROWS;
      const x = (f.x + Math.sin(t * f.swayFreq + f.phase) * f.swayAmp + COLS) % COLS;
      const bright = 0.55 + 0.45 * f.depth;
      const ch = f.depth > 0.8 ? '*' : f.depth > 0.48 ? '+' : f.depth > 0.22 ? '·' : '.';
      plot(
        x,
        y,
        14 + f.depth * 2,
        ch,
        rgb(205 * bright, 228 * bright, 255 * bright),
        f.depth > 0.82 ? 1 : 0
      );
    }
  }

  function renderToCanvas(t) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      glowCanvas.width = Math.max(1, Math.round(w * 0.35));
      glowCanvas.height = Math.max(1, Math.round(h * 0.35));
    }

    const isPortrait = h > w;
    const visibleCols = isPortrait ? 86 : COLS;
    const cellW = w / visibleCols;
    const fontSize = isPortrait
      ? Math.max(7, cellW * 1.58)
      : Math.max(8, Math.min(cellW * 1.58, (h / ROWS) * 1.02));
    const cellH = isPortrait ? Math.min(h / ROWS, cellW * 2.35) : h / ROWS;
    const gridW = cellW * COLS;
    const gridH = cellH * ROWS;
    const offsetX = (w - gridW) / 2;
    const offsetY = isPortrait ? Math.max(0, h - gridH) : 0;

    ctx.fillStyle = '#000205';
    ctx.fillRect(0, 0, w, h);

    const gw = glowCanvas.width;
    const gh = glowCanvas.height;
    const scaleX = gw / w;
    const scaleY = gh / h;
    const gCellW = cellW * scaleX;
    const gCellH = cellH * scaleY;
    const gOffX = offsetX * scaleX;
    const gOffY = offsetY * scaleY;
    glowCtx.clearRect(0, 0, gw, gh);

    for (let y = 0; y < ROWS; y++) {
      const rowBase = y * COLS;
      for (let x = 0; x < COLS; x++) {
        const idx = rowBase + x;
        if (!emissive[idx] || !colors[idx]) continue;
        glowCtx.fillStyle = colors[idx];
        glowCtx.fillRect(
          gOffX + x * gCellW,
          gOffY + y * gCellH,
          Math.max(1.5, gCellW * 1.4),
          Math.max(1.5, gCellH * 1.4)
        );
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55;
    ctx.filter = `blur(${Math.max(4, Math.round(fontSize * 0.65))}px)`;
    ctx.drawImage(glowCanvas, 0, 0, w, h);
    ctx.restore();

    ctx.font = `700 ${fontSize.toFixed(1)}px "JetBrains Mono", ui-monospace, Consolas, monospace`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    // Fill upper sky with twinkling stars and falling snow on tall portrait screens
    if (offsetY > 2) {
      for (const s of SKY_STARS) {
        const b = 0.5 + 0.5 * Math.sin(t * s.speed + s.phase);
        if (b < 0.25) continue;
        const sx = (s.x / COLS) * w;
        const sy = (s.y / 34) * offsetY;
        const ch = b > 0.88 ? '*' : b > 0.62 ? '+' : '·';
        const intensity = 120 + 130 * b;
        ctx.fillStyle = s.tint > 0.75
          ? rgb(intensity, intensity * 0.94, intensity * 0.72)
          : rgb(intensity * 0.85, intensity * 0.92, intensity);
        ctx.fillText(ch, sx, sy);
      }

      for (const f of SNOWFLAKES) {
        const sy = (((f.y + t * f.speed) % ROWS) / ROWS) * offsetY;
        const sx = (((f.x + Math.sin(t * f.swayFreq + f.phase) * f.swayAmp + COLS) % COLS) / COLS) * w;
        const bright = 0.55 + 0.45 * f.depth;
        const ch = f.depth > 0.8 ? '*' : f.depth > 0.48 ? '+' : f.depth > 0.22 ? '·' : '.';
        ctx.fillStyle = rgb(205 * bright, 228 * bright, 255 * bright);
        ctx.fillText(ch, sx, sy);
      }
    }

    for (let y = 0; y < ROWS; y++) {
      const cy = offsetY + (y + 0.52) * cellH;
      const rowBase = y * COLS;
      for (let x = 0; x < COLS; x++) {
        const idx = rowBase + x;
        const ch = chars[idx];
        if (ch === ' ' || !colors[idx]) continue;
        ctx.fillStyle = colors[idx];
        ctx.fillText(ch, offsetX + (x + 0.5) * cellW, cy);
      }
    }
  }

  let startTime = performance.now();

  function frame(now) {
    const t = (now - startTime) / 1000;
    clearFrame();
    drawSkyStars(t);
    drawFireworks(t);
    drawTree(t);
    drawGifts(t);
    drawSnow(t);
    renderToCanvas(t);
    requestAnimationFrame(frame);
  }

  window.resetWinterScene = () => {
    startTime = performance.now();
  };

  if (replayBtn) {
    replayBtn.addEventListener('click', window.resetWinterScene);
  }

  if (fullscreenBtn && magicWindow) {
    fullscreenBtn.addEventListener('click', async () => {
      try {
        if (!document.fullscreenElement) {
          await magicWindow.requestFullscreen();
        } else {
          await document.exitFullscreen();
        }
      } catch (_) {
      }
    });
  }

  buildBackground();
  requestAnimationFrame(frame);
})();
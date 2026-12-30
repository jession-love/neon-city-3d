/* NEON CITY 3D — 工具函数 / 输入 / 音频合成 */
window.NC = {};
(function (NC) {
  'use strict';

  NC.rand = (a, b) => a + Math.random() * (b - a);
  NC.randi = (a, b) => Math.floor(NC.rand(a, b + 1));
  NC.pick = (a) => a[Math.floor(Math.random() * a.length)];
  NC.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  NC.lerp = (a, b, t) => a + (b - a) * t;
  NC.wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
  NC.angleTo = (from, to, t) => from + NC.wrap(to - from) * Math.min(1, t);
  NC.dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
  NC.mulberry32 = function (seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  };

  // 道路中心线坐标（7x7 网格，街区中心在 80k+40）
  NC.ROADS = [-240, -160, -80, 0, 80, 160, 240];
  NC.WORLD_LIMIT = 250;
  NC.SIDEWALK_H = 0.16;

  // 地面高度：街区人行道 0.16，其余 0
  NC.groundH = function (x, z) {
    const rx = ((x % 80) + 80) % 80, rz = ((z % 80) + 80) % 80;
    return (rx > 8 && rx < 72 && rz > 8 && rz < 72) ? NC.SIDEWALK_H : 0;
  };

  // 圆 vs 建筑多边形（b.poly 为扁平顶点数组 [x0,z0,x1,z1,...]，可凹）：点在轮廓内或距轮廓边 < r 即命中
  NC.polyHit = function (b, x, z, r) {
    const poly = b.poly, n = poly.length >> 1;
    let inside = false, dmin = 1e18;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = poly[i * 2], zi = poly[i * 2 + 1], xj = poly[j * 2], zj = poly[j * 2 + 1];
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
      const dx = xj - xi, dz = zj - zi, L2 = dx * dx + dz * dz || 1e-9;
      let t = ((x - xi) * dx + (z - zi) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = x - (xi + dx * t), qz = z - (zi + dz * t), d2 = qx * qx + qz * qz;
      if (d2 < dmin) dmin = d2;
    }
    return inside || dmin < r * r;
  };
  // 点到多边形最近边界点（用于把车辆从墙里沿最近边推出）
  NC.polyClosest = function (poly, x, z) {
    const n = poly.length >> 1;
    let inside = false, bx = 0, bz = 0, bd = 1e18;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = poly[i * 2], zi = poly[i * 2 + 1], xj = poly[j * 2], zj = poly[j * 2 + 1];
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
      const dx = xj - xi, dz = zj - zi, L2 = dx * dx + dz * dz || 1e-9;
      let t = ((x - xi) * dx + (z - zi) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = xi + dx * t, pz = zi + dz * t;
      const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
      if (d2 < bd) { bd = d2; bx = px; bz = pz; }
    }
    return { inside: inside, x: bx, z: bz, d: Math.sqrt(bd) };
  };
  // 圆 vs 建筑碰撞检测（带空间网格加速）：带真实轮廓的建筑按多边形判定，其余退回 AABB
  NC.hitAABB = function (x, z, r) {
    const A = NC.queryAABBs ? NC.queryAABBs(x - r, z - r, x + r, z + r) : NC.WORLD.aabbs;
    for (let i = 0; i < A.length; i++) {
      const b = A[i];
      if (b.poly) { if (NC.polyHit(b, x, z, r)) return b; continue; }
      const cx = NC.clamp(x, b.x0, b.x1), cz = NC.clamp(z, b.z0, b.z1);
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < r * r) return b;
    }
    return null;
  };

  // ---------------- 输入 ----------------
  NC.input = { keys: {}, mouse: { dx: 0, dy: 0, left: false, right: false, locked: false, moved: false, cx: 0, cy: 0, has: false, lockFail: false } };
  NC.initInput = function (canvas, onKey) {
    const I = NC.input;
    addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].indexOf(e.code) >= 0) e.preventDefault();
      if (!I.keys[e.code] && onKey) onKey(e.code, e);
      I.keys[e.code] = true;
    });
    addEventListener('keyup', (e) => { I.keys[e.code] = false; });
    addEventListener('blur', () => { I.keys = {}; I.mouse.left = false; I.mouse.right = false; });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) I.mouse.left = true;
      if (e.button === 2) I.mouse.right = true;
      if (NC.onCanvasDown) NC.onCanvasDown(e);
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) I.mouse.left = false;
      if (e.button === 2) I.mouse.right = false;
    });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      const had = I.mouse.has;
      I.mouse.cx = e.clientX; I.mouse.cy = e.clientY; I.mouse.has = true;
      if (I.mouse.locked) { I.mouse.dx += e.movementX || 0; I.mouse.dy += e.movementY || 0; }
      else if (had) {
        // 未锁定指针（内嵌预览等）时也累计相对位移：相对位移 + 屏幕边缘转向双通道，视角更跟手
        const mx = e.movementX || 0, my = e.movementY || 0;
        if (Math.abs(mx) < 180 && Math.abs(my) < 180) { I.mouse.dx += mx * 0.6; I.mouse.dy += my * 0.6; }
      }
    });
    document.addEventListener('pointerlockchange', () => {
      I.mouse.locked = document.pointerLockElement === canvas;
      if (I.mouse.locked) I.mouse.lockFail = false;
      if (NC.onLockChange) NC.onLockChange(I.mouse.locked);
    });
    document.addEventListener('pointerlockerror', () => {
      I.mouse.locked = false; I.mouse.lockFail = true;
      if (NC.onLockChange) NC.onLockChange(false);
    });
  };

  // ---------------- 音频（WebAudio 现场合成，无外部素材） ----------------
  NC.audio = (function () {
    let ctx = null, master = null, engine = null, sirenOsc = null, sirenGain = null, sirenPhase = 0, noiseBuffer = null, radioRt = 0, radioStep = 0;
    let ambSrc = null, ambFlt = null, ambGain = null, ambZone = '';
    let rainSrc = null, rainFlt = null, rainGain = null, rainLvl = 0;
    function makeNoise(dur) {
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    }
    function noise(dur, vol, f0, f1, type, delay) {
      if (!ctx) return;
      try {
        const src = ctx.createBufferSource(); src.buffer = noiseBuffer;
        src.loop = true;
        const flt = ctx.createBiquadFilter(); flt.type = type || 'lowpass';
        const t = ctx.currentTime + (delay || 0);
        flt.frequency.setValueAtTime(f0, t);
        flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(Math.max(0.0002, vol), t);
        g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
        src.connect(flt); flt.connect(g); g.connect(master);
        src.start(t, Math.random() * 1.0); src.stop(t + dur + 0.03);
      } catch (e) {}
    }
    function tone(freq, dur, vol, type, slideTo, delay) {
      if (!ctx) return;
      try {
        const t0 = ctx.currentTime + (delay || 0);
        const o = ctx.createOscillator(); o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t0);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(master);
        o.start(t0); o.stop(t0 + dur + 0.04);
      } catch (e) {}
    }
    return {
      init() {
        if (ctx) return;
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          ctx = new AC();
          master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
          noiseBuffer = makeNoise(1.4);
          // 分区环境音底噪（江边风声 / 商业街人车 / 室内空调低鸣），淡入淡出切换
          ambSrc = ctx.createBufferSource(); ambSrc.buffer = noiseBuffer; ambSrc.loop = true;
          ambFlt = ctx.createBiquadFilter(); ambFlt.type = 'lowpass'; ambFlt.frequency.value = 300;
          ambGain = ctx.createGain(); ambGain.gain.value = 0;
          ambSrc.connect(ambFlt); ambFlt.connect(ambGain); ambGain.connect(master);
          ambSrc.start();
        } catch (e) { ctx = null; }
      },
      resume() { if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} } },
      engine(ratio, throttle, on) {
        if (!ctx) return;
        if (on && !engine) {
          try {
            const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 55;
            const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 27.5;
            const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 420; flt.Q.value = 1.6;
            const g = ctx.createGain(); g.gain.value = 0;
            o1.connect(flt); o2.connect(flt); flt.connect(g); g.connect(master);
            o1.start(); o2.start();
            engine = { o1, o2, flt, g };
          } catch (e) { return; }
        }
        if (!engine) return;
        const t = ctx.currentTime;
        if (!on) { engine.g.gain.setTargetAtTime(0, t, 0.09); return; }
        const f = 46 + ratio * 150 + throttle * 14;
        engine.o1.frequency.setTargetAtTime(f, t, 0.05);
        engine.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
        engine.flt.frequency.setTargetAtTime(300 + ratio * 900 + throttle * 220, t, 0.06);
        engine.g.gain.setTargetAtTime(0.03 + ratio * 0.05 + throttle * 0.02, t, 0.07);
      },
      siren(level) {
        if (!ctx) return;
        if (level > 0.02 && !sirenOsc) {
          try {
            sirenOsc = ctx.createOscillator(); sirenOsc.type = 'triangle'; sirenOsc.frequency.value = 700;
            sirenGain = ctx.createGain(); sirenGain.gain.value = 0;
            sirenOsc.connect(sirenGain); sirenGain.connect(master); sirenOsc.start();
            sirenPhase = 0;
          } catch (e) { return; }
        }
        if (!sirenOsc) return;
        const t = ctx.currentTime;
        sirenGain.gain.setTargetAtTime(Math.min(1, level) * 0.06, t, 0.12);
        sirenPhase += 1 / 60;
        if (sirenPhase > 0.34) {
          sirenPhase = 0;
          sirenOsc.frequency.setTargetAtTime(sirenOsc.frequency.value > 800 ? 640 : 930, t, 0.02);
        }
      },
      // 分区环境音：river 江风 / street 街市 / indoor 室内 / night 夜色
      ambient(zone) {
        if (!ctx || !ambGain || zone === ambZone) return;
        ambZone = zone;
        const cfg = {
          river: { f: 260, g: 0.045, type: 'lowpass' },
          street: { f: 780, g: 0.032, type: 'bandpass' },
          indoor: { f: 150, g: 0.022, type: 'lowpass' },
          night: { f: 420, g: 0.018, type: 'lowpass' },
        }[zone] || { f: 300, g: 0.018, type: 'lowpass' };
        ambFlt.type = cfg.type;
        const t = ctx.currentTime;
        ambFlt.frequency.setTargetAtTime(cfg.f, t, 0.35);
        ambGain.gain.setTargetAtTime(cfg.g, t, 0.35);
      },
      shot(v, pitch, rev) {
        v = v || 1; pitch = pitch || 1; rev = rev || 0;
        noise(0.045, 0.5 * v, 5600 * pitch, 1400, 'bandpass');
        noise(0.17, 0.46 * v, 2400 * pitch, 240, 'lowpass');
        tone(170 * pitch, 0.1, 0.38 * v, 'triangle', 48);
        tone(72 * pitch, 0.2, 0.24 * v, 'sine', 34, 0.008);
        noise(0.32, 0.09 * v, 900, 160, 'lowpass', 0.05);
        // 室内 / 高楼间枪声混响（多级延迟反射）
        if (rev > 0.01) {
          noise(0.22, 0.16 * v * rev, 2200, 320, 'lowpass', 0.06);
          noise(0.3, 0.09 * v * rev, 1400, 200, 'lowpass', 0.15);
          tone(120 * pitch, 0.22, 0.08 * v * rev, 'sine', 55, 0.08);
        }
      },
      empty() { tone(1500, 0.03, 0.12, 'square', 900); noise(0.03, 0.12, 3400, 1600, 'highpass'); },
      reload(dur) {
        const t = dur || 1.2;
        noise(0.05, 0.24, 2400, 700, 'bandpass'); tone(330, 0.04, 0.12, 'square', 180);
        noise(0.07, 0.28, 1500, 480, 'bandpass', t * 0.55); tone(250, 0.05, 0.15, 'square', 150, t * 0.55);
      },
      reloadDone() { noise(0.05, 0.3, 3200, 900, 'bandpass'); tone(540, 0.04, 0.14, 'square', 260, 0.05); noise(0.04, 0.22, 2600, 800, 'bandpass', 0.09); },
      hit(head) { tone(head ? 1320 : 900, 0.05, 0.17, 'square', head ? 760 : 580); noise(0.04, 0.15, 2800, 900, 'bandpass'); },
      crash(v) { noise(0.28, 0.5 * v, 700, 90, 'lowpass'); tone(70, 0.2, 0.35 * v, 'sine', 40); },
      // 入水 / 出水水花：宽带噪声下扫 + 低频闷响；stroke 为划水时的轻拍水声
      splash(v) {
        v = v || 1;
        noise(0.42, 0.22 * v, 2600, 260, 'lowpass');
        noise(0.24, 0.14 * v, 3600, 900, 'bandpass');
        tone(120, 0.16, 0.08 * v, 'sine', 52);
      },
      stroke() { noise(0.14, 0.055, 1900, 420, 'bandpass'); },
      explode() { noise(1.0, 0.85, 900, 60, 'lowpass'); tone(90, 0.7, 0.55, 'sine', 28); noise(0.3, 0.45, 3800, 800, 'bandpass'); },
      firework(x, z, vol) {
        const g = NC.game;
        let k = 1;
        if (g && g.focusX) { const d = Math.hypot(x - g.focusX(), z - g.focusZ()); k = NC.clamp(1 - d / 1800, 0.04, 1); }
        const v = (vol || 0.8) * k;
        if (v < 0.05) return;
        if (vol < 0.5) { noise(0.55, 0.08 * v, 4200, 900, 'bandpass'); tone(680, 0.5, 0.03 * v, 'sine', 1500); return; }
        const delay = 0.28 + Math.random() * 0.16;
        noise(0.7, 0.62 * v, 1100, 70, 'lowpass', delay);
        tone(78, 0.5, 0.42 * v, 'sine', 30, delay);
        noise(0.42, 0.32 * v, 4200, 700, 'bandpass', delay + 0.04);
        noise(0.5, 0.18 * v, 2600, 900, 'highpass', delay + 0.24);
      },
      hurt() { tone(220, 0.14, 0.22, 'square', 90); },
      // 雷声：低频轰鸣 + 次声 + 延迟滚雷
      thunder(v) {
        v = v || 0.6;
        noise(0.9, 0.42 * v, 900, 120, 'lowpass', 0);
        noise(2.6, 0.55 * v, 220, 36, 'lowpass', 0.03);
        tone(46, 1.8, 0.30 * v, 'sine', 26, 0.06);
        noise(1.5, 0.18 * v, 1800, 240, 'bandpass', 0.3);
      },
      // 雨声：循环带通噪声，增益随雨量平滑变化
      rain(level) {
        if (!ctx) return;
        level = Math.max(0, Math.min(1, level || 0));
        if (level > 0.01 && !rainSrc) {
          try {
            rainSrc = ctx.createBufferSource(); rainSrc.buffer = noiseBuffer; rainSrc.loop = true;
            rainFlt = ctx.createBiquadFilter(); rainFlt.type = 'bandpass'; rainFlt.frequency.value = 1650; rainFlt.Q.value = 0.55;
            rainGain = ctx.createGain(); rainGain.gain.value = 0;
            rainSrc.connect(rainFlt); rainFlt.connect(rainGain); rainGain.connect(master); rainSrc.start();
          } catch (e) { return; }
        }
        if (!rainGain) return;
        if (Math.abs(level - rainLvl) < 0.02) return;
        rainLvl = level;
        rainGain.gain.setTargetAtTime(level * 0.15, ctx.currentTime, 0.45);
      },
      wasted() { tone(320, 1.4, 0.26, 'sawtooth', 40); noise(0.6, 0.35, 400, 60); },
      pickup() { tone(880, 0.09, 0.2, 'sine'); tone(1320, 0.14, 0.2, 'sine', null, 0.08); },
      ui() { tone(660, 0.08, 0.18, 'triangle'); },
      ok() { tone(520, 0.1, 0.18, 'triangle'); tone(780, 0.16, 0.18, 'triangle', null, 0.09); },
      cash() { tone(1040, 0.08, 0.2, 'triangle'); tone(1560, 0.12, 0.2, 'triangle', null, 0.07); },
      punch() { noise(0.08, 0.3, 520, 140, 'lowpass'); tone(88, 0.09, 0.24, 'sine', 48); },
      radio(dt, idx, on) {
        if (!ctx || !on || idx <= 0) { radioRt = 0; return; }
        radioRt -= dt;
        if (radioRt > 0) return;
        radioRt = 0.235;
        const st = (idx - 1) % 6;
        const s = radioStep % 16; radioStep++;
        const scales = [[0, 3, 5, 7, 10], [0, 2, 3, 7, 8], [0, 2, 4, 7, 9], [0, 2, 5, 7, 9], [0, 3, 7, 10, 12], [0, 4, 7, 9, 11]];
        const roots = [110, 98, 116.54, 82.4, 130.81, 92.5];
        const sc = scales[st], root = roots[st];
        const bassSteps = [
          [0, -1, 0, -1, 3, -1, 0, 4], [0, 0, 2, 2, 3, 3, 4, 4], [0, -1, 0, 2, 4, 2, 3, 0],
          [0, -1, 2, -1, 0, 3, -1, 2], [0, 2, -1, 4, -1, 3, 2, -1], [0, -1, 0, -1, 2, -1, 3, -1],
        ][st];
        const b = bassSteps[s % 8];
        if (b >= 0) tone(root * Math.pow(2, sc[b % sc.length] / 12), 0.22, 0.085, 'triangle');
        if (s % 4 === 0) tone(118, 0.1, 0.085, 'sine', 44);
        if (s % 4 === 2) noise(0.035, 0.05, 7000, 5200, 'highpass');
        if (s % 2 === 0) { const mi = (s * 7 + st * 3) % sc.length; tone(root * 4 * Math.pow(2, sc[mi] / 12), 0.2, 0.032, 'square'); }
        if (s === 15) radioStep = 0;
      },
    };
  })();
})(window.NC);

/* 星城长沙 3D — 立面与屋顶精细建模（二期）
 * 立面：外凸玻璃栏板阳台 / 铁艺阳台、三面玻璃飘窗、空调外机（含支架与做旧色差）、防盗网笼、
 *       楼层腰线/檐口挑板（底部烘焙 AO）、石材竖向壁柱、外墙落水管、阳台晾晒衣物。
 * 屋顶：带压顶线的女儿墙、楼梯间/电梯机房、不锈钢水塔、太阳能热水器、屋顶空调机组（冷却塔）。
 * 商业/幕墙：底层石材/铝板线脚、入口雨棚挑板、楼层分隔带与竖向翼片。
 * 性能：全部构件使用 InstancedMesh（一张 alphaTest 图集材质），矩阵直写 Float32Array；
 *       160m 网格按需惰性构建（每帧 1 格且限时），近景构件 165m 显示、屋顶构件 560m 显示，远离释放。
 */
(function (NC) {
  'use strict';

  const CS = 160;
  const NEAR_D = 165, NEAR_HIDE = 195;
  const ROOF_D = 560, ROOF_HIDE = 680;
  const DROP_D = 950;

  let scene = null, W = null, mat = null, protos = null, doorPos = [];
  let matTrim = null, matAviation = null;
  const cells = new Map();
  const active = new Map();
  let queue = [], builtCount = 0, checkT = 0;
  const frustum = new THREE.Frustum(), pvMat = new THREE.Matrix4(), tmpSphere = new THREE.Sphere();
  const EXCL = [];
  function neonOn() { return !NC.Env || NC.Env.night > 0.06; }

  function hash(a, b) { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123; return s - Math.floor(s); }
  function insidePoly(pts, x, z) {
    let inside = false, n = pts.length >> 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = pts[i * 2], zi = pts[i * 2 + 1], xj = pts[j * 2], zj = pts[j * 2 + 1];
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
    }
    return inside;
  }
  function roadDistGrid() {
    const C = window.NC_CITY, grid = new Map(), cell = 64;
    if (!C || !C.r) return function () { return 999; };
    for (let ri = 0; ri < C.r.length; ri++) {
      const r = C.r[ri];
      for (let k = 2; k < r.length - 2; k += 2) {
        const ax = r[k], az = r[k + 1], bx = r[k + 2], bz = r[k + 3];
        const s = [ax, az, bx, bz];
        const pad = 40;
        for (let gx = Math.floor((Math.min(ax, bx) - pad) / cell); gx <= Math.floor((Math.max(ax, bx) + pad) / cell); gx++) {
          for (let gz = Math.floor((Math.min(az, bz) - pad) / cell); gz <= Math.floor((Math.max(az, bz) + pad) / cell); gz++) {
            const key = gx * 100003 + gz; let a = grid.get(key);
            if (!a) { a = []; grid.set(key, a); } a.push(s);
          }
        }
      }
    }
    return function (x, z) {
      const a = grid.get(Math.floor(x / cell) * 100003 + Math.floor(z / cell));
      if (!a) return 999;
      let best = 999;
      for (let i = 0; i < a.length; i++) {
        const s = a[i], dx = s[2] - s[0], dz = s[3] - s[1], L2 = dx * dx + dz * dz || 1;
        let t = ((x - s[0]) * dx + (z - s[1]) * dz) / L2; if (t < 0) t = 0; else if (t > 1) t = 1;
        const d = Math.hypot(x - (s[0] + dx * t), z - (s[1] + dz * t));
        if (d < best) best = d;
      }
      return best;
    };
  }
  let roadDist = function () { return 30; };

  // ---------------- 图集与材质 ----------------
  const REG = {
    GLASS: [3, 3, 125, 125], STONE: [131, 3, 253, 125], METAL: [259, 3, 381, 125],
    AC: [387, 3, 509, 125], BARS: [3, 131, 125, 253], CAGE: [131, 131, 253, 253],
    LOUVER: [259, 131, 381, 253], CLOTH: [387, 131, 509, 253], FAN: [3, 259, 125, 381],
    DOOR: [131, 259, 253, 381], SOLAR: [259, 259, 381, 381],
  };
  function uvRect(name) {
    const r = REG[name];
    return [r[0] / 512, 1 - r[3] / 512, r[2] / 512, 1 - r[1] / 512]; // u0,v0,u1,v1
  }

  function makeAtlas() {
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), r = NC.mulberry32(47123);
    g.clearRect(0, 0, S, S);

    function speckle(x0, y0, w, h, base, n) {
      g.fillStyle = base; g.fillRect(x0, y0, w, h);
      for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)'; g.fillRect(x0 + r() * w, y0 + r() * h, 2, 2); }
    }
    // GLASS
    (function () {
      const x = 2, y = 2, s = 128, gr = g.createLinearGradient(x, y, x, y + s);
      gr.addColorStop(0, '#9cc4de'); gr.addColorStop(0.45, '#6f97b8'); gr.addColorStop(1, '#4c6e8c');
      g.fillStyle = gr; g.fillRect(x, y, s, s);
      g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.moveTo(x + 12, y); g.lineTo(x + 62, y); g.lineTo(x + 26, y + s); g.lineTo(x - 10, y + s); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.moveTo(x + 72, y); g.lineTo(x + 88, y); g.lineTo(x + 54, y + s); g.lineTo(x + 40, y + s); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x, y, s, 5); // 顶部栏杆反光
      g.fillStyle = 'rgba(20,28,36,0.45)'; g.fillRect(x, y + s - 6, s, 6);
    })();
    speckle(130, 2, 126, 126, '#ece9e2', 1800);   // STONE
    // METAL
    g.fillStyle = '#434850'; g.fillRect(258, 2, 126, 126);
    for (let y = 4; y < 126; y += 3) { g.fillStyle = 'rgba(255,255,255,0.04)'; g.fillRect(258, y, 126, 1); }
    // AC（外机正面）
    (function () {
      const x = 386, y = 2;
      g.fillStyle = '#e9e8e3'; g.fillRect(x, y, 126, 126);
      g.fillStyle = '#d6d5cf'; g.fillRect(x + 6, y + 6, 114, 114);
      const cx = x + 80, cy = y + 64, rad = 42;
      g.fillStyle = '#353a40'; g.beginPath(); g.arc(cx, cy, rad, 0, 6.283); g.fill();
      g.strokeStyle = 'rgba(215,218,222,0.6)'; g.lineWidth = 1.5;
      for (let rr = 10; rr < rad; rr += 7) { g.beginPath(); g.arc(cx, cy, rr, 0, 6.283); g.stroke(); }
      for (let a = 0; a < 16; a++) { const an = a * Math.PI / 8; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(an) * rad, cy + Math.sin(an) * rad); g.stroke(); }
      g.fillStyle = '#8e9398'; g.beginPath(); g.arc(cx, cy, 10, 0, 6.283); g.fill();
      g.fillStyle = '#a7aaa8'; for (let yy = y + 20; yy < y + 108; yy += 6) g.fillRect(x + 14, yy, 34, 2.5);
    })();
    // BARS（镂空竖向栏杆，alpha=0 背景）
    (function () {
      const x = 2, y = 130;
      g.fillStyle = '#3e434b'; g.fillRect(x, y + 2, 126, 6); g.fillRect(x, y + 118, 126, 7); g.fillRect(x, y + 18, 126, 3);
      for (let bx = x + 5; bx < x + 124; bx += 12) {
        g.fillStyle = '#32373e'; g.fillRect(bx, y, 4.5, 126);
        g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(bx + 0.5, y, 1.2, 126);
      }
    })();
    // CAGE（不锈钢防盗网）
    (function () {
      const x = 130, y = 130;
      g.fillStyle = '#c6ccd2';
      for (let bx = x + 4; bx < x + 124; bx += 15) { g.fillRect(bx, y, 3, 126); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(bx, y, 1, 126); g.fillStyle = '#c6ccd2'; }
      for (let by = y + 4; by < y + 124; by += 22) { g.fillRect(x, by, 126, 3); }
      g.fillRect(x, y, 126, 5); g.fillRect(x, y + 121, 126, 5);
    })();
    // LOUVER
    (function () {
      const x = 258, y = 130;
      g.fillStyle = '#8b9299'; g.fillRect(x, y, 126, 126);
      for (let yy = y; yy < y + 126; yy += 8) { g.fillStyle = '#454c54'; g.fillRect(x, yy, 126, 3); g.fillStyle = '#b9c0c6'; g.fillRect(x, yy + 3, 126, 2); }
    })();
    // CLOTH（浅色布料，靠 instanceColor 染色）
    (function () {
      const x = 386, y = 130;
      g.fillStyle = '#f2f2f0'; g.fillRect(x, y, 126, 126);
      for (let bx = x; bx < x + 126; bx += 10) { g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(bx, y, 4, 126); }
    })();
    // FAN（屋顶风机顶面）
    (function () {
      const x = 2, y = 258;
      g.fillStyle = '#9aa1a8'; g.fillRect(x, y, 126, 126);
      g.fillStyle = '#2c3138'; g.beginPath(); g.arc(x + 64, y + 64, 48, 0, 6.283); g.fill();
      g.strokeStyle = '#8d959d'; g.lineWidth = 2;
      for (let rr = 10; rr < 48; rr += 8) { g.beginPath(); g.arc(x + 64, y + 64, rr, 0, 6.283); g.stroke(); }
      g.fillStyle = '#707880'; g.beginPath(); g.arc(x + 64, y + 64, 11, 0, 6.283); g.fill();
    })();
    // DOOR
    (function () {
      const x = 130, y = 258;
      g.fillStyle = '#58616c'; g.fillRect(x, y, 126, 126);
      g.strokeStyle = '#2b3138'; g.lineWidth = 8; g.strokeRect(x + 4, y + 2, 118, 124);
      g.fillStyle = '#c6cbd0'; g.fillRect(x + 96, y + 66, 6, 16);
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 26, y + 20, 74, 34);
    })();
    // SOLAR（真空管太阳能集热器）
    (function () {
      const x = 258, y = 258;
      g.fillStyle = '#162c4c'; g.fillRect(x, y, 126, 126);
      for (let tx = x + 3; tx < x + 124; tx += 10) {
        const tg = g.createLinearGradient(tx, 0, tx + 8, 0);
        tg.addColorStop(0, '#12274a'); tg.addColorStop(0.35, '#4c82c4'); tg.addColorStop(0.55, '#1d4378'); tg.addColorStop(1, '#0e1f3c');
        g.fillStyle = tg; g.fillRect(tx, y, 8, 126);
      }
    })();

    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
  }

  // ---------------- 原型几何构造 ----------------
  function PB() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  PB.prototype.quad = function (p0, p1, p2, p3, n, reg, col) {
    const uv = uvRect(reg), k = this.p.length / 3;
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2], bx = p3[0] - p0[0], by = p3[1] - p0[1], bz = p3[2] - p0[2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    const flip = (cx * n[0] + cy * n[1] + cz * n[2]) < 0;
    const uvs = flip ? [uv[0], uv[1], uv[0], uv[3], uv[2], uv[3], uv[2], uv[1]] : [uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]];
    const pts = flip ? [p0, p3, p2, p1] : [p0, p1, p2, p3];
    for (let j = 0; j < 4; j++) {
      this.p.push(pts[j][0], pts[j][1], pts[j][2]); this.n.push(n[0], n[1], n[2]);
      this.uv.push(uvs[j * 2], uvs[j * 2 + 1]); this.c.push(col[0], col[1], col[2]);
    }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  // 本地盒子，facesReg 可指定 { f, s, t, b, k }，AO 用底部暗色压暗
  PB.prototype.box = function (x0, y0, z0, x1, y1, z1, reg, aoBottom) {
    const rr = (typeof reg === 'string') ? { f: reg, s: reg, t: reg, k: reg } : reg;
    const ab = aoBottom === undefined ? 0.5 : aoBottom;
    const W = [1, 1, 1], D = [0.9, 0.9, 0.9];
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], rr.f || 'STONE', W);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], rr.s || 'STONE', D);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], rr.s || 'STONE', D);
    if (rr.t !== null) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], rr.t || 'STONE', W);
    if (rr.k !== null) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], rr.k || 'STONE', [ab, ab, ab]);
  };
  PB.prototype.cylY = function (cx, cz, r, y0, y1, sides, reg, tint) {
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2;
      const x0 = cx + Math.cos(a0) * r, z0 = cz + Math.sin(a0) * r, x1 = cx + Math.cos(a1) * r, z1 = cz + Math.sin(a1) * r;
      this.quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)], reg, tint || [1, 1, 1]);
    }
    const uv = uvRect(reg);
    for (let i = 1; i < sides - 1; i++) {
      const a0 = 0, a1 = i / sides * Math.PI * 2, a2 = (i + 1) / sides * Math.PI * 2;
      const k = this.p.length / 3;
      const pts = [[cx, y1, cz], [cx + Math.cos(a1) * r, y1, cz + Math.sin(a1) * r], [cx + Math.cos(a2) * r, y1, cz + Math.sin(a2) * r]];
      const uvs = [[0.5, 0.5], [0.5 + Math.cos(a1) * 0.48, 0.5 + Math.sin(a1) * 0.48], [0.5 + Math.cos(a2) * 0.48, 0.5 + Math.sin(a2) * 0.48]];
      for (let j = 0; j < 3; j++) { this.p.push(pts[j][0], pts[j][1], pts[j][2]); this.n.push(0, 1, 0); this.uv.push(uv[0] + (uv[2] - uv[0]) * uvs[j][0], uv[1] + (uv[3] - uv[1]) * uvs[j][1]); this.c.push(tint ? tint[0] : 1, tint ? tint[1] : 1, tint ? tint[2] : 1); }
      this.i.push(k, k + 2, k + 1); // 确保向上法线
    }
  };
  PB.prototype.cylX = function (x0, x1, cy, cz, r, sides, reg, tint) {
    for (let i = 0; i < sides; i++) {
      const a0 = i / sides * Math.PI * 2, a1 = (i + 1) / sides * Math.PI * 2;
      this.quad([x0, cy + Math.sin(a0) * r, cz + Math.cos(a0) * r], [x1, cy + Math.sin(a0) * r, cz + Math.cos(a0) * r], [x1, cy + Math.sin(a1) * r, cz + Math.cos(a1) * r], [x0, cy + Math.sin(a1) * r, cz + Math.cos(a1) * r], [0, Math.sin((a0 + a1) / 2), Math.cos((a0 + a1) / 2)], reg, tint || [1, 1, 1]);
    }
  };
  PB.prototype.toGeo = function () {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  };

  function buildProtos() {
    const P = {};
    // 玻璃栏板阳台
    (function () { const b = new PB();
      b.box(-1.45, -0.14, 0, 1.45, 0, 1.02, 'STONE', 0.45);
      b.quad([-1.40, 0.03, 1.0], [1.40, 0.03, 1.0], [1.40, 1.02, 1.0], [-1.40, 1.02, 1.0], [0, 0, 1], 'GLASS', [1, 1, 1]);
      b.quad([-1.42, 0.03, 0.02], [-1.42, 0.03, 1.0], [-1.42, 1.02, 1.0], [-1.42, 1.02, 0.02], [-1, 0, 0], 'GLASS', [0.95, 1, 1]);
      b.quad([1.42, 0.03, 1.0], [1.42, 0.03, 0.02], [1.42, 1.02, 0.02], [1.42, 1.02, 1.0], [1, 0, 0], 'GLASS', [0.95, 1, 1]);
      b.box(-1.46, 1.02, 0.95, 1.46, 1.09, 1.05, 'METAL');
      P.balcGlass = b.toGeo();
    })();
    // 铁艺栏杆阳台
    (function () { const b = new PB();
      b.box(-1.45, -0.14, 0, 1.45, 0, 1.05, 'STONE', 0.45);
      b.box(-1.45, 0, 0.92, 1.45, 0.16, 1.04, 'STONE');
      b.quad([-1.38, 0.15, 0.98], [1.38, 0.15, 0.98], [1.38, 1.02, 0.98], [-1.38, 1.02, 0.98], [0, 0, 1], 'BARS', [1, 1, 1]);
      b.box(-1.44, 1.02, 0.92, 1.44, 1.07, 1.03, 'METAL');
      b.box(-1.45, 0, 0.12, -1.33, 0.98, 0.94, 'STONE');
      b.box(1.33, 0, 0.12, 1.45, 0.98, 0.94, 'STONE');
      P.balcBars = b.toGeo();
    })();
    // 三面飘窗
    (function () { const b = new PB();
      b.box(-1.0, 0, -0.02, 1.0, 1.95, 0.54, { f: 'GLASS', s: 'GLASS', t: 'STONE', k: 'STONE' }, 0.5);
      b.box(-1.08, -0.08, -0.02, 1.08, 0.06, 0.62, 'STONE', 0.45);
      b.box(-1.08, 1.92, -0.02, 1.08, 2.05, 0.64, 'STONE', 0.45);
      b.box(-0.035, 0.05, 0.54, 0.035, 1.92, 0.57, 'METAL');
      b.box(-1.0, 1.32, 0.54, 1.0, 1.37, 0.57, 'METAL');
      P.bayWin = b.toGeo();
    })();
    // 空调外机
    (function () { const b = new PB();
      b.box(-0.42, 0, 0.05, 0.42, 0.54, 0.38, { f: 'AC', s: 'STONE', t: 'STONE', k: 'STONE' });
      b.box(-0.30, -0.05, 0.01, -0.26, 0.02, 0.40, 'METAL');
      b.box(0.26, -0.05, 0.01, 0.30, 0.02, 0.40, 'METAL');
      P.acUnit = b.toGeo();
    })();
    // 防盗网笼
    (function () { const b = new PB();
      b.box(-0.88, -0.03, 0, 0.88, 0.02, 0.46, 'STONE', 0.5);
      b.quad([-0.88, 0.02, 0.46], [0.88, 0.02, 0.46], [0.88, 1.72, 0.46], [-0.88, 1.72, 0.46], [0, 0, 1], 'CAGE', [1, 1, 1]);
      b.quad([-0.88, 0.02, 0], [-0.88, 0.02, 0.46], [-0.88, 1.72, 0.46], [-0.88, 1.72, 0], [-1, 0, 0], 'CAGE', [1, 1, 1]);
      b.quad([0.88, 0.02, 0.46], [0.88, 0.02, 0], [0.88, 1.72, 0], [0.88, 1.72, 0.46], [1, 0, 0], 'CAGE', [1, 1, 1]);
      b.box(-0.89, 1.72, 0.43, 0.89, 1.76, 0.49, 'METAL');
      P.cage = b.toGeo();
    })();
    // 腰线挑板（X 0..1 缩放）
    (function () { const b = new PB();
      b.box(0, -0.16, -0.02, 1, 0, 0.16, 'STONE', 0.36);
      b.box(0, 0, -0.02, 1, 0.06, 0.24, 'STONE', 0.55);
      P.ledge = b.toGeo();
    })();
    // 竖向壁柱（Y 缩放）
    (function () { const b = new PB();
      b.box(-0.16, 0, -0.01, 0.16, 1.0, 0.12, 'STONE', 0.5);
      P.pilaster = b.toGeo();
    })();
    // 落水管（Y 缩放）
    (function () { const b = new PB();
      b.box(-0.055, 0, 0.01, 0.055, 1.0, 0.12, 'STONE');
      P.pipe = b.toGeo();
    })();
    // 晾晒衣物（挂在栏杆上，原点在挂点）
    (function () { const b = new PB();
      b.box(-0.2, -0.55, -0.015, 0.2, 0, 0.03, 'CLOTH');
      P.cloth = b.toGeo();
    })();
    // 女儿墙（X 0..1 缩放，Z -0.24..0 在屋面一侧）
    (function () { const b = new PB();
      b.box(0, 0, -0.24, 1, 0.88, 0.01, 'STONE', 0.5);
      b.box(0, 0.88, -0.28, 1, 0.97, 0.06, 'STONE', 0.45);
      P.parapet = b.toGeo();
    })();
    // 屋顶楼梯间/电梯机房
    (function () { const b = new PB();
      b.box(-2.1, 0, -2.4, 2.1, 2.75, 2.4, 'STONE', 0.5);
      b.box(-2.32, 2.75, -2.62, 2.32, 2.92, 2.62, 'STONE', 0.42);
      b.box(-0.55, 0.02, 2.4, 0.55, 2.08, 2.43, 'DOOR');
      b.box(-1.6, 1.5, -2.43, -0.8, 2.2, -2.4, 'LOUVER');
      P.stairHut = b.toGeo();
    })();
    // 不锈钢水塔
    (function () { const b = new PB(), t = [0.86, 0.89, 0.92];
      for (const sx of [-0.6, 0.6]) for (const sz of [-0.6, 0.6]) b.box(sx - 0.05, 0, sz - 0.05, sx + 0.05, 0.65, sz + 0.05, 'METAL');
      b.cylY(0, 0, 0.85, 0.65, 2.15, 10, 'STONE', t);
      b.cylY(0, 0, 0.86, 2.15, 2.28, 10, 'METAL', [0.8, 0.82, 0.85]);
      P.tank = b.toGeo();
    })();
    // 太阳能热水器
    (function () { const b = new PB();
      b.quad([-1.05, 0.35, -0.75], [1.05, 0.35, -0.75], [1.05, 1.22, 0.52], [-1.05, 1.22, 0.52], [0, 0.8, -0.6], 'SOLAR', [1, 1, 1]);
      b.box(-1.0, 0, -0.65, -0.94, 0.35, 0.5, 'METAL');
      b.box(0.94, 0, -0.65, 1.0, 0.35, 0.5, 'METAL');
      b.cylX(-1.15, 1.15, 1.36, 0.60, 0.19, 8, 'STONE', [0.88, 0.9, 0.92]);
      P.solar = b.toGeo();
    })();
    // 屋顶空调机组
    (function () { const b = new PB();
      b.box(-1.4, 0, -1.0, 1.4, 0.22, 1.0, 'STONE', 0.5);
      b.box(-1.3, 0.22, -0.9, 1.3, 1.35, 0.9, { f: 'LOUVER', s: 'LOUVER', t: 'FAN', k: 'LOUVER' });
      P.hvac = b.toGeo();
    })();
    // 夜景檐口轮廓灯带（BoxGeometry 补全白顶点色以兼容 instanceColor）
    (function () {
      const g = new THREE.BoxGeometry(1, 0.14, 0.16);
      g.translate(0, 0, 0.14);
      const c = new Float32Array(g.attributes.position.count * 3).fill(1);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      P.neonTrim = g;
    })();
    // 楼顶航空障碍灯（红色同步闪烁）
    (function () {
      const g = new THREE.SphereGeometry(0.36, 8, 6);
      const c = new Float32Array(g.attributes.position.count * 3).fill(1);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      P.aviation = g;
    })();
    return P;
  }

  // 矩阵写入器：支持局部平移（沿墙面切向 lx、高度 y、离墙距离 lz）与缩放 sx, sy, sz
  function MatList() { this.arr = []; this.col = []; this.n = 0; }
  MatList.prototype.push = function (x, y, z, tx, tz, nx, nz, sx, sy, sz, cr, cg, cb) {
    const a = this.arr;
    a.push(tx * sx, 0, tz * sx, 0,  0, sy, 0, 0,  nx * sz, 0, nz * sz, 0,  x, y, z, 1);
    if (cr !== undefined) { this.col.push(cr, cg, cb); this.n++; }
  };

  function buildCell(cell) {
    const L = {}; // name -> MatList
    function ml(name) { if (!L[name]) L[name] = new MatList(); return L[name]; }

    for (let bi = 0; bi < cell.blds.length; bi++) {
      const b = cell.blds[bi];
      const pts = b.poly, H = b.h;
      if (!pts || H < 6.5) continue;
      const cx = (b.x0 + b.x1) * 0.5, cz = (b.z0 + b.z1) * 0.5;
      let excl = false;
      for (let e = 0; e < EXCL.length; e++) { if (Math.hypot(cx - EXCL[e][0], cz - EXCL[e][1]) < 55) { excl = true; break; } }
      if (excl) continue;

      const bkey = b.bkey || 'res0';
      const isGlass = bkey === 'glass' || bkey === 'glassSilver';
      const isRes = (b.st === 0 || b.st === 1 || b.st === 2) && !isGlass;
      const isModernRes = isRes && (bkey === 'tower' || H > 50);
      const isComm = b.st === 3 || b.st === 4;
      const n = pts.length >> 1;
      const seedB = hash(Math.round(cx * 3), Math.round(cz * 7));

      // 立面与屋顶构件（按边）
      for (let e = 0; e < n; e++) {
        const j = (e + 1) % n, ax = pts[e * 2], az = pts[e * 2 + 1], bx = pts[j * 2], bz = pts[j * 2 + 1];
        const dx = bx - ax, dz = bz - az, segL = Math.hypot(dx, dz);
        if (segL < 2.2) continue;
        const tx = dx / segL, tz = dz / segL, nx = -dz / segL, nz = dx / segL;
        // 注意 basis 满足右手系：本地 +X 应等于 T，本地 +Z 等于 N → (nz,-nx)=(tx,tz) 一致
        const wy0 = 4.4; // 底层商业裙房线

        // 1) 女儿墙（沿屋顶轮廓每段墙）
        ml('parapet').push(ax, H - 0.02, az, tx, tz, nx, nz, segL, 1, 1);

        // 立面仅对临街或较通透外沿添加（内凹贴脸缝隙跳过），内院住宅也挂空调更自然 → 住宅放宽距离
        const midX = (ax + bx) * 0.5 + nx * 3.2, midZ = (az + bz) * 0.5 + nz * 3.2;
        const rDist = roadDist(midX, midZ);
        const streetEdge = rDist < 42;
        if (!streetEdge && !isRes) continue;

        // 底层上方主腰线（4.4m 处）+ 顶部檐口线（H-0.25）
        ml('ledge').push(ax, wy0 + 0.32, az, tx, tz, nx, nz, segL, 1.15, isGlass ? 1.4 : 1.0);

        // 夜景轮廓灯带：仅临街且有一定高度的建筑加檐口/底商腰线灯带，夜间淡入
        if (streetEdge && H >= 18 && hash(cx * 0.031 + e * 1.7, cz * 0.029) < 0.38) {
          const ch = hash(cx * 0.017 + e, cz * 0.019 - e);
          let lc;
          if (ch > 0.78) lc = [0.52, 0.84, 1.0];               // 少量冰蓝
          else if (ch > 0.24) lc = [1.0, 0.72, 0.34];          // 暖金
          else lc = [1.0, 0.90, 0.74];                         // 暖白
          const ct = ml('neonTrim');
          ct.push(ax, H - 0.14, az, tx, tz, nx, nz, segL * 0.96, 0.8, 1, lc[0], lc[1], lc[2]);
          if (H > 28) ct.push(ax, wy0 + 0.46, az, tx, tz, nx, nz, segL * 0.94, 0.7, 0.85, lc[0] * 0.75, lc[1] * 0.75, lc[2] * 0.75);
        }

        if (isRes) {
          // 空调外机色调（白/米白/泛黄）
          const tintSet = seedB < 0.5 ? [1, 1, 1] : [0.93, 0.91, 0.84];
          const bayW = 3.4, nb = Math.floor((segL - 1.2) / bayW);
          const floorH = H > 60 ? 3.15 : 3.05, nF = Math.floor((H - wy0 - 0.8) / floorH);
          const colType = [];
          for (let k = 0; k < nb; k++) {
            const hk = hash(bi * 3.17 + k * 1.7, e * 13.1);
            colType.push(hk < (isModernRes ? 0.48 : 0.36) ? 1 : (hk < 0.70 ? 2 : 0)); // 1 阳台 / 2 飘窗 / 0 普通窗
          }
          for (let f = 0; f < nF; f++) {
            const yb = wy0 + f * floorH + 0.35;
            // 每 3 层加一道腰线（构件实例数可控）
            if (f % 3 === 1 && f < nF - 1) ml('ledge').push(ax, yb - 0.18, az, tx, tz, nx, nz, segL, 0.85, 0.7);
            for (let k = 0; k < nb; k++) {
              const s = 0.6 + (k + 0.5) * bayW + (k - (nb - 1) * 0.5) * 0.12;
              const px = ax + tx * s, pz = az + tz * s;
              // 内凹折角防穿模：外扩 1.15m 不撞其它楼体
              if (NC.hitAABB(px + nx * 1.15, pz + nz * 1.15, 0.25)) continue;
              const ct = colType[k], r = hash(px * 0.37 + f * 1.3, pz * 0.41 + f);
              if (ct === 1) {
                const bg = ml(isModernRes || seedB < 0.35 ? 'balcGlass' : 'balcBars');
                bg.push(px, yb + 0.05, pz, tx, tz, nx, nz, 1, 1, 1);
                // 30% 概率阳台外沿晾晒衣物（2 件彩色小衣服）
                if (r < 0.3) {
                  const cm = ml('cloth');
                  const c1 = CLOTH_COLS[Math.floor(r * 100) % CLOTH_COLS.length], c2 = CLOTH_COLS[Math.floor(r * 53 + 3) % CLOTH_COLS.length];
                  cm.push(px + tx * (-0.45) + nx * 1.0, yb + 1.1, pz + tz * (-0.45) + nz * 1.0, tx, tz, nx, nz, 1.1, 1, 1, c1[0], c1[1], c1[2]);
                  cm.push(px + tx * 0.35 + nx * 1.0, yb + 1.1, pz + tz * 0.35 + nz * 1.0, tx, tz, nx, nz, 0.85, 0.82, 1, c2[0], c2[1], c2[2]);
                }
              } else if (ct === 2) {
                ml('bayWin').push(px, yb - 0.15, pz, tx, tz, nx, nz, 1, 1, 1);
              } else {
                // 普通窗：外机按非棋盘格概率挂墙侧、低层防盗网
                if ((f + k * 2 + e) % 3 !== 0 && r < 0.78) {
                  const acOff = (r < 0.5 ? -0.75 : 0.75);
                  ml('acUnit').push(px + tx * acOff, yb + 0.72, pz + tz * acOff, tx, tz, nx, nz, 1, 1, 1, tintSet[0], tintSet[1], tintSet[2]);
                }
                if (!isModernRes && b.h < 48 && f < 5 && r > 0.38) {
                  ml('cage').push(px, yb + 0.02, pz, tx, tz, nx, nz, 1, 1, 1);
                }
              }
            }
          }
          // 落水管（沿边每 ~12m）
          const nP = Math.max(1, Math.floor(segL / 12));
          for (let p = 0; p <= nP; p++) {
            const s = p === 0 ? 0.35 : (p === nP ? segL - 0.35 : segL * p / nP);
            ml('pipe').push(ax + tx * s + nx * 0.08, 0.1, az + tz * s + nz * 0.08, tx, tz, nx, nz, 1, Math.max(2, H - 0.3), 1);
          }
        } else {
          // 幕墙写字楼 / 商业 / 公共建筑：竖向翼片与横向遮阳带，丰富立面光影与剪影
          const step = isGlass ? 8.5 : 6.2;
          for (let s = 3.0; s < segL - 2.0; s += step) {
            const px = ax + tx * s, pz = az + tz * s;
            if (isGlass) ml('pilaster').push(px, wy0, pz, tx, tz, nx, nz, 0.8, H - wy0 - 0.2, 1.9);
            else ml('pilaster').push(px, wy0, pz, tx, tz, nx, nz, 1.2, H - wy0 - 0.2, 1.1);
          }
          if (!isGlass) {
            const floorH = 4.0, nF = Math.floor((H - wy0 - 0.6) / floorH);
            for (let f = 1; f < nF; f += 2) ml('ledge').push(ax, wy0 + f * floorH - 0.05, az, tx, tz, nx, nz, segL, 1, 0.8);
          } else {
            const floorH = 3.3, nF = Math.floor((H - wy0 - 0.6) / floorH);
            for (let f = 6; f < nF; f += 6) ml('ledge').push(ax, wy0 + f * floorH, az, tx, tz, nx, nz, segL, 0.9, 2.2);
          }
        }
      }

      // ---------------- 屋顶构件（位于屋面内且距女儿墙留出安全距离） ----------------
      function roofFree(ox, oz, hw, hd) {
        const corners = [[ox - hw, oz - hd], [ox + hw, oz - hd], [ox + hw, oz + hd], [ox - hw, oz + hd], [ox, oz]];
        for (let i = 0; i < corners.length; i++) if (!insidePoly(pts, corners[i][0], corners[i][1])) return false;
        return true;
      }
      const hSeed = hash(cx * 1.7, cz * 2.3);
      // 高楼楼顶航空障碍灯（红色低频同步闪烁）
      if (H > 78 && hash(cx * 0.023, cz * 0.017) < 0.72) {
        ml('aviation').push(cx, H + 2.4, cz, 1, 0, 0, 1, 1, 1, 1, 1, 1);
      }
      // 楼梯间 / 电梯机房
      let placedHut = false;
      for (let t = 0; t < 10 && !placedHut; t++) {
        const ox = cx + (hash(t * 3.1, cx) - 0.5) * Math.min(14, (b.x1 - b.x0) * 0.35), oz = cz + (hash(t * 7.3, cz) - 0.5) * Math.min(14, (b.z1 - b.z0) * 0.35);
        if (roofFree(ox, oz, 2.4, 2.7)) {
          ml('stairHut').push(ox, H + 0.01, oz, 1, 0, 0, 1, 1, 1, 1);
          placedHut = true;
        }
      }
      // 太阳能热水器阵列（多层住宅屋顶，长沙最典型屋顶特征）或水塔
      if (isRes && H < 65) {
        for (let gx = -2; gx <= 2; gx++) for (let gz = -2; gz <= 2; gz++) {
          const ox = cx + gx * 2.8, oz = cz + gz * 2.4;
          if (Math.abs(gx) < 1 && Math.abs(gz) < 1 && placedHut) continue;
          if (hash(gx * 5 + cx, gz * 7 + cz) > 0.65) continue;
          if (roofFree(ox, oz, 1.2, 0.9)) ml('solar').push(ox, H + 0.02, oz, 1, 0, 0, 1, 1, 1, 1);
        }
        if (roofFree(cx + 4.5, cz - 4.5, 1, 1)) ml('tank').push(cx + 4.5, H + 0.02, cz - 4.5, 1, 0, 0, 1, 1, 1, 1);
      } else {
        // 非住宅屋顶：冷却塔/空调机组组 + 备用水塔
        for (let gx = -2; gx <= 2; gx++) for (let gz = -2; gz <= 2; gz++) {
          if (hash(gx * 11 + cx, gz * 13 + cz) > (isGlass ? 0.45 : 0.30)) continue;
          const ox = cx + gx * 3.6 + 2, oz = cz + gz * 3.4 - 2;
          if (roofFree(ox, oz, 1.5, 1.1)) ml('hvac').push(ox, H + 0.02, oz, 1, 0, 0, 1, 1, 1, 1);
        }
        if (isRes && roofFree(cx - 5, cz + 5, 1, 1)) ml('tank').push(cx - 5, H + 0.02, cz + 5, 1, 0, 0, 1, 1, 1, 1);
      }
    }

    // 转成两个 Group（near 与 roof）及 InstancedMesh
    const nearGroup = new THREE.Group(), roofGroup = new THREE.Group();
    const insts = [];
    const roofKeys = { parapet: 1, stairHut: 1, tank: 1, solar: 1, hvac: 1, neonTrim: 1, aviation: 1 };
    for (const key in L) {
      const m = L[key];
      if (!m.arr.length) continue;
      const count = m.arr.length / 16;
      const isNeon = key === 'neonTrim' || key === 'aviation';
      const useMat = isNeon ? (key === 'aviation' ? matAviation : matTrim) : mat;
      const im = new THREE.InstancedMesh(protos[key], useMat, count);
      im.instanceMatrix.array.set(m.arr);
      im.instanceMatrix.needsUpdate = true;
      if (m.col.length === count * 3) { im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.col), 3); im.instanceColor.needsUpdate = true; }
      im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false;
      im.matrixAutoUpdate = false;
      if (isNeon) { im.userData.neon = true; im.visible = neonOn(); }
      if (roofKeys[key]) roofGroup.add(im); else { im.layers.set(2); nearGroup.add(im); }
      insts.push(im);
    }
    scene.add(nearGroup); scene.add(roofGroup);
    nearGroup.visible = false; roofGroup.visible = false;
    return { nearGroup: nearGroup, roofGroup: roofGroup, insts: insts };
  }

  const CLOTH_COLS = [
    [0.78, 0.22, 0.20], [0.24, 0.42, 0.78], [0.95, 0.95, 0.92], [0.92, 0.76, 0.22],
    [0.30, 0.58, 0.36], [0.85, 0.55, 0.65], [0.45, 0.48, 0.52], [0.95, 0.62, 0.25],
  ];

  function disposeCell(key, a) {
    scene.remove(a.nearGroup); scene.remove(a.roofGroup);
    for (let i = 0; i < a.insts.length; i++) {
      a.insts[i].dispose();
      if (a.insts[i].instanceColor) a.insts[i].instanceColor = null;
    }
    active.delete(key);
  }

  NC.Facade = {
    build: function (sc, w) {
      scene = sc; W = w || NC.WORLD;
      if (!scene || !W || mat) return NC.Facade;
      mat = new THREE.MeshStandardMaterial({ map: makeAtlas(), vertexColors: true, alphaTest: 0.42, transparent: false, side: THREE.DoubleSide, roughness: 0.52, metalness: 0.12, envMapIntensity: 0.8 });
      matTrim = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
      matAviation = new THREE.MeshBasicMaterial({ color: 0xff2a1e, vertexColors: true, transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
      if (NC.Env) { NC.Env.regNeon(matTrim, 0, 0.62); NC.Env.regNeon(matAviation, 0, 1.0, true); }
      protos = buildProtos();
      roadDist = roadDistGrid();
      doorPos = (NC.Interiors && NC.Interiors.doors) ? NC.Interiors.doors : [];
      EXCL.length = 0;
      const C = window.NC_CITY, bad = ['岳麓书院', '爱晚亭', '岳麓山', '杜甫江阁', '天心阁', '开福寺'];
      if (C && C.p) for (let i = 0; i < C.p.length; i++) { if (bad.some(function (n) { return C.p[i][2].indexOf(n) >= 0; })) EXCL.push([C.p[i][0], C.p[i][1]]); }

      // 仅按建筑归属分桶（轻量引用数组，不预生成窗位）
      for (let i = 0; i < W.aabbs.length; i++) {
        const b = W.aabbs[i];
        if (!b.poly || b.h < 6.5) continue;
        const gx = Math.floor(((b.x0 + b.x1) * 0.5) / CS), gz = Math.floor(((b.z0 + b.z1) * 0.5) / CS), key = gx + ',' + gz;
        let c = cells.get(key);
        if (!c) { c = { key: key, gx: gx, gz: gz, cx: (gx + 0.5) * CS, cz: (gz + 0.5) * CS, blds: [], sNear: new THREE.Sphere(new THREE.Vector3((gx + 0.5) * CS, 55, (gz + 0.5) * CS), 128), sRoof: new THREE.Sphere(new THREE.Vector3((gx + 0.5) * CS, 80, (gz + 0.5) * CS), 128) }; cells.set(key, c); }
        c.blds.push(b);
      }
      return NC.Facade;
    },
    update: function (dt, px, pz, camera) {
      if (!scene || !mat) return;
      if (camera) { pvMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pvMat); }

      checkT -= dt;
      if (checkT <= 0) {
        checkT = 0.25;
        queue.length = 0;
        for (const [key, cell] of cells) {
          const d = Math.hypot(px - cell.cx, pz - cell.cz);
          const a = active.get(key);
          if (d > DROP_D) { if (a) disposeCell(key, a); continue; }
          if (!a && d < NEAR_D + 130) queue.push({ cell: cell, d: d });
        }
        queue.sort(function (x, y) { return x.d - y.d; });
      }

      for (const [key, a] of active) {
        const cell = cells.get(key);
        const d = Math.hypot(px - a.cx, pz - a.cz);
        const showNear = a.nearVis ? d < NEAR_HIDE : d < NEAR_D;
        const showRoof = a.roofVis ? d < ROOF_HIDE : d < ROOF_D;
        a.nearVis = showNear; a.roofVis = showRoof;
        a.nearGroup.visible = showNear && (camera ? frustum.intersectsSphere(cell.sNear) : true);
        a.roofGroup.visible = showRoof && (camera ? frustum.intersectsSphere(cell.sRoof) : true);
        const on = neonOn();
        if (a.neonVis !== on) {
          a.neonVis = on;
          for (const im of a.insts) if (im.userData.neon) im.visible = on;
        }
      }

      if (queue.length) {
        const t0 = performance.now();
        let n = 0;
        while (queue.length && n < 1 && performance.now() - t0 < 7) {
          const cell = queue.shift().cell;
          if (active.has(cell.key)) continue;
          const r = buildCell(cell);
          active.set(cell.key, { nearGroup: r.nearGroup, roofGroup: r.roofGroup, insts: r.insts, nearVis: false, roofVis: false, neonVis: neonOn(), cx: cell.cx, cz: cell.cz });
          builtCount++; n++;
        }
      }
    },
    buildNear: function (x, z, radius) {
      if (!scene || !mat) return 0;
      let n = 0;
      for (const [key, cell] of cells) {
        if (Math.hypot(x - cell.cx, z - cell.cz) <= (radius || 200) && !active.has(key)) {
          const r = buildCell(cell);
          active.set(key, { nearGroup: r.nearGroup, roofGroup: r.roofGroup, insts: r.insts, nearVis: true, roofVis: true, neonVis: neonOn(), cx: cell.cx, cz: cell.cz });
          r.nearGroup.visible = true; r.roofGroup.visible = true;
          n++;
        }
      }
      return n;
    },
    forceVisible: function (v) {
      for (const [k, a] of active) {
        a.nearGroup.visible = v; a.roofGroup.visible = v; a.nearVis = v; a.roofVis = v; a.neonVis = v && neonOn();
        for (const im of a.insts) if (im.userData.neon) im.visible = a.neonVis;
      }
    },
    stats: function () {
      let nCells = 0, rCells = 0, instTotal = 0, neonInst = 0;
      for (const [k, a] of active) {
        for (const im of a.insts) if (im.userData.neon && im.visible) neonInst += im.count;
        if (a.nearGroup.visible) { nCells++; for (const im of a.nearGroup.children) instTotal += im.count; }
        if (a.roofGroup.visible) { rCells++; for (const im of a.roofGroup.children) instTotal += im.count; }
      }
      return { loadedCells: active.size, nearCells: nCells, roofCells: rCells, visibleInstances: instTotal, neonInstances: neonInst, builtTotal: builtCount, neonOpacity: matTrim ? +matTrim.opacity.toFixed(3) : 0, aviationOpacity: matAviation ? +matAviation.opacity.toFixed(3) : 0 };
    },
  };
})(window.NC = window.NC || {});

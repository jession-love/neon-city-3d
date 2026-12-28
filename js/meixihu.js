/* 星城长沙 3D — 梅溪湖片区（在真实城市数据之外向西扩展的新地图）
   加载顺序在 citydata.js 与 osmworld.js 之后：
   1) 把湖面 / 节庆岛 / 环湖公园 / 桃花岭 / 道路 / 建筑 / 地名追加进 window.NC_CITY，复用 osmworld 的水面、道路、建筑、小地图管线；
   2) 包一层 NC.OSM_HEROES.buildAll，补上梅溪湖国际文化艺术中心、桃花岭山体、湖岸树木、路灯、路牌、现金与停放车辆。
   坐标：x 向东、z 向南，单位米；原点为五一广场（28.196N, 112.976E）。梅溪湖在原点以西约 7.8~10.2km。 */
(function (NC) {
  'use strict';
  // 城市数据异步加载完成后由启动流程调用（见 js/main.js），此处才把梅溪湖片区并入 NC_CITY
  NC.MeixihuInit = function () {
  const C = window.NC_CITY; if (!C) return;
  const PI = Math.PI, CS = NC.CS;

  // ============================================================ 几何基准
  const L = { cx: -8950, cz: -300, rx: 760, rz: 470 };   // 梅溪湖水面
  const R = { cx: -8950, cz: -300, rx: 1120, rz: 700 };  // 环湖路
  function lakeR(t) { return 1 + 0.08 * Math.sin(3 * t + 0.7) + 0.05 * Math.cos(5 * t + 0.3) + 0.03 * Math.sin(2 * t + 1.1); }
  function ringR(t) { return 1 + 0.05 * Math.sin(3 * t + 0.7) + 0.03 * Math.cos(2 * t + 1.1); }
  function lk(t, off) { const r = lakeR(t), o = off || 0; return [L.cx + (L.rx + o) * r * Math.cos(t), L.cz + (L.rz + o) * r * Math.sin(t)]; }
  function rg(t, off) { const r = ringR(t), o = off || 0; return [R.cx + (R.rx + o) * r * Math.cos(t), R.cz + (R.rz + o) * r * Math.sin(t)]; }
  function round1(v) { return Math.round(v * 10) / 10; }
  function flatPts(pts) { const out = []; for (let i = 0; i < pts.length; i++) out.push(round1(pts[i][0]), round1(pts[i][1])); return out; }
  function polyArea(pts) { let s = 0; for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; s += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; } return s / 2; }
  function pip(x, z, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1];
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
    }
    return inside;
  }
  function rectPts(x0, z0, x1, z1) { return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; }
  function circlePts(cx, cz, r, n) { const p = []; for (let i = 0; i < n; i++) { const a = i / n * PI * 2; p.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } return p; }

  // ============================================================ 数据：水面 / 岛 / 绿地
  const lakePoly = []; for (let i = 0; i < 72; i++) lakePoly.push(lk(i / 72 * PI * 2, 0));
  C.w.push([2].concat(flatPts(lakePoly)));
  const ISLE = { x: -8250, z: -280, r: 68 };
  C.w.push([1].concat(flatPts(circlePts(ISLE.x, ISLE.z, ISLE.r, 30))));   // 节庆岛（追加在末尾，不影响 C.w[2] 橘子洲）

  // 环湖公园：湖岸到环湖路之间分成 14 块楔形绿地（东侧艺术中心段留空，单独铺滨湖草坪与广场）
  const wedges = [];
  {
    const N = 16, step = PI * 2 / N;
    for (let k = 0; k < N; k++) {
      const a0 = k * step, a1 = a0 + step;
      if (k === 0 || k === N - 1) continue;   // 东侧 [-22.5°, +22.5°] 留给文化艺术中心
      const outer = [], inner = [];
      for (let s = 0; s <= 4; s++) { const t = a0 + (a1 - a0) * s / 4; outer.push(lk(t, 40)); inner.push(rg(t, -42)); }
      const poly = outer.concat(inner.reverse());
      wedges.push(poly);
      C.g.push([1].concat(flatPts(poly)));
    }
  }
  C.g.push([1].concat(flatPts(rectPts(-8060, -420, -7975, -180))));       // 艺术中心西侧滨湖草坪
  C.g.push([4].concat(flatPts([[-7838, -378], [-7808, -378], [-7798, -300], [-7808, -222], [-7838, -222]])));   // 艺术中心东侧入口广场（贴环湖路走向内收，避开人行道）
  C.g.push([1].concat(flatPts(rectPts(-7900, -850, -7700, -650))));       // 环湖路东侧街头公园
  C.g.push([1].concat(flatPts(rectPts(-9750, 520, -8200, 1560))));        // 桃花岭公园
  // 国际新城街边绿地（节庆路南侧林荫带 / 枫林三路南侧绿地），打破大片硬质铺装
  const cbdLawns = [
    [-6540, -596, -5880, -524], [-5790, -596, -5340, -524], [-5280, -596, -4720, -524],
    [-6560, -900, -6220, -856],
  ];
  for (let i = 0; i < cbdLawns.length; i++) { const a = cbdLawns[i]; C.g.push([1].concat(flatPts(rectPts(a[0], a[1], a[2], a[3])))); }

  // ============================================================ 数据：道路
  function road(cls, bridge, pts) { const r = [cls, bridge ? 1 : 0]; for (let i = 0; i < pts.length; i++) r.push(round1(pts[i][0]), round1(pts[i][1])); C.r.push(r); return r; }
  // 枫林三路：从现有城市西缘（x=-4520, z=-1100）一路向西接到环湖路东北角
  const ringNE = rg(-0.9);
  road(2, false, [[-4520, -1100], [-4800, -1090], [-5150, -1065], [-5550, -1035], [-5950, -1010], [-6350, -990], [-6750, -975], [-7150, -958], [-7500, -935], [-7800, -900], [-8050, -868], ringNE]);
  // 环湖路：闭合环路
  const ringPts = []; for (let i = 0; i < 48; i++) ringPts.push(rg(i / 48 * PI * 2, 0)); ringPts.push(ringPts[0].slice());
  road(3, false, ringPts);
  // 梅溪湖大桥：横跨湖面（桥面）
  {
    const A = rg(0.33), B = rg(PI - 0.33), pts = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - 26 * Math.sin(PI * t)]); }
    road(3, true, pts);
  }
  // 节庆路：环湖路东侧向东穿过国际新城
  const ringJQ = rg(-0.46);
  road(4, false, [ringJQ, [-7700, -613], [-7450, -618], [-7150, -621], [-6850, -622], [-6550, -622], [-6250, -622], [-5950, -622], [-5650, -622], [-5350, -622], [-5100, -622]]);
  // 梅溪湖东路：枫林三路向南 → 穿过节庆路 → 折向西接环湖路（文化艺术中心北侧）
  const ringE = rg(0);
  road(4, false, [[-7200, -958], [-7200, -880], [-7200, -760], [-7200, -622], [-7200, -520], [-7200, -440], [-7200, -370], [-7285, -325], [-7420, -302], [-7600, -298], ringE]);
  // 金茂路
  road(4, false, [[-6600, -981], [-6600, -900], [-6600, -760], [-6600, -622]]);
  // 节庆岛栈桥（窄桥，可步行/骑行上岛）
  road(6, true, [[-8100, -280], [-8140, -280], [-8175, -280], [-8205, -280]]);

  // ============================================================ 数据：建筑
  function bRect(cx, cz, w, d, ry, st, h) {
    const c = Math.cos(ry || 0), s = Math.sin(ry || 0), hw = w / 2, hd = d / 2;
    const pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]], flat = [st, h, 0];
    for (let i = 0; i < 4; i++) { const x = pts[i][0] * c - pts[i][1] * s, z = pts[i][0] * s + pts[i][1] * c; flat.push(round1(cx + x), round1(cz + z)); }
    C.b.push(flat);
  }
  // 环湖路东侧 · 金茂双塔与商业裙楼
  bRect(-7600, -790, 36, 36, 0.12, 6, 236);
  bRect(-7480, -790, 32, 32, 0.12, 6, 208);
  bRect(-7390, -700, 30, 26, 0, 7, 24);
  bRect(-7350, -840, 28, 24, 0, 1, 96);
  // 梅溪湖东路西侧 / 金茂路两侧
  bRect(-7050, -790, 32, 30, 0, 6, 128);
  bRect(-6940, -800, 28, 28, 0, 1, 100);
  bRect(-7050, -690, 34, 26, 0, 1, 82);
  bRect(-6930, -695, 30, 24, 0, 1, 70);
  bRect(-6780, -780, 30, 28, 0, 6, 142);
  bRect(-6770, -690, 26, 24, 0, 0, 56);
  bRect(-6450, -810, 34, 28, 0, 1, 92);
  bRect(-6320, -820, 32, 26, 0, 1, 98);
  bRect(-6460, -700, 30, 26, 0, 1, 66);
  bRect(-6320, -700, 34, 24, 0, 1, 74);
  bRect(-6160, -780, 28, 28, 0, 6, 116);
  bRect(-5880, -820, 32, 28, 0, 1, 88);
  bRect(-5740, -830, 32, 28, 0, 1, 94);
  bRect(-5880, -700, 30, 24, 0, 1, 62);
  bRect(-5740, -700, 30, 24, 0, 0, 58);
  bRect(-5340, -880, 32, 28, 0, 1, 90);
  bRect(-5340, -740, 34, 30, 0, 1, 76);
  bRect(-5210, -810, 26, 26, 0, 6, 124);
  bRect(-4950, -860, 32, 28, 0, 1, 86);
  bRect(-4800, -870, 32, 28, 0, 1, 92);
  bRect(-4950, -740, 32, 26, 0, 1, 68);
  bRect(-4800, -750, 30, 26, 0, 0, 60);
  // 节庆路南侧住宅区
  bRect(-6420, -470, 32, 30, 0, 1, 84);
  bRect(-6270, -480, 32, 30, 0, 1, 90);
  bRect(-6120, -470, 30, 28, 0, 1, 78);
  bRect(-5940, -480, 32, 30, 0, 6, 118);
  bRect(-5790, -470, 28, 28, 0, 1, 72);
  bRect(-5380, -460, 32, 30, 0, 1, 86);
  bRect(-5230, -470, 32, 30, 0, 1, 80);
  bRect(-5060, -460, 30, 28, 0, 1, 74);
  bRect(-4910, -470, 32, 30, 0, 6, 112);
  bRect(-4760, -460, 28, 28, 0, 1, 68);
  // 梅溪新天地（购物中心）
  bRect(-7480, -490, 250, 140, 0, 7, 28);
  // 梅溪湖西岸住宅
  bRect(-10190, -640, 26, 26, 0.1, 1, 78);
  bRect(-10200, -540, 26, 26, 0.1, 1, 88);
  bRect(-10190, -440, 26, 26, 0.1, 1, 72);
  bRect(-10200, -200, 26, 26, 0.1, 1, 84);
  bRect(-10190, -100, 26, 26, 0.1, 1, 92);
  bRect(-10200, 0, 26, 26, 0.1, 1, 76);

  // ============================================================ 数据：地名标签
  C.p.push([-8950, -300, '梅溪湖', 1]);
  C.p.push([-7900, -300, '梅溪湖国际文化艺术中心', 0]);
  C.p.push([-8250, -280, '节庆岛', 0]);
  C.p.push([-8900, 640, '桃花岭公园', 0]);
  C.p.push([-8620, 215, '梅溪湖公园', 1]);
  C.p.push([-7050, -760, '梅溪湖国际新城', 1]);
  C.p.push([-7540, -800, '金茂大厦', 0]);
  C.p.push([-10190, -720, '梅溪湖西', 1]);

  // ============================================================ 建模：文化艺术中心 / 桃花岭 / 树木 / 路灯 / 标牌 / 现金
  function buildMeixihu(scene, W) {
    const g = new THREE.Group(); scene.add(g);

    // ---- 梅溪湖国际文化艺术中心（扎哈·哈迪德「芙蓉花瓣」）----
    {
      const cx = -7900, cz = -300;
      const white = CS.mat(0xf4f6f9, { roughness: 0.26, metalness: 0.2, side: THREE.DoubleSide });
      const white2 = CS.mat(0xe1e9f1, { roughness: 0.3, metalness: 0.16, side: THREE.DoubleSide });
      const glass = CS.mat(0x1f3b57, { roughness: 0.16, metalness: 0.8 });
      const band = CS.mat(0xdfe6ee, { roughness: 0.35, metalness: 0.35 });
      const warm = CS.mat(0xffe2b4, { emissive: 0xffbf78, emissiveIntensity: 0.55, roughness: 0.4 });
      // [dx, dz, rx, ry, rz, rot, 玻璃基座高, 材质]
      const petals = [
        [0, -4, 31, 24, 23, 0.18, 11, white],
        [-29, 14, 24, 20, 19, 0.72, 9, white2],
        [28, 12, 24, 21, 18, -0.62, 9, white],
        [-13, -27, 21, 17, 16, 1.1, 8, white2],
        [15, 20, 20, 15, 14, -0.35, 8, white],
      ];
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i], x = cx + p[0], z = cz + p[1], rx = p[2], ry = p[3], rz = p[4], bh = p[6];
        // 玻璃幕墙基座（椭圆体）+ 室内暖光带 + 白色挑檐环带
        const gm = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28), glass);
        gm.scale.set(rx * 0.93, bh, rz * 0.93); gm.position.set(x, bh / 2, z); gm.rotation.y = p[5]; gm.castShadow = true; gm.receiveShadow = true; g.add(gm);
        const wl = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28), warm);
        wl.scale.set(rx * 0.945, 0.7, rz * 0.945); wl.position.set(x, bh * 0.52, z); wl.rotation.y = p[5]; g.add(wl);
        const rm = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28), band);
        rm.scale.set(rx * 1.0, 0.9, rz * 1.0); rm.position.set(x, bh + 0.45, z); rm.rotation.y = p[5]; rm.castShadow = true; g.add(rm);
        // 白色花瓣穹顶
        const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 26, 14, 0, PI * 2, 0, PI / 2), p[7]);
        dome.scale.set(rx, ry, rz); dome.position.set(x, bh + 0.9, z); dome.rotation.y = p[5]; dome.castShadow = true; dome.receiveShadow = true; g.add(dome);
        // 顶部叠层花蕊
        const tip = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, PI * 2, 0, PI / 2), p[7]);
        tip.scale.set(rx * 0.5, ry * 0.55, rz * 0.55);
        tip.position.set(x + Math.sin(p[5]) * 2.2, bh + 0.9 + ry * 0.55, z + Math.cos(p[5]) * 1.6);
        tip.rotation.y = p[5]; tip.castShadow = true; g.add(tip);
      }
      CS.solid(W, cx, cz, 118, 86, 14);
      // 东入口广场：立柱招牌 + 地灯
      const sx = -7822, sz = cz;
      CS.box(g, 0.9, 5.6, 0.9, sx, 0.16, sz - 9.4, CS.mat(0x3a4048)); CS.box(g, 0.9, 5.6, 0.9, sx, 0.16, sz + 9.4, CS.mat(0x3a4048));
      CS.sign(g, '梅溪湖国际文化艺术中心', 17, 2.0, sx, 5.3, sz, PI / 2, { bg: '#0c1822', fg: '#eaf6ff', glow: '#5ac8ff', font: 0.62 });
      for (let i = 0; i < 6; i++) W.lamps.push({ x: -7810 + (i % 2) * 3, z: -388 + i * 35, y: 0.06 });
      // 滨湖草坪上的「梅溪湖」发光字
      CS.sign(g, '梅溪湖', 9, 2.0, -7996, 2.6, -300, PI / 2, { bg: '#0a1620', fg: '#9fe8ff', glow: '#38b6ff', font: 0.7 });
      CS.box(g, 0.5, 1.6, 0.5, -7996, 0.3, -307.6, CS.mat(0x2a3038)); CS.box(g, 0.5, 1.6, 0.5, -7996, 0.3, -292.4, CS.mat(0x2a3038));
    }

    // ---- 桃花岭：山体 + 山坡林 ----
    const hills = [
      { x: -8900, z: 1080, rx: 520, rz: 380, h: 150, col: 0x1d4530 },
      { x: -9350, z: 1300, rx: 360, rz: 300, h: 185, col: 0x1a3f2c },
      { x: -8400, z: 1200, rx: 330, rz: 280, h: 110, col: 0x204a34 },
      { x: -9700, z: 900, rx: 250, rz: 300, h: 120, col: 0x1b412d },
    ];
    for (let i = 0; i < hills.length; i++) {
      const hl = hills[i];
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, PI * 2, 0, PI / 2), CS.mat(hl.col, { roughness: 0.95, flatShading: true }));
      m.scale.set(hl.rx, hl.h, hl.rz); m.position.set(hl.x, 0.02, hl.z); m.receiveShadow = true; scene.add(m);
    }
    W.addLabel(-8900, 1000, '桃花岭');
    let seed = 20261224;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    for (let i = 0; i < 300; i++) {
      const hl = hills[i % hills.length], a = rnd() * PI * 2, r = 0.1 + rnd() * 0.82;
      const x = hl.x + Math.cos(a) * hl.rx * r, z = hl.z + Math.sin(a) * hl.rz * r;
      const yy = Math.sqrt(Math.max(0, 1 - r * r)) * hl.h;
      W.trees.push({ x: x, z: z, s: 1.25 + rnd() * 1.4, y: yy - 1.0 });
    }
    // 桃花岭北坡草坪零散树
    for (let i = 0; i < 70; i++) {
      const x = -9700 + rnd() * 1450, z = 540 + rnd() * 180;
      if (W.aabbs && NC.hitAABB && NC.hitAABB(x, z, 2)) continue;
      W.trees.push({ x: x, z: z, s: 0.9 + rnd() * 0.6, palm: rnd() < 0.25, y: 0.04 });
    }
    // 环湖公园楔形绿地
    for (let wi = 0; wi < wedges.length; wi++) {
      const poly = wedges[wi];
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < poly.length; i++) { const p = poly[i]; if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; }
      let placed = 0;
      for (let t = 0; t < 90 && placed < 22; t++) {
        const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
        if (!pip(x, z, poly) || (NC.inWater && NC.inWater(x, z))) continue;
        if (NC.hitAABB && NC.hitAABB(x, z, 2.5)) continue;
        W.trees.push({ x: x, z: z, s: 0.9 + rnd() * 0.6, palm: rnd() < 0.3, y: 0.04 }); placed++;
      }
    }
    // 湖岸垂柳 / 棕榈（沿水岸线外 16m）
    for (let i = 0; i < 240; i++) {
      const t = i / 240 * PI * 2, p = lk(t, 16 + rnd() * 6);
      if (Math.abs(p[0] + 7900) < 70 && Math.abs(p[1] + 300) < 70) continue;   // 艺术中心占位
      if (p[0] > -8110 && p[0] < -8080 && Math.abs(p[1] + 280) < 14) continue; // 栈桥口留空
      if (NC.hitAABB && NC.hitAABB(p[0], p[1], 2)) continue;
      W.trees.push({ x: p[0], z: p[1], s: 0.95 + rnd() * 0.55, palm: rnd() < 0.42, y: 0.04 });
    }
    // 节庆岛上的树
    for (let i = 0; i < 26; i++) {
      const a = rnd() * PI * 2, r = 14 + rnd() * 44, x = ISLE.x + Math.cos(a) * r, z = ISLE.z + Math.sin(a) * r;
      W.trees.push({ x: x, z: z, s: 0.95 + rnd() * 0.5, palm: rnd() < 0.45, y: 0.04 });
    }
    // 街头公园
    for (let i = 0; i < 46; i++) {
      const x = -7890 + rnd() * 180, z = -840 + rnd() * 180;
      if (NC.hitAABB && NC.hitAABB(x, z, 2)) continue;
      W.trees.push({ x: x, z: z, s: 0.9 + rnd() * 0.55, palm: rnd() < 0.25, y: 0.04 });
    }
    // 国际新城街边绿地行道树
    for (let i = 0; i < cbdLawns.length; i++) {
      const a = cbdLawns[i], n = Math.max(4, Math.round((a[2] - a[0]) / 17));
      for (let k = 0; k < n; k++) {
        const x = a[0] + 7 + (a[2] - a[0] - 14) * (k / Math.max(1, n - 1)), z = (a[1] + a[3]) / 2 + (k % 2 ? 1 : -1) * Math.min(10, (a[3] - a[1]) * 0.22);
        W.trees.push({ x: x, z: z, s: 0.9 + rnd() * 0.4, palm: rnd() < 0.3, y: 0.04 });
      }
    }

    // ---- 路灯：环湖路 / 枫林三路 / 大桥 / 新城街道 ----
    function lampsAlong(pts, step, off, start) {
      let acc = start || 0, k = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
        const dx = bx - ax, dz = bz - az, Ln = Math.hypot(dx, dz) || 1, ux = dx / Ln, uz = dz / Ln, nx = -uz, nz = ux;
        let d = acc;
        while (d < Ln) {
          const s = (k % 2) ? 1 : -1, x = ax + ux * d + nx * off * s, z = az + uz * d + nz * off * s;
          if (!(NC.inWater && NC.inWater(x, z))) W.lamps.push({ x: x, z: z, y: 0.06 });
          k++; d += step;
        }
        acc = d - Ln;
      }
    }
    lampsAlong(ringPts, 46, 6.2, 10);
    lampsAlong([[-4520, -1100], [-4800, -1090], [-5150, -1065], [-5550, -1035], [-5950, -1010], [-6350, -990], [-6750, -975], [-7150, -958], [-7500, -935], [-7800, -900], [-8050, -868], ringNE], 48, 7.4, 14);
    {
      const A = rg(0.33), B = rg(PI - 0.33), bp = [];
      for (let i = 0; i <= 8; i++) { const t = i / 8; bp.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - 26 * Math.sin(PI * t)]); }
      lampsAlong(bp, 42, 5.5, 20);
    }
    lampsAlong([ringJQ, [-7700, -613], [-7450, -618], [-7150, -621], [-6850, -622], [-6550, -622], [-6250, -622], [-5950, -622], [-5650, -622], [-5350, -622], [-5100, -622]], 42, 5.4, 12);
    lampsAlong([[-7200, -958], [-7200, -880], [-7200, -760], [-7200, -622], [-7200, -520], [-7200, -440], [-7200, -370], [-7285, -325], [-7420, -302], [-7600, -298], ringE], 44, 5.4, 16);
    lampsAlong([[-6600, -981], [-6600, -900], [-6600, -760], [-6600, -622]], 44, 5.4, 10);

    // ---- 路牌 ----
    CS.sign(g, '梅溪湖 ←', 9, 1.8, -4690, 5.4, -1098, PI / 2, { bg: '#0c1a12', fg: '#c8ffd8', glow: '#39ff9a', font: 0.62 });
    CS.sign(g, '枫林三路', 6, 1.4, -6300, 5.2, -1008, 0, { bg: '#0c1a12', fg: '#c8ffd8', glow: '#39ff9a', font: 0.62 });
    CS.sign(g, '环湖路', 6, 1.4, -8620, 5.2, -1012, 0, { bg: '#0c1a12', fg: '#c8ffd8', glow: '#39ff9a', font: 0.62 });
    CS.sign(g, '梅溪湖大桥', 8, 1.6, -8460, 5.6, -86, 0, { bg: '#0c1a12', fg: '#c8ffd8', glow: '#39ff9a', font: 0.62 });
    CS.sign(g, '梅溪湖国际新城', 12, 1.8, -6900, 6.0, -630, PI / 2, { bg: '#0c1822', fg: '#eaf6ff', glow: '#5ac8ff', font: 0.62 });

    // ---- 现金 / 停放车辆 ----
    const cash = [[-7830, -300, 200], [-8250, -280, 150], [-8650, 260, 180], [-7050, -760, 150], [-10150, -350, 160], [-8950, 590, 200], [-7540, -890, 120]];
    for (let i = 0; i < cash.length; i++) {
      const c = cash[i];
      if ((NC.inWater && NC.inWater(c[0], c[1])) || (NC.hitAABB && NC.hitAABB(c[0], c[1], 0.8))) continue;
      W.pickups.push({ x: c[0], z: c[1], val: c[2] });
    }
    W.parked.push({ x: -7655, z: -720, angle: PI / 2, type: 'sedan', color: 0x3f7fd6 });
    W.parked.push({ x: -7655, z: -762, angle: PI / 2, type: 'suv', color: 0x2b2d36 });
    W.parked.push({ x: -7655, z: -804, angle: PI / 2, type: 'taxi', color: 0xf7c531 });
    W.parked.push({ x: -10155, z: -250, angle: PI / 2, type: 'sedan', color: 0xf0f0f0 });
    W.parked.push({ x: -10155, z: -300, angle: PI / 2, type: 'suv', color: 0x14a3b8 });
    W.parked.push({ x: -10155, z: -350, angle: PI / 2, type: 'taxi', color: 0xf7c531 });
    W.parked.push({ x: -7420, z: -905, angle: 0.1, type: 'sport', color: 0xd94b4b });
    W.parked.push({ x: -6860, z: -892, angle: 0.05, type: 'sedan', color: 0x9aa4b2 });
  }

  // ============================================================ 挂到地标构建调度
  const prev = NC.OSM_HEROES && NC.OSM_HEROES.buildAll;
  NC.OSM_HEROES = NC.OSM_HEROES || {};
  NC.OSM_HEROES.buildAll = function (scene, W) {
    if (prev) prev(scene, W);
    try { buildMeixihu(scene, W); } catch (e) { console.error('meixihu build', e); }
  };
  NC.Meixihu = { L: L, R: R, ISLE: ISLE, lakeR: lakeR, ringR: ringR };
  };
})(window.NC);

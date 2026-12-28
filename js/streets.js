/* 星城 3D — 长沙真实主次干道路名路牌（国标蓝底白字）
 * 每条路给出真实路网上的锚点，逐锚点吸附到最贴近的真实路段 (C.r)，
 * 在路边避让建筑落牌，牌面正对沿路来向。 */
(function (NC) {
  'use strict';
  const ST = NC.Streets = {};

  // zh 中文路名，py 拼音，dir 'h'东西/'v'南北，cls 允许的道路等级，anchors 真实路段上的锚点
  const ROADS = [
    { zh: '五一大道', py: 'WUYI DADAO', dir: 'h', cls: [0, 1, 2], anchors: [[-828, -320], [-205, -290], [959, -240]] },
    { zh: '解放西路', py: 'JIEFANG WEST RD', dir: 'h', cls: [2, 3], anchors: [[-900, 75], [-320, 155]] },
    { zh: '人民路', py: 'RENMIN RD', dir: 'h', cls: [2], anchors: [[892, 745], [1386, 749]] },
    { zh: '中山路', py: 'ZHONGSHAN RD', dir: 'h', cls: [3, 4], anchors: [[-270, -830], [124, -283]] },
    { zh: '八一路', py: 'BAYI RD', dir: 'h', cls: [3, 4], anchors: [[-1203, -3744]] },
    { zh: '湘春路', py: 'XIANGCHUN RD', dir: 'h', cls: [2], anchors: [[-134, -2363]] },
    { zh: '枫林路', py: 'FENGLIN RD', dir: 'h', cls: [2], anchors: [[-1820, -359]] },
    { zh: '坡子街', py: 'POZI ST', dir: 'h', cls: [4, 5], anchors: [[-246, 481]] },
    { zh: '黄兴中路', py: 'HUANGXING MID RD', dir: 'v', cls: [3, 4], anchors: [[-530, -400], [-530, -40]] },
    { zh: '黄兴南路', py: 'HUANGXING SOUTH RD', dir: 'v', cls: [3, 4], anchors: [[-570, 1250]] },
    { zh: '湘江中路', py: 'XIANGJIANG MID RD', dir: 'v', cls: [2, 4], anchors: [[-1260, 607], [-1237, -70]] },
    { zh: '芙蓉中路', py: 'FURONG MID RD', dir: 'v', cls: [2, 3], anchors: [[516, 350], [493, 962]] },
    { zh: '蔡锷南路', py: 'CAI E SOUTH RD', dir: 'v', cls: [3], anchors: [[-120, 720], [-139, 1026]] },
    { zh: '韶山北路', py: 'SHAOSHAN NORTH RD', dir: 'v', cls: [2, 3], anchors: [[401, -811], [417, -813]] },
    { zh: '车站路', py: 'CHEZHAN RD', dir: 'v', cls: [2], anchors: [[2792, -1077]] },
    { zh: '麓山路', py: 'LUSHAN RD', dir: 'v', cls: [2], anchors: [[-2649, 836]] },
    { zh: '太平街', py: 'TAIPING ST', dir: 'v', cls: [5], anchors: [[-930, -600]] },
    { zh: '劳动路', py: 'LAODONG RD', dir: 'h', cls: [2], anchors: [[2074, 800]] },
  ];

  let texCache = new Map();
  function signTex(zh, py) {
    const key = zh + '|' + py;
    if (texCache.has(key)) return texCache.get(key);
    const c = document.createElement('canvas');
    const W = 512, H = 156;
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#0b3d8f'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#eef5ff'; g.lineWidth = 6; g.strokeRect(8, 8, W - 16, H - 16);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const fs = zh.length <= 3 ? 62 : zh.length === 4 ? 54 : 46;
    g.font = '700 ' + fs + 'px "Microsoft YaHei", "PingFang SC", "SimHei", sans-serif';
    g.fillText(zh, W / 2, 66);
    g.font = '600 22px Arial, sans-serif';
    g.fillStyle = 'rgba(232,244,255,0.92)';
    g.fillText(py, W / 2, 122);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 16;
    texCache.set(key, t);
    return t;
  }

  const matCache = new Map();
  function plateMat(zh, py) {
    const key = zh + '|' + py;
    if (matCache.has(key)) return matCache.get(key);
    const t = signTex(zh, py);
    const m = new THREE.MeshStandardMaterial({
      map: t, emissiveMap: t, emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.28, roughness: 0.58, metalness: 0.06, side: THREE.DoubleSide,
    });
    matCache.set(key, m);
    return m;
  }

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.5, metalness: 0.6 });
  const plateGeo = new THREE.PlaneGeometry(3.4, 1.04);
  const poleGeo = new THREE.CylinderGeometry(0.055, 0.075, 4.6, 6);

  function makeSign(scene, zh, py, x, z, ry) {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = ry;
    const pole = new THREE.Mesh(poleGeo, poleMat); pole.position.y = 2.3; pole.castShadow = true; pole.layers.set(2); g.add(pole);
    const plate = new THREE.Mesh(plateGeo, plateMat(zh, py));
    plate.position.y = 4.05; plate.layers.set(2); g.add(plate);
    scene.add(g);
    return g;
  }

  // 找离锚点最近、方向匹配、等级符合的真实路段
  function matchNear(C, rd, a) {
    let best = null, bestD = 1e18, bestT = 0;
    for (let ri = 0; ri < C.r.length; ri++) {
      const r = C.r[ri];
      if (rd.cls.indexOf(r[0]) < 0) continue;
      const n = (r.length - 2) >> 1;
      if (n < 2) continue;
      const dx = r[r.length - 2] - r[2], dz = r[r.length - 1] - r[3];
      const L = Math.hypot(dx, dz) || 1;
      const ax = Math.abs(dx / L), az = Math.abs(dz / L);
      if (rd.dir === 'h' ? ax < 0.72 : az < 0.72) continue;
      for (let i = 2; i < r.length - 2; i += 2) {
        const px = r[i], pz = r[i + 1], qx = r[i + 2], qz = r[i + 3];
        const vx = qx - px, vz = qz - pz, L2 = vx * vx + vz * vz || 1;
        let t = ((a[0] - px) * vx + (a[1] - pz) * vz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(a[0] - (px + vx * t), a[1] - (pz + vz * t));
        if (d < bestD) { bestD = d; best = r; bestT = t; }
      }
    }
    return bestD < 70 ? { r: best, d: bestD } : null;
  }

  function placeAlong(scene, W, NC, r, rd, placed, centerT) {
    const n = (r.length - 2) >> 1;
    const hw = ([16, 14, 12, 10, 8, 6, 4, 5.5][r[0]] || 6) * 0.5;
    let acc = 0;
    // 计算锚点沿路弧长
    let total = 0, target = 0, cum = 0;
    for (let i = 0; i < n - 1; i++) total += Math.hypot(r[2 + (i + 1) * 2] - r[2 + i * 2], r[3 + (i + 1) * 2] - r[3 + i * 2]);
    target = centerT * total;
    const lo = Math.max(0, target - 110), hi = Math.min(total, target + 110);
    let next = lo + 20;
    for (let i = 0; i < n - 1; i++) {
      const ax = r[2 + i * 2], az = r[3 + i * 2], bx = r[2 + (i + 1) * 2], bz = r[3 + (i + 1) * 2];
      const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
      if (L < 0.01) continue;
      const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
      const ry = Math.atan2(ux, uz); // 牌面法向沿道路方向，正对沿路来车/行人
      while (next <= Math.min(acc + L, hi)) {
        const t = (next - acc) / L;
        const cx = ax + dx * t, cz = az + dz * t;
        for (const s of [1, -1]) {
          const sx = cx + nx * (hw + 1.35) * s, sz = cz + nz * (hw + 1.35) * s;
          let clash = false;
          for (const p of placed) if (Math.hypot(p[0] - sx, p[1] - sz) < 85) { clash = true; break; }
          if (clash || NC.hitAABB(sx, sz, 0.9) || (NC.inWater && NC.inWater(sx, sz))) continue;
          const g = makeSign(scene, rd.zh, rd.py, sx, sz, ry);
          if (W.signs) W.signs.push(g);
          placed.push([sx, sz]);
          break;
        }
        next += 150;
      }
      acc += L;
    }
  }

  ST.build = function (scene, W) {
    const C = window.NC_CITY;
    if (!C || !C.r) return 0;
    const placed = [];
    let count = 0;
    for (const rd of ROADS) {
      let matched = 0;
      for (const a of rd.anchors) {
        const m = matchNear(C, rd, a);
        if (!m || !m.r) continue;
        matched++;
        const before = placed.length;
        placeAlong(scene, W, NC, m.r, rd, placed, m.d < 70 ? 0.5 : 0.5);
        count += placed.length - before;
      }
      if (matched && W.addLabel) W.addLabel(rd.anchors[0][0], rd.anchors[0][1], rd.zh);
    }
    ST.count = count;
    return count;
  };
})(window.NC = window.NC || {});

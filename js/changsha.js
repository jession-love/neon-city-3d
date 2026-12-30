/* 星城 3D — 长沙地标建模：橘子洲、岳麓山、国金中心、火车站、杜甫江阁、天心阁、贺龙体育场、梅溪湖大剧院、湖南广电…… */
(function (NC) {
  'use strict';
  const CS = NC.CS = {};
  const PI = Math.PI;
  const rnd = NC.mulberry32(20261218);

  // ============================================================ 基础工具
  const matCache = new Map();
  CS.mat = function (col, opt) {
    const key = col + '|' + (opt ? JSON.stringify(opt) : '');
    if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.85, metalness: 0.02 }, opt || {})));
    return matCache.get(key);
  };
  const basicCache = new Map();
  CS.basic = function (col, opt) {
    const key = col + '|' + (opt ? JSON.stringify(opt) : '');
    if (!basicCache.has(key)) basicCache.set(key, new THREE.MeshBasicMaterial(Object.assign({ color: col, toneMapped: false }, opt || {})));
    return basicCache.get(key);
  };

  // 以“底面中心”定位的长方体
  CS.box = function (p, w, h, d, x, y, z, m, ry, noShadow) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y + h / 2, z); if (ry) mesh.rotation.y = ry;
    if (!noShadow) { mesh.castShadow = true; mesh.receiveShadow = true; }
    p.add(mesh); return mesh;
  };
  CS.cyl = function (p, rt, rb, h, x, y, z, m, seg) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 12), m);
    mesh.position.set(x, y + h / 2, z); mesh.castShadow = true; p.add(mesh); return mesh;
  };
  CS.strut = function (p, ax, ay, az, bx, by, bz, r, m) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz) || 1;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 6), m);
    mesh.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / L, dy / L, dz / L));
    p.add(mesh); return mesh;
  };
  CS.solid = function (W, x, z, w, d, h) {
    W.aabbs.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h: h });
  };

  // 四坡屋顶（歇山顶简化版），屋脊沿局部 z 轴
  CS.hipRoof = function (p, w, d, h, ridge, x, y, z, m, ry, ridgeMat) {
    const hw = w / 2, hd = d / 2, hr = Math.min(ridge, d * 0.9) / 2;
    const v = [
      -hw, 0, -hd, -hw, 0, hd, 0, h, hr, -hw, 0, -hd, 0, h, hr, 0, h, -hr,
      hw, 0, hd, hw, 0, -hd, 0, h, -hr, hw, 0, hd, 0, h, -hr, 0, h, hr,
      -hw, 0, hd, hw, 0, hd, 0, h, hr,
      hw, 0, -hd, -hw, 0, -hd, 0, h, -hr,
      -hw, 0, -hd, hw, 0, -hd, hw, 0, hd, -hw, 0, -hd, hw, 0, hd, -hw, 0, hd,
    ];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z); if (ry) mesh.rotation.y = ry; mesh.castShadow = true;
    p.add(mesh);
    if (ridge > 0.2) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, ridge + 0.3), ridgeMat || m);
      r.position.set(0, h + 0.08, 0); mesh.add(r);
    }
    return mesh;
  };

  // 几何合并（用于棕榈树冠等重复小部件）
  CS.merge = function (items) {
    const pos = [], nor = [];
    for (const it of items) {
      const g = it.g.index ? it.g.toNonIndexed() : it.g.clone();
      if (it.m) g.applyMatrix4(it.m);
      const p = g.attributes.position.array, n = g.attributes.normal.array;
      for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return out;
  };

  // ============================================================ 贴图
  function makeGlassTex(base, lit, seed) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d'); const r = NC.mulberry32(seed);
    g.fillStyle = base; g.fillRect(0, 0, 128, 128);
    for (let row = 0; row < 8; row++) {
      g.fillStyle = 'rgba(0,0,0,0.34)'; g.fillRect(0, row * 16, 128, 2.6);
      for (let k = 0; k < 8; k++) {
        if (r() < 0.32) { g.fillStyle = lit; g.globalAlpha = 0.5 + r() * 0.45; g.fillRect(k * 16 + 1.5, row * 16 + 3, 13, 11); g.globalAlpha = 1; }
        g.fillStyle = 'rgba(0,0,0,0.26)'; g.fillRect(k * 16, row * 16, 1.2, 16);
      }
    }
    const grd = g.createLinearGradient(0, 0, 128, 0);
    grd.addColorStop(0, 'rgba(255,255,255,0.10)'); grd.addColorStop(0.5, 'rgba(255,255,255,0)'); grd.addColorStop(1, 'rgba(120,200,255,0.14)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; t.encoding = THREE.sRGBEncoding;
    return t;
  }
  function makeBrickTex(seed) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d'); const r = NC.mulberry32(seed);
    g.fillStyle = '#9c4634'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(60,20,12,0.32)'; g.lineWidth = 1;
    for (let y = 0; y < 128; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
    for (let row = 0; row < 2; row++) for (let k = 0; k < 2; k++) {
      const x = 20 + k * 60, y = 16 + row * 58;
      g.fillStyle = '#f0ebe0'; g.fillRect(x - 4, y - 4, 40, 46);
      g.fillStyle = r() < 0.5 ? '#2a3a55' : '#3a4a60'; g.fillRect(x, y, 32, 38);
      g.fillStyle = '#f0ebe0'; g.fillRect(x + 14.5, y, 3, 38); g.fillRect(x, y + 17.5, 32, 3);
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; return t;
  }
  // 现代玻璃幕墙（竖向竖梃 + 稀疏亮窗，远景不产生噪点）
  function makeTowerTex(base, mull, lit, seed, litP) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d'); const r = NC.mulberry32(seed);
    const grd = g.createLinearGradient(0, 0, 0, 128);
    grd.addColorStop(0, base); grd.addColorStop(1, '#0a1826');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    for (let row = 0; row < 8; row++) {
      for (let k = 0; k < 8; k++) {
        const p = r();
        if (p < litP) { g.fillStyle = lit; g.globalAlpha = 0.32 + r() * 0.38; g.fillRect(k * 16 + 1, row * 16 + 3, 14, 11); g.globalAlpha = 1; }
        else if (p < litP + 0.2) { g.fillStyle = 'rgba(120,190,230,0.14)'; g.fillRect(k * 16 + 1, row * 16 + 3, 14, 11); }
      }
      g.fillStyle = 'rgba(4,10,18,0.5)'; g.fillRect(0, row * 16, 128, 2.2);
    }
    g.fillStyle = mull; g.globalAlpha = 0.45;
    for (let k = 0; k <= 8; k++) g.fillRect(k * 16 - 0.6, 0, 1.2, 128);
    g.globalAlpha = 1;
    const gl = g.createLinearGradient(0, 0, 128, 0);
    gl.addColorStop(0, 'rgba(255,255,255,0.10)'); gl.addColorStop(0.45, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(140,210,255,0.12)');
    g.fillStyle = gl; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; t.encoding = THREE.sRGBEncoding; return t;
  }
  // 广场石材铺装
  function makePaveTex(seed) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d'); const r = NC.mulberry32(seed);
    g.fillStyle = '#6f6a62'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const v = 0.84 + r() * 0.24;
      g.fillStyle = 'rgb(' + Math.round(148 * v) + ',' + Math.round(141 * v) + ',' + Math.round(130 * v) + ')';
      g.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
      // 石材细颗粒与斑驳
      for (let k = 0; k < 22; k++) { g.fillStyle = 'rgba(' + (r() < 0.5 ? '30,28,26' : '230,226,216') + ',' + (0.04 + r() * 0.06).toFixed(3) + ')'; g.fillRect(i * 64 + 3 + r() * 56, j * 64 + 3 + r() * 56, 2 + r() * 5, 1 + r() * 3); }
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(i * 64 + 2, j * 64 + 2, 60, 1.5);
      g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(i * 64 + 2, j * 64 + 60.5, 60, 1.5);
    }
    g.strokeStyle = 'rgba(38,34,30,0.6)'; g.lineWidth = 2.5;
    for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64, 256); g.stroke(); g.beginPath(); g.moveTo(0, k * 64); g.lineTo(256, k * 64); g.stroke(); }
    g.fillStyle = 'rgba(96,86,72,0.45)'; g.fillRect(0, 122, 256, 12); g.fillRect(122, 0, 12, 256);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; t.encoding = THREE.sRGBEncoding; return t;
  }
  CS.initTextures = function () {
    NC.tex = NC.tex || {};
    NC.tex.glass = [['#16324c', '#bfe6ff'], ['#1b3f55', '#ffe2a8'], ['#22305a', '#c9d8ff'], ['#2a3a48', '#ffd9a0']].map((p, i) => makeGlassTex(p[0], p[1], 301 + i * 17));
    NC.tex.brick = makeBrickTex(77);
    NC.tex.ifs = [makeTowerTex('#1c5a82', '#5aa6cc', '#e2f4ff', 911, 0.06), makeTowerTex('#1b4d72', '#5aa6cc', '#ffe8b8', 947, 0.05)];
    NC.tex.pave = makePaveTex(55);
  };

  // 霓虹 / LED 招牌贴图
  const signCache = new Map();
  CS.signTex = function (text, opt) {
    opt = opt || {};
    const key = text + '|' + JSON.stringify(opt);
    if (signCache.has(key)) return signCache.get(key);
    const c = document.createElement('canvas');
    let W = 512, H = 128;
    if (opt.vertical) { W = 128; H = 512; } else if (opt.h) H = opt.h;
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    if (opt.bg) { g.fillStyle = opt.bg; g.fillRect(0, 0, W, H); }
    if (opt.border) { g.strokeStyle = opt.border; g.lineWidth = Math.max(4, H * 0.05); g.strokeRect(3, 3, W - 6, H - 6); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (opt.glow) { g.shadowColor = opt.glow; g.shadowBlur = opt.softGlow ? Math.max(3, H * 0.09) : (opt.vertical ? 26 : Math.max(10, H * 0.3)); }
    g.fillStyle = opt.fg || '#ffffff';
    if (opt.vertical) {
      const fs = Math.floor(Math.min(100, 480 / text.length * 0.92));
      g.font = '900 ' + fs + 'px "Microsoft YaHei","PingFang SC",sans-serif';
      for (let i = 0; i < text.length; i++) g.fillText(text[i], W / 2, H / text.length * (i + 0.5));
    } else {
      const fs = Math.floor(Math.min(H * (opt.font || 0.66), 470 / Math.max(1, text.length)));
      g.font = '900 ' + fs + 'px "Microsoft YaHei","PingFang SC",sans-serif';
      g.fillText(text, W / 2, H / 2 + fs * 0.04);
      if (!opt.softGlow) g.fillText(text, W / 2, H / 2 + fs * 0.04);
    }
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 16;
    signCache.set(key, t); return t;
  };
  CS.sign = function (p, text, w, h, x, y, z, ry, opt) {
    opt = opt || {};
    const o = Object.assign({}, opt);
    if (!o.vertical) o.h = Math.round(NC.clamp(512 * h / w, 64, 256));
    const t = CS.signTex(text, o);
    const m = opt.lit
      ? new THREE.MeshStandardMaterial({ map: t, transparent: !opt.bg, roughness: 0.55, metalness: 0.04, side: opt.bg ? THREE.DoubleSide : THREE.FrontSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: opt.litI !== undefined ? opt.litI : 0.32, toneMapped: true })
      : new THREE.MeshBasicMaterial({ map: t, transparent: !opt.bg, toneMapped: false, side: opt.bg ? THREE.DoubleSide : THREE.FrontSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(x, y, z); if (ry) mesh.rotation.y = ry;
    p.add(mesh); return mesh;
  };
  CS.clockTex = function () {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#f4f1e6'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
    g.strokeStyle = '#2a2a30'; g.lineWidth = 5; g.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; g.lineWidth = i % 3 === 0 ? 5 : 2.5; g.beginPath(); g.moveTo(64 + Math.sin(a) * 46, 64 - Math.cos(a) * 46); g.lineTo(64 + Math.sin(a) * 56, 64 - Math.cos(a) * 56); g.stroke(); }
    g.lineCap = 'round';
    g.lineWidth = 6; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.sin(2.3) * 28, 64 - Math.cos(2.3) * 28); g.stroke();
    g.lineWidth = 4; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.sin(0.9) * 44, 64 - Math.cos(0.9) * 44); g.stroke();
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  };

  // 通用贴图楼体（window 贴图 / 玻璃幕墙 / 红砖）
  CS.boxTower = function (parent, W, x, z, w, d, h, baseTex, opt) {
    opt = opt || {};
    const rep = opt.rep || 14, repY = opt.repY || rep, y0 = opt.y !== undefined ? opt.y : 0.16;
    const tx = baseTex.clone(); tx.needsUpdate = true; tx.repeat.set(Math.max(1, w / rep), Math.max(1, h / repY));
    const tz = baseTex.clone(); tz.needsUpdate = true; tz.repeat.set(Math.max(1, d / rep), Math.max(1, h / repY));
    const rough = opt.rough !== undefined ? opt.rough : 0.62, metal = opt.metal !== undefined ? opt.metal : 0.25;
    const mx = new THREE.MeshStandardMaterial({ map: tx, roughness: rough, metalness: metal, color: opt.tint || 0xffffff });
    const mz = new THREE.MeshStandardMaterial({ map: tz, roughness: rough, metalness: metal, color: opt.tint || 0xffffff });
    const roof = CS.mat(opt.roof || 0x2b303c, { roughness: 0.9 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [mx, mx, roof, roof, mz, mz]);
    mesh.position.set(x, y0 + h / 2, z); mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
    if (W && opt.solid !== false) W.aabbs.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h: y0 + h });
    return mesh;
  };

  // 楼顶卡通雕塑（国金中心天台）
  CS.artFigure = function (p, x, y, z, col, s, ry) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry || 0; p.add(g);
    const m = CS.mat(col, { roughness: 0.5, metalness: 0.12 });
    CS.box(g, 5.4 * s, 2.0 * s, 4.4 * s, 0, 0, 0.9 * s, m);
    CS.box(g, 4.2 * s, 4.4 * s, 3.4 * s, 0, 2.0 * s, -0.4 * s, m);
    CS.box(g, 1.3 * s, 3.6 * s, 1.5 * s, -2.75 * s, 2.2 * s, 0, m);
    CS.box(g, 1.3 * s, 3.6 * s, 1.5 * s, 2.75 * s, 2.2 * s, 0, m);
    const head = new THREE.Mesh(new THREE.SphereGeometry(2.5 * s, 16, 12), m); head.position.set(0, 8.7 * s, -0.2 * s); head.castShadow = true; g.add(head);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.9 * s, 10, 8), m); ear.position.set(sx * 2.65 * s, 9.1 * s, -0.2 * s); g.add(ear);
      const eye = new THREE.Mesh(new THREE.BoxGeometry(1.0 * s, 0.26 * s, 0.12 * s), CS.basic(0x1a1a22));
      eye.position.set(sx * 0.95 * s, 8.6 * s, 2.26 * s); eye.rotation.z = sx * 0.75; g.add(eye);
      const eye2 = eye.clone(); eye2.rotation.z = -sx * 0.75; g.add(eye2);
    }
    return g;
  };

  // 棕榈树冠几何（合并）
  CS.palmCrownGeo = function () {
    const items = [];
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * PI * 2 + (i % 2) * 0.2;
      const g = new THREE.ConeGeometry(0.62, 3.9, 4); g.translate(0, 1.95, 0);
      const m = new THREE.Matrix4().makeRotationY(a)
        .multiply(new THREE.Matrix4().makeRotationZ(-(PI / 2 + 0.34 + (i % 3) * 0.1)))
        .multiply(new THREE.Matrix4().makeScale(1.1, 1, 0.42));
      items.push({ g, m });
    }
    return CS.merge(items);
  };

  // ============================================================ 国金中心（五一商圈）
  function buildIFS(scene, W, b) {
    const cx = b.cx, cz = b.cz;
    const g = new THREE.Group(); scene.add(g);
    // 裙楼商场
    CS.box(g, 48, 12.5, 72, cx, 0.16, cz, CS.mat(0x9aa2ad, { roughness: 0.5, metalness: 0.3 }));
    CS.box(g, 48.5, 5.2, 72.5, cx, 4.2, cz, CS.mat(0x24405a, { roughness: 0.2, metalness: 0.75 }), 0, true);
    CS.solid(W, cx, cz, 48, 72, 12.7);
    // LED 招牌
    CS.sign(g, '国金中心', 24, 4.6, cx - 24.6, 9.2, cz + 8, -PI / 2, { bg: '#0e1626', fg: '#ffe6a8', glow: '#ffb040', font: 0.64 });
    CS.sign(g, '长沙国金中心', 26, 3.4, cx, 9.2, cz + 36.6, 0, { bg: '#0e1626', fg: '#9fe8ff', glow: '#38b6ff', font: 0.56 });
    // 两栋玻璃幕墙塔楼
    const ta = CS.boxTower(g, W, cx - 10, cz - 16, 22, 22, 190, NC.tex.ifs[0], { rep: 16, repY: 17, rough: 0.22, metal: 0.62 });
    // 塔楼四角竖向灯带
    const stripM = CS.basic(0xbfeaff);
    for (const sx of [-1, 1]) CS.box(g, 0.32, 176, 0.32, cx - 10 + sx * 11.05, 13.4, cz - 16 + sx * 11.05, stripM, 0, true);
    CS.box(g, 18, 3.2, 18, cx - 10, 190.16, cz - 16, CS.mat(0x1a2a3c, { roughness: 0.3, metalness: 0.6 }));
    CS.box(g, 10, 5, 10, cx - 10, 193.36, cz - 16, CS.mat(0x203248, { roughness: 0.3, metalness: 0.6 }));
    CS.cyl(g, 0.22, 0.3, 15, cx - 10, 198.36, cz - 16, CS.mat(0xcfd6e0, { metalness: 0.7, roughness: 0.3 }), 6);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), CS.basic(0xff3b5c)); tip.position.set(cx - 10, 213.6, cz - 16); g.add(tip);
    CS.sign(g, '国金中心', 13, 2.8, cx - 21.2, 183, cz - 16, -PI / 2, { bg: '#0e1626', fg: '#ffe6a8', glow: '#ffb040', font: 0.66 });
    CS.sign(g, '国金中心', 13, 2.8, cx - 10, 183, cz - 4.8, 0, { bg: '#0e1626', fg: '#ffe6a8', glow: '#ffb040', font: 0.66 });
    const tb = CS.boxTower(g, W, cx + 10.5, cz + 16, 20, 20, 156, NC.tex.ifs[1], { rep: 16, repY: 17, rough: 0.22, metal: 0.62 });
    for (const sx of [-1, 1]) CS.box(g, 0.3, 142, 0.3, cx + 10.5 + sx * 10.05, 13.4, cz + 16 + sx * 10.05, CS.basic(0xffe6b0), 0, true);
    CS.box(g, 16, 2.8, 16, cx + 10.5, 156.16, cz + 16, CS.mat(0x1a2a3c, { roughness: 0.3, metalness: 0.6 }));
    CS.cyl(g, 0.2, 0.28, 12, cx + 10.5, 158.96, cz + 16, CS.mat(0xcfd6e0, { metalness: 0.7, roughness: 0.3 }), 6);
    CS.sign(g, '国际金融中心', 14, 2.6, cx + 10.5, 150, cz + 26.2, 0, { bg: '#0e1626', fg: '#c9e6ff', glow: '#4fa8ff', font: 0.58 });
    // 天台双雕塑
    CS.artFigure(g, cx - 12, 12.66, cz + 28, 0x8ea4ba, 1.05, 0.25);
    CS.artFigure(g, cx - 1.5, 12.66, cz + 30, 0x4d525c, 1.05, -0.25);
    W.labels.push({ x: cx + 6, z: cz - 28, t: '国金' });
  }

  // ============================================================ 湖南广电（马栏山）
  function buildBroadcast(scene, W, b) {
    const cx = b.cx, cz = b.cz;
    const g = new THREE.Group(); scene.add(g);
    CS.box(g, 40, 10, 30, cx, 0.16, cz, CS.mat(0x5a6470, { roughness: 0.5, metalness: 0.4 }));
    CS.box(g, 40.4, 4.6, 30.4, cx, 3.6, cz, CS.mat(0x1f364e, { roughness: 0.2, metalness: 0.75 }), 0, true);
    CS.solid(W, cx, cz, 40, 30, 10.2);
    CS.boxTower(g, W, cx - 10.5, cz - 9, 13, 15, 62, NC.tex.glass[1], { rep: 12, rough: 0.3, metal: 0.5 });
    CS.boxTower(g, W, cx + 10.5, cz - 9, 13, 15, 56, NC.tex.glass[3], { rep: 12, rough: 0.3, metal: 0.5 });
    CS.box(g, 12, 5.5, 8, cx, 40.16, cz - 9, CS.mat(0x2a4a66, { roughness: 0.25, metalness: 0.7 }));
    // 芒果雕塑
    const mango = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), CS.mat(0xff9a1f, { roughness: 0.35, metalness: 0.2, emissive: 0xff7a00, emissiveIntensity: 0.45 }));
    mango.scale.set(4.4, 5.8, 4.4); mango.position.set(cx, 16.6, cz + 15.2); mango.rotation.z = -0.3; mango.castShadow = true; g.add(mango);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), CS.mat(0x3fa04a, { roughness: 0.6, emissive: 0x1a5a20, emissiveIntensity: 0.3 }));
    leaf.scale.set(1.5, 0.5, 2.6); leaf.position.set(cx + 2.2, 22.6, cz + 15.2); leaf.rotation.z = 0.5; g.add(leaf);
    // LED 灯带
    const c1 = CS.basic(0x36e0ff), c2 = CS.basic(0xff5aa8);
    CS.box(g, 0.5, 52, 0.5, cx - 16.6, 10, cz - 16.3, c1, 0, true);
    CS.box(g, 0.5, 46, 0.5, cx + 16.6, 10, cz - 16.3, c2, 0, true);
    CS.box(g, 0.5, 52, 0.5, cx - 4.3, 10, cz - 1.6, c1, 0, true);
    CS.box(g, 0.5, 46, 0.5, cx + 4.3, 10, cz - 1.6, c2, 0, true);
    CS.sign(g, '湖南广电', 19, 3.6, cx, 7.8, cz + 15.3, 0, { bg: '#120e0a', fg: '#ffd24a', glow: '#ff9a1f', font: 0.62 });
    CS.sign(g, '金鹰影视文化城', 20, 3.0, cx - 20.3, 7.6, cz, -PI / 2, { bg: '#120e0a', fg: '#ffb347', glow: '#ff7a1f', font: 0.52 });
    CS.sign(g, '芒果', 3.2, 8, cx - 14.2, 34, cz - 16.6, 0, { bg: '#1a1206', fg: '#ffb020', glow: '#ff7a1f', vertical: true });
    W.labels.push({ x: cx, z: cz - 30, t: '湖南广电' });
  }

  // ============================================================ 摩天轮
  function buildFerris(scene, W, b) {
    const cx = b.cx, cz = b.cz;
    const g = new THREE.Group(); scene.add(g);
    const hubY = 21;
    CS.box(g, 14, 0.9, 18, cx, 0.16, cz, CS.mat(0x3a3f4a, { roughness: 0.8 }));
    CS.solid(W, cx, cz, 14, 18, 4);
    const legM = CS.mat(0xd8dde4, { roughness: 0.4, metalness: 0.5 });
    CS.strut(g, cx - 2.6, 1.0, cz - 7.5, cx, hubY, cz, 0.42, legM);
    CS.strut(g, cx + 2.6, 1.0, cz - 7.5, cx, hubY, cz, 0.42, legM);
    CS.strut(g, cx - 2.6, 1.0, cz + 7.5, cx, hubY, cz, 0.42, legM);
    CS.strut(g, cx + 2.6, 1.0, cz + 7.5, cx, hubY, cz, 0.42, legM);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 3.4, 14), legM);
    hub.rotation.x = PI / 2; hub.position.set(cx, hubY, cz); g.add(hub);
    // 转轮（轮面朝 ±z，沿街正面可见）
    const wheel = new THREE.Group(); wheel.position.set(cx, hubY, cz); g.add(wheel);
    const R = 17;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.42, 8, 44), CS.basic(0xff5a9a)); wheel.add(rim);
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(R - 2.4, 0.2, 6, 40), CS.basic(0x66e6ff)); wheel.add(rim2);
    const spokeM = CS.mat(0xd0d6de, { roughness: 0.4, metalness: 0.5 });
    const gcols = [0xffd84a, 0xff5a8a, 0x4fe8ff, 0x8be36b, 0xff8a4c, 0xb48cff];
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * PI * 2, sx = Math.cos(a) * R, sy = Math.sin(a) * R;
      CS.strut(wheel, 0, 0, 0, sx, sy, 0, 0.1, spokeM);
      const gm = CS.mat(gcols[i % gcols.length], { roughness: 0.4, emissive: gcols[i % gcols.length], emissiveIntensity: 0.35 });
      const gond = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8), gm);
      gond.scale.set(1, 1.15, 1); gond.position.set(sx * 0.965, sy * 0.965, 0); wheel.add(gond);
    }
    W.spinners.push({ obj: wheel, axis: 'z', speed: 0.16 });
    CS.sign(g, '长沙摩天轮', 11, 2.4, cx, 5.2, cz - 9.06, PI, { bg: '#180c24', fg: '#ff9ad0', glow: '#ff4fa3', font: 0.62 });
    CS.sign(g, '长沙摩天轮', 11, 2.4, cx, 5.2, cz + 9.06, 0, { bg: '#180c24', fg: '#ff9ad0', glow: '#ff4fa3', font: 0.62 });
    // 小广场装饰
    for (const s of [-1, 1]) W.trees.push({ x: cx + s * 17, z: cz - 16, s: 1.05, palm: true });
    for (const s of [-1, 1]) W.trees.push({ x: cx + s * 17, z: cz + 16, s: 1.0, palm: true });
  }

  // ============================================================ 贺龙体育场 + 世纪之光火炬
  function buildStadium(scene, W, b) {
    const cx = 263, cz = 161;
    const g = new THREE.Group(); scene.add(g);
    // 外立面
    const wallM = CS.mat(0xdfe3ea, { roughness: 0.45, metalness: 0.25, side: THREE.DoubleSide });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.07, 12, 44, 1, true), wallM);
    wall.scale.set(20, 1, 23); wall.position.set(cx, 0.16 + 6, cz); wall.castShadow = true; g.add(wall);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.012, 1.03, 2.6, 44, 1, true), CS.mat(0xd83a3a, { roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide }));
    band.scale.set(20, 1, 23); band.position.set(cx, 9.4, cz); g.add(band);
    // 红色挑篷
    const canopy = new THREE.Mesh(new THREE.RingGeometry(0.74, 1.0, 52), new THREE.MeshStandardMaterial({ color: 0xd63b3f, roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide, emissive: 0x3a0808, emissiveIntensity: 0.6 }));
    canopy.rotation.x = -PI / 2; canopy.scale.set(24.5, 27.5, 1); canopy.position.set(cx, 13.6, cz); canopy.castShadow = true; g.add(canopy);
    // 内场草坪
    const pitch = new THREE.Mesh(new THREE.CircleGeometry(1, 36), CS.mat(0x2f8a4a, { roughness: 0.95 }));
    pitch.rotation.x = -PI / 2; pitch.scale.set(10.5, 14, 1); pitch.position.set(cx, 0.8, cz); g.add(pitch);
    const lineM = CS.basic(0xe8f0e8);
    CS.box(g, 21, 0.05, 0.28, cx, 0.82, cz, lineM, 0, true);
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.4, 28), lineM); ring.rotation.x = -PI / 2; ring.position.set(cx, 0.86, cz); g.add(ring);
    // 灯塔
    const lampM = CS.basic(0xfff4d0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const lx = cx + sx * 15, lz = cz + sz * 15;
      CS.cyl(g, 0.22, 0.3, 10, lx, 13.2, lz, CS.mat(0x9aa2ad, { metalness: 0.5, roughness: 0.4 }), 6);
      CS.box(g, 3.2, 1.4, 0.4, lx, 23.0, lz, lampM, 0, true);
    }
    CS.solid(W, cx, cz, 39, 47, 14.5);
    CS.sign(g, '贺龙体育场', 14, 2.8, cx - 20.6, 8.6, cz, -PI / 2, { bg: '#2a0a0a', fg: '#ffd8c8', glow: '#ff4a3a', font: 0.62 });
    // 世纪之光火炬塔
    const tx = 246, tz = 191;
    CS.box(g, 4.2, 2.4, 4.2, tx, 0.16, tz, CS.mat(0x8f8a82, { roughness: 0.8 }));
    CS.cyl(g, 0.62, 0.95, 26, tx, 2.56, tz, CS.mat(0xd9d4cc, { roughness: 0.5, metalness: 0.3 }), 10);
    CS.cyl(g, 1.7, 1.3, 1.3, tx, 28.2, tz, CS.mat(0xc9a24a, { roughness: 0.4, metalness: 0.6 }), 12);
    const flameM = new THREE.MeshStandardMaterial({ color: 0xff5a22, emissive: 0xff3a00, emissiveIntensity: 0.9, roughness: 0.5 });
    const flameM2 = new THREE.MeshStandardMaterial({ color: 0xff9a30, emissive: 0xff7a10, emissiveIntensity: 0.85, roughness: 0.5 });
    const fc = new THREE.Mesh(new THREE.ConeGeometry(1.5, 8.6, 10), flameM); fc.position.set(tx, 29.5 + 4.3, tz); g.add(fc);
    for (const s of [-1, 1]) {
      const fs = new THREE.Mesh(new THREE.ConeGeometry(0.95, 6.2, 8), flameM2);
      fs.position.set(tx + s * 1.15, 29.4 + 3.1, tz); fs.rotation.z = -s * 0.34; g.add(fs);
    }
    const pl = new THREE.PointLight(0xff7a30, 2.2, 70, 2); pl.position.set(tx, 36, tz); scene.add(pl);
    CS.solid(W, tx, tz, 4.4, 4.4, 30);
    W.labels.push({ x: cx, z: cz + 28, t: '贺龙' });
  }

  // ============================================================ 长沙南站
  function buildSouthStation(scene, W, b) {
    const cx = b.cx, cz = b.cz;
    const g = new THREE.Group(); scene.add(g);
    CS.box(g, 34, 13, 40, cx, 0.16, cz, CS.mat(0xc8d2dc, { roughness: 0.45, metalness: 0.35 }));
    CS.box(g, 34.4, 6, 40.4, cx, 4.2, cz, CS.mat(0x27435e, { roughness: 0.2, metalness: 0.75 }), 0, true);
    const roofM = CS.mat(0xe4eaf2, { roughness: 0.35, metalness: 0.5, side: THREE.DoubleSide });
    for (const dz of [-13, 0, 13]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 34, 14, 1, false, 0, PI), roofM);
      r.rotation.z = PI / 2; r.scale.set(1, 1, 0.58); r.position.set(cx, 13.4, cz + dz); r.castShadow = true; g.add(r);
    }
    CS.solid(W, cx, cz, 34, 40, 19.5);
    CS.sign(g, '长沙南站', 18, 3.2, cx - 17.3, 10.4, cz, -PI / 2, { bg: '#141414', fg: '#ff5a4a', glow: '#ff3020', font: 0.64 });
    CS.sign(g, '长沙南站', 18, 3.2, cx, 10.4, cz + 20.3, 0, { bg: '#141414', fg: '#ff5a4a', glow: '#ff3020', font: 0.64 });
    CS.sign(g, '长沙南站', 18, 3.2, cx, 10.4, cz - 20.3, PI, { bg: '#141414', fg: '#ff5a4a', glow: '#ff3020', font: 0.64 });
    CS.sign(g, '高铁', 3, 8, cx - 17.3, 5.4, cz + 12, -PI / 2, { bg: '#101418', fg: '#7fe8ff', glow: '#38b6ff', vertical: true });
    W.parked.push({ x: cx - 12, z: 226, angle: PI / 2, type: 'taxi', color: 0xf7c531 }, { x: cx - 12, z: 232, angle: PI / 2, type: 'sedan', color: 0xd94b4b });
    W.labels.push({ x: cx, z: cz + 32, t: '长沙南站' });
  }

  // ============================================================ 滨江文化园（三馆一厅）
  function buildBinjiang(scene, W, b) {
    const cx = b.cx, cz = b.cz;
    const g = new THREE.Group(); scene.add(g);
    const stone = CS.mat(0x8a8f98, { roughness: 0.6, metalness: 0.2 });
    // 长沙博物馆
    CS.box(g, 16, 11, 20, cx - 16, 0.16, cz - 18, stone);
    const slant = CS.box(g, 17.5, 1.2, 22, cx - 16, 11.0, cz - 18, CS.mat(0x6f757f, { roughness: 0.5, metalness: 0.3 }));
    slant.rotation.z = 0.17;
    CS.solid(W, cx - 16, cz - 18, 16.5, 20, 12.5);
    CS.sign(g, '长沙博物馆', 11, 2.0, cx - 16, 7.4, cz - 7.8, 0, { bg: '#1a1c20', fg: '#ffe2a8', glow: '#ffb040', font: 0.6 });
    // 长沙图书馆（错层叠放）
    const libM = CS.mat(0xdcd6ca, { roughness: 0.7 });
    for (let i = 0; i < 4; i++) {
      CS.box(g, 17, 3.6, 18, cx + 4, 0.16 + i * 5.2, cz - 18, libM);
      if (i < 3) CS.box(g, 15.4, 1.6, 16.4, cx + 4, 0.16 + i * 5.2 + 3.6, cz - 18, CS.mat(0x2c4864, { roughness: 0.2, metalness: 0.7 }), 0, true);
    }
    CS.solid(W, cx + 4, cz - 18, 17, 18, 20.5);
    CS.sign(g, '长沙图书馆', 11, 2.0, cx + 4, 2.6, cz - 8.8, 0, { bg: '#1a1c20', fg: '#d8f0ff', glow: '#4fa8ff', font: 0.6 });
    // 长沙音乐厅
    CS.box(g, 14, 10, 16, cx + 17, 0.16, cz + 8, CS.mat(0xe6e0d4, { roughness: 0.6 }));
    const mr = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 14, 14, 1, false, 0, PI), CS.mat(0xf0ebe0, { roughness: 0.5, side: THREE.DoubleSide }));
    mr.rotation.z = PI / 2; mr.scale.set(1, 1, 0.45); mr.position.set(cx + 17, 10.1, cz + 8); mr.castShadow = true; g.add(mr);
    CS.solid(W, cx + 17, cz + 8, 14, 16, 13);
    CS.sign(g, '长沙音乐厅', 9, 1.8, cx + 9.7, 6.4, cz + 8, -PI / 2, { bg: '#1a1c20', fg: '#ffe9c0', glow: '#ffb040', font: 0.58 });
    // 规划展示馆
    CS.boxTower(g, W, cx - 15, cz + 10, 13, 14, 12, NC.tex.glass[0], { rep: 12, rough: 0.3, metal: 0.5 });
    CS.sign(g, '规划展示馆', 10, 1.8, cx - 15, 8.6, cz + 17.2, 0, { bg: '#1a1c20', fg: '#9fe8ff', glow: '#38b6ff', font: 0.58 });
    // 入口牌坊
    const pilM = CS.mat(0x5a6470, { roughness: 0.6, metalness: 0.3 });
    CS.box(g, 1.3, 7.5, 1.3, cx - 10, 0.16, cz + 32, pilM); CS.box(g, 1.3, 7.5, 1.3, cx + 10, 0.16, cz + 32, pilM);
    CS.box(g, 22, 1.8, 1.5, cx, 7.66, cz + 32, pilM);
    CS.sign(g, '滨江文化园', 15, 2.2, cx, 8.5, cz + 32.9, 0, { bg: '#0e1620', fg: '#ffe2a8', glow: '#ffb040', font: 0.62 });
    CS.sign(g, '滨江文化园', 15, 2.2, cx, 8.5, cz + 31.1, PI, { bg: '#0e1620', fg: '#ffe2a8', glow: '#ffb040', font: 0.62 });
    CS.solid(W, cx - 10, cz + 32, 1.4, 1.4, 8); CS.solid(W, cx + 10, cz + 32, 1.4, 1.4, 8);
    W.trees.push({ x: cx - 3, z: cz + 24, s: 1.1 }, { x: cx + 4, z: cz + 24, s: 1.0, palm: true }, { x: cx - 20, z: cz + 8, s: 1.1, palm: true });
    W.labels.push({ x: cx, z: cz + 34, t: '滨江' });
  }

  // ============================================================ 梅溪湖国际文化艺术中心（芙蓉花瓣）
  function buildMeixihu(scene, W, b) {
    const cx = b.cx, cz = b.cz;
    const g = new THREE.Group(); scene.add(g);
    const white = CS.mat(0xf2f4f7, { roughness: 0.28, metalness: 0.18, side: THREE.DoubleSide });
    const glass = CS.mat(0x24384e, { roughness: 0.2, metalness: 0.75 });
    const petals = [
      [0, 2, 13, 8.5, 9.5, 0.25], [-12, -7, 11, 6.4, 7.6, 0.7], [12, -5, 10, 7.4, 8.2, -0.55],
      [-10, 11, 9, 5.4, 7.2, 1.05], [11, 12, 9.5, 6.2, 7.6, -0.95], [0, 17, 8, 4.4, 6.2, 0.1],
    ];
    for (const p of petals) {
      const x = cx + p[0], z = cz + p[1];
      CS.box(g, p[2] * 1.25, 1.3, p[4] * 1.25, x, 0.16, z, glass, p[5]);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10, 0, PI * 2, 0, PI / 2), white);
      dome.scale.set(p[2], p[3], p[4]); dome.position.set(x, 1.3, z); dome.rotation.y = p[5]; dome.castShadow = true; g.add(dome);
    }
    CS.solid(W, cx, cz + 4, 40, 30, 9.5);
    CS.sign(g, '梅溪湖国际文化艺术中心', 15, 1.7, cx + 25.5, 4.6, cz, PI / 2, { bg: '#101a24', fg: '#e8f4ff', glow: '#5ac8ff', font: 0.62 });
    CS.box(g, 0.8, 3.6, 0.8, cx + 25.9, 0.16, cz - 8.5, CS.mat(0x3a4048)); CS.box(g, 0.8, 3.6, 0.8, cx + 25.9, 0.16, cz + 8.5, CS.mat(0x3a4048));
    for (let i = 0; i < 8; i++) W.trees.push({ x: cx - 20 + i * 6, z: cz + 28 + (i % 2) * 2, s: 0.95 + (i % 3) * 0.1, palm: i % 2 === 0 });
    W.labels.push({ x: cx, z: cz + 24, t: '梅溪湖' });
  }

  // ============================================================ 湖南大学（东方红广场）
  function buildHNU(scene, W, b) {
    const cx = b.cx, cz = b.cz;
    const g = new THREE.Group(); scene.add(g);
    CS.box(g, 26, 0.08, 26, cx, 0.16, cz, CS.mat(0xc9c2b4, { roughness: 0.9 }), 0, true);
    // 毛主席雕像
    const sx = cx, sz = cz - 8;
    CS.box(g, 4.4, 5, 4.4, sx, 0.16, sz, CS.mat(0xb8b4ac, { roughness: 0.8 }));
    const st = CS.mat(0xe9e6e0, { roughness: 0.55 });
    CS.cyl(g, 1.25, 1.5, 4.4, sx, 5.16, sz, st, 10);
    CS.box(g, 2.7, 1.2, 1.5, sx, 8.6, sz, st);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 12), st); head.position.set(sx, 10.6, sz); head.castShadow = true; g.add(head);
    CS.solid(W, sx, sz, 4.4, 4.4, 11);
    // 红砖教学楼
    const brick = NC.tex.brick;
    CS.boxTower(g, W, cx - 18, cz - 20, 12, 18, 13, brick, { rep: 12, rough: 0.85, metal: 0.02, roof: 0x3a3f45 });
    CS.boxTower(g, W, cx - 18, cz + 20, 12, 18, 13, brick, { rep: 12, rough: 0.85, metal: 0.02, roof: 0x3a3f45 });
    CS.boxTower(g, W, cx + 15, cz + 22, 12, 11, 11, brick, { rep: 12, rough: 0.85, metal: 0.02, roof: 0x3a3f45 });
    CS.sign(g, '湖南大学', 8, 1.6, cx + 21.1, 8.6, cz + 22, PI / 2, { lit: true, bg: '#4a1a12', fg: '#ffe2a8', font: 0.66 });
    CS.boxTower(g, W, cx + 15, cz - 20, 12, 10, 9, brick, { rep: 12, rough: 0.85, metal: 0.02, roof: 0x3a3f45 });
    for (const s of [-1, 1]) W.trees.push({ x: cx + s * 9, z: cz + 2, s: 1.1 }, { x: cx + s * 9, z: cz + 13, s: 1.0, palm: true });
  }

  // ============================================================ 岳麓书院
  function buildAcademy(scene, W, b) {
    const cx = b.cx, cz = b.cz;
    const g = new THREE.Group(); scene.add(g);
    const white = CS.mat(0xe9e3d6, { roughness: 0.85 });
    const roof = CS.mat(0x343a42, { roughness: 0.75 });
    const gold = CS.mat(0xc9a24a, { roughness: 0.4, metalness: 0.5 });
    const red = CS.mat(0x8a2c24, { roughness: 0.7 });
    // 大门
    CS.box(g, 2.2, 6, 14, cx + 18, 0.16, cz, white);
    CS.hipRoof(g, 4.2, 16, 2.2, 10, cx + 18, 6.16, cz, roof, 0, gold);
    CS.sign(g, '岳麓书院', 7.5, 1.5, cx + 19.2, 4.7, cz, PI / 2, { lit: true, bg: '#c9a24a', fg: '#1a1208', font: 0.64 });
    // 讲堂
    CS.box(g, 16, 7, 24, cx - 7, 0.16, cz, white);
    for (let i = 0; i < 7; i++) CS.cyl(g, 0.28, 0.28, 7, cx + 0.7, 0.16, cz - 10.8 + i * 3.6, red, 8);
    CS.hipRoof(g, 20, 28, 3.6, 18, cx - 7, 7.16, cz, roof, 0, gold);
    CS.sign(g, '讲堂', 4, 1.2, cx + 1.2, 5.0, cz, PI / 2, { lit: true, bg: '#1c2228', fg: '#ffe2a8', font: 0.66 });
    // 后殿
    CS.box(g, 10, 8, 20, cx - 20, 0.16, cz, white);
    CS.hipRoof(g, 14, 24, 3.2, 14, cx - 20, 8.16, cz, roof, 0, gold);
    // 两侧廊庑
    for (const s of [-1, 1]) {
      CS.box(g, 30, 4.2, 3, cx - 7, 0.16, cz + s * 15, white);
      CS.hipRoof(g, 32, 5, 1.6, 26, cx - 7, 4.36, cz + s * 15, roof, 0, gold);
    }
    CS.solid(W, cx - 4, cz, 46, 34, 11);
    for (const s of [-1, 1]) { W.trees.push({ x: cx - 1, z: cz + s * 10, s: 0.85 }); W.trees.push({ x: cx + 9, z: cz + s * 12, s: 0.95 }); }
    W.labels.push({ x: cx, z: cz + 20, t: '岳麓书院' });
  }

  // ============================================================ 爱晚亭 + 岳麓山公园
  function buildYuelu(scene, W, b) {
    const cx = b.cx, cz = b.cz;
    const g = new THREE.Group(); scene.add(g);
    // 石板路
    CS.box(g, 46, 0.06, 3.2, cx + 4, 0.16, cz - 9, CS.mat(0xb8b0a2, { roughness: 0.95 }), 0, true);
    const px = cx - 20, pz = cz - 9;
    const stone = CS.mat(0xa8a297, { roughness: 0.85 });
    const red = CS.mat(0x9a2c24, { roughness: 0.7 });
    const roofM = CS.mat(0x2f8a5a, { roughness: 0.55, metalness: 0.15 });
    const gold = CS.mat(0xd8b25a, { roughness: 0.35, metalness: 0.6 });
    CS.box(g, 9, 0.7, 9, px, 0.16, pz, stone);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) CS.cyl(g, 0.32, 0.36, 4.2, px + sx * 2.8, 0.86, pz + sz * 2.8, red, 10);
    for (const s of [-1, 1]) { CS.box(g, 6.6, 0.45, 0.4, px, 5.06, pz + s * 2.8, red); CS.box(g, 0.4, 0.45, 6.6, px + s * 2.8, 5.06, pz, red); }
    CS.hipRoof(g, 11.5, 11.5, 2.2, 3.4, px, 5.5, pz, roofM, 0, gold);
    CS.box(g, 4.2, 1.5, 4.2, px, 7.6, pz, red);
    CS.hipRoof(g, 7.4, 7.4, 2.0, 1.8, px, 9.1, pz, roofM, 0, gold);
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), gold); fin.position.set(px, 11.4, pz); g.add(fin);
    CS.cyl(g, 0.1, 0.16, 1.1, px, 11.7, pz, gold, 8);
    CS.sign(g, '爱晚亭', 4, 1.1, px + 5.6, 4.6, pz, PI / 2, { lit: true, bg: '#7a1f18', fg: '#ffe2a8', font: 0.66 });
    CS.solid(W, px, pz, 9, 9, 10);
    // 山石题字
    CS.box(g, 3.2, 2.6, 1.3, cx + 16, 0.16, cz + 18, CS.mat(0x8f8a80, { roughness: 0.9 }));
    CS.sign(g, '岳麓山', 2.6, 1.0, cx + 17.68, 1.6, cz + 18, PI / 2, { lit: true, bg: '#8f8a80', fg: '#c92a1a', font: 0.68 });
    for (let i = 0; i < 12; i++) {
      const x = cx - 22 + rnd() * 50, z = cz - 24 + rnd() * 48;
      if (Math.hypot(x - px, z - pz) < 7 || Math.hypot(x - cx, z - cz) < 5) continue;
      W.trees.push({ x, z, s: 0.9 + rnd() * 0.5 });
    }
    for (const s of [-1, 1]) W.trees.push({ x: px - 6, z: pz + s * 5, s: 1.25 });
  }

  // ============================================================ 火宫殿 / 坡子街
  function buildHuogong(scene, W, b) {
    const cx = b.cx, cz = b.cz;
    const g = new THREE.Group(); scene.add(g);
    const red = CS.mat(0x9c2f26, { roughness: 0.75 });
    const roof = CS.mat(0x2f3a42, { roughness: 0.7 });
    const gold = CS.mat(0xd8b25a, { roughness: 0.35, metalness: 0.6 });
    // 主殿
    const hx = cx - 6, hz = cz - 2;
    CS.box(g, 20, 8, 13, hx, 0.16, hz, red);
    // 正立面（朝 +x）：檐柱、朱门、格扇窗、灯笼、彩画额枋
    const pillarM = CS.mat(0x7a1f18, { roughness: 0.65 });
    const winM = new THREE.MeshStandardMaterial({ color: 0x3a1e14, roughness: 0.5, metalness: 0.2, emissive: 0x6a3212, emissiveIntensity: 0.55 });
    for (let i = 0; i < 6; i++) CS.cyl(g, 0.34, 0.38, 7.9, hx + 10.32, 0.16, hz - 5.9 + i * 2.36, pillarM, 10);
    CS.box(g, 0.5, 5.2, 4.0, hx + 10.12, 0.16, hz, CS.mat(0x2a1410, { roughness: 0.6 }));
    CS.box(g, 0.62, 0.42, 5.2, hx + 10.2, 5.36, hz, gold);
    CS.box(g, 0.55, 0.55, 20.6, hx + 10.15, 7.45, hz, CS.mat(0x2a6a7a, { roughness: 0.6 }));
    for (const s of [-1, 1]) {
      CS.box(g, 0.36, 2.7, 3.3, hx + 10.06, 1.9, hz + s * 4.7, winM);
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe23a2a, emissive: 0xff3a1a, emissiveIntensity: 0.85, roughness: 0.6 }));
      lan.scale.set(1, 1.25, 1); lan.position.set(hx + 10.95, 6.15, hz + s * 2.9); g.add(lan);
      for (let i = 0; i < 4; i++) CS.box(g, 0.3, 2.2, 2.6, hx - 7.0 + i * 4.6, 3.3, hz + s * 6.52, winM);
    }
    CS.box(g, 20.5, 0.9, 13.5, hx, 8.16, hz, CS.mat(0xe6dcc8, { roughness: 0.8 }));
    CS.hipRoof(g, 24, 17, 2.3, 10, hx, 9.06, hz, roof, 0, gold);
    CS.box(g, 14, 2.4, 8, hx, 11.36, hz, red);
    CS.hipRoof(g, 18, 11, 2.4, 6, hx, 13.76, hz, roof, 0, gold);
    CS.sign(g, '火宫殿', 8, 1.9, hx + 10.5, 9.4, hz, PI / 2, { bg: '#1a0c08', fg: '#ffd24a', glow: '#ff7a1f', font: 0.68 });
    CS.sign(g, '火宫殿', 5, 1.2, hx + 7.3, 12.0, hz, PI / 2, { lit: true, bg: '#c9a24a', fg: '#3a1408', font: 0.64 });
    CS.solid(W, hx, hz, 20, 13, 16.5);
    // 牌楼
    const gx = cx + 11;
    for (const s of [-1, 1]) CS.box(g, 0.9, 6.2, 0.9, gx, 0.16, hz + s * 5.2, red);
    CS.box(g, 1.0, 1.4, 11.6, gx, 6.36, hz, red);
    CS.hipRoof(g, 2.6, 13, 1.2, 9, gx, 7.76, hz, roof, 0, gold);
    CS.sign(g, '火宫殿', 6, 1.3, gx + 0.6, 6.7, hz, PI / 2, { bg: '#1a0c08', fg: '#ffd24a', glow: '#ff7a1f', font: 0.68 });
    CS.solid(W, gx, hz - 5.2, 1, 1, 6); CS.solid(W, gx, hz + 5.2, 1, 1, 6);
    // 香炉（偏南侧，避免挡住正门视线）
    const bx = cx + 16.0, bz = hz + 7.5;
    const bronze = CS.mat(0x6a5a3a, { roughness: 0.45, metalness: 0.65 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; CS.cyl(g, 0.14, 0.14, 1.3, bx + Math.cos(a) * 0.75, 0.16, bz + Math.sin(a) * 0.75, bronze, 6); }
    CS.cyl(g, 1.15, 0.85, 0.85, bx, 1.46, bz, bronze, 14);
    CS.cyl(g, 1.45, 1.05, 0.6, bx, 2.31, bz, bronze, 14);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.3, 8), new THREE.MeshStandardMaterial({ color: 0xff7a22, emissive: 0xff5a10, emissiveIntensity: 1.1 }));
    fl.position.set(bx, 3.6, bz); g.add(fl);
    const pl = new THREE.PointLight(0xff8a3a, 1.3, 22, 2); pl.position.set(bx, 3.6, bz); scene.add(pl);
    CS.solid(W, bx, bz, 2.4, 2.4, 2.4);
    // 小吃摊
    const stalls = [['臭豆腐', '#ffd84a'], ['糖油粑粑', '#ffb060'], ['口味虾', '#ff6a5a']];
    for (let i = 0; i < 3; i++) {
      const sx = cx - 17 + i * 9, sz = cz - 22;
      CS.box(g, 7.6, 3.2, 4, sx, 0.16, sz, CS.mat(0xe2d6c0, { roughness: 0.85 }));
      const aw = CS.box(g, 8.4, 0.18, 4.8, sx, 3.36, sz + 0.3, CS.mat(i === 0 ? 0xb83a2e : i === 1 ? 0xc98a2a : 0x2f6a8a, { roughness: 0.8 }));
      aw.rotation.x = 0.16;
      CS.sign(g, stalls[i][0], 6.6, 1.4, sx, 4.6, sz + 2.1, 0, { bg: '#1c0e0a', fg: stalls[i][1], glow: stalls[i][1], font: 0.68 });
      CS.solid(W, sx, sz, 7.6, 4, 4);
    }
    // 坡子街牌坊（南入口）
    for (const s of [-1, 1]) CS.box(g, 1.1, 7.4, 1.1, cx + s * 11.5, 0.16, cz + 26.2, red);
    CS.box(g, 25, 2.0, 1.6, cx, 7.56, cz + 26.2, red);
    CS.sign(g, '坡子街', 17, 2.2, cx, 8.5, cz + 27.1, 0, { bg: '#1a0c08', fg: '#ffd24a', glow: '#ff7a1f', font: 0.66 });
    CS.sign(g, '坡子街', 17, 2.2, cx, 8.5, cz + 25.3, PI, { bg: '#1a0c08', fg: '#ffd24a', glow: '#ff7a1f', font: 0.66 });
    CS.solid(W, cx - 11.5, cz + 26.2, 1.2, 1.2, 8); CS.solid(W, cx + 11.5, cz + 26.2, 1.2, 1.2, 8);
    W.trees.push({ x: cx + 17, z: cz + 18, s: 1.1 }, { x: cx - 19, z: cz + 18, s: 1.0, palm: true });
  }

  // ============================================================ 黄兴路步行街
  function buildMall(scene, W, b) {
    const cx = b.cx, cz = b.cz;
    const g = new THREE.Group(); scene.add(g);
    const names = ['臭豆腐', '糖油粑粑', '口味虾', '长沙米粉', '湘菜馆', '奶茶', '刮凉粉', '剁椒鱼头', '小龙虾', '湘绣', '臭豆腐', '茶楼'];
    const fgs = ['#ffd84a', '#ffb060', '#ff6a5a', '#9fe8ff', '#8be36b', '#ff9ad0', '#ffd84a', '#ff8a4c', '#ff6a5a', '#e8d8ff', '#ffd84a', '#ffe9c0'];
    const cols = [0xd8c4a8, 0xb85c4a, 0x4a6a8a, 0xe0d8c8, 0x8a6a9a, 0x5a8a7a];
    let si = 0;
    for (const side of [-1, 1]) {
      const bx = cx + side * 18;
      for (let i = 0; i < 6; i++) {
        const zc = -4 + 4.2 + i * 8.8, h = 7.5 + ((i * 7 + (side > 0 ? 3 : 0)) % 4) * 1.1;
        CS.box(g, 11, h, 8.4, bx, 0.16, zc, CS.mat(cols[(i + (side > 0 ? 3 : 0)) % cols.length], { roughness: 0.85 }));
        CS.box(g, 11.5, 0.5, 8.9, bx, 0.16 + h, zc, CS.mat(0x3a3f48, { roughness: 0.8 }));
        const fx = bx - side * 5.8;
        CS.sign(g, names[si % names.length], 7.8, 1.5, fx, h - 1.4, zc, side > 0 ? -PI / 2 : PI / 2, { bg: '#1a0e0c', fg: fgs[si % fgs.length], glow: fgs[si % fgs.length], font: 0.7 });
        if (i % 2 === 0) CS.sign(g, names[(si + 3) % names.length], 1.4, 4.6, fx - side * 0.05, 3.4, zc - 3.2, side > 0 ? -PI / 2 : PI / 2, { bg: '#221018', fg: fgs[(si + 2) % fgs.length], glow: fgs[(si + 2) % fgs.length], vertical: true });
        si++;
      }
      W.aabbs.push({ x0: bx - 5.5, x1: bx + 5.5, z0: -4.2, z1: 49.6, h: 12.5 });
    }
    // 黄兴铜像
    const bx = cx, bz = cz - 14;
    CS.box(g, 3, 3.4, 3, bx, 0.16, bz, CS.mat(0x9a958c, { roughness: 0.85 }));
    const bronze = CS.mat(0x7a5f38, { roughness: 0.42, metalness: 0.65 });
    CS.cyl(g, 0.55, 0.72, 1.9, bx, 3.56, bz, bronze, 10);
    CS.box(g, 1.8, 1.7, 1.05, bx, 5.2, bz, bronze);
    for (const s of [-1, 1]) CS.box(g, 0.42, 1.4, 0.45, bx + s * 1.15, 5.3, bz, bronze);
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 10), bronze); hd.position.set(bx, 7.35, bz); g.add(hd);
    CS.solid(W, bx, bz, 3, 3, 8.2);
    // 南北牌坊
    for (const az of [cz - 29.6, cz + 30.4]) {
      const red = CS.mat(0x8a2c24, { roughness: 0.7 });
      for (const s of [-1, 1]) CS.box(g, 1.4, 9, 1.4, cx + s * 10.5, 0.16, az, red);
      CS.box(g, 24, 2.2, 1.7, cx, 9.16, az, red);
      CS.box(g, 24.4, 0.4, 1.9, cx, 11.36, az, CS.mat(0xd8b25a, { roughness: 0.4, metalness: 0.5 }));
      const dirS = az > cz ? 1 : -1;
      CS.sign(g, '黄兴路步行街', 19, 2.4, cx, 10.2, az + dirS * 0.95, dirS > 0 ? 0 : PI, { bg: '#2a1208', fg: '#ffe08a', glow: '#ff9a3c', font: 0.64 });
      CS.sign(g, '黄兴路步行街', 19, 2.4, cx, 10.2, az - dirS * 0.95, dirS > 0 ? PI : 0, { bg: '#2a1208', fg: '#ffe08a', glow: '#ff9a3c', font: 0.64 });
      CS.solid(W, cx - 10.5, az, 1.5, 1.5, 10); CS.solid(W, cx + 10.5, az, 1.5, 1.5, 10);
    }
    // 太平街牌坊（西侧）
    for (const s of [-1, 1]) CS.box(g, 1.0, 7, 1.0, cx - 23.2, 0.16, cz + 8.5 + s * 3.5, CS.mat(0x8a8378, { roughness: 0.85 }));
    CS.box(g, 1.3, 1.3, 9.4, cx - 23.2, 7.16, cz + 8.5, CS.mat(0x4a3a2a, { roughness: 0.8 }));
    CS.sign(g, '太平街', 6, 1.5, cx - 22.5, 7.2, cz + 8.5, PI / 2, { lit: true, bg: '#3a2a1a', fg: '#ffe2a8', font: 0.68 });
    CS.sign(g, '太平街', 6, 1.5, cx - 23.9, 7.2, cz + 8.5, -PI / 2, { lit: true, bg: '#3a2a1a', fg: '#ffe2a8', font: 0.68 });
    W.trees.push({ x: cx + 6, z: cz + 6, s: 0.9, palm: true }, { x: cx - 6, z: cz + 22, s: 0.9, palm: true });
    W.labels.push({ x: cx, z: cz + 4, t: '步行街' });
  }

  // ============================================================ 五一广场
  function buildWuyi(scene, W, b) {
    const cx = b.cx, cz = b.cz;
    const g = new THREE.Group(); scene.add(g);
    const stone = CS.mat(0xcfc4b4, { roughness: 0.85 });
    // 广场石材铺装 + 环形拼花
    const pave = new THREE.Mesh(new THREE.PlaneGeometry(b.hx * 2 - 1.2, b.hz * 2 - 1.2), new THREE.MeshStandardMaterial({ map: NC.tex.pave.clone(), roughness: 0.92 }));
    pave.material.map.needsUpdate = true; pave.material.map.repeat.set((b.hx * 2) / 7.2, (b.hz * 2) / 7.2);
    pave.rotation.x = -PI / 2; pave.position.set(cx, 0.05, cz); pave.receiveShadow = true; g.add(pave);
    for (const r of [10.9, 12.6, 17.4]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.6, 56), new THREE.MeshStandardMaterial({ color: 0x9a8870, roughness: 0.9 }));
      ring.rotation.x = -PI / 2; ring.position.set(cx, 0.056, cz); g.add(ring);
    }
    // 喷泉
    CS.cyl(g, 8.8, 9.4, 1.2, cx, 0.16, cz, stone, 30);
    const water = new THREE.Mesh(new THREE.CircleGeometry(8.1, 30), new THREE.MeshStandardMaterial({ color: 0x3fb8e8, roughness: 0.1, metalness: 0.6, emissive: 0x0e4a66, emissiveIntensity: 0.6 }));
    water.rotation.x = -PI / 2; water.position.set(cx, 1.42, cz); g.add(water);
    CS.cyl(g, 0.8, 1.15, 3.2, cx, 1.42, cz, stone, 12);
    CS.cyl(g, 2.6, 0.7, 0.6, cx, 4.6, cz, stone, 16);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), CS.basic(0x6ff2ff)); orb.position.set(cx, 6.2, cz); g.add(orb);
    const fl = new THREE.PointLight(0x4fd8ff, 1.8, 44, 2); fl.position.set(cx, 6.4, cz); scene.add(fl);
    CS.solid(W, cx, cz, 9.4, 9.4, 6);
    // 五一广场石碑
    const mx = cx, mz = cz - 28;
    CS.box(g, 9, 2.6, 1.4, mx, 0.16, mz, CS.mat(0x8f8a80, { roughness: 0.85 }));
    CS.sign(g, '五一广场', 7.6, 2.0, mx, 1.5, mz + 0.75, 0, { lit: true, bg: '#6a655c', fg: '#ffd84a', font: 0.7 });
    CS.sign(g, '五一广场', 7.6, 2.0, mx, 1.5, mz - 0.75, PI, { lit: true, bg: '#6a655c', fg: '#ffd84a', font: 0.7 });
    // 竖屏 LED 柱
    const lx = cx + 17, lz = cz + 26;
    CS.box(g, 3.2, 11, 1.4, lx, 0.16, lz, CS.mat(0x1a1d24, { roughness: 0.5, metalness: 0.4 }));
    CS.sign(g, '星城长沙', 2.6, 9, lx - 1.7, 5.8, lz, -PI / 2, { bg: '#12081c', fg: '#ff9ad0', glow: '#ff4fa3', vertical: true });
    CS.sign(g, '长沙', 2.6, 9, lx + 1.7, 5.8, lz, PI / 2, { bg: '#12081c', fg: '#7fe8ff', glow: '#38b6ff', vertical: true });
    CS.solid(W, lx, lz, 3.4, 1.6, 11);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) W.trees.push({ x: cx + sx * 19, z: cz + sz * 33, s: 1.05, palm: sx * sz > 0 });
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + 0.78; W.trees.push({ x: cx + Math.cos(a) * 15, z: cz + Math.sin(a) * 15, s: 0.85 }); }
    // 花坛（石沿 + 绿篱）
    const planter = CS.mat(0x93897c, { roughness: 0.9 }), hedge = CS.mat(0x2f7a4a, { roughness: 0.95, flatShading: true });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = cx + sx * 16.2, pz = cz + sz * 22.5;
      CS.box(g, 7.6, 0.62, 3.0, px, 0.16, pz, planter);
      CS.box(g, 7.0, 0.72, 2.4, px, 0.78, pz, hedge);
      CS.solid(W, px, pz, 7.6, 3.0, 1.5);
    }
    // 环喷泉长椅
    const wood = CS.mat(0x9a6a42, { roughness: 0.8 }), benchBase = CS.mat(0xa79c8c, { roughness: 0.9 });
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * PI * 2 + 0.39, bx = cx + Math.cos(a) * 15.6, bz = cz + Math.sin(a) * 15.6, ry = a + PI / 2;
      CS.box(g, 2.4, 0.42, 0.5, bx, 0.16, bz, benchBase, ry);
      CS.box(g, 2.7, 0.16, 0.66, bx, 0.58, bz, wood, ry);
      CS.solid(W, bx, bz, 2.0, 0.7, 0.8);
    }
    // 南侧旗杆
    const steel = CS.mat(0xd8d8dc, { metalness: 0.6, roughness: 0.3 }), flagM = CS.mat(0xd8302a, { roughness: 0.8, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
      const fx = cx - 9 + i * 6, fz = cz - 35.5;
      CS.cyl(g, 0.09, 0.14, 10.5, fx, 0.16, fz, steel, 6);
      CS.box(g, 0.08, 1.8, 2.8, fx + 0.06, 8.6, fz + 1.4, flagM, 0, true);
      CS.solid(W, fx, fz, 0.5, 0.5, 3);
    }
    // 地铁 2 号线 · 五一广场站出入口
    const subX = cx + 17.5, subZ = cz - 9;
    CS.box(g, 6.4, 3.0, 4.2, subX, 0.16, subZ, CS.mat(0x2a3340, { roughness: 0.5, metalness: 0.4 }));
    CS.box(g, 6.9, 0.4, 4.7, subX, 3.16, subZ, CS.mat(0x3d4a5c, { roughness: 0.5, metalness: 0.5 }));
    CS.sign(g, '地铁 五一广场站', 6.0, 1.3, subX - 3.25, 2.1, subZ, -PI / 2, { bg: '#0c1420', fg: '#7fe8ff', glow: '#38b6ff', font: 0.62 });
    CS.sign(g, '地铁 五一广场站', 6.0, 1.3, subX, 2.1, subZ + 2.15, 0, { bg: '#0c1420', fg: '#7fe8ff', glow: '#38b6ff', font: 0.62 });
    CS.sign(g, '2', 1.3, 1.3, subX - 3.25, 3.55, subZ - 2.4, 0, { bg: '#1a6a3a', fg: '#ffffff', font: 0.8 });
    CS.solid(W, subX, subZ, 6.4, 4.2, 3.5);
    // 茶颜悦色小亭
    const kx = cx - 18, kz = cz - 8;
    CS.box(g, 3.6, 2.8, 3.2, kx, 0.16, kz, CS.mat(0xe8dcc8, { roughness: 0.85 }));
    CS.box(g, 4.1, 0.34, 3.7, kx, 2.96, kz, CS.mat(0xb83a2e, { roughness: 0.8 }));
    CS.sign(g, '茶颜悦色', 3.0, 0.9, kx + 1.82, 2.2, kz, PI / 2, { bg: '#1c1410', fg: '#ffe2a8', glow: '#ffb040', font: 0.66 });
    CS.sign(g, '长沙特产', 3.0, 0.9, kx, 2.2, kz + 1.62, 0, { bg: '#1c1410', fg: '#ffd24a', glow: '#ff9a1f', font: 0.66 });
    CS.solid(W, kx, kz, 3.6, 3.2, 3.1);
    W.labels.push({ x: cx, z: cz - 4, t: '五一广场' });
  }

  // ============================================================ 天心阁
  function buildTianxin(scene, W, b) {
    const cx = b.cx, cz = b.cz;
    const g = new THREE.Group(); scene.add(g);
    const brickM = CS.mat(0x8a8478, { roughness: 0.92 });
    const brickD = CS.mat(0x736d61, { roughness: 0.92 });
    const red = CS.mat(0x8a2c24, { roughness: 0.7 });
    const pillarM = CS.mat(0x6a1f18, { roughness: 0.7 });
    const roofM = CS.mat(0x36424c, { roughness: 0.6, metalness: 0.15 });
    const gold = CS.mat(0xd8b25a, { roughness: 0.35, metalness: 0.6 });
    const railM = CS.mat(0xe6dcc8, { roughness: 0.8 });
    // 古城墙台基（天心阁筑于城墙之上）
    const top = 6.16, tz = cz - 8, tw = 44, td = 34;
    CS.box(g, tw, 6, td, cx, 0.16, tz, brickM);
    CS.box(g, tw + 1.2, 0.7, td + 1.2, cx, 5.7, tz, brickD);
    // 垛口：正面（+z）与两侧
    for (let i = 0; i < 16; i++) CS.box(g, 1.8, 1.0, 0.8, cx - tw / 2 + 1.6 + i * 2.72, 6.16, tz + td / 2 - 0.4, brickD);
    for (const sx of [-1, 1]) for (let i = 0; i < 12; i++) CS.box(g, 0.8, 1.0, 1.8, cx + sx * (tw / 2 - 0.4), 6.16, tz - td / 2 + 1.6 + i * 2.72, brickD);
    // 正面石阶
    for (let i = 0; i < 6; i++) CS.box(g, 8.4, 5.0 - i * 0.9, 0.95, cx, 0.16, tz + td / 2 + 0.48 + i * 0.9, brickD);
    // 天心阁主楼（三层重檐，坐北朝南面向 +z 台阶）
    const px = cx, pz = tz;
    CS.box(g, 14, 0.9, 12, px, top, pz, CS.mat(0x9a958c, { roughness: 0.85 }));
    const b0 = top + 0.9;
    CS.box(g, 11, 4.8, 8.8, px, b0, pz, red);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) CS.cyl(g, 0.32, 0.34, 4.8, px + sx * 5.1, b0, pz + sz * 4.0, pillarM, 8);
    CS.box(g, 3.8, 3.6, 0.34, px, b0, pz + 4.35, CS.mat(0x2a1410, { roughness: 0.6 }));
    CS.sign(g, '天心阁', 5.4, 1.3, px, b0 + 4.02, pz + 4.56, 0, { bg: '#1c2a34', fg: '#ffe08a', glow: '#ffb040', font: 0.68 });
    CS.box(g, 11.6, 0.5, 9.4, px, b0 + 4.8, pz, railM);
    let y = b0 + 5.0;
    CS.hipRoof(g, 15.6, 13.4, 2.4, 6.8, px, y, pz, roofM, 0, gold);
    // 檐角灯笼
    const lanM = new THREE.MeshStandardMaterial({ color: 0xe23a2a, emissive: 0xff3a1a, emissiveIntensity: 0.85, roughness: 0.6 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), lanM); lan.scale.set(1, 1.25, 1);
      lan.position.set(px + sx * 6.9, b0 + 4.55, pz + sz * 5.9); g.add(lan);
    }
    y += 1.9;
    CS.box(g, 7.8, 3.7, 6.2, px, y, pz, red);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) CS.cyl(g, 0.26, 0.28, 3.7, px + sx * 3.5, y, pz + sz * 2.7, pillarM, 8);
    CS.sign(g, '天心阁', 4.2, 1.0, px, y + 2.5, pz + 3.16, 0, { lit: true, bg: '#1c2a34', fg: '#ffe08a', font: 0.68 });
    CS.box(g, 8.4, 0.42, 6.8, px, y + 3.7, pz, railM);
    y += 4.0;
    CS.hipRoof(g, 11.6, 9.8, 2.0, 4.4, px, y, pz, roofM, 0, gold);
    y += 1.6;
    CS.box(g, 4.9, 2.9, 3.9, px, y, pz, red);
    CS.box(g, 5.4, 0.38, 4.4, px, y + 2.9, pz, railM);
    y += 3.2;
    CS.hipRoof(g, 8.2, 7.0, 2.3, 1.8, px, y, pz, roofM, 0, gold);
    y += 2.3;
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), gold); fin.position.set(px, y + 0.35, pz); g.add(fin);
    CS.cyl(g, 0.09, 0.16, 1.8, px, y + 0.6, pz, gold, 8);
    CS.solid(W, cx, tz, tw, td, top + 1.0); CS.solid(W, px, pz, 14, 12, y + 1);
    // 前庭石板路 + 灌木
    CS.box(g, 7, 0.07, 17, cx, 0.165, cz + 17.2, CS.mat(0xbfb6a6, { roughness: 0.9 }));
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) {
      const sx0 = cx + sx * 6.4, sz0 = cz + 12.5 + i * 3.8;
      CS.box(g, 3.2, 0.55, 2.2, sx0, 0.16, sz0, hedgeM());
      W.trees.push({ x: cx + sx * 10.5, z: cz + 13 + i * 4.2, s: 0.85 + (i % 2) * 0.15 });
    }
    for (let i = 0; i < 12; i++) {
      const x = cx - 22 + rnd() * 44, z = cz - 26 + rnd() * 52;
      if (Math.abs(x - cx) < 25 && Math.abs(z - tz) < 20) continue;
      if (Math.abs(x - cx) < 13 && z > tz && z < cz + 26) continue;
      W.trees.push({ x, z, s: 0.9 + rnd() * 0.5 });
    }
    W.labels.push({ x: cx, z: cz + 18, t: '天心阁' });
  }
  let _hedgeM = null;
  function hedgeM() { if (!_hedgeM) _hedgeM = CS.mat(0x2f7a4a, { roughness: 0.95, flatShading: true }); return _hedgeM; }

  // ============================================================ 长沙火车站（火炬 + 钟楼）
  function buildStation(scene, W) {
    const g = new THREE.Group(); scene.add(g);
    const cx = 319, cz = -20;
    const wall = CS.mat(0xd8ccb6, { roughness: 0.8 });
    CS.box(g, 14, 18, 56, cx, 0.16, cz, wall);
    CS.box(g, 0.5, 12, 50, cx - 7.1, 2.4, cz, CS.mat(0x27435e, { roughness: 0.2, metalness: 0.75 }), 0, true);
    for (let i = 0; i < 6; i++) CS.cyl(g, 0.55, 0.6, 14, cx - 7.6, 0.16, cz - 23 + i * 9.2, CS.mat(0xe6e0d2, { roughness: 0.7 }), 10);
    CS.box(g, 9, 14, 9, cx, 18.16, cz, wall);
    CS.solid(W, cx, cz, 14.4, 56, 18.4); CS.solid(W, cx, cz, 9, 9, 32.2);
    // 钟面
    const ck = new THREE.Mesh(new THREE.CircleGeometry(2.3, 28), new THREE.MeshBasicMaterial({ map: CS.clockTex(), toneMapped: false }));
    ck.position.set(cx - 4.56, 26.2, cz); ck.rotation.y = -PI / 2; g.add(ck);
    // 火炬
    CS.box(g, 4.8, 1.6, 4.8, cx, 32.16, cz, CS.mat(0xb03a2a, { roughness: 0.7 }));
    CS.cyl(g, 0.85, 1.1, 3.6, cx, 33.76, cz, CS.mat(0xd9c8a8, { roughness: 0.6 }), 10);
    const f1 = new THREE.MeshStandardMaterial({ color: 0xff5a22, emissive: 0xff3a00, emissiveIntensity: 0.95, roughness: 0.5 });
    const f2 = new THREE.MeshStandardMaterial({ color: 0xff8a2a, emissive: 0xff6a10, emissiveIntensity: 0.9, roughness: 0.5 });
    const fc = new THREE.Mesh(new THREE.ConeGeometry(1.55, 8.8, 10), f1); fc.position.set(cx, 37.36 + 4.4, cz); fc.castShadow = true; g.add(fc);
    for (const s of [-1, 1]) {
      const fs = new THREE.Mesh(new THREE.ConeGeometry(1.0, 6.6, 8), f2);
      fs.position.set(cx + s * 1.25, 37.2 + 3.3, cz); fs.rotation.z = -s * 0.36; g.add(fs);
    }
    const pl = new THREE.PointLight(0xff7a30, 2.6, 80, 2); pl.position.set(cx, 44, cz); scene.add(pl);
    CS.sign(g, '长沙火车站', 22, 3.0, cx - 7.25, 14.8, cz, -PI / 2, { bg: '#2a1410', fg: '#ffd24a', glow: '#ff8a2a', font: 0.64 });
    CS.sign(g, '长沙站', 5.4, 1.5, cx - 7.25, 20.6, cz, -PI / 2, { bg: '#1a1410', fg: '#ffe9c0', glow: '#ffb040', font: 0.62 });
    // 站前广场出租车
    for (const p of [[302, -44], [302, -37], [306, -44], [306, -37], [302, 1], [306, 1]]) W.parked.push({ x: p[0], z: p[1], angle: PI / 2, type: 'taxi', color: 0xf7c531 });
    W.labels.push({ x: 302, z: -38, t: '火车站' });
  }

  // ============================================================ 普通公园街区
  function buildPark(scene, W, b) {
    const cx = b.cx, cz = b.cz;
    const px = cx + (rnd() - 0.5) * 6, pz = cz + (rnd() - 0.5) * 6;
    const rim = new THREE.Mesh(new THREE.CircleGeometry(9.5, 28), CS.mat(0x8a8378, { roughness: 0.9 }));
    rim.rotation.x = -PI / 2; rim.position.set(px, 0.175, pz); rim.receiveShadow = true; scene.add(rim);
    const pond = new THREE.Mesh(new THREE.CircleGeometry(8.2, 28), new THREE.MeshStandardMaterial({ color: 0x2b84b0, roughness: 0.12, metalness: 0.55 }));
    pond.rotation.x = -PI / 2; pond.position.set(px, 0.19, pz); scene.add(pond);
    for (let i = 0; i < 14; i++) {
      const a = rnd() * PI * 2, r = 12 + rnd() * 9;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r * 1.2;
      if (Math.hypot(x - px, z - pz) < 11 || Math.abs(x - cx) > b.hx - 2 || Math.abs(z - cz) > b.hz - 2) continue;
      W.trees.push({ x, z, s: 0.85 + rnd() * 0.45, palm: rnd() < 0.35 });
    }
  }

  // ============================================================ 调度
  CS.build = function (type, scene, W, b) {
    switch (type) {
      case 'ifs': return buildIFS(scene, W, b);
      case 'broadcast': return buildBroadcast(scene, W, b);
      case 'ferris': return buildFerris(scene, W, b);
      case 'stadium': return buildStadium(scene, W, b);
      case 'southstation': return buildSouthStation(scene, W, b);
      case 'binjiang': return buildBinjiang(scene, W, b);
      case 'meixihu': return buildMeixihu(scene, W, b);
      case 'hnu': return buildHNU(scene, W, b);
      case 'academy': return buildAcademy(scene, W, b);
      case 'yuelu': return buildYuelu(scene, W, b);
      case 'huogong': return buildHuogong(scene, W, b);
      case 'mall': return buildMall(scene, W, b);
      case 'plaza': return buildWuyi(scene, W, b);
      case 'tianxin': return buildTianxin(scene, W, b);
      case 'park': return buildPark(scene, W, b);
    }
  };
  CS.buildStation = buildStation;

  // ============================================================ 橘子洲头 · 青年毛泽东艺术雕塑
  CS.buildMaoStatue = function (scene, W) {
    const g = new THREE.Group(); scene.add(g);
    const z = 240;
    const stone = CS.mat(0x9c8078, { roughness: 0.85 });
    const face = CS.mat(0xb59086, { roughness: 0.8 });
    const hair = CS.mat(0x8a6e66, { roughness: 0.88 });
    const dark = CS.mat(0x4a3a36, { roughness: 0.9 });
    // 基座（层叠退台 + 题字）
    CS.box(g, 19, 1.5, 25, 0, 0.03, z, stone);
    CS.box(g, 17, 1.3, 22.5, 0, 1.53, z, stone);
    CS.box(g, 15.5, 1.1, 20.5, 0, 2.83, z, face);
    CS.sign(g, '橘子洲头', 13, 1.2, 9.56, 0.3, z, PI / 2, { lit: true, bg: '#7d6a62', fg: '#ffd84a', font: 0.74 });
    CS.sign(g, '橘子洲头', 12, 1.2, 0, 0.3, z - 12.56, PI, { lit: true, bg: '#7d6a62', fg: '#ffd84a', font: 0.74 });
    CS.sign(g, '橘子洲头', 12, 1.2, 0, 0.3, z + 12.56, 0, { lit: true, bg: '#7d6a62', fg: '#ffd84a', font: 0.74 });
    // 肩颈
    CS.box(g, 12, 3.9, 17.5, 0, 3.93, z, face);
    CS.box(g, 15.5, 1.2, 20.5, 0, 3.93, z, face);
    // 颈部
    CS.cyl(g, 4.4, 5.4, 3.4, -0.4, 4.4, z, face, 16);
    // 头部（面向东 +x）
    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 16), face);
    head.scale.set(8.4, 8.8, 7.6); head.position.set(0.8, 15.6, z); head.castShadow = true; g.add(head);
    // 后脑与长发（向后上方飘起）
    const h1 = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), hair); h1.scale.set(8.2, 8.2, 8.0); h1.position.set(-1.6, 16.4, z); g.add(h1);
    const h2 = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), hair); h2.scale.set(7.8, 4.8, 7.6); h2.position.set(-3.0, 21.6, z); h2.rotation.z = 0.28; g.add(h2);
    const h3 = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), hair); h3.scale.set(4.8, 7.0, 7.9); h3.position.set(-7.6, 15.6, z); g.add(h3);
    // 额前发际（向后退，露出额头）
    const fr = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), hair); fr.scale.set(3.4, 2.3, 7.3); fr.position.set(1.2, 23.1, z); fr.rotation.z = -0.32; g.add(fr);
    // 五官（朝 +x）
    const lip = CS.mat(0x8a655c, { roughness: 0.8 });
    for (const s of [-1, 1]) {
      CS.box(g, 1.25, 0.72, 3.5, 8.35, 17.45, z + s * 2.75, dark, 0, true);   // 眉
      CS.box(g, 0.5, 0.72, 2.3, 8.62, 15.95, z + s * 2.6, dark, 0, true);     // 眼
    }
    CS.box(g, 1.3, 4.0, 1.7, 9.15, 14.5, z, face, 0, true);                   // 鼻梁
    CS.box(g, 1.5, 1.0, 3.0, 9.45, 13.7, z, face, 0, true);                   // 鼻翼
    CS.box(g, 0.7, 0.55, 3.7, 8.8, 11.5, z, lip, 0, true);                    // 唇
    CS.box(g, 0.9, 0.5, 3.4, 8.72, 10.6, z, face, 0, true);                   // 下唇
    CS.box(g, 1.4, 1.6, 4.0, 8.3, 8.9, z, face, 0, true);                     // 下巴
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), face); ear.scale.set(1.4, 2.5, 1.3); ear.position.set(-0.4, 15.4, z + s * 7.9); g.add(ear);
    }
    CS.solid(W, 0, z, 20, 26, 24);
    // 观景平台与栏杆
    const rail = CS.mat(0xd8d2c6, { roughness: 0.8 });
    for (const s of [-1, 1]) { CS.box(g, 22, 0.9, 0.4, 0, 0.03, z + s * 16.5, rail); CS.box(g, 0.4, 0.9, 30, s * 11, 0.03, z + 2, rail); }
    W.labels.push({ x: 0, z: z + 20, t: '' });
  };
})(window.NC);

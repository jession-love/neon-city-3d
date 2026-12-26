/* 星城长沙 3D — 真实坐标地标建模（按 OpenStreetMap 实测位置与尺度：国金中心、火车站、天心阁、杜甫江阁、
   贺龙体育场、摩天轮、橘子洲头雕塑、岳麓书院、爱晚亭、火宫殿、中山亭、开福寺、省博物馆、烈士塔、田汉大剧院…） */
(function (NC) {
  'use strict';
  const PI = Math.PI, CS = NC.CS;
  const C = window.NC_CITY;
  const rnd = NC.mulberry32(20261218);

  function grp(scene) { const g = new THREE.Group(); scene.add(g); return g; }
  function label(W, x, z, t) { if (W.addLabel) W.addLabel(x, z, t); else W.labels.push({ x: x, z: z, t: t }); }

  // ============================================================ 国金中心（452m 双塔 + 裙楼）
  function buildIFS(scene, W, o) {
    const x = o.x, z = o.z, g = grp(scene);
    // 裙楼商场（真实 OSM 范围约 x -460..-105, z -80..90）
    const px = -282.5, pz = 5, pw = 356, pd = 170, ph = 24;
    const podM = CS.mat(0xa8a39a, { roughness: 0.5, metalness: 0.25 });
    CS.box(g, pw, ph, pd, px, 0.03, pz, podM);
    CS.box(g, pw + 0.8, 8, pd + 0.8, px, 2.4, pz, CS.mat(0x203a54, { roughness: 0.2, metalness: 0.75 }), 0, true);
    CS.box(g, pw + 0.8, 6, pd + 0.8, px, 14.8, pz, CS.mat(0x27425c, { roughness: 0.2, metalness: 0.75 }), 0, true);
    CS.box(g, pw + 2, 1.2, pd + 2, px, ph + 0.03, pz, CS.mat(0x8a857c, { roughness: 0.8 }));
    // 裙楼幕墙竖向金属翼片（合并为单次绘制，打破大面积玻璃 flats）
    const finG = new THREE.BoxGeometry(0.32, 7.6, 0.42), finItems = [];
    for (let fx = px - pw / 2 + 6; fx <= px + pw / 2 - 6; fx += 6) {
      if (Math.abs(fx + 250) < 22) continue; // 避让正面 LED 大屏
      for (const sd of [-1, 1]) finItems.push({ g: finG, m: new THREE.Matrix4().makeTranslation(fx, 6.4, pz + sd * (pd / 2 + 0.45)) });
    }
    for (let fz = pz - pd / 2 + 6; fz <= pz + pd / 2 - 6; fz += 6) {
      if (Math.abs(fz + 15) < 18) continue; // 避让东侧招牌
      for (const sd of [-1, 1]) finItems.push({ g: finG, m: new THREE.Matrix4().makeRotationY(PI / 2).setPosition(px + sd * (pw / 2 + 0.45), 6.4, fz) });
    }
    const finMesh = new THREE.Mesh(CS.merge(finItems), CS.mat(0xb8b2a8, { roughness: 0.42, metalness: 0.55 }));
    finMesh.castShadow = true; g.add(finMesh);
    // 主入口雨棚与暖色灯槽
    CS.box(g, 24, 0.55, 6, -250, 2.4, pz + pd / 2 + 3.0, CS.mat(0x2a3442, { roughness: 0.35, metalness: 0.6 }));
    CS.box(g, 22.8, 0.12, 0.28, -250, 2.42, pz + pd / 2 + 5.85, CS.basic(0xffe0a8), 0, true);
    for (const sd of [-1, 1]) CS.box(g, 0.42, 2.4, 0.42, -250 + sd * 10.2, 0.03, pz + pd / 2 + 5.4, CS.mat(0x9aa4b0, { roughness: 0.3, metalness: 0.7 }));
    // 裙楼屋顶花园与雕塑
    for (let i = 0; i < 7; i++) CS.box(g, 14, 1.4, 9, -430 + i * 52, ph + 1.2, 74, CS.mat(0x2f7a4a, { roughness: 0.95, flatShading: true }));
    CS.artFigure(g, -300, ph + 1.2, 58, 0x8ea4ba, 2.6, 0.3);
    CS.artFigure(g, -262, ph + 1.2, 64, 0x4d525c, 2.6, -0.3);
    CS.solid(W, px, pz, pw, pd, ph + 0.4);
    // 主塔 T1（452m）
    CS.boxTower(g, W, x, z, 42, 40, 404, NC.tex.ifs[0], { rep: 16, repY: 26, rough: 0.3, metal: 0.36, y: 0.03, roof: 0x1a2a3c });
    const crownM = CS.mat(0x1c2c40, { roughness: 0.3, metalness: 0.6 });
    CS.box(g, 34, 28, 32, x, 404.03, z, crownM);
    CS.box(g, 24, 14, 22, x, 432.03, z, crownM);
    CS.cyl(g, 0.4, 1.2, 9, x, 446.03, z, CS.mat(0xcfd6e0, { metalness: 0.7, roughness: 0.3 }), 8);
    const tip1 = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), CS.basic(0xff3b5c)); tip1.position.set(x, 455.4, z); g.add(tip1);
    const stripC = CS.basic(0xbfeaff);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) CS.box(g, 0.42, 384, 0.42, x + sx * 20.9, 18, z + sz * 19.9, stripC, 0, true);
    // T1 设备层腰线（打断整块玻璃幕墙，强化竖向节奏）
    const bandM = CS.mat(0x1b2836, { roughness: 0.48, metalness: 0.55 });
    for (const by of [108, 226, 338]) {
      CS.box(g, 42.6, 1.5, 40.6, x, by, z, bandM, 0, true);
      CS.box(g, 42.9, 0.18, 40.9, x, by + 1.5, z, stripC, 0, true);
    }
    CS.sign(g, '国金中心', 16, 3.4, x - 21.25, 390, z, -PI / 2, { bg: '#0e1626', fg: '#ffe6a8', glow: '#ffb040', font: 0.66 });
    CS.sign(g, '国金中心', 16, 3.4, x, 390, z + 20.25, 0, { bg: '#0e1626', fg: '#ffe6a8', glow: '#ffb040', font: 0.66 });
    CS.sign(g, '长沙IFS', 15, 3.0, x + 21.25, 392, z, PI / 2, { bg: '#0e1626', fg: '#9fe8ff', glow: '#38b6ff', font: 0.66 });
    // 副塔 T2（315m）
    const x2 = -128, z2 = -12;
    CS.boxTower(g, W, x2, z2, 34, 34, 282, NC.tex.ifs[1], { rep: 16, repY: 26, rough: 0.3, metal: 0.36, y: 0.03, roof: 0x1a2a3c });
    CS.box(g, 27, 18, 27, x2, 282.03, z2, crownM);
    CS.box(g, 18, 9, 18, x2, 300.03, z2, crownM);
    CS.cyl(g, 0.35, 1.0, 7, x2, 309.03, z2, CS.mat(0xcfd6e0, { metalness: 0.7, roughness: 0.3 }), 8);
    const tip2 = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), CS.basic(0xffd27a)); tip2.position.set(x2, 316.6, z2); g.add(tip2);
    const stripW = CS.basic(0xffe6b0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) CS.box(g, 0.36, 266, 0.36, x2 + sx * 16.9, 18, z2 + sz * 16.9, stripW, 0, true);
    for (const by of [148, 238]) {
      CS.box(g, 34.6, 1.4, 34.6, x2, by, z2, bandM, 0, true);
      CS.box(g, 34.9, 0.18, 34.9, x2, by + 1.4, z2, stripW, 0, true);
    }
    CS.sign(g, '国金中心', 13, 2.8, x2 - 17.25, 268, z2, -PI / 2, { bg: '#0e1626', fg: '#ffe6a8', glow: '#ffb040', font: 0.66 });
    CS.sign(g, '长沙IFS', 13, 2.8, x2, 268, z2 + 17.25, 0, { bg: '#0e1626', fg: '#c9e6ff', glow: '#4fa8ff', font: 0.62 });
    // 裙楼 LED 大屏与招牌
    CS.sign(g, '长沙国金中心', 34, 4.6, -250, 16.2, pz + pd / 2 + 0.55, 0, { bg: '#0e1626', fg: '#ffe6a8', glow: '#ffb040', font: 0.62 });
    CS.sign(g, '国金中心', 26, 4.2, px + pw / 2 + 0.55, 16.2, pz - 20, PI / 2, { bg: '#0e1626', fg: '#9fe8ff', glow: '#38b6ff', font: 0.62 });
    CS.sign(g, '国金中心', 26, 4.2, px - pw / 2 - 0.55, 16.2, pz, -PI / 2, { bg: '#0e1626', fg: '#ffe6a8', glow: '#ffb040', font: 0.62 });
    label(W, -243, 71, '国金中心');
  }

  // ============================================================ 长沙火车站（火炬 + 钟楼）
  function buildStation(scene, W, o) {
    const x = o.x, z = o.z, g = grp(scene);
    const wall = CS.mat(0xd8ccb6, { roughness: 0.8 });
    const w = 52, d = 150, H = 24;
    CS.box(g, w, H, d, x, 0.03, z, wall);
    CS.box(g, 0.7, 16, d * 0.7, x - w / 2 - 0.2, 3.6, z, CS.mat(0x27435e, { roughness: 0.2, metalness: 0.75 }), 0, true);
    for (let i = 0; i < 8; i++) CS.cyl(g, 0.7, 0.82, 18, x - w / 2 - 1.8, 0.03, z - d / 2 + 10 + i * (d - 20) / 7, CS.mat(0xe6e0d2, { roughness: 0.7 }), 10);
    CS.box(g, w + 4, 2.4, d + 4, x, H + 0.03, z, CS.mat(0xbfb6a4, { roughness: 0.8 }));
    CS.solid(W, x, z, w + 0.5, d + 0.5, H + 2.5);
    // 钟楼
    const th = 31, top = H + 2.4;
    CS.box(g, 13, th, 13, x, top, z, wall);
    CS.box(g, 15.4, 1.8, 15.4, x, top + th, z, CS.mat(0xb03a2a, { roughness: 0.7 }));
    const ckTex = CS.clockTex();
    const clockM = new THREE.MeshBasicMaterial({ map: ckTex, toneMapped: false });
    const cy = top + th - 9.5;
    for (const cf of [[-6.62, 0, -PI / 2], [6.62, 0, PI / 2], [0, 6.62, 0], [0, -6.62, PI]]) {
      const ck = new THREE.Mesh(new THREE.CircleGeometry(3.3, 28), clockM);
      ck.position.set(x + cf[0], cy, z + cf[1]); ck.rotation.y = cf[2]; g.add(ck);
    }
    CS.solid(W, x, z, 13, 13, top + th + 2);
    // 火炬
    const ty = top + th + 1.8;
    CS.box(g, 7.2, 2.2, 7.2, x, ty, z, CS.mat(0xb03a2a, { roughness: 0.7 }));
    CS.cyl(g, 1.3, 2.1, 5, x, ty + 2.2, z, CS.mat(0xd9c8a8, { roughness: 0.6 }), 12);
    const f1 = new THREE.MeshStandardMaterial({ color: 0xff5a22, emissive: 0xff3a00, emissiveIntensity: 0.95, roughness: 0.5 });
    const f2 = new THREE.MeshStandardMaterial({ color: 0xff8a2a, emissive: 0xff6a10, emissiveIntensity: 0.9, roughness: 0.5 });
    const fc = new THREE.Mesh(new THREE.ConeGeometry(2.3, 13, 12), f1); fc.position.set(x, ty + 7.2 + 6.5, z); fc.castShadow = true; g.add(fc);
    for (const s of [-1, 1]) { const fs = new THREE.Mesh(new THREE.ConeGeometry(1.5, 9.5, 8), f2); fs.position.set(x + s * 1.8, ty + 7.2 + 4.75, z); fs.rotation.z = -s * 0.36; g.add(fs); }
    const pl = new THREE.PointLight(0xff7a30, 2.4, 140, 2); pl.position.set(x, ty + 18, z); scene.add(pl);
    // 招牌
    CS.sign(g, '长沙火车站', 34, 4.4, x - w / 2 - 0.75, 17.5, z, -PI / 2, { bg: '#2a1410', fg: '#ffd24a', glow: '#ff8a2a', font: 0.64 });
    CS.sign(g, '长沙火车站', 34, 4.4, x + w / 2 + 0.75, 17.5, z, PI / 2, { bg: '#2a1410', fg: '#ffd24a', glow: '#ff8a2a', font: 0.64 });
    CS.sign(g, '长沙站', 8.4, 2.2, x - 6.8, top + th - 17.5, z, -PI / 2, { bg: '#1a1410', fg: '#ffe9c0', glow: '#ffb040', font: 0.62 });
    CS.sign(g, '长沙站', 8.4, 2.2, x + 6.8, top + th - 17.5, z, PI / 2, { bg: '#1a1410', fg: '#ffe9c0', glow: '#ffb040', font: 0.62 });
    // 站前广场
    CS.box(g, 86, 0.1, 196, x - 72, 0.03, z, CS.mat(0xb5ac9c, { roughness: 0.92 }), 0, true);
    for (let i = 0; i < 6; i++) { W.trees.push({ x: x - 40 - (i % 2) * 26, z: z - 80 + i * 32, s: 0.95 + (i % 3) * 0.1, y: 0.05 }); W.lamps.push({ x: x - 36, z: z - 66 + i * 26, y: 0.05 }); }
    for (const s of [-1, 1]) { W.trees.push({ x: x - 96, z: z + s * 72, s: 1.1, palm: true, y: 0.05 }, { x: x - 56, z: z + s * 88, s: 1.05, palm: true, y: 0.05 }); }
  }

  // ============================================================ 天心阁（古城墙上的三层重檐阁楼）
  function buildTianxin(scene, W, o) {
    const cx = o.x, cz = o.z, g = grp(scene);
    const brickM = CS.mat(0x8a8478, { roughness: 0.92 });
    const brickD = CS.mat(0x736d61, { roughness: 0.92 });
    const red = CS.mat(0x8a2c24, { roughness: 0.7 });
    const pillarM = CS.mat(0x6a1f18, { roughness: 0.7 });
    const roofM = CS.mat(0x36424c, { roughness: 0.6, metalness: 0.15 });
    const gold = CS.mat(0xd8b25a, { roughness: 0.35, metalness: 0.6 });
    const railM = CS.mat(0xe6dcc8, { roughness: 0.8 });
    const top = 6.16, tz = cz - 8, tw = 44, td = 34;
    CS.box(g, tw, 6, td, cx, 0.03, tz, brickM);
    CS.box(g, tw + 1.2, 0.7, td + 1.2, cx, 5.7, tz, brickD);
    for (let i = 0; i < 16; i++) CS.box(g, 1.8, 1.0, 0.8, cx - tw / 2 + 1.6 + i * 2.72, 6.16, tz + td / 2 - 0.4, brickD);
    for (const sx of [-1, 1]) for (let i = 0; i < 12; i++) CS.box(g, 0.8, 1.0, 1.8, cx + sx * (tw / 2 - 0.4), 6.16, tz - td / 2 + 1.6 + i * 2.72, brickD);
    for (let i = 0; i < 6; i++) CS.box(g, 8.4, 5.0 - i * 0.9, 0.95, cx, 0.03, tz + td / 2 + 0.48 + i * 0.9, brickD);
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
    CS.box(g, 7, 0.07, 17, cx, 0.04, cz + 17.2, CS.mat(0xbfb6a6, { roughness: 0.9 }), 0, true);
    const hedge = CS.mat(0x2f7a4a, { roughness: 0.95, flatShading: true });
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) {
      CS.box(g, 3.2, 0.55, 2.2, cx + sx * 6.4, 0.04, cz + 12.5 + i * 3.8, hedge);
      W.trees.push({ x: cx + sx * 10.5, z: cz + 13 + i * 4.2, s: 0.85 + (i % 2) * 0.15 });
    }
    for (let i = 0; i < 14; i++) {
      const x = cx - 24 + rnd() * 48, z = cz - 28 + rnd() * 56;
      if (Math.abs(x - cx) < 25 && Math.abs(z - tz) < 20) continue;
      if (Math.abs(x - cx) < 13 && z > tz && z < cz + 26) continue;
      W.trees.push({ x: x, z: z, s: 0.9 + rnd() * 0.5 });
    }
    label(W, cx, cz + 20, '天心阁');
  }

  // ============================================================ 杜甫江阁（湘江边四层重檐）
  function buildDufu(scene, W, o) {
    const x = o.x, z = o.z, g = grp(scene);
    const stone = CS.mat(0xb0a99c, { roughness: 0.88 });
    const red = CS.mat(0x8a2c24, { roughness: 0.72 });
    const roofM = CS.mat(0x2e5a52, { roughness: 0.55, metalness: 0.15 });
    const gold = CS.mat(0xd8b25a, { roughness: 0.35, metalness: 0.6 });
    CS.box(g, 13, 1.8, 13, x, 0.03, z, stone);
    const tiers = [[11, 5.2, 14.6, 2.4], [8.8, 3.8, 12, 2.2], [6.6, 3.4, 9.4, 2.0], [4.4, 3.0, 7.2, 2.7]];
    let y = 1.84;
    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i];
      CS.box(g, t[0], t[1], t[0], x, y, z, red);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) CS.cyl(g, 0.32, 0.32, t[1], x + sx * (t[0] / 2 - 0.3), y, z + sz * (t[0] / 2 - 0.3), CS.mat(0x6a1f18, { roughness: 0.7 }), 8);
      y += t[1];
      CS.box(g, t[0] + 0.5, 0.45, t[0] + 0.5, x, y, z, CS.mat(0xe6dcc8, { roughness: 0.8 }));
      y += 0.45;
      CS.hipRoof(g, t[2], t[2], t[3], i === 3 ? 0.6 : 3.4, x, y, z, roofM, 0, gold);
      y += t[3] * 0.78;
    }
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), gold); fin.position.set(x, y + 1.6, z); g.add(fin);
    CS.cyl(g, 0.1, 0.18, 2.0, x, y + 1.8, z, gold, 8);
    CS.sign(g, '杜甫江阁', 7.4, 1.7, x - 5.75, 7.0, z, -PI / 2, { bg: '#1a0c08', fg: '#ffd24a', glow: '#ff9a1f', font: 0.66 });
    CS.sign(g, '杜甫江阁', 7.4, 1.7, x, 7.0, z - 5.75, PI, { bg: '#1a0c08', fg: '#ffd24a', glow: '#ff9a1f', font: 0.66 });
    const pl = new THREE.PointLight(0xffb060, 1.9, 80, 2); pl.position.set(x, 13, z); scene.add(pl);
    CS.solid(W, x, z, 13, 13, 27);
    const lanM = new THREE.MeshStandardMaterial({ color: 0xe23a2a, emissive: 0xff3a1a, emissiveIntensity: 0.85, roughness: 0.6 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), lanM); lan.scale.set(1, 1.25, 1);
      lan.position.set(x + sx * 6.6, 7.4, z + sz * 6.6); g.add(lan);
    }
    W.trees.push({ x: x - 8, z: z - 7, s: 1.05, palm: true }, { x: x + 8, z: z + 6, s: 1.1, palm: true }, { x: x - 7, z: z + 9, s: 0.95 });
    // 沿江步道
    CS.box(g, 5, 0.1, 46, x + 9, 0.04, z, CS.mat(0x8f8a80, { roughness: 0.92 }), 0, true);
  }

  // ============================================================ 贺龙体育场 + 世纪之光火炬
  function buildHelong(scene, W, o) {
    const x = o.x, z = o.z, g = grp(scene);
    const rx = 94, rz = 80, wallH = 22;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.03, 1.08, 2.4, 64, 1, true), CS.mat(0xb8bcc4, { roughness: 0.7, side: THREE.DoubleSide }));
    base.scale.set(rx, 1, rz); base.position.set(x, 1.25, z); g.add(base);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.03, wallH, 64, 1, true), CS.mat(0xe2e6ec, { roughness: 0.45, metalness: 0.25, side: THREE.DoubleSide }));
    wall.scale.set(rx, 1, rz); wall.position.set(x, 2.45 + wallH / 2, z); wall.castShadow = true; g.add(wall);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.006, 1.02, 5.0, 64, 1, true), CS.mat(0xd63b3f, { roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide }));
    band.scale.set(rx, 1, rz); band.position.set(x, 16.5, z); g.add(band);
    // 红色挑篷（外环）+ 白色内环
    const canM = new THREE.MeshStandardMaterial({ color: 0xd63b3f, roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide, emissive: 0x3a0808, emissiveIntensity: 0.5 });
    const can = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.02, 72), canM); can.rotation.x = -PI / 2; can.scale.set(rx + 13, rz + 13, 1); can.position.set(x, 26.8, z); can.castShadow = true; g.add(can);
    const can2 = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.7, 72), CS.mat(0xe6e9ee, { roughness: 0.5, side: THREE.DoubleSide })); can2.rotation.x = -PI / 2; can2.scale.set(rx + 13, rz + 13, 1); can2.position.set(x, 25.9, z); g.add(can2);
    // 看台 / 草坪 / 跑道
    const stand = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.86, 64), CS.mat(0x9aa0aa, { roughness: 0.8 })); stand.rotation.x = -PI / 2; stand.scale.set(rx, rz, 1); stand.position.set(x, 2.4, z); g.add(stand);
    const track = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.67, 64), CS.mat(0xb84a3c, { roughness: 0.9 })); track.rotation.x = -PI / 2; track.scale.set(rx, rz, 1); track.position.set(x, 1.3, z); g.add(track);
    const pitch = new THREE.Mesh(new THREE.CircleGeometry(1, 48), CS.mat(0x2f8a4a, { roughness: 0.95 })); pitch.rotation.x = -PI / 2; pitch.scale.set(rx * 0.55, rz * 0.53, 1); pitch.position.set(x, 1.0, z); g.add(pitch);
    CS.box(g, 64, 0.06, 0.4, x, 1.05, z, CS.basic(0xe8f0e8), 0, true);
    const ring = new THREE.Mesh(new THREE.RingGeometry(8.5, 9.1, 32), CS.basic(0xe8f0e8)); ring.rotation.x = -PI / 2; ring.position.set(x, 1.08, z); g.add(ring);
    // 灯塔
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const lx = x + sx * rx * 0.8, lz = z + sz * rz * 0.8;
      CS.cyl(g, 0.35, 0.55, 34, lx, 0.03, lz, CS.mat(0x9aa2ad, { metalness: 0.5, roughness: 0.4 }), 8);
      CS.box(g, 6.5, 2.4, 0.5, lx, 34.03, lz, CS.basic(0xfff4d0), 0, true);
    }
    CS.solid(W, x, z, rx * 2 + 2, rz * 2 + 2, 27);
    CS.sign(g, '贺龙体育场', 24, 4.2, x - rx - 2.4, 11, z, -PI / 2, { bg: '#2a0a0a', fg: '#ffd8c8', glow: '#ff4a3a', font: 0.62 });
    CS.sign(g, '贺龙体育场', 24, 4.2, x + rx + 2.4, 11, z, PI / 2, { bg: '#2a0a0a', fg: '#ffd8c8', glow: '#ff4a3a', font: 0.62 });
    // 世纪之光火炬塔（体育场东侧）
    const tx = x + 122, tz = z - 62;
    CS.box(g, 5.4, 3.0, 5.4, tx, 0.03, tz, CS.mat(0x8f8a82, { roughness: 0.8 }));
    CS.cyl(g, 0.9, 1.5, 42, tx, 3.03, tz, CS.mat(0xd9d4cc, { roughness: 0.5, metalness: 0.3 }), 12);
    CS.cyl(g, 2.6, 1.9, 2.0, tx, 45.0, tz, CS.mat(0xc9a24a, { roughness: 0.4, metalness: 0.6 }), 14);
    const flameM = new THREE.MeshStandardMaterial({ color: 0xff5a22, emissive: 0xff3a00, emissiveIntensity: 0.9, roughness: 0.5 });
    const flameM2 = new THREE.MeshStandardMaterial({ color: 0xff9a30, emissive: 0xff7a10, emissiveIntensity: 0.85, roughness: 0.5 });
    const fc = new THREE.Mesh(new THREE.ConeGeometry(2.2, 12, 12), flameM); fc.position.set(tx, 47.0 + 6, tz); g.add(fc);
    for (const s of [-1, 1]) { const fs = new THREE.Mesh(new THREE.ConeGeometry(1.4, 8.6, 8), flameM2); fs.position.set(tx + s * 1.7, 47.0 + 4.3, tz); fs.rotation.z = -s * 0.34; g.add(fs); }
    const pl = new THREE.PointLight(0xff7a30, 2.2, 120, 2); pl.position.set(tx, 54, tz); scene.add(pl);
    CS.solid(W, tx, tz, 5.6, 5.6, 50);
    for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; W.trees.push({ x: x + Math.cos(a) * (rx + 18), z: z + Math.sin(a) * (rz + 18), s: 1.0, palm: i % 2 === 0 }); }
    label(W, x, z + rz + 14, '贺龙体育场');
  }

  // ============================================================ 长沙摩天轮
  function buildFerris(scene, W, o) {
    const cx = o.x, cz = o.z, g = grp(scene);
    const hubY = 36, R = 27;
    CS.box(g, 22, 1.0, 26, cx, 0.03, cz, CS.mat(0x3a3f4a, { roughness: 0.8 }));
    CS.solid(W, cx, cz, 20, 24, 4);
    const legM = CS.mat(0xd8dde4, { roughness: 0.4, metalness: 0.5 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) CS.strut(g, cx + sx * 4.5, 1.0, cz + sz * 11, cx, hubY, cz, 0.55, legM);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 4.4, 16), legM); hub.rotation.x = PI / 2; hub.position.set(cx, hubY, cz); g.add(hub);
    const wheel = new THREE.Group(); wheel.position.set(cx, hubY, cz); g.add(wheel);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.55, 8, 56), CS.basic(0xff5a9a)); wheel.add(rim);
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(R - 3.4, 0.26, 6, 48), CS.basic(0x66e6ff)); wheel.add(rim2);
    const spokeM = CS.mat(0xd0d6de, { roughness: 0.4, metalness: 0.5 });
    const gcols = [0xffd84a, 0xff5a8a, 0x4fe8ff, 0x8be36b, 0xff8a4c, 0xb48cff];
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * PI * 2, sx = Math.cos(a) * R, sy = Math.sin(a) * R;
      CS.strut(wheel, 0, 0, 0, sx, sy, 0, 0.14, spokeM);
      const gm = CS.mat(gcols[i % gcols.length], { roughness: 0.4, emissive: gcols[i % gcols.length], emissiveIntensity: 0.35 });
      const gond = new THREE.Mesh(new THREE.SphereGeometry(1.7, 10, 8), gm);
      gond.scale.set(1, 1.15, 1); gond.position.set(sx * 0.965, sy * 0.965, 0); wheel.add(gond);
    }
    W.spinners.push({ obj: wheel, axis: 'z', speed: 0.14 });
    CS.sign(g, '长沙摩天轮', 16, 3.4, cx, 6.0, cz - 13.2, PI, { bg: '#180c24', fg: '#ff9ad0', glow: '#ff4fa3', font: 0.62 });
    CS.sign(g, '长沙摩天轮', 16, 3.4, cx, 6.0, cz + 13.2, 0, { bg: '#180c24', fg: '#ff9ad0', glow: '#ff4fa3', font: 0.62 });
    for (const s of [-1, 1]) { W.trees.push({ x: cx + s * 15, z: cz - 15, s: 1.05, palm: true }, { x: cx + s * 15, z: cz + 15, s: 1.0, palm: true }); }
  }

  // ============================================================ 橘子洲头 · 青年毛泽东艺术雕塑
  function buildMao(scene, W, o) {
    const cx = o.x, cz = o.z, s = 1.45, g = grp(scene);
    const stone = CS.mat(0x9c8078, { roughness: 0.85 }), face = CS.mat(0xb59086, { roughness: 0.8 }), hair = CS.mat(0x8a6e66, { roughness: 0.88 });
    const dark = CS.mat(0x4a3a36, { roughness: 0.9 }), lip = CS.mat(0x8a655c, { roughness: 0.8 });
    const y0 = 0.04;
    function B(w, h, d, lx, ly, lz, m, ry, ns) { return CS.box(g, w * s, h * s, d * s, cx + lx * s, y0 + ly * s, cz + lz * s, m, ry, ns); }
    function E(rx, ry, rz, lx, ly, lz, m, s1, s2) {
      const me = new THREE.Mesh(new THREE.SphereGeometry(1, s1 || 20, s2 || 14), m);
      me.scale.set(rx * s, ry * s, rz * s); me.position.set(cx + lx * s, y0 + ly * s, cz + lz * s); me.castShadow = true; g.add(me); return me;
    }
    // 基座（层叠退台）
    B(19, 1.5, 25, 0, 0, 0, stone); B(17, 1.3, 22.5, 0, 1.5, 0, stone); B(15.5, 1.1, 20.5, 0, 2.8, 0, face);
    CS.sign(g, '橘子洲头', 13 * s, 1.2 * s, cx + 9.6 * s, y0 + 0.35 * s, cz, PI / 2, { lit: true, bg: '#7d6a62', fg: '#ffd84a', font: 0.74 });
    CS.sign(g, '橘子洲头', 12 * s, 1.2 * s, cx, y0 + 0.35 * s, cz - 12.6 * s, PI, { lit: true, bg: '#7d6a62', fg: '#ffd84a', font: 0.74 });
    CS.sign(g, '橘子洲头', 12 * s, 1.2 * s, cx, y0 + 0.35 * s, cz + 12.6 * s, 0, { lit: true, bg: '#7d6a62', fg: '#ffd84a', font: 0.74 });
    // 肩颈（宽平肩线 + 收胸，取代硬边方盒）
    E(6.0, 1.7, 11.2, -0.6, 5.0, 0, face, 24, 16);
    E(4.6, 2.6, 8.2, 0.2, 6.2, 0, face, 22, 16);
    for (const sd of [-1, 1]) { const fold = E(4.0, 1.9, 1.4, -1.8, 4.8, sd * 8.6, stone, 14, 10); fold.rotation.x = sd * 0.16; }
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(4.4 * s, 5.4 * s, 3.4 * s, 18), face); neck.position.set(cx - 0.4 * s, y0 + 6.1 * s, cz); neck.castShadow = true; g.add(neck);
    // 头部（面向东 +x）
    E(8.4, 8.8, 7.6, 0.8, 15.6, 0, face, 24, 18);
    E(8.2, 8.2, 8.0, -1.6, 16.4, 0, hair, 20, 14);
    const h2 = E(7.8, 4.8, 7.6, -3.0, 21.6, 0, hair, 18, 12); h2.rotation.z = 0.28;
    E(4.8, 7.0, 7.9, -7.6, 15.6, 0, hair, 16, 12);
    const fr = E(3.4, 2.3, 7.3, 1.2, 23.1, 0, hair, 16, 12); fr.rotation.z = -0.32;
    // 迎风飘扬的发束（细长椭球分层，勾勒侧影）
    for (let k = 0; k < 3; k++) {
      const lock = E(5.4 + k * 0.8, 0.85 + k * 0.15, 1.4, -9.2 - k * 1.4, 19.0 - k * 2.8, (k - 1) * 2.4, hair, 14, 10);
      lock.rotation.z = -0.12 + k * 0.10;
    }
    // 五官
    for (const sd of [-1, 1]) { B(1.25, 0.72, 3.5, 8.35, 17.45, sd * 2.75, dark, 0, true); B(0.5, 0.72, 2.3, 8.62, 15.95, sd * 2.6, dark, 0, true); }
    B(1.3, 4.0, 1.7, 9.15, 14.5, 0, face, 0, true); B(1.5, 1.0, 3.0, 9.45, 13.7, 0, face, 0, true);
    B(0.7, 0.55, 3.7, 8.8, 11.5, 0, lip, 0, true); B(0.9, 0.5, 3.4, 8.72, 10.6, 0, face, 0, true); B(1.4, 1.6, 4.0, 8.3, 8.9, 0, face, 0, true);
    for (const sd of [-1, 1]) E(1.4, 2.5, 1.3, -0.4, 15.4, sd * 7.9, face, 10, 8);
    CS.solid(W, cx, cz, 20 * s, 26 * s, 24 * s);
    // 观景平台与栏杆
    const rail = CS.mat(0xd8d2c6, { roughness: 0.8 });
    CS.box(g, 46, 0.16, 54, cx, 0.03, cz, CS.mat(0xbfb6a6, { roughness: 0.92 }), 0, true);
    for (const sd of [-1, 1]) { CS.box(g, 46, 0.9, 0.4, cx, y0 + 0.16, cz + sd * 27, rail); CS.box(g, 0.4, 0.9, 54, cx + sd * 23, y0 + 0.16, cz, rail); }
    // 等距栏柱与基座四角夜间洗墙地灯
    const postG = new THREE.BoxGeometry(0.3, 1.0, 0.3), postItems = [];
    for (let px = cx - 21; px <= cx + 21; px += 3.5) for (const sd of [-1, 1]) postItems.push({ g: postG, m: new THREE.Matrix4().makeTranslation(px, y0 + 0.6, cz + sd * 27) });
    for (let pz = cz - 24; pz <= cz + 24; pz += 3.5) for (const sd of [-1, 1]) postItems.push({ g: postG, m: new THREE.Matrix4().makeTranslation(cx + sd * 23, y0 + 0.6, pz) });
    const posts = new THREE.Mesh(CS.merge(postItems), rail); posts.castShadow = true; g.add(posts);
    const washM = CS.mat(0x3a3630, { roughness: 0.6, emissive: 0xffc878, emissiveIntensity: 0.1 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) CS.box(g, 1.2, 0.14, 1.2, cx + sx * 12.5 * s, y0 + 0.02, cz + sz * 16.5 * s, washM, 0, true);
    if (NC.Env && NC.Env.reg) NC.Env.reg(washM, 0.05, 1.15);
    // 广场树与灯
    for (let i = 0; i < 8; i++) { const sx = i % 2 === 0 ? -1 : 1, sz = i < 4 ? -1 : 1; W.trees.push({ x: cx + sx * 20, z: cz + sz * (8 + (i % 4) * 5), s: 0.9, palm: true, y: 0.04 }); }
    for (let i = 0; i < 6; i++) W.lamps.push({ x: cx + (i % 2 === 0 ? -1 : 1) * 21, z: cz - 22 + i * 9, y: 0.05 });
    label(W, cx, cz + 34, '橘子洲头');
  }

  // ============================================================ 岳麓书院
  function buildAcademy(scene, W, o) {
    const cx = o.x, cz = o.z, g = grp(scene);
    const white = CS.mat(0xe9e3d6, { roughness: 0.85 }), roof = CS.mat(0x343a42, { roughness: 0.75 });
    const gold = CS.mat(0xc9a24a, { roughness: 0.4, metalness: 0.5 }), red = CS.mat(0x8a2c24, { roughness: 0.7 });
    const stone = CS.mat(0xbdb5a6, { roughness: 0.92 });
    CS.box(g, 66, 0.12, 86, cx, 0.03, cz, stone, 0, true);
    // 大门（东侧，朝 +x）
    CS.box(g, 8, 6.6, 24, cx + 28, 0.04, cz, white);
    CS.box(g, 3.2, 5.2, 3.4, cx + 32.1, 0.04, cz, CS.mat(0x3a2018, { roughness: 0.6 }));
    CS.hipRoof(g, 11, 28, 2.6, 18, cx + 28, 6.64, cz, roof, 0, gold);
    CS.sign(g, '岳麓书院', 8.4, 1.7, cx + 32.75, 4.9, cz, PI / 2, { lit: true, bg: '#c9a24a', fg: '#1a1208', font: 0.64 });
    CS.solid(W, cx + 28, cz, 8, 24, 9);
    // 讲堂
    CS.box(g, 20, 8.2, 34, cx + 2, 0.04, cz, white);
    for (let i = 0; i < 7; i++) CS.cyl(g, 0.3, 0.3, 8.2, cx + 12.3, 0.04, cz - 15 + i * 5, red, 8);
    CS.hipRoof(g, 25, 40, 4.0, 26, cx + 2, 8.24, cz, roof, 0, gold);
    CS.sign(g, '讲堂', 4.6, 1.3, cx + 12.9, 5.6, cz, PI / 2, { lit: true, bg: '#1c2228', fg: '#ffe2a8', font: 0.66 });
    CS.solid(W, cx + 2, cz, 20, 34, 12);
    // 后殿
    CS.box(g, 16, 9.2, 34, cx - 25, 0.04, cz, white);
    CS.hipRoof(g, 21, 40, 3.6, 24, cx - 25, 9.24, cz, roof, 0, gold);
    CS.solid(W, cx - 25, cz, 16, 34, 13);
    // 两侧廊庑
    for (const s of [-1, 1]) {
      CS.box(g, 44, 4.6, 4, cx - 2, 0.04, cz + s * 38, white);
      CS.hipRoof(g, 48, 6.6, 1.8, 40, cx - 2, 4.64, cz + s * 38, roof, 0, gold);
      CS.solid(W, cx - 2, cz + s * 38, 44, 4, 6.5);
    }
    for (const s of [-1, 1]) { W.trees.push({ x: cx + 15, z: cz + s * 13, s: 0.95 }, { x: cx - 8, z: cz + s * 24, s: 1.0 }, { x: cx + 38, z: cz + s * 20, s: 1.15 }); }
    W.lamps.push({ x: cx + 34, z: cz - 9, y: 0.05 }, { x: cx + 34, z: cz + 9, y: 0.05 });
    label(W, cx, cz + 46, '岳麓书院');
  }

  // ============================================================ 爱晚亭
  function buildAiwan(scene, W, o) {
    const cx = o.x, cz = o.z, g = grp(scene);
    const stone = CS.mat(0xa8a297, { roughness: 0.85 }), red = CS.mat(0x9a2c24, { roughness: 0.7 });
    const roofM = CS.mat(0x2f7a52, { roughness: 0.55, metalness: 0.15 }), gold = CS.mat(0xd8b25a, { roughness: 0.35, metalness: 0.6 });
    CS.box(g, 12, 0.8, 12, cx, 0.04, cz, stone);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) CS.cyl(g, 0.34, 0.4, 4.6, cx + sx * 3.4, 0.84, cz + sz * 3.4, red, 10);
    for (const s of [-1, 1]) { CS.box(g, 8, 0.5, 0.42, cx, 5.44, cz + s * 3.4, red); CS.box(g, 0.42, 0.5, 8, cx + s * 3.4, 5.44, cz, red); }
    CS.hipRoof(g, 12.5, 12.5, 2.4, 3.6, cx, 5.94, cz, roofM, 0, gold);
    CS.box(g, 4.6, 1.7, 4.6, cx, 8.2, cz, red);
    CS.hipRoof(g, 8, 8, 2.2, 2.0, cx, 9.9, cz, roofM, 0, gold);
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), gold); fin.position.set(cx, 12.5, cz); g.add(fin);
    CS.cyl(g, 0.1, 0.18, 1.2, cx, 12.8, cz, gold, 8);
    CS.sign(g, '爱晚亭', 4.4, 1.2, cx + 6.1, 5.2, cz, PI / 2, { lit: true, bg: '#7a1f18', fg: '#ffe2a8', font: 0.66 });
    CS.solid(W, cx, cz, 11, 11, 11);
    // 石板路 + 山石题字
    CS.box(g, 30, 0.08, 3.4, cx + 17, 0.05, cz - 12, CS.mat(0xb8b0a2, { roughness: 0.95 }), 0, true);
    CS.box(g, 3.4, 2.8, 1.4, cx + 10, 0.04, cz + 9, CS.mat(0x8f8a80, { roughness: 0.9 }));
    CS.sign(g, '岳麓山', 2.8, 1.1, cx + 11.72, 1.6, cz + 9, PI / 2, { lit: true, bg: '#8f8a80', fg: '#c92a1a', font: 0.68 });
    for (let i = 0; i < 22; i++) {
      const a = rnd() * PI * 2, r = 9 + rnd() * 26;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r * 0.9;
      if (Math.hypot(x - cx, z - cz) < 9 || Math.abs(z - (cz - 12)) < 3) continue;
      W.trees.push({ x: x, z: z, s: 0.9 + rnd() * 0.7 });
    }
    for (const s of [-1, 1]) W.trees.push({ x: cx - 7, z: cz + s * 6, s: 1.3 });
    label(W, cx, cz + 12, '爱晚亭');
  }

  // ============================================================ 火宫殿 / 坡子街
  function buildHuogong(scene, W, o) {
    const cx = o.x, cz = o.z, g = grp(scene);
    const red = CS.mat(0x9c2f26, { roughness: 0.75 }), roof = CS.mat(0x2f3a42, { roughness: 0.7 }), gold = CS.mat(0xd8b25a, { roughness: 0.35, metalness: 0.6 });
    const hx = cx - 6, hz = cz - 2;
    CS.box(g, 20, 8, 13, hx, 0.04, hz, red);
    const pillarM = CS.mat(0x7a1f18, { roughness: 0.65 });
    const winM = new THREE.MeshStandardMaterial({ color: 0x3a1e14, roughness: 0.5, metalness: 0.2, emissive: 0x6a3212, emissiveIntensity: 0.55 });
    for (let i = 0; i < 6; i++) CS.cyl(g, 0.34, 0.38, 7.9, hx + 10.32, 0.04, hz - 5.9 + i * 2.36, pillarM, 10);
    CS.box(g, 0.5, 5.2, 4.0, hx + 10.12, 0.04, hz, CS.mat(0x2a1410, { roughness: 0.6 }));
    CS.box(g, 0.62, 0.42, 5.2, hx + 10.2, 5.36, hz, gold);
    CS.box(g, 0.55, 0.55, 20.6, hx + 10.15, 7.45, hz, CS.mat(0x2a6a7a, { roughness: 0.6 }));
    for (const s of [-1, 1]) {
      CS.box(g, 0.36, 2.7, 3.3, hx + 10.06, 1.9, hz + s * 4.7, winM);
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe23a2a, emissive: 0xff3a1a, emissiveIntensity: 0.85, roughness: 0.6 }));
      lan.scale.set(1, 1.25, 1); lan.position.set(hx + 10.95, 6.15, hz + s * 2.9); g.add(lan);
      for (let i = 0; i < 4; i++) CS.box(g, 0.3, 2.2, 2.6, hx - 7.0 + i * 4.6, 3.3, hz + s * 6.52, winM);
    }
    CS.box(g, 20.5, 0.9, 13.5, hx, 8.04, hz, CS.mat(0xe6dcc8, { roughness: 0.8 }));
    CS.hipRoof(g, 24, 17, 2.3, 10, hx, 8.94, hz, roof, 0, gold);
    CS.box(g, 14, 2.4, 8, hx, 11.24, hz, red);
    CS.hipRoof(g, 18, 11, 2.4, 6, hx, 13.64, hz, roof, 0, gold);
    CS.sign(g, '火宫殿', 8, 1.9, hx + 10.5, 9.4, hz, PI / 2, { bg: '#1a0c08', fg: '#ffd24a', glow: '#ff7a1f', font: 0.68 });
    CS.sign(g, '火宫殿', 5, 1.2, hx + 7.3, 12.0, hz, PI / 2, { lit: true, bg: '#c9a24a', fg: '#3a1408', font: 0.64 });
    CS.solid(W, hx, hz, 20, 13, 16.5);
    // 牌楼
    const gx = cx + 11;
    for (const s of [-1, 1]) CS.box(g, 0.9, 6.2, 0.9, gx, 0.04, hz + s * 5.2, red);
    CS.box(g, 1.0, 1.4, 11.6, gx, 6.24, hz, red);
    CS.hipRoof(g, 2.6, 13, 1.2, 9, gx, 7.64, hz, roof, 0, gold);
    CS.sign(g, '火宫殿', 6, 1.3, gx + 0.6, 6.6, hz, PI / 2, { bg: '#1a0c08', fg: '#ffd24a', glow: '#ff7a1f', font: 0.68 });
    CS.solid(W, gx, hz - 5.2, 1, 1, 6); CS.solid(W, gx, hz + 5.2, 1, 1, 6);
    // 香炉
    const bx = cx + 16.0, bz = hz + 7.5;
    const bronze = CS.mat(0x6a5a3a, { roughness: 0.45, metalness: 0.65 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; CS.cyl(g, 0.14, 0.14, 1.3, bx + Math.cos(a) * 0.75, 0.04, bz + Math.sin(a) * 0.75, bronze, 6); }
    CS.cyl(g, 1.15, 0.85, 0.85, bx, 1.34, bz, bronze, 14);
    CS.cyl(g, 1.45, 1.05, 0.6, bx, 2.19, bz, bronze, 14);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.3, 8), new THREE.MeshStandardMaterial({ color: 0xff7a22, emissive: 0xff5a10, emissiveIntensity: 1.1 }));
    fl.position.set(bx, 3.5, bz); g.add(fl);
    const pl = new THREE.PointLight(0xff8a3a, 1.3, 46, 2); pl.position.set(bx, 3.6, bz); scene.add(pl);
    CS.solid(W, bx, bz, 2.4, 2.4, 2.4);
    // 小吃摊
    const stalls = [['臭豆腐', '#ffd84a'], ['糖油粑粑', '#ffb060'], ['口味虾', '#ff6a5a']];
    for (let i = 0; i < 3; i++) {
      const sx = cx - 17 + i * 9, sz = cz - 22;
      CS.box(g, 7.6, 3.2, 4, sx, 0.04, sz, CS.mat(0xe2d6c0, { roughness: 0.85 }));
      const aw = CS.box(g, 8.4, 0.18, 4.8, sx, 3.24, sz + 0.3, CS.mat(i === 0 ? 0xb83a2e : i === 1 ? 0xc98a2a : 0x2f6a8a, { roughness: 0.8 })); aw.rotation.x = 0.16;
      CS.sign(g, stalls[i][0], 6.6, 1.4, sx, 4.5, sz + 2.1, 0, { bg: '#1c0e0a', fg: stalls[i][1], glow: stalls[i][1], font: 0.68 });
      CS.solid(W, sx, sz, 7.6, 4, 4);
    }
    // 坡子街牌坊（南入口）
    for (const s of [-1, 1]) CS.box(g, 1.1, 7.4, 1.1, cx + s * 11.5, 0.04, cz + 26.2, red);
    CS.box(g, 25, 2.0, 1.6, cx, 7.44, cz + 26.2, red);
    CS.sign(g, '坡子街', 17, 2.2, cx, 8.4, cz + 27.1, 0, { bg: '#1a0c08', fg: '#ffd24a', glow: '#ff7a1f', font: 0.66 });
    CS.sign(g, '坡子街', 17, 2.2, cx, 8.4, cz + 25.3, PI, { bg: '#1a0c08', fg: '#ffd24a', glow: '#ff7a1f', font: 0.66 });
    CS.solid(W, cx - 11.5, cz + 26.2, 1.2, 1.2, 8); CS.solid(W, cx + 11.5, cz + 26.2, 1.2, 1.2, 8);
    W.trees.push({ x: cx + 18, z: cz + 18, s: 1.15 }, { x: cx - 19, z: cz + 18, s: 1.05, palm: true });
    label(W, cx, cz + 14, '火宫殿');
  }

  // ============================================================ 中山亭（八角钟楼）
  function buildZhongshan(scene, W, o) {
    const x = o.x, z = o.z, g = grp(scene);
    const stone = CS.mat(0xb0a89a, { roughness: 0.88 }), red = CS.mat(0x8a2c24, { roughness: 0.7 }), white = CS.mat(0xe6dcc8, { roughness: 0.8 });
    const roofM = CS.mat(0x36424c, { roughness: 0.6, metalness: 0.15 }), gold = CS.mat(0xd8b25a, { roughness: 0.35, metalness: 0.6 });
    CS.cyl(g, 5.6, 6.0, 2.4, x, 0.03, z, stone, 8);
    CS.cyl(g, 4.2, 4.4, 0.5, x, 2.43, z, white, 8);
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + PI / 8; CS.cyl(g, 0.28, 0.3, 8.2, x + Math.cos(a) * 3.8, 2.93, z + Math.sin(a) * 3.8, red, 8); }
    CS.cyl(g, 2.7, 2.9, 8.4, x, 2.93, z, white, 12);
    CS.cyl(g, 4.3, 4.3, 0.6, x, 11.33, z, red, 8);
    // 钟室
    CS.cyl(g, 3.4, 3.4, 3.4, x, 11.93, z, white, 12);
    const ckTex = CS.clockTex(), ckM = new THREE.MeshBasicMaterial({ map: ckTex, toneMapped: false });
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * PI * 2;
      const ck = new THREE.Mesh(new THREE.CircleGeometry(1.45, 24), ckM);
      ck.position.set(x + Math.sin(a) * 3.46, 13.7, z + Math.cos(a) * 3.46); ck.rotation.y = a; g.add(ck);
    }
    CS.cyl(g, 3.8, 4.0, 0.4, x, 15.33, z, red, 8);
    const r1 = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.6, 8), roofM); r1.position.set(x, 15.73 + 1.3, z); r1.rotation.y = PI / 8; r1.castShadow = true; g.add(r1);
    CS.cyl(g, 1.5, 1.7, 2.2, x, 17.6, z, red, 8);
    const r2 = new THREE.Mesh(new THREE.ConeGeometry(2.6, 2.0, 8), roofM); r2.position.set(x, 19.8 + 1.0, z); r2.rotation.y = PI / 8; g.add(r2);
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), gold); fin.position.set(x, 21.9, z); g.add(fin);
    CS.cyl(g, 0.07, 0.12, 1.4, x, 22.0, z, gold, 6);
    CS.sign(g, '中山亭', 4.2, 1.1, x, 5.0, z + 4.55, 0, { lit: true, bg: '#1c2228', fg: '#ffe2a8', font: 0.66 });
    CS.sign(g, '中山亭', 4.2, 1.1, x, 5.0, z - 4.55, PI, { lit: true, bg: '#1c2228', fg: '#ffe2a8', font: 0.66 });
    CS.solid(W, x, z, 10.4, 10.4, 22);
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.4; W.trees.push({ x: x + Math.cos(a) * 12, z: z + Math.sin(a) * 12, s: 0.85 + (i % 2) * 0.15 }); }
    W.addLabel(x, z + 14, '中山亭');
  }

  // ============================================================ 开福寺
  function buildKaifu(scene, W, o) {
    const cx = o.x, cz = o.z, g = grp(scene);
    const yellow = CS.mat(0xd6a83c, { roughness: 0.82 }), roof = CS.mat(0x3a4048, { roughness: 0.7 }), gold = CS.mat(0xd8b25a, { roughness: 0.35, metalness: 0.6 });
    const red = CS.mat(0x8a2c24, { roughness: 0.7 }), stone = CS.mat(0xb5ad9e, { roughness: 0.92 });
    CS.box(g, 56, 0.12, 66, cx, 0.03, cz, stone, 0, true);
    // 山门（南侧，朝 +z）
    CS.box(g, 18, 7.2, 7, cx, 0.04, cz + 25, yellow);
    CS.box(g, 4.2, 5.4, 1.2, cx, 0.04, cz + 28.6, red);
    CS.hipRoof(g, 23, 11, 3.0, 14, cx, 7.24, cz + 25, roof, 0, gold);
    CS.sign(g, '开福寺', 9, 2.0, cx, 5.9, cz + 28.7, 0, { lit: true, bg: '#2a1208', fg: '#ffd84a', font: 0.68 });
    CS.solid(W, cx, cz + 25, 18, 7, 10);
    // 大雄宝殿
    CS.box(g, 30, 10.5, 20, cx, 0.04, cz + 2, yellow);
    for (let i = 0; i < 6; i++) CS.cyl(g, 0.36, 0.4, 10.5, cx - 12.5 + i * 5, 0.04, cz + 12.4, red, 10);
    CS.hipRoof(g, 36, 27, 4.6, 20, cx, 10.54, cz + 2, roof, 0, gold);
    CS.box(g, 20, 2.6, 11, cx, 14.2, cz + 2, red);
    CS.hipRoof(g, 26, 15, 2.8, 12, cx, 16.8, cz + 2, roof, 0, gold);
    CS.sign(g, '大雄宝殿', 10, 2.2, cx, 12.4, cz + 12.6, 0, { lit: true, bg: '#1c1208', fg: '#ffd84a', font: 0.66 });
    CS.solid(W, cx, cz + 2, 30, 20, 18);
    // 后殿
    CS.box(g, 26, 9.2, 16, cx, 0.04, cz - 22, yellow);
    CS.hipRoof(g, 32, 22, 4.0, 18, cx, 9.24, cz - 22, roof, 0, gold);
    CS.solid(W, cx, cz - 22, 26, 16, 14);
    // 两侧配殿
    for (const s of [-1, 1]) {
      CS.box(g, 10, 6.4, 26, cx + s * 23, 0.04, cz - 4, yellow);
      CS.hipRoof(g, 14, 30, 2.8, 20, cx + s * 23, 6.44, cz - 4, roof, 0, gold);
      CS.solid(W, cx + s * 23, cz - 4, 10, 26, 9);
    }
    // 香炉
    const bronze = CS.mat(0x6a5a3a, { roughness: 0.45, metalness: 0.65 });
    CS.cyl(g, 1.8, 1.2, 1.6, cx, 1.4, cz + 17, bronze, 14);
    CS.cyl(g, 2.2, 1.8, 0.7, cx, 3.0, cz + 17, bronze, 14);
    for (const s of [-1, 1]) CS.cyl(g, 0.2, 0.26, 1.5, cx + s * 1.2, 0.04, cz + 17, bronze, 8);
    CS.solid(W, cx, cz + 17, 3.6, 3.6, 3.6);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) W.trees.push({ x: cx + s * 14, z: cz + 10 + i * 4.2 - 4, s: 0.95 + (i % 2) * 0.2 });
    for (const s of [-1, 1]) W.trees.push({ x: cx + s * 12, z: cz + 34, s: 1.15 });
    label(W, cx, cz + 38, '开福寺');
  }

  // ============================================================ 湖南省博物馆
  function buildMuseum(scene, W, o) {
    const cx = o.x, cz = o.z, g = grp(scene);
    const stone = CS.mat(0xcfc9bd, { roughness: 0.7, metalness: 0.1 }), dark = CS.mat(0x4a4f58, { roughness: 0.6, metalness: 0.2 });
    const glass = CS.mat(0x223a52, { roughness: 0.18, metalness: 0.75 });
    CS.box(g, 116, 2.2, 68, cx, 0.03, cz, CS.mat(0xb5aea2, { roughness: 0.9 }));
    CS.box(g, 108, 16, 58, cx, 2.23, cz, stone);
    CS.box(g, 108.6, 5.4, 58.6, cx, 8.2, cz, glass, 0, true);
    CS.box(g, 86, 11, 42, cx - 4, 18.23, cz - 2, stone);
    // 斜玻璃屋顶
    const roof = CS.box(g, 92, 0.7, 46, cx - 4, 29.5, cz - 2, glass);
    roof.rotation.z = 0.1;
    CS.box(g, 94, 0.5, 2.2, cx - 4, 31.6, cz + 20, dark);
    // 入口柱廊
    for (let i = 0; i < 8; i++) CS.cyl(g, 0.55, 0.62, 16, cx - 42 + i * 12, 2.23, cz + 30.2, stone, 10);
    CS.box(g, 92, 1.8, 4, cx, 18.2, cz + 30.6, stone);
    CS.sign(g, '湖南省博物馆', 30, 4.0, cx, 13.0, cz + 29.6, 0, { bg: '#14161a', fg: '#ffe2a8', glow: '#ffb040', font: 0.64 });
    CS.sign(g, '湖南省博物馆', 26, 3.6, cx - 54.6, 13.0, cz, -PI / 2, { bg: '#14161a', fg: '#ffe2a8', glow: '#ffb040', font: 0.64 });
    CS.solid(W, cx, cz, 116, 68, 31);
    for (let i = 0; i < 8; i++) W.trees.push({ x: cx - 49 + i * 14, z: cz + 40, s: 1.0 + (i % 2) * 0.15, palm: i % 3 === 0 });
    for (let i = 0; i < 6; i++) W.lamps.push({ x: cx - 40 + i * 16, z: cz + 37, y: 0.05 });
    label(W, cx, cz + 48, '湖南省博物馆');
  }

  // ============================================================ 湖南烈士纪念塔
  function buildLieshi(scene, W, o) {
    const x = o.x, z = o.z, g = grp(scene);
    const stone = CS.mat(0xd8d4c8, { roughness: 0.7 }), dark = CS.mat(0x9a958c, { roughness: 0.8 }), gold = CS.mat(0xd8b25a, { roughness: 0.35, metalness: 0.6 });
    CS.box(g, 24, 1.2, 24, x, 0.03, z, dark);
    CS.box(g, 19, 1.4, 19, x, 1.23, z, stone);
    CS.box(g, 14, 2.0, 14, x, 2.63, z, stone);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.6, 38, 4, 1), stone);
    shaft.rotation.y = PI / 4; shaft.position.set(x, 4.63 + 19, z); shaft.castShadow = true; g.add(shaft);
    CS.box(g, 7.6, 1.6, 7.6, x, 42.63, z, stone);
    CS.box(g, 5.6, 4.2, 5.6, x, 44.23, z, stone);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 2.4, 9, 4, 1), stone); spire.rotation.y = PI / 4; spire.position.set(x, 48.43 + 4.5, z); g.add(spire);
    const star = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), gold); star.position.set(x, 58.2, z); g.add(star);
    // 正面题字与浮雕
    CS.sign(g, '湖南烈士纪念塔', 12, 2.2, x, 32, z + 3.4, 0, { lit: true, bg: '#c9c4b6', fg: '#b02a1a', font: 0.62 });
    CS.sign(g, '湖南烈士纪念塔', 12, 2.2, x, 32, z - 3.4, PI, { lit: true, bg: '#c9c4b6', fg: '#b02a1a', font: 0.62 });
    CS.solid(W, x, z, 14, 14, 58);
    for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2, r = 22 + (i % 2) * 6; W.trees.push({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, s: 1.0 + (i % 3) * 0.15 }); }
    label(W, x, z + 26, '烈士塔');
  }

  // ============================================================ 贺龙体育馆
  function buildGym(scene, W, o) {
    const x = o.x, z = o.z, g = grp(scene);
    const stone = CS.mat(0xb8b4aa, { roughness: 0.8 });
    CS.cyl(g, 47, 49, 3, x, 0.03, z, stone, 48);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(42, 43, 18, 48, 1, true), CS.mat(0xcfd3da, { roughness: 0.45, metalness: 0.25, side: THREE.DoubleSide }));
    wall.position.set(x, 3.03 + 9, z); wall.castShadow = true; g.add(wall);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(42.2, 42.4, 6.5, 48, 1, true), CS.mat(0x243c56, { roughness: 0.2, metalness: 0.75, side: THREE.DoubleSide }));
    band.position.set(x, 10, z); g.add(band);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 14, 0, PI * 2, 0, PI / 2), CS.mat(0xc4ccd8, { roughness: 0.35, metalness: 0.4 }));
    dome.scale.set(43, 11, 43); dome.position.set(x, 21, z); dome.castShadow = true; g.add(dome);
    const topRing = new THREE.Mesh(new THREE.TorusGeometry(10, 0.6, 8, 32), CS.mat(0x8a929e, { roughness: 0.4, metalness: 0.5 })); topRing.rotation.x = PI / 2; topRing.position.set(x, 31.8, z); g.add(topRing);
    // 入口雨棚
    CS.box(g, 22, 1.2, 9, x, 8.4, z + 44, CS.mat(0xe2e6ec, { roughness: 0.5 }), 0, true);
    for (const s of [-1, 1]) CS.cyl(g, 0.4, 0.4, 8.4, x + s * 9.5, 0.03, z + 47, CS.mat(0x9aa2ad, { metalness: 0.5, roughness: 0.4 }), 8);
    CS.sign(g, '贺龙体育馆', 22, 4.0, x, 14.6, z + 42.6, 0, { bg: '#12161c', fg: '#ffe2a8', glow: '#ffb040', font: 0.64 });
    CS.solid(W, x, z, 90, 90, 30);
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2 + 0.2; if (Math.abs(Math.cos(a) * 52) < 14 && Math.sin(a) * 52 > 40) continue; W.trees.push({ x: x + Math.cos(a) * 52, z: z + Math.sin(a) * 52, s: 1.0 + (i % 3) * 0.1, palm: i % 2 === 0 }); }
    W.addLabel(x, z + 56, '贺龙体育馆');
  }

  // ============================================================ 田汉大剧院
  function buildTianhan(scene, W, o) {
    const cx = o.x, cz = o.z, g = grp(scene);
    const stone = CS.mat(0xd6d0c4, { roughness: 0.6, metalness: 0.1 }), glass = CS.mat(0x223a52, { roughness: 0.18, metalness: 0.75 });
    CS.box(g, 88, 3.4, 62, cx, 0.03, cz, CS.mat(0xb0a99c, { roughness: 0.9 }));
    CS.box(g, 80, 14, 56, cx + 2, 3.43, cz, stone);
    CS.box(g, 0.8, 12, 46, cx - 38.4, 4.2, cz, glass, 0, true);
    // 弧形屋顶（半圆柱沿 x 方向）
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(27, 27, 76, 24, 1, false, 0, PI), CS.mat(0xe4e8ee, { roughness: 0.4, metalness: 0.35, side: THREE.DoubleSide }));
    roof.rotation.z = PI / 2; roof.scale.set(1, 1, 0.92); roof.position.set(cx + 2, 17.4, cz); roof.castShadow = true; g.add(roof);
    // 入口门廊
    CS.box(g, 5, 13, 30, cx - 40, 3.43, cz, CS.mat(0x2a3c52, { roughness: 0.2, metalness: 0.7 }), 0, true);
    for (let i = 0; i < 4; i++) CS.cyl(g, 0.55, 0.65, 13, cx - 43, 3.43, cz - 12 + i * 8, stone, 10);
    CS.sign(g, '田汉大剧院', 24, 4.0, cx - 42.7, 13.6, cz, -PI / 2, { bg: '#141018', fg: '#ffd84a', glow: '#ff9a1f', font: 0.64 });
    CS.sign(g, '田汉大剧院', 20, 3.6, cx + 42.4, 13.0, cz, PI / 2, { bg: '#141018', fg: '#ffd84a', glow: '#ff9a1f', font: 0.64 });
    CS.solid(W, cx + 2, cz, 80, 56, 22);
    for (let i = 0; i < 8; i++) W.trees.push({ x: cx - 46, z: cz - 28 + i * 8, s: 1.0 + (i % 2) * 0.15, palm: i % 3 === 0 });
    for (let i = 0; i < 5; i++) W.lamps.push({ x: cx - 44, z: cz - 24 + i * 12, y: 0.05 });
  }

  // ============================================================ 黄兴铜像
  function buildHuangxing(scene, W, o) {
    const x = o.x, z = o.z, g = grp(scene);
    CS.box(g, 3.4, 3.4, 3.4, x, 0.03, z, CS.mat(0x9a958c, { roughness: 0.85 }));
    CS.box(g, 4.0, 0.4, 4.0, x, 3.43, z, CS.mat(0x8a857c, { roughness: 0.85 }));
    const bronze = CS.mat(0x7a5f38, { roughness: 0.42, metalness: 0.65 });
    CS.cyl(g, 0.6, 0.8, 2.0, x, 3.83, z, bronze, 10);
    CS.box(g, 2.0, 1.9, 1.15, x, 5.7, z, bronze);
    for (const s of [-1, 1]) CS.box(g, 0.46, 1.6, 0.5, x + s * 1.28, 5.8, z, bronze);
    CS.box(g, 1.2, 0.5, 0.5, x, 7.5, z + 0.1, bronze); // 持帽手臂
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 10), bronze); hd.position.set(x, 8.05, z); hd.castShadow = true; g.add(hd);
    CS.solid(W, x, z, 3.4, 3.4, 9);
  }

  // ============================================================ 太平街牌坊
  function buildTaiping(scene, W, o) {
    const x = o.x, z = o.z, g = grp(scene);
    const stone = CS.mat(0x8a8378, { roughness: 0.85 }), wood = CS.mat(0x4a3a2a, { roughness: 0.8 });
    for (const s of [-1, 1]) CS.box(g, 1.1, 7.2, 1.1, x + s * 4.4, 0.04, z, stone);
    CS.box(g, 10.6, 1.5, 1.4, x, 7.24, z, wood);
    CS.box(g, 11.6, 0.5, 2.0, x, 8.74, z, CS.mat(0x2f3a42, { roughness: 0.7 }));
    CS.sign(g, '太平街', 5.8, 1.5, x, 7.95, z + 0.78, 0, { lit: true, bg: '#3a2a1a', fg: '#ffe2a8', font: 0.68 });
    CS.sign(g, '太平街', 5.8, 1.5, x, 7.95, z - 0.78, PI, { lit: true, bg: '#3a2a1a', fg: '#ffe2a8', font: 0.68 });
    CS.solid(W, x - 4.4, z, 1.2, 1.2, 8); CS.solid(W, x + 4.4, z, 1.2, 1.2, 8);
    label(W, x, z, '太平街');
  }

  // ============================================================ 五一广场
  function buildWuyi(scene, W, o) {
    const cx = o.x, cz = o.z, hx = 30, hz = 30, g = grp(scene);
    const stone = CS.mat(0xcfc4b4, { roughness: 0.85 });
    const pave = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2 - 1.2, hz * 2 - 1.2), new THREE.MeshStandardMaterial({ map: NC.tex.pave.clone(), roughness: 0.92 }));
    pave.material.map.needsUpdate = true; pave.material.map.repeat.set((hx * 2) / 7.2, (hz * 2) / 7.2);
    pave.rotation.x = -PI / 2; pave.position.set(cx, 0.055, cz); pave.receiveShadow = true; g.add(pave);
    for (const r of [10.9, 12.6, 17.4]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.6, 56), new THREE.MeshStandardMaterial({ color: 0x9a8870, roughness: 0.9 }));
      ring.rotation.x = -PI / 2; ring.position.set(cx, 0.062, cz); g.add(ring);
    }
    // 喷泉
    CS.cyl(g, 8.8, 9.4, 1.2, cx, 0.04, cz, stone, 30);
    const water = new THREE.Mesh(new THREE.CircleGeometry(8.1, 30), new THREE.MeshStandardMaterial({ color: 0x3fb8e8, roughness: 0.1, metalness: 0.6, emissive: 0x0e4a66, emissiveIntensity: 0.6 }));
    water.rotation.x = -PI / 2; water.position.set(cx, 1.3, cz); g.add(water);
    CS.cyl(g, 0.8, 1.15, 3.2, cx, 1.3, cz, stone, 12);
    CS.cyl(g, 2.6, 0.7, 0.6, cx, 4.5, cz, stone, 16);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), CS.basic(0x6ff2ff)); orb.position.set(cx, 6.1, cz); g.add(orb);
    const fl = new THREE.PointLight(0x4fd8ff, 1.8, 80, 2); fl.position.set(cx, 6.4, cz); scene.add(fl);
    CS.solid(W, cx, cz, 9.4, 9.4, 6);
    // 石碑
    const mx = cx, mz = cz - 28;
    CS.box(g, 9, 2.6, 1.4, mx, 0.04, mz, CS.mat(0x8f8a80, { roughness: 0.85 }));
    CS.sign(g, '五一广场', 7.6, 2.0, mx, 1.5, mz + 0.75, 0, { lit: true, bg: '#6a655c', fg: '#ffd84a', font: 0.7 });
    CS.sign(g, '五一广场', 7.6, 2.0, mx, 1.5, mz - 0.75, PI, { lit: true, bg: '#6a655c', fg: '#ffd84a', font: 0.7 });
    // 竖屏 LED 柱
    const lx = cx + 17, lz = cz + 26;
    CS.box(g, 3.2, 11, 1.4, lx, 0.04, lz, CS.mat(0x1a1d24, { roughness: 0.5, metalness: 0.4 }));
    CS.sign(g, '星城长沙', 2.6, 9, lx - 1.7, 5.7, lz, -PI / 2, { bg: '#12081c', fg: '#ff9ad0', glow: '#ff4fa3', vertical: true });
    CS.sign(g, '长沙', 2.6, 9, lx + 1.7, 5.7, lz, PI / 2, { bg: '#12081c', fg: '#7fe8ff', glow: '#38b6ff', vertical: true });
    CS.solid(W, lx, lz, 3.4, 1.6, 11);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) W.trees.push({ x: cx + sx * 19, z: cz + sz * 33, s: 1.05, palm: sx * sz > 0, y: 0.05 });
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + 0.78; W.trees.push({ x: cx + Math.cos(a) * 15, z: cz + Math.sin(a) * 15, s: 0.85, y: 0.05 }); }
    // 花坛
    const planter = CS.mat(0x93897c, { roughness: 0.9 }), hedge = CS.mat(0x2f7a4a, { roughness: 0.95, flatShading: true });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = cx + sx * 16.2, pz = cz + sz * 22.5;
      CS.box(g, 7.6, 0.62, 3.0, px, 0.04, pz, planter);
      CS.box(g, 7.0, 0.72, 2.4, px, 0.66, pz, hedge);
      CS.solid(W, px, pz, 7.6, 3.0, 1.5);
    }
    // 环喷泉长椅
    const wood = CS.mat(0x9a6a42, { roughness: 0.8 }), benchBase = CS.mat(0xa79c8c, { roughness: 0.9 });
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * PI * 2 + 0.39, bx = cx + Math.cos(a) * 15.6, bz = cz + Math.sin(a) * 15.6, ry = a + PI / 2;
      CS.box(g, 2.4, 0.42, 0.5, bx, 0.04, bz, benchBase, ry);
      CS.box(g, 2.7, 0.16, 0.66, bx, 0.46, bz, wood, ry);
      CS.solid(W, bx, bz, 2.0, 0.7, 0.8);
    }
    // 南侧旗杆
    const steel = CS.mat(0xd8d8dc, { metalness: 0.6, roughness: 0.3 }), flagM = CS.mat(0xd8302a, { roughness: 0.8, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
      const fx = cx - 9 + i * 6, fz = cz - 35.5;
      CS.cyl(g, 0.09, 0.14, 10.5, fx, 0.04, fz, steel, 6);
      CS.box(g, 0.08, 1.8, 2.8, fx + 0.06, 8.48, fz + 1.4, flagM, 0, true);
      CS.solid(W, fx, fz, 0.5, 0.5, 3);
    }
    // 地铁 2 号线 · 五一广场站出入口
    const subX = cx + 17.5, subZ = cz - 9;
    CS.box(g, 6.4, 3.0, 4.2, subX, 0.04, subZ, CS.mat(0x2a3340, { roughness: 0.5, metalness: 0.4 }));
    CS.box(g, 6.9, 0.4, 4.7, subX, 3.04, subZ, CS.mat(0x3d4a5c, { roughness: 0.5, metalness: 0.5 }));
    CS.sign(g, '地铁 五一广场站', 6.0, 1.3, subX - 3.25, 2.0, subZ, -PI / 2, { bg: '#0c1420', fg: '#7fe8ff', glow: '#38b6ff', font: 0.62 });
    CS.sign(g, '地铁 五一广场站', 6.0, 1.3, subX, 2.0, subZ + 2.15, 0, { bg: '#0c1420', fg: '#7fe8ff', glow: '#38b6ff', font: 0.62 });
    CS.sign(g, '2', 1.3, 1.3, subX - 3.25, 3.44, subZ - 2.4, 0, { bg: '#1a6a3a', fg: '#ffffff', font: 0.8 });
    CS.solid(W, subX, subZ, 6.4, 4.2, 3.5);
    // 茶颜悦色小亭
    const kx = cx - 18, kz = cz - 8;
    CS.box(g, 3.6, 2.8, 3.2, kx, 0.04, kz, CS.mat(0xe8dcc8, { roughness: 0.85 }));
    CS.box(g, 4.1, 0.34, 3.7, kx, 2.84, kz, CS.mat(0xb83a2e, { roughness: 0.8 }));
    CS.sign(g, '茶颜悦色', 3.0, 0.9, kx + 1.82, 2.1, kz, PI / 2, { bg: '#1c1410', fg: '#ffe2a8', glow: '#ffb040', font: 0.66 });
    CS.sign(g, '长沙特产', 3.0, 0.9, kx, 2.1, kz + 1.62, 0, { bg: '#1c1410', fg: '#ffd24a', glow: '#ff9a1f', font: 0.66 });
    CS.solid(W, kx, kz, 3.6, 3.2, 3.1);
    label(W, cx, cz - 6, '五一广场');
  }

  // ============================================================ 岳麓山（西侧背景山体）
  function buildMountain(scene, W) {
    const hills = [
      { x: -4650, z: 1000, rx: 430, rz: 600, h: 210, col: 0x1d4530 },
      { x: -4520, z: 1900, rx: 380, rz: 500, h: 160, col: 0x204a34 },
      { x: -4720, z: 250, rx: 330, rz: 430, h: 130, col: 0x1b412d },
      { x: -4900, z: 1500, rx: 300, rz: 600, h: 240, col: 0x1a3f2c },
      { x: -4300, z: 2350, rx: 330, rz: 360, h: 95, col: 0x224e37 },
    ];
    for (const hl of hills) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, PI * 2, 0, PI / 2), CS.mat(hl.col, { roughness: 0.95, flatShading: true }));
      m.scale.set(hl.rx, hl.h, hl.rz); m.position.set(hl.x, 0.02, hl.z); m.receiveShadow = true; scene.add(m);
    }
    // 山坡林
    for (let i = 0; i < 620; i++) {
      const hl = hills[Math.floor(rnd() * 5)];
      const a = rnd() * PI * 2, r = 0.08 + rnd() * 0.84;
      const x = hl.x + Math.cos(a) * hl.rx * r, z = hl.z + Math.sin(a) * hl.rz * r;
      if (x > -4060 && z > 900 && z < 1750) continue; // 书院 / 爱晚亭前留空
      if (Math.hypot(x - (-4300), z - 1326) < 40) continue;
      const yy = Math.sqrt(Math.max(0, 1 - r * r)) * hl.h;
      W.trees.push({ x: x, z: z, s: 1.3 + rnd() * 1.5, y: yy - 1.0 });
    }
    // 山顶云麓宫
    const g = grp(scene);
    CS.box(g, 7.6, 4.2, 7.6, -4650, 208.4, 1000, CS.mat(0x8a2c24, { roughness: 0.7 }));
    CS.hipRoof(g, 10.6, 10.6, 2.8, 4.2, -4650, 212.6, 1000, CS.mat(0x36424c, { roughness: 0.7 }));
    W.addLabel(-4600, 1020, '岳麓山');
  }

  // ============================================================ 调度
  const BUILDERS = {
    ifs: buildIFS, station: buildStation, tianxin: buildTianxin, dufu: buildDufu, helong: buildHelong, ferris: buildFerris,
    mao: buildMao, academy: buildAcademy, aiwan: buildAiwan, huogong: buildHuogong, zhongshan: buildZhongshan, kaifu: buildKaifu,
    museum: buildMuseum, lieshi: buildLieshi, gym: buildGym, tianhan: buildTianhan, huangxing: buildHuangxing, taiping: buildTaiping, wuyi: buildWuyi,
  };
  NC.OSM_HEROES = {
    buildAll: function (scene, W) {
      for (let i = 0; i < C.h.length; i++) {
        const o = C.h[i], fn = BUILDERS[o.k];
        if (fn) fn(scene, W, o);
      }
      buildMountain(scene, W);
    },
  };
})(window.NC);

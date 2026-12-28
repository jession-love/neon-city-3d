/* NEON CITY 3D — 程序化建模：人物（关节骨架 + 五官/发型/武器）、车辆（侧影挤出车身 + 座舱/轮毂/灯组/涂装）、粒子、贴图 */
(function (NC) {
  'use strict';

  // ---------------- 贴图 ----------------
  NC.tex = {};
  function makeWindowTexture(base, lit, seed) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    const cols = 4, rows = 4, cw = 256 / cols, rh = 256 / rows;
    const rnd = NC.mulberry32(seed);
    for (let r = 0; r < rows; r++) {
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, r * rh, 256, 5);
      g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(0, r * rh + 5, 256, 3);
      for (let col = 0; col < cols; col++) {
        const x = col * cw + cw * 0.16, y = r * rh + rh * 0.2, w = cw * 0.68, h = rh * 0.58;
        const on = rnd() < 0.34;
        if (on) {
          const grd = g.createLinearGradient(0, y, 0, y + h);
          grd.addColorStop(0, lit); grd.addColorStop(1, 'rgba(120,90,60,0.85)');
          g.fillStyle = grd;
        } else {
          g.fillStyle = rnd() < 0.5 ? 'rgba(14,22,44,0.92)' : 'rgba(26,40,66,0.92)';
        }
        g.fillRect(x, y, w, h);
        g.fillStyle = 'rgba(160,210,255,0.14)';
        g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + w * 0.45, y); g.lineTo(x + w * 0.72, y); g.lineTo(x + w * 0.27, y + h); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 3; g.strokeRect(x, y, w, h);
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + w / 2 - 1.5, y, 3, h);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 16;
    t.encoding = THREE.sRGBEncoding;
    return t;
  }
  // 接触阴影贴图与网格（车底/脚下的柔和暗影，补足低角度阳光下的落地感）
  let _blobTex = null;
  function blobTex() {
    if (_blobTex) return _blobTex;
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(S / 2, S / 2, S * 0.08, S / 2, S / 2, S * 0.5);
    rg.addColorStop(0, 'rgba(0,0,0,0.92)'); rg.addColorStop(0.45, 'rgba(0,0,0,0.62)'); rg.addColorStop(0.78, 'rgba(0,0,0,0.18)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, S, S);
    _blobTex = new THREE.CanvasTexture(c);
    _blobTex.encoding = THREE.LinearEncoding;
    return _blobTex;
  }
  NC.makeBlob = function (w, l, op) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, l),
      new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, opacity: op === undefined ? 0.62 : op, depthWrite: false, color: 0x000000, toneMapped: false, fog: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 1;
    m.userData.blob = true;
    return m;
  };
  NC.initTextures = function () {
    const walls = [
      ['#2a3550', '#ffd9a0'], ['#35304f', '#ffe6b8'], ['#1f3d4a', '#9fe8ff'], ['#4a3550', '#ffc8e0'],
      ['#243250', '#ffd9a0'], ['#3f3a42', '#ffe9c4'], ['#1f4a45', '#c8ffd9'], ['#4d3b3b', '#ffd0a0'],
    ];
    NC.tex.building = walls.map((w, i) => makeWindowTexture(w[0], w[1], 101 + i * 37));
    NC.tex.taxiSide = makeLiveryTex('TAXI', '#111111', '#ffd23a', true);
    NC.tex.policeSide = makeLiveryTex('POLICE', '#111111', '#f4f6fa', false);
  };
  // 车身侧面贴字（出租车/警车）
  function makeLiveryTex(text, fg, bg, checker) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 256, 64);
    if (checker) {
      for (let i = 0; i < 32; i++) for (let j = 0; j < 2; j++) { g.fillStyle = ((i + j) % 2) ? '#111111' : '#ffffff'; g.fillRect(i * 8, j * 8, 8, 8); }
    }
    g.fillStyle = fg; g.font = '900 34px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 128, 38);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 16;
    return t;
  }

  // ---------------- 材质缓存 ----------------
  const matCache = new Map();
  function mat(col, opt) {
    const key = col + '|' + (opt ? JSON.stringify(opt) : '');
    if (!matCache.has(key)) {
      matCache.set(key, new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.82, metalness: 0.02 }, opt || {})));
    }
    return matCache.get(key);
  }
  NC.mat = mat;
  function shade(hex, k) {
    const c = new THREE.Color(hex);
    c.r = NC.clamp(c.r + k, 0, 1); c.g = NC.clamp(c.g + k, 0, 1); c.b = NC.clamp(c.b + k, 0, 1);
    return '#' + c.getHexString();
  }

  // ---------------- 几何合并工具 ----------------
  function mergeParts(parts) {
    const pos = [], nor = [], uv = [];
    for (let pi = 0; pi < parts.length; pi++) {
      let g = parts[pi].g;
      if (g.index) g = g.toNonIndexed();
      if (parts[pi].m) g = g.clone().applyMatrix4(parts[pi].m);
      const pa = g.attributes.position.array, na = g.attributes.normal ? g.attributes.normal.array : null;
      const ua = g.attributes.uv ? g.attributes.uv.array : null;
      for (let i = 0; i < pa.length; i++) pos.push(pa[i]);
      if (na) for (let i = 0; i < na.length; i++) nor.push(na[i]); else for (let i = 0; i < pa.length; i++) nor.push(0);
      const vc = pa.length / 3;
      if (ua) for (let i = 0; i < ua.length; i++) uv.push(ua[i]); else for (let i = 0; i < vc * 2; i++) uv.push(0);
      if (g !== parts[pi].g) g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return geo;
  }
  function placed(g, x, y, z, rx, ry, rz, sx, sy, sz) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'YXZ'));
    m.compose(new THREE.Vector3(x || 0, y || 0, z || 0), q, new THREE.Vector3(sx || 1, sy || sx || 1, sz || sx || 1));
    return { g: g, m: m };
  }
  function placedBetween(g, x, y0, z0, y1, z1) {
    const dy = y1 - y0, dz = z1 - z0, len = Math.hypot(dy, dz) || 1;
    return placed(g, x, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(dz, dy), 0, 0, 1, 1, 1);
  }

  // ---------------- 面部贴图（贴在前额-下巴的球面补丁上） ----------------
  const faceTexCache = new Map();
  function mixHex(a, b, t) {
    const ca = new THREE.Color(a), cb = new THREE.Color(b);
    return '#' + ca.lerp(cb, t).getHexString();
  }
  function makeFaceTexture(skin, hair, beard) {
    const key = skin + '|' + hair + '|' + (beard ? 1 : 0);
    if (faceTexCache.has(key)) return faceTexCache.get(key);
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    // 底色 + 纵向明暗
    g.fillStyle = skin; g.fillRect(0, 0, S, S);
    let gr = g.createLinearGradient(0, 0, 0, S);
    gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(0.35, 'rgba(255,255,255,0)');
    gr.addColorStop(0.8, 'rgba(0,0,0,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0.16)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    // 额头高光 / 两颊红晕
    gr = g.createRadialGradient(256, 70, 6, 256, 70, 130); gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, 260);
    for (const cx of [72, 440]) {
      gr = g.createRadialGradient(cx, 300, 4, cx, 300, 66); gr.addColorStop(0, 'rgba(196,84,66,0.13)'); gr.addColorStop(1, 'rgba(196,84,66,0)');
      g.fillStyle = gr; g.fillRect(cx - 70, 230, 140, 140);
    }
    // 胡须（络腮胡 / 胡茬）
    if (beard) {
      g.save();
      g.beginPath(); g.ellipse(256, 360, 150, 170, 0, 0, Math.PI * 2); g.clip();
      gr = g.createLinearGradient(0, 250, 0, 512);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.45, hair); gr.addColorStop(1, hair);
      g.globalAlpha = 0.30; g.fillStyle = gr; g.fillRect(0, 240, S, 272);
      g.globalAlpha = 1;
      g.restore();
    }
    // 眼窝阴影
    for (const cx of [122, 390]) {
      gr = g.createRadialGradient(cx, 188, 4, cx, 188, 52); gr.addColorStop(0, 'rgba(40,18,10,0.16)'); gr.addColorStop(1, 'rgba(40,18,10,0)');
      g.fillStyle = gr; g.fillRect(cx - 56, 132, 112, 112);
    }
    // 眉毛
    const browCol = mixHex(hair, '#000000', 0.35);
    g.strokeStyle = browCol; g.lineCap = 'round'; g.lineWidth = 13;
    for (const sx of [-1, 1]) {
      const cx = 256 + sx * 134;
      g.beginPath();
      g.moveTo(cx - sx * 44, 124);
      g.quadraticCurveTo(cx - sx * 4, 100, cx + sx * 46, 116);
      g.stroke();
    }
    // 眼睛
    for (const sx of [-1, 1]) {
      const cx = 256 + sx * 134, cy = 190;
      g.fillStyle = '#cfc8bd';
      g.beginPath(); g.ellipse(cx, cy, 32, 15, 0, 0, Math.PI * 2); g.fill();
      // 虹膜 / 瞳孔 / 高光
      g.fillStyle = '#3d2616'; g.beginPath(); g.arc(cx, cy, 13, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#1a1008'; g.beginPath(); g.arc(cx, cy, 6.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(cx - 4, cy - 4, 3.2, 0, Math.PI * 2); g.fill();
      // 上眼线 / 睫毛
      g.strokeStyle = '#2a1912'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(cx - 33, cy + 1); g.quadraticCurveTo(cx, cy - 22, cx + 33, cy + 1); g.stroke();
      // 下眼睑
      g.strokeStyle = 'rgba(60,30,20,0.35)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx - 28, cy + 8); g.quadraticCurveTo(cx, cy + 20, cx + 28, cy + 8); g.stroke();
    }
    // 鼻子投影（3D 鼻梁之外再补一点阴影）
    gr = g.createRadialGradient(256, 372, 4, 256, 372, 56); gr.addColorStop(0, 'rgba(60,26,14,0.30)'); gr.addColorStop(1, 'rgba(60,26,14,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(256, 366, 56, 26, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(50,20,12,0.5)';
    g.beginPath(); g.ellipse(234, 368, 7, 5, 0.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(278, 368, 7, 5, -0.2, 0, Math.PI * 2); g.fill();
    // 嘴唇
    const lipU = mixHex(skin, '#5a1e20', 0.58), lipD = mixHex(skin, '#6e2626', 0.52);
    g.fillStyle = lipU;
    g.beginPath();
    g.moveTo(196, 452); g.quadraticCurveTo(226, 432, 244, 440); g.quadraticCurveTo(256, 446, 268, 440);
    g.quadraticCurveTo(286, 432, 316, 452); g.quadraticCurveTo(256, 462, 196, 452); g.closePath(); g.fill();
    g.fillStyle = lipD;
    g.beginPath();
    g.moveTo(198, 453); g.quadraticCurveTo(256, 462, 314, 453); g.quadraticCurveTo(290, 484, 256, 484);
    g.quadraticCurveTo(222, 484, 198, 453); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(52,18,16,0.65)'; g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(196, 453); g.quadraticCurveTo(256, 462, 316, 453); g.stroke();
    // 下唇高光
    g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.ellipse(256, 468, 24, 5, 0, 0, Math.PI * 2); g.fill();
    // 四周淡出（避免补丁边缘生硬）
    g.globalCompositeOperation = 'destination-out';
    const fade = (x0, y0, x1, y1, rx, ry, rw, rh) => {
      const lg = g.createLinearGradient(x0, y0, x1, y1);
      lg.addColorStop(0, 'rgba(0,0,0,1)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = lg; g.fillRect(rx, ry, rw, rh);
    };
    fade(0, 0, 30, 0, 0, 0, 30, S); fade(S, 0, S - 30, 0, S - 30, 0, 30, S);
    fade(0, 0, 0, 26, 0, 0, S, 26); fade(0, S, 0, S - 26, 0, S - 26, S, 26);
    g.globalCompositeOperation = 'source-over';
    const t = new THREE.CanvasTexture(c); t.anisotropy = 16;
    faceTexCache.set(key, t);
    return t;
  }

  // ---------------- 人物建模（关节骨架，局部 +Z 为正面，脚底 y=0，身高约 1.84） ----------------
  NC.makeHuman = function (cfg) {
    cfg = Object.assign({ skin: '#e0a878', shirt: '#2ec4b6', sleeve: null, pants: '#27324a', shoes: '#1b1b22', hair: '#2b1d14', hat: null, gun: false, weapon: 'pistol', longSleeve: false, tee: null, style: 'short', beard: false, glasses: false, hood: false }, cfg || {});
    const root = new THREE.Group();
    const skinM = mat(cfg.skin, { roughness: 0.68 });
    const skinD = mat(shade(cfg.skin, -0.08), { roughness: 0.7 });
    const shirtM = mat(cfg.shirt, { roughness: 0.88 });
    const shirtD = mat(shade(cfg.shirt, -0.09), { roughness: 0.9 });
    const sleeveM = cfg.sleeve ? mat(cfg.sleeve, { roughness: 0.88 }) : shirtM;
    const forearmM = cfg.longSleeve ? sleeveM : skinM;
    const pantsM = mat(cfg.pants, { roughness: 0.92 });
    const pantsD = mat(shade(cfg.pants, -0.06), { roughness: 0.92 });
    const shoeM = mat(cfg.shoes, { roughness: 0.55 });
    const soleM = mat(shade(cfg.shoes, -0.14), { roughness: 0.8 });
    const hairM = mat(cfg.hair, { roughness: 0.95 });
    const eyeW = mat('#f2ede4', { roughness: 0.3 });
    const eyeB = mat('#2a1c12', { roughness: 0.25 });
    const lipM = mat('#a0564c', { roughness: 0.6 });
    const beltM = mat(cfg.belt || '#17171d', { roughness: 0.6 });
    const metalM = mat('#c8ccd4', { roughness: 0.3, metalness: 0.8 });

    // ---------- 腿 ----------
    function makeLeg(sx) {
      const hip = new THREE.Group(); hip.position.set(0.1 * sx, 0.92, 0);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.068, 0.44, 12), pantsM); thigh.position.y = -0.22; thigh.castShadow = true;
      hip.add(thigh);
      const knee = new THREE.Group(); knee.position.y = -0.44;
      const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), pantsM); kneeCap.scale.set(1, 0.9, 1); knee.add(kneeCap);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.05, 0.42, 12), pantsM); shin.position.y = -0.21; shin.castShadow = true; knee.add(shin);
      // 裤脚
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.06, 0.05, 10), pantsD); cuff.position.y = -0.4; knee.add(cuff);
      const foot = new THREE.Group(); foot.position.y = -0.42;
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.035, 0.29), soleM); sole.position.set(0, -0.042, 0.045); foot.add(sole);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.075, 0.25), shoeM); upper.position.set(0, 0.005, 0.03); foot.add(upper);
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), shoeM); toe.scale.set(0.95, 0.62, 1.05); toe.position.set(0, -0.012, 0.15); foot.add(toe);
      const heel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.085, 0.06), shoeM); heel.position.set(0, 0.012, -0.085); foot.add(heel);
      const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.1), mat('#e8e4dc', { roughness: 0.7 })); tongue.position.set(0, 0.045, 0.06); foot.add(tongue);
      knee.add(foot); hip.add(knee);
      return { hip: hip, knee: knee, foot: foot };
    }
    const L = makeLeg(-1), R = makeLeg(1);
    root.add(L.hip, R.hip);

    // ---------- 骨盆 ----------
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.19, 0.21), pantsM); pelvis.position.y = 0.97; root.add(pelvis);
    const pelvisTop = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.175, 0.12, 12), pantsM); pelvisTop.scale.z = 0.64; pelvisTop.position.y = 1.05; root.add(pelvisTop);

    // ---------- 躯干 ----------
    const torso = new THREE.Group(); torso.position.y = 1.02;
    const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.158, 0.2, 16), shirtM); abdomen.scale.z = 0.64; abdomen.position.y = 0.08; abdomen.castShadow = true; torso.add(abdomen);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.208, 0.166, 0.36, 16), shirtM); chest.scale.z = 0.62; chest.position.y = 0.36; chest.castShadow = true; torso.add(chest);
    // 胸肌/背部起伏
    if (!cfg.tee) for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), shirtM); p.scale.set(1.1, 0.78, 0.34); p.position.set(0.074 * sx, 0.43, 0.092); torso.add(p); }
    // 肩
    for (const sx of [-1, 1]) { const sh = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 10), sleeveM); sh.scale.set(1.12, 0.9, 0.94); sh.position.set(0.194 * sx, 0.478, 0); sh.castShadow = true; torso.add(sh); }
    // 衣领
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.098, 0.04, 14), shirtD); collar.position.y = 0.558; torso.add(collar);
    // 腰带 + 带扣
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.18, 0.055, 12), beltM); belt.scale.z = 0.66; belt.position.y = -0.015; torso.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.02), metalM); buckle.position.set(0, -0.015, 0.118); torso.add(buckle);
    if (cfg.tee) {
      const tm = mat(cfg.tee, { roughness: 0.9 });
      const tee = new THREE.Mesh(new THREE.CylinderGeometry(0.213, 0.176, 0.25, 16, 1, true, -1.02, 2.04), tm);
      tee.scale.z = 0.635; tee.position.set(0, 0.375, 0.0); torso.add(tee);
      const hem = new THREE.Mesh(new THREE.TorusGeometry(0.176, 0.007, 5, 20, 2.04), tm);
      hem.rotation.set(Math.PI / 2, 0, Math.PI / 2 - 1.02); hem.position.set(0, 0.252, 0.0); hem.scale.set(1, 0.635, 1); torso.add(hem);
      const vneck = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.022, 10), tm);
      vneck.position.set(0, 0.492, 0.06); vneck.rotation.x = 0.4; torso.add(vneck);
    }
    if (cfg.hood) { const hd = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), shirtD); hd.scale.set(1.25, 0.62, 0.8); hd.position.set(0, 0.56, -0.12); torso.add(hd); }

    // 脖子与头
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.1, 10), skinM); neck.position.y = 0.63; torso.add(neck);
    const headG = new THREE.Group(); headG.position.y = 0.74;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.116, 16, 14), skinM); skull.scale.set(0.93, 1.1, 1.0); skull.position.y = 0.02; skull.castShadow = true; headG.add(skull);
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), skinM); jaw.scale.set(1.0, 0.8, 0.95); jaw.position.set(0, -0.07, 0.03); headG.add(jaw);
    // 鼻子
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.026, 0.055, 8), skinD); nose.position.set(0, -0.004, 0.116); nose.rotation.x = 0.42; headG.add(nose);
    // 面部贴图补丁（覆盖前额到下巴的球面区域）
    {
      const faceMat = new THREE.MeshStandardMaterial({ map: makeFaceTexture(cfg.skin, cfg.hair, !!cfg.beard), roughness: 0.68, metalness: 0.02, transparent: true, depthWrite: false });
      const face = new THREE.Mesh(new THREE.SphereGeometry(0.1185, 26, 22, Math.PI * 0.5 - 0.78, 1.56, 0.8, 1.72), faceMat);
      face.position.y = 0.02; face.scale.set(0.93, 1.1, 1.0); face.renderOrder = 2; headG.add(face);
    }
    // 耳朵 / 眼镜
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), skinD); ear.scale.set(0.45, 1.0, 0.7); ear.position.set(0.108 * sx, 0.015, -0.005); headG.add(ear);
      if (cfg.glasses) {
        const gm = mat('#14161c', { roughness: 0.3 });
        const gl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.032, 0.012), gm); gl.position.set(0.046 * sx, 0.036, 0.112); headG.add(gl);
      }
    }
    if (cfg.glasses) { const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.008, 0.01), mat('#14161c', { roughness: 0.3 })); bridge.position.set(0, 0.04, 0.114); headG.add(bridge); }
    // 发型
    const st = cfg.style || 'short';
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairM);
    hairCap.position.set(0, 0.028, -0.01); hairCap.rotation.x = -0.16; headG.add(hairCap);
    if (st === 'long') {
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.3, 0.075), hairM); back.position.set(0, -0.06, -0.085); headG.add(back);
      for (const sx of [-1, 1]) { const side = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.2, 0.12), hairM); side.position.set(0.1 * sx, -0.04, -0.02); headG.add(side); }
    } else if (st === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), hairM); bun.position.set(0, 0.125, -0.075); headG.add(bun);
    } else if (st === 'buzz') {
      hairCap.scale.set(0.99, 0.92, 0.99); hairCap.position.y = 0.04;
    }
    if (cfg.hat) {
      const hm = mat(cfg.hat, { roughness: 0.7 });
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.127, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), hm); cap.position.y = 0.055; headG.add(cap);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.03, 14), hm); band.position.y = 0.062; headG.add(band);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.018, 14, 1, false, -1.1, 2.2), hm); brim.position.set(0, 0.05, 0.1); brim.rotation.x = 0.12; brim.scale.set(1.05, 1, 1.5); headG.add(brim);
    }
    torso.add(headG);

    // ---------- 手臂 ----------
    function makeArm(sx) {
      const arm = new THREE.Group(); arm.position.set(0.216 * sx, 0.474, 0);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.046, 0.29, 12), sleeveM); upper.position.y = -0.15; upper.castShadow = true; arm.add(upper);
      const elbow = new THREE.Group(); elbow.position.y = -0.295;
      const eCap = new THREE.Mesh(new THREE.SphereGeometry(0.047, 10, 8), forearmM); elbow.add(eCap);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.037, 0.26, 12), forearmM); fore.position.y = -0.14; fore.castShadow = true; elbow.add(fore);
      if (cfg.longSleeve) { const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.035, 10), shirtD); cuff.position.y = -0.25; elbow.add(cuff); }
      const hand = new THREE.Group(); hand.position.y = -0.28;
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.085, 0.042), skinM); palm.position.y = -0.045; hand.add(palm);
      const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.06, 0.04), skinM); fingers.position.set(0, -0.105, 0.012); fingers.rotation.x = -0.4; hand.add(fingers);
      const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.05, 0.03), skinD); thumb.position.set(-0.04 * sx, -0.055, 0.03); thumb.rotation.z = 0.5 * sx; hand.add(thumb);
      elbow.add(hand); arm.add(elbow);
      return { arm: arm, elbow: elbow, hand: hand };
    }
    const AL = makeArm(-1), AR = makeArm(1);
    torso.add(AL.arm, AR.arm);
    root.add(torso);

    root.userData = {
      legL: L.hip, legR: R.hip, kneeL: L.knee, kneeR: R.knee, footL: L.foot, footR: R.foot,
      armL: AL.arm, armR: AR.arm, elbowL: AL.elbow, elbowR: AR.elbow, handL: AL.hand, handR: AR.hand,
      torso: torso, headG: headG, gun: null, muzzle: new THREE.Vector3(), baseTorsoY: 1.02, height: 1.84, phase: Math.random() * 6,
    };
    if (cfg.gun) NC.setHumanWeapon(root, cfg.weapon || 'pistol');
    return root;
  };

  // ---------------- 武器（枪管沿手部局部 -Y，即前臂方向） ----------------
  NC.buildGun = function (kind) {
    if (NC.Assets3D && NC.Assets3D.buildGun3D) {
      const g3 = NC.Assets3D.buildGun3D(kind);
      if (g3) return g3;
    }
    const g = new THREE.Group();
    const metal = mat('#262a33', { roughness: 0.32, metalness: 0.85 });
    const metalD = mat('#14161b', { roughness: 0.5, metalness: 0.5 });
    const gripM = mat('#1b1c21', { roughness: 0.85 });
    const wood = mat('#6b4426', { roughness: 0.7 });
    let muzzleY = -0.24;
    if (kind === 'rpg') {
      // 火箭筒：发射筒 + 握把 + 瞄具 + 外露弹头
      const tubeM = mat('#3d4a36', { roughness: 0.6, metalness: 0.35 });
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.92, 12), tubeM); tube.position.set(0, -0.2, 0.02); g.add(tube);
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.056, 0.16, 12), metalD); bell.position.set(0, -0.68, 0.02); g.add(bell);
      const rear = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.075, 0.14, 12), metalD); rear.position.set(0, 0.3, 0.02); g.add(rear);
      const war = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.26, 12), mat('#5a6b46', { roughness: 0.5, metalness: 0.3 })); war.rotation.x = Math.PI; war.position.set(0, -0.86, 0.02); g.add(war);
      const sight = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.05), metalD); sight.position.set(0, -0.02, 0.085); g.add(sight);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.055), gripM); grip.position.set(0, 0.02, -0.05); grip.rotation.x = -0.22; g.add(grip);
      const grip2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.055), gripM); grip2.position.set(0, -0.3, -0.045); g.add(grip2);
      muzzleY = -0.98;
    } else if (kind === 'grenade') {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), mat('#3f4d33', { roughness: 0.55, metalness: 0.35 })); body.scale.set(1, 1.18, 1); body.position.set(0, -0.05, 0.02); g.add(body);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.05, 8), metalD); cap.position.set(0, 0.04, 0.02); g.add(cap);
      const pin = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 10), metal); pin.position.set(0.03, 0.05, 0.02); pin.rotation.y = 0.6; g.add(pin);
      muzzleY = -0.06;
    } else if (kind === 'smg') {
      const rec = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.36, 0.068), metal); rec.position.set(0, -0.12, 0.02); g.add(rec);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 8), metalD); barrel.position.set(0, -0.38, 0.02); g.add(barrel);
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.2, 0.05), metalD); mag.position.set(0, -0.06, -0.055); mag.rotation.x = 0.16; g.add(mag);
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.045), metalD); stock.position.set(0, 0.1, -0.05); g.add(stock);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.11, 0.05), gripM); grip.position.set(0, 0.05, 0.015); grip.rotation.x = -0.2; g.add(grip);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.07), metalD); guard.position.set(0, -0.02, 0.02); g.add(guard);
      muzzleY = -0.48;
    } else if (kind === 'shotgun') {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.62, 10), metal); barrel.position.set(0, -0.3, 0.035); g.add(barrel);
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.5, 8), metalD); tube.position.set(0, -0.26, 0.0); g.add(tube);
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.16, 0.062), wood); pump.position.set(0, -0.28, 0.02); g.add(pump);
      const rec = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.2, 0.078), metal); rec.position.set(0, -0.02, 0.03); g.add(rec);
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.075), wood); stock.position.set(0, 0.15, -0.045); stock.rotation.x = 0.22; g.add(stock);
      muzzleY = -0.62;
    } else {
      const slide = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.2, 0.06), metal); slide.position.set(0, -0.12, 0.02); g.add(slide);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.056), metalD); frame.position.set(0, -0.015, 0.02); g.add(frame);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8), metalD); barrel.position.set(0, -0.235, 0.02); g.add(barrel);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.13, 0.062), gripM); grip.position.set(0, 0.045, -0.035); grip.rotation.x = 0.24; g.add(grip);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.018, 0.06), metalD); guard.position.set(0, -0.05, 0.02); g.add(guard);
      muzzleY = -0.265;
    }
    g.position.set(0, -0.085, 0.035);
    g.userData.muzzleY = muzzleY;
    return g;
  };
  NC.setHumanWeapon = function (h, kind) {
    const u = h.userData;
    if (u.gun) { if (u.gun.parent) u.gun.parent.remove(u.gun); u.gun = null; }
    if (!kind) { u.muzzle.set(0, 0, 0); return null; }
    const g = NC.buildGun(kind);
    u.handR.add(g);
    u.gun = g; u.muzzle.set(0, g.position.y + g.userData.muzzleY, g.position.z);
    return g;
  };

  // ---------------- 姿态：行走 / 奔跑 / 瞄准（双手持枪） ----------------
  NC.poseHuman = function (h, phase, amt, opt) {
    const u = h.userData; opt = opt || {};
    const sw = Math.sin(phase), cw = Math.cos(phase);
    const aim = !!opt.aim, run = !!opt.run;
    if (aim) {
      const m = Math.max(0.35, amt);
      // 右手持枪前伸、左手托住右手（向身体中线收拢）；长枪左臂前伸托护木
      if (opt.long) {
        u.armR.rotation.x = -1.38; u.armR.rotation.z = -0.3; u.elbowR.rotation.x = -0.24;
        u.armL.rotation.x = -1.52; u.armL.rotation.z = 0.42; u.elbowL.rotation.x = -0.26;
      } else {
        u.armR.rotation.x = -1.44; u.armR.rotation.z = -0.36; u.elbowR.rotation.x = -0.14;
        u.armL.rotation.x = -1.34; u.armL.rotation.z = 0.6; u.elbowL.rotation.x = -0.62;
      }
      u.legL.rotation.x = -0.18 * m - sw * 0.3 * amt; u.legR.rotation.x = 0.14 * m + sw * 0.3 * amt;
      u.kneeL.rotation.x = 0.2 + Math.max(0, Math.sin(phase + 0.8)) * 0.5 * amt;
      u.kneeR.rotation.x = 0.22 + Math.max(0, -Math.sin(phase + 0.8)) * 0.5 * amt;
      u.torso.rotation.y = 0.24; u.torso.rotation.x = (opt.lean || 0) + 0.05;
      u.torso.position.y = u.baseTorsoY + Math.abs(cw) * 0.025 * amt - 0.015;
      u.headG.rotation.x = -u.torso.rotation.x * 0.6; u.headG.rotation.y = -0.2;
      return;
    }
    const hipA = (run ? 0.98 : 0.56) * amt, kneeA = (run ? 1.5 : 0.8) * amt;
    const armA = (run ? 0.9 : 0.46) * amt, elb = run ? 1.2 : 0.3;
    u.legL.rotation.x = -sw * hipA; u.legR.rotation.x = sw * hipA;
    u.kneeL.rotation.x = 0.05 + Math.max(0, Math.sin(phase + 0.9)) * kneeA;
    u.kneeR.rotation.x = 0.05 + Math.max(0, Math.sin(phase + 0.9 + Math.PI)) * kneeA;
    u.armL.rotation.x = sw * armA; u.armR.rotation.x = -sw * armA;
    u.armL.rotation.z = -0.1 - (run ? 0.06 : 0); u.armR.rotation.z = 0.1 + (run ? 0.06 : 0);
    u.elbowL.rotation.x = -(elb + Math.max(0, -sw) * 0.4 * amt);
    u.elbowR.rotation.x = -(elb + Math.max(0, sw) * 0.4 * amt);
    u.torso.rotation.y = sw * 0.1 * amt;
    u.torso.rotation.x = (opt.lean || 0) + amt * (run ? 0.1 : 0.025);
    u.torso.position.y = u.baseTorsoY + Math.abs(cw) * 0.035 * amt - (run ? 0.025 * amt : 0);
    u.headG.rotation.x = -u.torso.rotation.x * 0.75; u.headG.rotation.y = -u.torso.rotation.y * 0.85;
  };

  // ---------------- 车辆建模（参数化放样车身：曲面车壳 + 轮拱切口 + 溜背座舱 + 精细轮毂/灯组） ----------------
  // 局部 +Z 为车头，车轮触地 y=0
  NC.CAR_SPECS = {
    sedan: {
      name: '城市轿车', l: 4.55, w: 1.84, wr: 0.335, vmax: 46, acc: 24, grip: 7.6, hp: 100, axF: 1.36, axR: -1.34,
      body: { bot: 0.24, belt: 0.94, roof: 1.44, zRr: -0.86, zRf: 0.1, zGr: -1.6, zGf: 1.02, trunkZ: -2.14, trunkY: 0.97, hoodZ: 2.04, hoodY: 0.92, noseZ: 2.27, noseY: 0.8 },
    },
    sport: {
      name: '霓虹跑车', l: 4.6, w: 1.92, wr: 0.35, vmax: 64, acc: 36, grip: 9.6, hp: 90, axF: 1.38, axR: -1.36, spoiler: true,
      body: { bot: 0.2, belt: 0.84, roof: 1.22, zRr: -0.76, zRf: 0.02, zGr: -1.52, zGf: 0.92, trunkZ: -2.12, trunkY: 0.9, hoodZ: 2.06, hoodY: 0.82, noseZ: 2.3, noseY: 0.68 },
    },
    suv: {
      name: '越野 SUV', l: 4.75, w: 1.96, wr: 0.42, vmax: 40, acc: 22, grip: 7.0, hp: 130, axF: 1.42, axR: -1.4,
      body: { bot: 0.34, belt: 1.12, roof: 1.74, zRr: -1.9, zRf: 0.42, zGr: -2.2, zGf: 1.06, trunkZ: -2.28, trunkY: 1.14, hoodZ: 2.16, hoodY: 1.1, noseZ: 2.37, noseY: 0.94 },
    },
    taxi: {
      name: '黄色出租车', l: 4.55, w: 1.84, wr: 0.335, vmax: 44, acc: 23, grip: 7.6, hp: 100, axF: 1.36, axR: -1.34, taxi: true,
      body: { bot: 0.24, belt: 0.94, roof: 1.44, zRr: -0.86, zRf: 0.1, zGr: -1.6, zGf: 1.02, trunkZ: -2.14, trunkY: 0.97, hoodZ: 2.04, hoodY: 0.92, noseZ: 2.27, noseY: 0.8 },
    },
    police: {
      name: '警车', l: 4.8, w: 1.88, wr: 0.35, vmax: 56, acc: 34, grip: 8.8, hp: 140, axF: 1.42, axR: -1.4, police: true,
      body: { bot: 0.24, belt: 0.94, roof: 1.45, zRr: -0.94, zRf: 0.12, zGr: -1.68, zGf: 1.06, trunkZ: -2.28, trunkY: 0.98, hoodZ: 2.14, hoodY: 0.93, noseZ: 2.4, noseY: 0.82 },
    },
    moto: {
      name: '霓虹摩托', l: 2.25, w: 0.82, wr: 0.31, vmax: 60, acc: 34, grip: 8.4, hp: 110, axF: 0.74, axR: -0.72, moto: true, body: null,
    },
    tank: {
      name: '主战坦克', l: 7.4, w: 3.5, wr: 0.68, vmax: 17, acc: 8.5, grip: 7.5, hp: 900, axF: 2.2, axR: -2.2, tank: true, body: null,
    },
    apc: {
      name: '装甲运兵车', l: 6.3, w: 2.65, wr: 0.52, vmax: 32, acc: 17, grip: 8.2, hp: 420, axF: 1.9, axR: -1.9, apc: true, body: null,
    },
    pickup: {
      name: '皮卡货车', l: 5.2, w: 1.96, wr: 0.39, vmax: 43, acc: 22, grip: 7.6, hp: 145, axF: 1.6, axR: -1.6, body: null,
    },
    bus: {
      name: '城市公交', l: 10.4, w: 2.5, wr: 0.48, vmax: 26, acc: 11, grip: 6.2, hp: 230, axF: 3.1, axR: -3.1, body: null,
    },
    ambulance: {
      name: '急救车', l: 5.5, w: 2.12, wr: 0.41, vmax: 40, acc: 20, grip: 7.4, hp: 160, axF: 1.75, axR: -1.75, body: null,
    },
  };

  function pw(pts, z) {
    if (z <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      if (z <= pts[i][0]) {
        const a = pts[i - 1], c = pts[i];
        return a[1] + (c[1] - a[1]) * ((z - a[0]) / Math.max(1e-6, c[0] - a[0]));
      }
    }
    return pts[pts.length - 1][1];
  }
  function sm01(t) { t = NC.clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function taperPts(S) {
    const b = S.body, hz = S.l / 2;
    return [[-hz, 0.83], [-hz + 0.17, 0.95], [-hz + 0.52, 1.0], [b.trunkZ, 1.0], [b.hoodZ, 0.985], [b.noseZ - 0.05, 0.935], [hz, 0.82]]
      .map(function (p) { return [NC.clamp(p[0], -hz, hz), p[1]]; })
      .sort(function (a, c) { return a[0] - c[0]; });
  }
  function topPts(S) {
    const b = S.body, hz = S.l / 2;
    return [[-hz, b.trunkY - 0.07], [b.trunkZ, b.trunkY], [b.zGr, b.belt + 0.025], [b.zGf, b.belt + 0.04], [b.hoodZ, b.hoodY], [b.noseZ, b.noseY], [hz, b.noseY - 0.075]]
      .map(function (p) { return [NC.clamp(p[0], -hz, hz), p[1]]; })
      .sort(function (a, c) { return a[0] - c[0]; });
  }
  // 车身横截面放样站位：轮拱处底边上抬形成真实轮拱切口
  function bodyStations(S) {
    const b = S.body, hz = S.l / 2, W = S.w, ar = S.wr + 0.072;
    const tp = taperPts(S), top = topPts(S);
    const zs = [];
    for (let z = -hz; z < hz; z += 0.115) zs.push(z);
    zs.push(hz);
    for (let w = 0; w < 2; w++) {
      const ax = w ? S.axR : S.axF;
      for (let z = ax - ar; z <= ax + ar + 1e-6; z += 0.058) if (z > -hz + 0.05 && z < hz - 0.05) zs.push(z);
    }
    zs.sort(function (a, c) { return a - c; });
    const zz = [zs[0]];
    for (let i = 1; i < zs.length; i++) if (zs[i] - zz[zz.length - 1] > 0.024) zz.push(zs[i]);
    const out = [];
    for (let i = 0; i < zz.length; i++) {
      const z = zz[i], yT = pw(top, z);
      let yB = b.bot + 0.055 * sm01((Math.abs(z) - (hz - 0.44)) / 0.44);
      for (let w = 0; w < 2; w++) {
        const dz = z - (w ? S.axR : S.axF);
        if (Math.abs(dz) < ar) yB = Math.max(yB, S.wr + Math.sqrt(Math.max(0, ar * ar - dz * dz)));
      }
      yB = Math.min(yB, yT - 0.08);
      const wm = W / 2 * pw(tp, z);
      out.push({ z: z, yB: yB, yT: yT, wB: wm, wT: wm, n: 4.8 });
    }
    return out;
  }
  // 座舱（玻璃罩）：下宽上窄的内倾（tumblehome）+ 前后风挡斜面
  function cabinStations(S) {
    const b = S.body, W = S.w, tp = taperPts(S);
    const zs = [];
    for (let i = 0; i <= 16; i++) zs.push(b.zGr + (b.zGf - b.zGr) * i / 16);
    zs.push(b.zRr, b.zRf); zs.sort(function (a, c) { return a - c; });
    const out = [];
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i];
      if (i > 0 && z - zs[i - 1] < 0.012) continue;
      let t;
      if (z <= b.zRr) t = sm01((z - b.zGr) / Math.max(0.02, b.zRr - b.zGr));
      else if (z >= b.zRf) t = sm01((b.zGf - z) / Math.max(0.02, b.zGf - b.zRf));
      else t = 1;
      const crown = 0.016 * Math.sin(Math.PI * NC.clamp((z - b.zRr) / Math.max(0.02, b.zRf - b.zRr), 0, 1));
      const wm = W / 2 * pw(tp, z);
      const yEnd = b.belt + 0.012;
      const yRoof = b.roof - 0.02 + crown;
      out.push({ z: z, yB: b.belt - 0.04, yT: yEnd + (yRoof - yEnd) * t, wB: wm * (0.80 + 0.065 * t), wT: wm * (0.80 - 0.10 * t), n: 3.1 });
    }
    return out;
  }
  // 车顶盖（车漆）
  function roofStations(S) {
    const b = S.body, W = S.w, tp = taperPts(S), out = [];
    const z0 = b.zRr - 0.03, z1 = b.zRf + 0.03, n = 8;
    for (let i = 0; i <= n; i++) {
      const z = z0 + (z1 - z0) * i / n;
      const t = NC.clamp((z - b.zRr) / Math.max(0.02, b.zRf - b.zRr), 0, 1);
      const crown = 0.014 * Math.sin(Math.PI * t);
      const wm = W / 2 * pw(tp, z);
      out.push({ z: z, yB: b.roof - 0.075, yT: b.roof + 0.012 + crown, wB: wm * 0.748, wT: wm * 0.716, n: 2.8 });
    }
    return out;
  }
  // 任意站位处、高度 y 的车身表面半宽（用于贴合放置灯组/饰条/贴花）
  function surfX(st, z, y) {
    let i = 0;
    while (i < st.length - 2 && st[i + 1].z < z) i++;
    const a = st[i], c = st[i + 1] || st[i];
    const t = NC.clamp((z - a.z) / Math.max(1e-5, c.z - a.z), 0, 1);
    const yB = a.yB + (c.yB - a.yB) * t, yT = a.yT + (c.yT - a.yT) * t;
    const wB = a.wB + (c.wB - a.wB) * t, wT = a.wT + (c.wT - a.wT) * t;
    const n = a.n + ((c.n || a.n) - a.n) * t;
    const yc = (yB + yT) / 2, h = Math.max(0.001, (yT - yB) / 2);
    const sy = NC.clamp((y - yc) / h, -1, 1);
    const w = wB + (wT - wB) * (sy * 0.5 + 0.5);
    const su = Math.pow(Math.abs(sy), n / 2);
    const cu = Math.sqrt(Math.max(0, 1 - su * su));
    return w * Math.pow(cu, 2 / n);
  }
  // 放样曲面网格：超椭圆截面沿 Z 扫掠，解析法线（无接缝），可选端盖
  function loftGeo(stations, K, caps) {
    const N = stations.length;
    const pos = [], nor = [], idx = [];
    function ring(s, j) {
      const u = (j % K) / K * Math.PI * 2;
      const cu = Math.cos(u), su = Math.sin(u);
      const e = 2 / (s.n || 4);
      const cx = (cu >= 0 ? 1 : -1) * Math.pow(Math.abs(cu), e);
      const sy = (su >= 0 ? 1 : -1) * Math.pow(Math.abs(su), e);
      const yc = (s.yB + s.yT) / 2, h = (s.yT - s.yB) / 2;
      const w = s.wB + (s.wT - s.wB) * (sy * 0.5 + 0.5);
      return [w * cx, yc + h * sy, s.z];
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) { const p = ring(stations[i], j); pos.push(p[0], p[1], p[2]); }
    for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) {
      const p0 = ring(stations[i], (j - 1 + K) % K), p1 = ring(stations[i], (j + 1) % K);
      const q0 = ring(stations[Math.max(0, i - 1)], j), q1 = ring(stations[Math.min(N - 1, i + 1)], j);
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      const zx = q1[0] - q0[0], zy = q1[1] - q0[1], zz = q1[2] - q0[2];
      let nx = uy * zz - uz * zy, ny = uz * zx - ux * zz, nz = ux * zy - uy * zx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / l, ny / l, nz / l);
    }
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < K; j++) {
      const a = i * K + j, b2 = i * K + (j + 1) % K, c = (i + 1) * K + j, d = (i + 1) * K + (j + 1) % K;
      idx.push(a, b2, d, a, d, c);
    }
    if (caps) {
      for (let e = 0; e < 2; e++) {
        const s = e ? stations[N - 1] : stations[0], base = pos.length / 3;
        pos.push(0, (s.yB + s.yT) / 2, s.z); nor.push(0, 0, e ? 1 : -1);
        for (let j = 0; j < K; j++) {
          const p = ring(s, j);
          pos.push(p[0], p[1], p[2]); nor.push(0, 0, e ? 1 : -1);
        }
        for (let j = 0; j < K; j++) {
          const a = base + 1 + j, b2 = base + 1 + (j + 1) % K;
          if (e) idx.push(base, a, b2); else idx.push(base, b2, a);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setIndex(idx);
    return geo;
  }
  // 倾斜柱体（A/B/C 柱：同时沿 Z 与 X 方向倾斜）
  function pillar(parts, x0, y0, z0, x1, y1, z1, thickX, thickZ) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, len = Math.hypot(dx, dy, dz);
    const rz = -Math.asin(NC.clamp(dx / len, -1, 1));
    const rx = Math.atan2(dz, dy);
    parts.push(placed(new THREE.BoxGeometry(thickX, len, thickZ), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, rx, 0, rz));
  }

  const wheelGeoCache = new Map();
  function tireGeo(wr) {
    const k = 't' + wr;
    if (!wheelGeoCache.has(k)) {
      const parts = [];
      const body = new THREE.CylinderGeometry(wr - 0.012, wr - 0.012, 0.245, 30); body.rotateZ(Math.PI / 2); parts.push({ g: body });
      for (const sx of [-1, 1]) {
        const sh = new THREE.TorusGeometry(wr - 0.038, 0.037, 8, 30); sh.rotateY(Math.PI / 2); sh.translate(sx * 0.106, 0, 0); parts.push({ g: sh });
      }
      wheelGeoCache.set(k, mergeParts(parts));
    }
    return wheelGeoCache.get(k);
  }
  function rimGeo(wr) {
    const k = 'r' + wr;
    if (!wheelGeoCache.has(k)) {
      const parts = [];
      const hub = new THREE.CylinderGeometry(wr * 0.2, wr * 0.2, 0.25, 14); hub.rotateZ(Math.PI / 2); parts.push({ g: hub });
      const cap = new THREE.CylinderGeometry(wr * 0.085, wr * 0.085, 0.27, 12); cap.rotateZ(Math.PI / 2); parts.push({ g: cap });
      for (const sx of [-1, 1]) { const nut = new THREE.CylinderGeometry(wr * 0.13, wr * 0.13, 0.05, 10); nut.rotateZ(Math.PI / 2); nut.translate(sx * 0.125, 0, 0); parts.push({ g: nut }); }
      for (const sx of [-1, 1]) {
        const lip = new THREE.TorusGeometry(wr * 0.70, 0.02, 8, 26); lip.rotateY(Math.PI / 2); lip.translate(sx * 0.112, 0, 0); parts.push({ g: lip });
        // 5 组双辐条
        for (let i = 0; i < 5; i++) {
          const a = i * Math.PI * 2 / 5;
          for (const s2 of [-1, 1]) {
            const sp = new THREE.BoxGeometry(0.05, wr * 0.84, wr * 0.115);
            sp.translate(0, 0, s2 * wr * 0.055);
            parts.push(placed(sp, sx * 0.106, 0, 0, a, 0, 0));
          }
        }
      }
      wheelGeoCache.set(k, mergeParts(parts));
    }
    return wheelGeoCache.get(k);
  }
  function discGeo(wr) {
    const k = 'd' + wr;
    if (!wheelGeoCache.has(k)) {
      const g = new THREE.CylinderGeometry(wr * 0.54, wr * 0.54, 0.035, 20); g.rotateZ(Math.PI / 2);
      wheelGeoCache.set(k, g);
    }
    return wheelGeoCache.get(k);
  }

  // 车牌贴图（蓝牌白字）
  let plateTexCache = null;
  function plateTex() {
    if (plateTexCache) return plateTexCache;
    const c = document.createElement('canvas'); c.width = 256; c.height = 80;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 80); gr.addColorStop(0, '#2a5fc4'); gr.addColorStop(1, '#16409c');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 80);
    g.strokeStyle = '#eef2ff'; g.lineWidth = 4; g.strokeRect(4, 4, 248, 72);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 46px "Microsoft YaHei", Arial, sans-serif';
    g.fillText('湘A·N3ON', 128, 43);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 16;
    plateTexCache = t; return t;
  }
  // 出租车顶灯贴图
  let taxiTexCache = null;
  function taxiSignTex() {
    if (taxiTexCache) return taxiTexCache;
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#fff6c2'); gr.addColorStop(1, '#ffc21a');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#16130a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 40px "Microsoft YaHei", Arial, sans-serif';
    g.fillText('TAXI 出租', 128, 34);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 16;
    taxiTexCache = t; return t;
  }

  // 摩托车（开局赠送的「霓虹摩托」）：水滴油箱 / 桁架车架 / 双碟刹 / 十辐轮毂 / 仪表 / 双排气 / 圆灯日行环
  function makeMoto(color) {
    const S = NC.CAR_SPECS.moto;
    const g = new THREE.Group();
    const paintCol = color === undefined ? 0xff5a2d : color;
    const paint = new THREE.MeshPhysicalMaterial({ color: paintCol, roughness: 0.22, metalness: 0.45, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.7 });
    const stripe = new THREE.MeshPhysicalMaterial({ color: 0x1b2028, roughness: 0.3, metalness: 0.35, clearcoat: 0.9, envMapIntensity: 1.3 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.72, metalness: 0.35 });
    const seatM = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.94, metalness: 0.02 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x0d0e11, roughness: 0.95, metalness: 0.0 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd6dae2, roughness: 0.11, metalness: 0.96, envMapIntensity: 1.95 });
    const alloy = new THREE.MeshStandardMaterial({ color: 0x9ba3af, roughness: 0.26, metalness: 0.9, envMapIntensity: 1.2 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x3d424a, roughness: 0.5, metalness: 0.8 });
    const disc = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.36, metalness: 0.88, envMapIntensity: 1.2 });
    const engineM = new THREE.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.5, metalness: 0.72 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x101d2c, roughness: 0.06, metalness: 0.25, transparent: true, opacity: 0.58, envMapIntensity: 1.8, depthWrite: false });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, emissive: 0xfff2d0, emissiveIntensity: 2.8, roughness: 0.18, metalness: 0.3 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x5c0c14, emissive: 0xff1a28, emissiveIntensity: 1.8, roughness: 0.3 });
    const amber = new THREE.MeshStandardMaterial({ color: 0xd48a18, emissive: 0xffb030, emissiveIntensity: 0.9, roughness: 0.24 });

    const paintParts = [], stripeParts = [], darkParts = [], seatParts = [], chromeParts = [], headParts = [], tailParts = [], engineParts = [], amberParts = [], glassParts = [];
    const P = (arr, geo, x, y, z, rx, ry, rz, sx, sy, sz) => arr.push(placed(geo, x, y, z, rx, ry, rz, sx, sy, sz));
    const tube = (arr, r, len, x, y0, z0, y1, z1) => arr.push(placedBetween(new THREE.CylinderGeometry(r, r, len, 8), x, y0, z0, y1, z1));

    // 发动机（散热鳍片）+ 桁架车架 + 水箱格栅
    P(engineParts, new THREE.BoxGeometry(0.32, 0.34, 0.42), 0, 0.47, 0.0);
    P(engineParts, new THREE.BoxGeometry(0.26, 0.20, 0.28), 0, 0.63, 0.08);
    for (let i = 0; i < 5; i++) P(chromeParts, new THREE.BoxGeometry(0.36, 0.012, 0.34), 0, 0.40 + i * 0.048, 0.0);
    P(engineParts, new THREE.CylinderGeometry(0.10, 0.10, 0.30, 12), 0, 0.52, 0.25, 0, 0, Math.PI / 2);
    P(darkParts, new THREE.BoxGeometry(0.24, 0.28, 0.05), 0, 0.52, 0.50, 0.22, 0, 0);
    for (let i = 0; i < 5; i++) P(chromeParts, new THREE.BoxGeometry(0.20, 0.01, 0.012), 0, 0.43 + i * 0.045, 0.525);
    tube(darkParts, 0.036, 0.66, 0, 0.56, 0.02, 0.94, 0.46);
    for (const sx of [-1, 1]) {
      tube(chromeParts, 0.018, 0.62, sx * 0.13, 0.34, -0.34, 0.58, 0.06);
      tube(chromeParts, 0.018, 0.58, sx * 0.13, 0.58, 0.06, 0.90, 0.34);
      // 后摇臂 / 后减震（弹簧圈） / 脚踏 / 链条护罩
      P(darkParts, new THREE.BoxGeometry(0.05, 0.08, 0.66), sx * 0.11, 0.36, -0.4);
      P(chromeParts, new THREE.CylinderGeometry(0.022, 0.022, 0.38, 6), sx * 0.13, 0.53, -0.52, 0.42, 0, 0);
      for (let k = 0; k < 5; k++) P(darkParts, new THREE.TorusGeometry(0.034, 0.008, 5, 10), sx * 0.13, 0.44 + k * 0.052, -0.56, Math.PI / 2, 0, 0);
      P(darkParts, new THREE.BoxGeometry(0.09, 0.025, 0.12), sx * 0.24, 0.32, -0.08);
      // 前叉（上段镀铬 + 下段深色 + 防尘套）
      tube(chromeParts, 0.036, 0.70, sx * 0.095, 0.31, 0.74, 0.96, 0.52);
      tube(darkParts, 0.05, 0.33, sx * 0.095, 0.31, 0.74, 0.6, 0.645);
      for (let k = 0; k < 3; k++) P(darkParts, new THREE.CylinderGeometry(0.055, 0.055, 0.025, 8), sx * 0.095, 0.56 + k * 0.04, 0.67 + k * -0.026, 0.62, 0, 0);
      // 排气管 + 消音器（尾段斜切）
      P(chromeParts, new THREE.CylinderGeometry(0.032, 0.032, 0.86, 8), sx * 0.16, 0.33, -0.3, Math.PI / 2 * 0.94, 0, 0);
      P(chromeParts, new THREE.CylinderGeometry(0.064, 0.05, 0.52, 12), sx * 0.19, 0.43, -0.72, Math.PI / 2 * 0.96, 0, 0);
      P(darkParts, new THREE.CylinderGeometry(0.044, 0.044, 0.02, 10), sx * 0.19, 0.45, -0.98, Math.PI / 2 * 0.96, 0, 0);
      // 车把 / 握把 / 拉杆 / 后视镜
      P(darkParts, new THREE.CylinderGeometry(0.032, 0.032, 0.14, 8), sx * 0.33, 1.05, 0.46, 0, 0, Math.PI / 2);
      P(chromeParts, new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6), sx * 0.33, 1.14, 0.46, 0, 0, sx * -0.5);
      P(chromeParts, new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), sx * 0.26, 1.03, 0.49, 0, 0, sx * 0.4);
      P(darkParts, new THREE.BoxGeometry(0.14, 0.08, 0.026), sx * 0.39, 1.24, 0.46);
      // 转向灯（前 / 后）
      P(amberParts, new THREE.BoxGeometry(0.075, 0.032, 0.03), sx * 0.16, 0.86, 0.60);
      P(amberParts, new THREE.BoxGeometry(0.07, 0.03, 0.03), sx * 0.15, 0.72, -0.96);
    }
    // 水滴油箱（双椭球拼合 + 油箱盖 + 侧护板 + 赛车条纹）
    P(paintParts, new THREE.SphereGeometry(1, 20, 14), 0, 0.87, 0.24, 0, 0, 0, 0.215, 0.15, 0.34);
    P(paintParts, new THREE.SphereGeometry(1, 18, 12), 0, 0.83, 0.02, 0, 0, 0, 0.19, 0.13, 0.22);
    P(stripeParts, new THREE.BoxGeometry(0.045, 0.012, 0.44), 0, 1.005, 0.22, -0.08, 0, 0);
    P(chromeParts, new THREE.CylinderGeometry(0.036, 0.04, 0.018, 12), 0, 1.01, 0.34);
    for (const sx of [-1, 1]) {
      P(stripeParts, new THREE.BoxGeometry(0.018, 0.09, 0.24), sx * 0.19, 0.78, 0.18, 0, 0, sx * 0.25);
      P(paintParts, new THREE.BoxGeometry(0.035, 0.24, 0.42), sx * 0.16, 0.60, 0.02, 0, 0, sx * 0.18);
    }
    // 阶梯双座垫 + 尾壳 + 后扶手
    P(seatParts, new THREE.BoxGeometry(0.28, 0.09, 0.34), 0, 0.82, -0.24, -0.04, 0, 0);
    P(seatParts, new THREE.BoxGeometry(0.26, 0.105, 0.30), 0, 0.86, -0.54, -0.06, 0, 0);
    P(stripeParts, new THREE.BoxGeometry(0.24, 0.014, 0.62), 0, 0.875, -0.39, -0.05, 0, 0);
    P(paintParts, new THREE.SphereGeometry(1, 16, 10), 0, 0.82, -0.78, 0, 0, 0, 0.15, 0.09, 0.28);
    P(paintParts, new THREE.BoxGeometry(0.22, 0.11, 0.22), 0, 0.75, -0.96, -0.30, 0, 0);
    for (const sx of [-1, 1]) P(chromeParts, new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), sx * 0.11, 0.85, -0.78, Math.PI / 2, 0, 0);
    // 上下联板 / 车把横管 / 双圆仪表
    P(darkParts, new THREE.BoxGeometry(0.25, 0.05, 0.1), 0, 0.98, 0.51);
    P(chromeParts, new THREE.CylinderGeometry(0.022, 0.022, 0.74, 8), 0, 1.05, 0.46, 0, 0, Math.PI / 2);
    for (const sx of [-1, 1]) {
      P(darkParts, new THREE.CylinderGeometry(0.042, 0.042, 0.03, 12), sx * 0.055, 1.03, 0.54, -0.45, 0, 0);
      P(chromeParts, new THREE.TorusGeometry(0.04, 0.005, 5, 12), sx * 0.055, 1.045, 0.552, -0.45, 0, 0);
    }
    // 圆灯 + 镀铬灯圈 + 日行环 + 熏黑风挡
    P(darkParts, new THREE.CylinderGeometry(0.108, 0.096, 0.16, 18), 0, 0.94, 0.6, Math.PI / 2, 0, 0);
    P(chromeParts, new THREE.TorusGeometry(0.098, 0.012, 6, 18), 0, 0.94, 0.682, 0, 0, 0);
    P(headParts, new THREE.CylinderGeometry(0.088, 0.088, 0.02, 18), 0, 0.94, 0.685, Math.PI / 2, 0, 0);
    P(glassParts, new THREE.BoxGeometry(0.26, 0.18, 0.014), 0, 1.06, 0.56, -0.38, 0, 0);
    // 前后挡泥板（弧形分段）
    for (let i = 0; i < 3; i++) P(paintParts, new THREE.BoxGeometry(0.17, 0.035, 0.20), 0, 0.66 - Math.abs(i - 1) * 0.03, 0.66 + i * 0.15, 0.12 + (i - 1) * 0.22, 0, 0);
    P(paintParts, new THREE.BoxGeometry(0.18, 0.04, 0.48), 0, 0.66, -0.86, -0.35, 0, 0);
    // 尾灯 / 牌照 / 侧撑
    P(tailParts, new THREE.BoxGeometry(0.14, 0.055, 0.04), 0, 0.76, -1.02, -0.22, 0, 0);
    P(darkParts, new THREE.BoxGeometry(0.22, 0.13, 0.025), 0, 0.58, -1.0, -0.28, 0, 0);
    P(chromeParts, new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), -0.16, 0.16, -0.18, 0, 0, 0.48);
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTex(), roughness: 0.42, metalness: 0.2 });
    const pr = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), plateMat); pr.position.set(0, 0.58, -1.015); pr.rotation.set(0.28, Math.PI, 0); g.add(pr);

    // 合并网格
    const mkMesh = (parts, material, shadow) => {
      if (!parts.length) return null;
      const mesh = new THREE.Mesh(mergeParts(parts), material);
      mesh.castShadow = shadow !== false; mesh.receiveShadow = true; g.add(mesh); return mesh;
    };
    mkMesh(paintParts, paint); mkMesh(stripeParts, stripe); mkMesh(darkParts, dark); mkMesh(seatParts, seatM);
    mkMesh(chromeParts, chrome); mkMesh(engineParts, engineM);
    mkMesh(headParts, headMat, false); mkMesh(tailParts, tailMat, false); mkMesh(amberParts, amber, false);
    mkMesh(glassParts, glass, false);

    // 车轮（细胎 + 十辐轮毂 + 通风碟刹 + 卡钳）
    function makeWheel(z, w) {
      const r = S.wr, wg = new THREE.Group(); wg.position.set(0, r, z);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.008, r - 0.008, w, 28), rubber); tire.rotation.z = Math.PI / 2; tire.castShadow = true; wg.add(tire);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.014, 22), alloy); rim.rotation.z = Math.PI / 2; wg.add(rim);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(r * 0.62, 0.012, 6, 22), chrome); lip.rotation.y = Math.PI / 2; lip.position.x = w * 0.5 + 0.008; wg.add(lip);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.2, w + 0.07, 12), steel); hub.rotation.z = Math.PI / 2; wg.add(hub);
      for (let i = 0; i < 10; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, r * 1.18, 0.026), alloy); sp.rotation.x = i * Math.PI / 10; wg.add(sp); }
      const rotor = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.46, r * 0.46, 0.012, 20), disc); rotor.rotation.z = Math.PI / 2; rotor.position.x = -w * 0.5 - 0.012; wg.add(rotor);
      const cal = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.07), dark); cal.position.set(-w * 0.5 - 0.02, r * 0.22, -r * 0.32); wg.add(cal);
      g.add(wg); return wg;
    }
    const rearW = makeWheel(S.axR, 0.15), frontW = makeWheel(S.axF, 0.12);

    const blob = NC.makeBlob(0.95, 2.0, 0.55); blob.position.set(0, 0.05, 0); g.add(blob);
    g.userData = { spec: S, wheels: [rearW, frontW], fronts: [frontW], tailMats: [tailMat], headMat: headMat, paint: paint, lightBar: null, type: 'moto', blob: blob };
    return g;
  }

  // 主战坦克（军队 6★ 出动 / 可抢来驾驶）：履带 + 装甲车体 + 可旋转炮塔 + 120mm 炮管
  function makeTank(color) {
    const S = NC.CAR_SPECS.tank;
    const g = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({ color: color === undefined ? 0x55613f : color, roughness: 0.74, metalness: 0.28, envMapIntensity: 0.8 });
    const armor2 = new THREE.MeshStandardMaterial({ color: 0x404a30, roughness: 0.8, metalness: 0.25 });
    const trackM = new THREE.MeshStandardMaterial({ color: 0x1b1d18, roughness: 0.96, metalness: 0.08 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x3a4034, roughness: 0.6, metalness: 0.6 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x101110, roughness: 0.95 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x0c141c, roughness: 0.15, metalness: 0.7 });
    const redM = new THREE.MeshBasicMaterial({ color: 0xc8202a, toneMapped: false });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, emissive: 0xfff2d0, emissiveIntensity: 2.6, roughness: 0.2 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x4a0c10, emissive: 0xff1a20, emissiveIntensity: 1.5, roughness: 0.3 });
    const parts = [], darkParts = [], trackParts = [], steelParts = [], headParts = [], tailParts = [], redParts = [];
    const P = (arr, geo, x, y, z, rx, ry, rz, sx, sy, sz) => arr.push(placed(geo, x, y, z, rx, ry, rz, sx, sy, sz));
    // 履带（两侧）+ 负重轮
    for (const sx of [-1, 1]) {
      P(trackParts, new THREE.BoxGeometry(0.66, 1.02, 7.05), sx * 1.44, 0.64, 0);
      P(trackParts, new THREE.BoxGeometry(0.74, 0.16, 7.25), sx * 1.44, 1.17, 0);
      for (let i = 0; i < 6; i++) P(darkParts, new THREE.CylinderGeometry(0.36, 0.36, 0.7, 14), sx * 1.44, 0.48, -2.75 + i * 1.1, 0, 0, Math.PI / 2);
      P(darkParts, new THREE.CylinderGeometry(0.42, 0.42, 0.7, 14), sx * 1.44, 0.84, 3.05, 0, 0, Math.PI / 2);
      P(darkParts, new THREE.CylinderGeometry(0.42, 0.42, 0.7, 14), sx * 1.44, 0.84, -3.05, 0, 0, Math.PI / 2);
      // 侧裙板
      P(parts, new THREE.BoxGeometry(0.12, 0.5, 5.4), sx * 1.82, 1.36, 0);
      P(parts, new THREE.BoxGeometry(0.1, 0.3, 1.2), sx * 1.84, 1.32, 2.1);
    }
    // 车体
    P(parts, new THREE.BoxGeometry(2.55, 0.72, 6.6), 0, 1.05, 0);
    P(parts, new THREE.BoxGeometry(3.34, 0.6, 5.9), 0, 1.6, -0.1);
    P(parts, new THREE.BoxGeometry(3.34, 0.16, 2.0), 0, 1.5, 3.0, -0.62, 0, 0);            // 首上斜装甲
    P(parts, new THREE.BoxGeometry(2.6, 0.5, 0.16), 0, 1.62, 3.62, 0.35, 0, 0);            // 首下
    P(darkParts, new THREE.BoxGeometry(3.1, 0.22, 1.7), 0, 1.98, -2.0);                      // 发动机舱盖
    for (let i = 0; i < 5; i++) P(darkParts, new THREE.BoxGeometry(0.36, 0.08, 1.3), -1.1 + i * 0.55, 2.11, -2.05);
    for (const sx of [-1, 1]) {
      P(parts, new THREE.BoxGeometry(0.36, 0.42, 1.3), sx * 1.86, 1.78, -0.8);             // 侧储物箱
      P(darkParts, new THREE.BoxGeometry(0.5, 0.5, 0.5), sx * 1.86, 1.5, 0.9);
      P(darkParts, new THREE.CylinderGeometry(0.24, 0.24, 0.9, 12), sx * 1.15, 1.95, -2.9, Math.PI / 2, 0, 0); // 尾部油桶
      P(headParts, new THREE.CylinderGeometry(0.15, 0.15, 0.12, 12), sx * 1.28, 1.86, 2.98, Math.PI / 2, 0, 0);
      P(tailParts, new THREE.BoxGeometry(0.3, 0.14, 0.06), sx * 1.3, 1.72, -3.32);
      P(steelParts, new THREE.BoxGeometry(0.12, 0.2, 0.3), sx * 0.85, 0.98, 3.42);         // 拖钩
    }
    // 炮塔
    const turret = new THREE.Group(); turret.position.set(0, 2.0, -0.25); g.add(turret);
    const tp = [], td = [], ts = [];
    const TP = (arr, geo, x, y, z, rx, ry, rz, sx, sy, sz) => arr.push(placed(geo, x, y, z, rx, ry, rz, sx, sy, sz));
    TP(tp, new THREE.CylinderGeometry(1.22, 1.45, 0.5, 20), 0, 0.25, 0);
    TP(tp, new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.42, 0, 0, 0, 0, 1.2, 0.56, 1.42);
    TP(tp, new THREE.BoxGeometry(1.0, 0.46, 0.7), 0, 0.42, 1.25);                          // 炮盾
    TP(td, new THREE.BoxGeometry(0.7, 0.06, 0.5), 0.42, 0.66, -0.35, 0, 0, 0);            // 舱盖
    TP(tp, new THREE.CylinderGeometry(0.42, 0.46, 0.26, 14), -0.48, 0.86, -0.42);         // 车长塔
    TP(td, new THREE.CylinderGeometry(0.3, 0.3, 0.05, 14), -0.48, 1.0, -0.42);
    TP(ts, new THREE.BoxGeometry(0.08, 0.08, 0.9), -0.48, 1.12, 0.05);                    // 高射机枪
    TP(ts, new THREE.CylinderGeometry(0.03, 0.03, 0.7, 8), -0.48, 1.16, 0.4, Math.PI / 2, 0, 0);
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 2; k++) TP(td, new THREE.CylinderGeometry(0.075, 0.075, 0.32, 8), sx * (1.25 + k * 0.2), 0.42, 0.5 - k * 0.15, 0.5, 0, sx * 0.35);
      TP(redParts, new THREE.BoxGeometry(0.34, 0.34, 0.04), sx * 1.12, 0.36, -0.55, 0, Math.PI / 2, Math.PI / 4);
    }
    TP(td, new THREE.CylinderGeometry(0.025, 0.025, 2.2, 6), 0.75, 1.3, -0.85);           // 天线
    TP(td, new THREE.BoxGeometry(0.3, 0.12, 0.08), 0.3, 0.62, 1.2);                        // 观瞄镜
    const tm = new THREE.Mesh(mergeParts(tp), paint); tm.castShadow = true; tm.receiveShadow = true; turret.add(tm);
    const td2 = new THREE.Mesh(mergeParts(td), armor2); td2.castShadow = true; turret.add(td2);
    const ts2 = new THREE.Mesh(mergeParts(ts), steel); ts2.castShadow = true; turret.add(ts2);
    // 炮管（可后坐）
    const barrel = new THREE.Group(); barrel.position.set(0, 0.42, 1.5); turret.add(barrel);
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.12, 4.5, 14), paint); b1.rotation.x = Math.PI / 2; b1.position.set(0, 0, 2.25); b1.castShadow = true; barrel.add(b1);
    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.42, 14), armor2); b2.rotation.x = Math.PI / 2; b2.position.set(0, 0, 4.45); barrel.add(b2);
    const b3 = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.3, 14), armor2); b3.rotation.x = Math.PI / 2; b3.position.set(0, 0, 1.1); barrel.add(b3);
    // 合并
    const mk = (arr, material, shadow) => { if (!arr.length) return null; const mesh = new THREE.Mesh(mergeParts(arr), material); mesh.castShadow = shadow !== false; mesh.receiveShadow = true; g.add(mesh); return mesh; };
    mk(parts, paint); mk(darkParts, armor2); mk(trackParts, trackM); mk(steelParts, steel); mk(headParts, headMat, false); mk(tailParts, tailMat, false); mk(redParts, redM, false);
    const blob = NC.makeBlob(4.4, 8.6, 0.62); blob.position.set(0, 0.05, 0); g.add(blob);
    g.userData = { spec: S, wheels: [], fronts: [], tailMats: [tailMat], headMat: headMat, paint: paint, lightBar: null, type: 'tank', blob: blob, turret: turret, barrel: barrel, muzzle: new THREE.Vector3(0, 0.42, 4.75) };
    return g;
  }

  // 装甲运兵车（军队 6★ 运兵）：六轮装甲车 + 顶部机枪
  function makeApc(color) {
    const S = NC.CAR_SPECS.apc;
    const g = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({ color: color === undefined ? 0x4c5739 : color, roughness: 0.76, metalness: 0.26, envMapIntensity: 0.8 });
    const armor2 = new THREE.MeshStandardMaterial({ color: 0x39422c, roughness: 0.82, metalness: 0.22 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x101110, roughness: 0.95 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x0c141c, roughness: 0.15, metalness: 0.7 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x343a30, roughness: 0.6, metalness: 0.6 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, emissive: 0xfff2d0, emissiveIntensity: 2.6, roughness: 0.2 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x4a0c10, emissive: 0xff1a20, emissiveIntensity: 1.5, roughness: 0.3 });
    const parts = [], darkParts = [], steelParts = [], headParts = [], tailParts = [];
    const P = (arr, geo, x, y, z, rx, ry, rz, sx, sy, sz) => arr.push(placed(geo, x, y, z, rx, ry, rz, sx, sy, sz));
    // 车体
    P(parts, new THREE.BoxGeometry(2.35, 1.25, 5.4), 0, 1.28, 0);
    P(parts, new THREE.BoxGeometry(2.35, 0.18, 1.6), 0, 1.5, 3.15, -0.78, 0, 0);
    P(parts, new THREE.BoxGeometry(2.2, 0.9, 0.16), 0, 1.25, -2.85, 0.3, 0, 0);
    P(parts, new THREE.BoxGeometry(2.42, 0.14, 5.1), 0, 1.96, -0.15);
    P(darkParts, new THREE.BoxGeometry(2.0, 0.16, 1.3), 0, 2.06, -1.3);
    for (const sx of [-1, 1]) {
      P(darkParts, new THREE.BoxGeometry(0.05, 0.34, 0.7), sx * 1.19, 1.56, 0.7);           // 观察窗
      P(darkParts, new THREE.BoxGeometry(0.05, 0.3, 0.6), sx * 1.19, 1.56, -0.3);
      P(darkParts, new THREE.BoxGeometry(0.06, 0.5, 1.1), sx * 1.2, 1.34, 1.75);            // 侧门
      P(parts, new THREE.BoxGeometry(0.3, 0.3, 1.2), sx * 1.3, 1.12, 0.3);                  // 踏板
      P(headParts, new THREE.CylinderGeometry(0.13, 0.13, 0.1, 10), sx * 0.86, 1.6, 2.86, Math.PI / 2, 0, 0);
      P(tailParts, new THREE.BoxGeometry(0.26, 0.14, 0.06), sx * 1.0, 1.5, -2.92);
      // 车轮
      for (let i = 0; i < 3; i++) P(darkParts, new THREE.CylinderGeometry(0.52, 0.52, 0.42, 16), sx * 1.16, 0.52, -1.95 + i * 1.95, 0, 0, Math.PI / 2);
      for (let i = 0; i < 3; i++) P(steelParts, new THREE.CylinderGeometry(0.24, 0.24, 0.46, 10), sx * 1.16, 0.52, -1.95 + i * 1.95, 0, 0, Math.PI / 2);
    }
    // 顶部机枪塔
    const turret = new THREE.Group(); turret.position.set(0, 2.03, 0.35); g.add(turret);
    const tp = [];
    tp.push(placed(new THREE.CylinderGeometry(0.55, 0.62, 0.28, 14), 0, 0.14, 0));
    tp.push(placed(new THREE.BoxGeometry(0.6, 0.42, 0.5), 0, 0.44, 0.15));
    const tmesh = new THREE.Mesh(mergeParts(tp), paint); tmesh.castShadow = true; turret.add(tmesh);
    const barrel = new THREE.Group(); barrel.position.set(0, 0.46, 0.3); turret.add(barrel);
    const mg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.3, 8), steel); mg.rotation.x = Math.PI / 2; mg.position.set(0, 0, 0.65); barrel.add(mg);
    const blob = NC.makeBlob(3.4, 7.4, 0.62); blob.position.set(0, 0.05, 0); g.add(blob);
    const mk = (arr, material, shadow) => { if (!arr.length) return null; const mesh = new THREE.Mesh(mergeParts(arr), material); mesh.castShadow = shadow !== false; mesh.receiveShadow = true; g.add(mesh); return mesh; };
    mk(parts, paint); mk(darkParts, armor2); mk(steelParts, steel); mk(headParts, headMat, false); mk(tailParts, tailMat, false);
    g.userData = { spec: S, wheels: [], fronts: [], tailMats: [tailMat], headMat: headMat, paint: paint, lightBar: null, type: 'apc', blob: blob, turret: turret, barrel: barrel, muzzle: new THREE.Vector3(0, 0.46, 1.6) };
    return g;
  }

  NC.makeCar = function (type, color) {
    if (NC.Assets3D && NC.Assets3D.isReady && NC.Assets3D.isReady()) {
      const g3 = NC.Assets3D.makeCar3D(type, color, false);
      if (g3) return g3;
    }
    if (type === 'moto') return makeMoto(color);
    if (type === 'tank') return makeTank(color);
    if (type === 'apc') return makeApc(color);
    let S = NC.CAR_SPECS[type] || NC.CAR_SPECS.sedan;
    if (!S.body) S = NC.CAR_SPECS.sedan; // 精模未就绪时用车体型兜底，避免初始化崩溃
    const b = S.body, hz = S.l / 2, W = S.w;
    const g = new THREE.Group();
    const isTaxi = !!S.taxi, isPolice = !!S.police, isSport = !!S.spoiler, isSUV = type === 'suv';
    const paintCol = isTaxi ? 0xf2b81e : isPolice ? 0xf2f4f8 : (color === undefined ? 0xc9ced6 : color);
    const paint = new THREE.MeshPhysicalMaterial({ color: paintCol, roughness: 0.27, metalness: 0.5, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.6 });
    const blackPaint = new THREE.MeshPhysicalMaterial({ color: 0x14161b, roughness: 0.3, metalness: 0.45, clearcoat: 0.9, clearcoatRoughness: 0.06, envMapIntensity: 1.3 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x0a1420, roughness: 0.03, metalness: 0.92, clearcoat: 1.0, clearcoatRoughness: 0.02, envMapIntensity: 1.5, transparent: true, opacity: 0.87 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x131519, roughness: 0.85, metalness: 0.1 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x0e0f12, roughness: 0.94, metalness: 0.0 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd4d8e0, roughness: 0.14, metalness: 0.96, envMapIntensity: 1.8 });
    const alloy = new THREE.MeshStandardMaterial({ color: 0x9ba3ae, roughness: 0.3, metalness: 0.85, envMapIntensity: 1.05 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.48, metalness: 0.75 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, emissive: 0xfff2d0, emissiveIntensity: 2.8, roughness: 0.18, metalness: 0.3 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x5c0c14, emissive: 0xff1a28, emissiveIntensity: 1.6, roughness: 0.3 });

    const paintParts = [], trimParts = [], chromeParts = [], glassParts = [], headParts = [], tailParts = [], blackParts = [];
    const P = (arr, geo, x, y, z, rx, ry, rz, sx, sy, sz) => arr.push(placed(geo, x, y, z, rx, ry, rz, sx, sy, sz));

    // ---------- 车壳 ----------
    const BSt = bodyStations(S), CSt = cabinStations(S), RSt = roofStations(S);
    paintParts.push({ g: loftGeo(BSt, 22, true) });
    glassParts.push({ g: loftGeo(CSt, 20, true) });
    (isPolice ? blackParts : paintParts).push({ g: loftGeo(RSt, 20, true) });

    // ---------- 座舱立柱 / 窗框 ----------
    const beltY = b.belt + 0.03;
    const bMidZ = (b.zRr + b.zRf) / 2 + 0.04;
    for (const sx of [-1, 1]) {
      // A 柱
      pillar(paintParts, sx * (surfX(CSt, b.zGf - 0.05, beltY) - 0.008), beltY, b.zGf - 0.05, sx * (surfX(CSt, b.zRf + 0.035, b.roof - 0.04) - 0.006), b.roof - 0.04, b.zRf + 0.035, 0.07, 0.11);
      // C 柱
      pillar(paintParts, sx * (surfX(CSt, b.zGr + 0.05, beltY) - 0.008), beltY, b.zGr + 0.05, sx * (surfX(CSt, b.zRr - 0.035, b.roof - 0.04) - 0.006), b.roof - 0.04, b.zRr - 0.035, 0.085, 0.13);
      // B 柱（黑色）
      pillar(blackParts, sx * (surfX(CSt, bMidZ, beltY) - 0.004), beltY, bMidZ, sx * (surfX(CSt, bMidZ, b.roof - 0.05) - 0.002), b.roof - 0.05, bMidZ, 0.05, 0.085);
      // 窗下沿镀铬饰条
      const trimX = surfX(CSt, (b.zGr + b.zGf) / 2, beltY + 0.012);
      P(chromeParts, new THREE.BoxGeometry(0.022, 0.02, b.zGf - b.zGr - 0.1), sx * (trimX + 0.01), beltY + 0.01, (b.zGr + b.zGf) / 2);
      // 侧裙
      P(trimParts, new THREE.BoxGeometry(0.055, 0.085, S.axF - S.axR - 0.94), sx * (W / 2 - 0.045), b.bot + 0.045, (S.axF + S.axR) / 2);
      // 门把手
      P(chromeParts, new THREE.BoxGeometry(0.03, 0.032, 0.16), sx * (W / 2 - 0.004), b.belt - 0.11, bMidZ - 0.42);
      P(chromeParts, new THREE.BoxGeometry(0.03, 0.032, 0.16), sx * (W / 2 - 0.004), b.belt - 0.11, bMidZ + 0.42);
    }

    // ---------- 后视镜 ----------
    for (const sx of [-1, 1]) {
      const mx = surfX(CSt, b.zGf - 0.02, b.belt + 0.1);
      P(paintParts, new THREE.BoxGeometry(0.17, 0.095, 0.11), sx * (mx + 0.1), b.belt + 0.095, b.zGf + 0.02);
      P(trimParts, new THREE.BoxGeometry(0.07, 0.035, 0.07), sx * (mx + 0.015), b.belt + 0.06, b.zGf + 0.02);
      P(chromeParts, new THREE.BoxGeometry(0.012, 0.07, 0.085), sx * (mx + 0.188), b.belt + 0.095, b.zGf + 0.02);
    }

    // ---------- 车头 ----------
    const capF0 = b.bot + 0.06, capF1 = b.noseY - 0.075;
    const fy = (t) => capF0 + (capF1 - capF0) * t;
    // 格栅（黑色格栅 + 镀铬横条）
    const grY = fy(0.72), grH = Math.min(0.15, (capF1 - capF0) * 0.34), grW = W * 0.4;
    P(trimParts, new THREE.BoxGeometry(grW, grH, 0.06), 0, grY, hz - 0.005);
    for (let i = 0; i < 3; i++) P(chromeParts, new THREE.BoxGeometry(grW - 0.03, 0.014, 0.07), 0, grY - grH * 0.3 + i * grH * 0.3, hz + 0.004);
    P(chromeParts, new THREE.BoxGeometry(grW + 0.03, 0.018, 0.075), 0, grY + grH / 2, hz + 0.002);
    // 下进气口 + 前唇
    P(trimParts, new THREE.BoxGeometry(W * 0.68, grH * 0.8, 0.06), 0, fy(0.2), hz - 0.006);
    P(trimParts, new THREE.BoxGeometry(W * 0.86, 0.035, 0.12), 0, b.bot + 0.045, hz + 0.02);
    // 大灯总成：深色灯腔 + 日行灯带 + 透镜
    const hlY = b.noseY - 0.062, hlX = W * 0.255;
    for (const sx of [-1, 1]) {
      P(trimParts, new THREE.BoxGeometry(0.4, 0.125, 0.09), sx * hlX, hlY, hz - 0.02, 0, sx * 0.3, 0);
      P(headParts, new THREE.BoxGeometry(0.34, 0.026, 0.05), sx * (hlX + 0.006), hlY + 0.035, hz + 0.02, 0, sx * 0.3, 0);
      P(headParts, new THREE.BoxGeometry(0.13, 0.068, 0.055), sx * (W * 0.185), hlY - 0.012, hz + 0.022, 0, sx * 0.2, 0);
      // 雾灯区
      P(trimParts, new THREE.BoxGeometry(0.16, 0.07, 0.05), sx * (W * 0.34), fy(0.16), hz + 0.0, 0, sx * 0.34, 0);
    }
    // ---------- 车尾 ----------
    const capR0 = b.bot + 0.06, capR1 = b.trunkY - 0.07;
    const ry2 = (t) => capR0 + (capR1 - capR0) * t;
    const tlY = ry2(0.78);
    const tlHalf = surfX(BSt, -hz, tlY) * 0.95;
    // 贯穿式尾灯 + 两侧灯组
    P(tailParts, new THREE.BoxGeometry(tlHalf * 1.78, 0.042, 0.03), 0, tlY, -hz - 0.006);
    for (const sx of [-1, 1]) {
      P(tailParts, new THREE.BoxGeometry(0.2, 0.095, 0.05), sx * (tlHalf - 0.1), tlY, -hz - 0.003);
      P(trimParts, new THREE.BoxGeometry(0.24, 0.125, 0.04), sx * (tlHalf - 0.1), tlY, -hz + 0.008);
    }
    // 后保险杠下护板 + 排气
    P(trimParts, new THREE.BoxGeometry(W * 0.7, Math.min(0.16, (capR1 - capR0) * 0.3), 0.06), 0, ry2(0.16), -hz + 0.004);
    for (const sx of [-1, 1]) P(chromeParts, new THREE.CylinderGeometry(0.042, 0.048, 0.13, 12), sx * W * 0.27, b.bot + 0.085, -hz - 0.03, Math.PI / 2, 0, 0);
    // 车牌
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTex(), roughness: 0.42, metalness: 0.2 });
    const pf = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.14), plateMat); pf.position.set(0, fy(0.45), hz + 0.048); g.add(pf);
    const pr = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.14), plateMat); pr.position.set(0, ry2(0.46), -hz - 0.02); pr.rotation.y = Math.PI; g.add(pr);
    P(trimParts, new THREE.BoxGeometry(0.46, 0.16, 0.02), 0, fy(0.45), hz + 0.038);
    P(trimParts, new THREE.BoxGeometry(0.46, 0.16, 0.02), 0, ry2(0.46), -hz - 0.012);

    // ---------- 内饰（透过玻璃可见） ----------
    {
      const cabW = W * 0.74;
      P(trimParts, new THREE.BoxGeometry(cabW, 0.13, 0.32), 0, b.belt + 0.03, b.zGf - 0.28);
      for (const sx of [-1, 1]) {
        P(trimParts, new THREE.BoxGeometry(0.44, 0.14, 0.46), sx * 0.36, b.belt + 0.06, b.zRf - 0.36);
        P(trimParts, new THREE.BoxGeometry(0.44, 0.56, 0.12), sx * 0.36, b.belt + 0.33, b.zRf - 0.62, -0.16, 0, 0);
        P(trimParts, new THREE.BoxGeometry(0.24, 0.14, 0.09), sx * 0.36, b.roof - 0.16, b.zRf - 0.58);
      }
      P(trimParts, new THREE.BoxGeometry(cabW * 0.86, 0.14, 0.42), 0, b.belt + 0.06, b.zRr + 0.32);
      P(trimParts, new THREE.BoxGeometry(cabW * 0.86, 0.5, 0.12), 0, b.belt + 0.3, b.zRr + 0.12, -0.18, 0, 0);
      const sw = new THREE.TorusGeometry(0.15, 0.022, 6, 16);
      P(trimParts, sw, -0.36, b.belt + 0.19, b.zGf - 0.5, -0.42, 0, 0);
      // 中控屏微光
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.14), new THREE.MeshBasicMaterial({ color: 0x2a6f8f, toneMapped: false }));
      scr.position.set(0.02, b.belt + 0.13, b.zGf - 0.44); scr.rotation.x = -0.3; scr.rotation.y = Math.PI; g.add(scr);
    }

    // ---------- 轮拱内衬（黑色半圆筒，遮住轮拱内空腔） ----------
    const wellMat = new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: 0.96, side: THREE.DoubleSide });
    const wx = W / 2 - 0.135;
    for (const p of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const wz = p[1] > 0 ? S.axF : S.axR;
      const well = new THREE.Mesh(new THREE.CylinderGeometry(S.wr + 0.062, S.wr + 0.062, 0.3, 16, 1, true, 0, Math.PI), wellMat);
      well.rotation.z = Math.PI / 2; well.position.set(p[0] * (wx - 0.11), S.wr, wz); g.add(well);
    }

    // 车顶鲨鱼鳍天线
    P(trimParts, new THREE.BoxGeometry(0.035, 0.085, 0.17), 0, b.roof + 0.062, b.zRr + 0.24, 0.62, 0, 0);

    // ---------- 车型专属件 ----------
    if (isSport) {
      // 尾翼（翼片 + 双支架 + 端板）
      P(paintParts, new THREE.BoxGeometry(W * 0.86, 0.035, 0.3), 0, b.trunkY + 0.27, -hz + 0.3, -0.08, 0, 0);
      for (const sx of [-1, 1]) {
        P(paintParts, new THREE.BoxGeometry(0.055, 0.24, 0.15), sx * 0.55, b.trunkY + 0.14, -hz + 0.31);
        P(trimParts, new THREE.BoxGeometry(0.03, 0.13, 0.34), sx * (W * 0.43), b.trunkY + 0.28, -hz + 0.3);
      }
      // 引擎盖散热口
      for (const sx of [-1, 1]) P(trimParts, new THREE.BoxGeometry(0.3, 0.02, 0.26), sx * 0.36, b.hoodY + 0.006, b.hoodZ - 0.36, -0.03, 0, 0);
      // 侧裙扰流
      for (const sx of [-1, 1]) P(trimParts, new THREE.BoxGeometry(0.05, 0.05, S.axF - S.axR - 1.05), sx * (W / 2 - 0.03), b.bot + 0.02, (S.axF + S.axR) / 2);
    }
    if (isSUV) {
      // 车顶行李架
      for (const sx of [-1, 1]) {
        P(trimParts, new THREE.BoxGeometry(0.05, 0.055, b.zRf - b.zRr + 0.1), sx * (W * 0.33), b.roof + 0.06, (b.zRf + b.zRr) / 2);
        for (const zz of [b.zRr + 0.35, b.zRf - 0.35]) P(trimParts, new THREE.BoxGeometry(0.055, 0.06, 0.1), sx * (W * 0.33), b.roof + 0.025, zz);
      }
      // 前后护杠
      P(trimParts, new THREE.BoxGeometry(W * 0.82, 0.12, 0.1), 0, b.bot + 0.035, hz - 0.02);
      P(trimParts, new THREE.BoxGeometry(W * 0.82, 0.12, 0.1), 0, b.bot + 0.035, -hz + 0.02);
      // 轮眉黑色护板
      for (const sx of [-1, 1]) for (const az of [S.axF, S.axR]) {
        const arch = new THREE.TorusGeometry(S.wr + 0.078, 0.03, 6, 20, Math.PI);
        P(trimParts, arch, sx * (W / 2 - 0.01), S.wr, az, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      }
    }
    if (isPolice) {
      // 黑白涂装：引擎盖 / 行李箱盖为黑色（贴合曲面的薄壳）
      const hoodCov = [];
      for (let i = 0; i <= 6; i++) {
        const z = b.zGf + 0.1 + (b.hoodZ - 0.03 - (b.zGf + 0.1)) * i / 6;
        const yT = pw(topPts(S), z), wm = W / 2 * pw(taperPts(S), z);
        hoodCov.push({ z: z, yB: yT - 0.05, yT: yT + 0.009, wB: wm * 0.9, wT: wm * 0.86, n: 4.6 });
      }
      blackParts.push({ g: loftGeo(hoodCov, 18, true) });
      const trunkCov = [];
      for (let i = 0; i <= 5; i++) {
        const z = -hz + 0.07 + (b.zGr - 0.1 - (-hz + 0.07)) * i / 5;
        const yT = pw(topPts(S), z), wm = W / 2 * pw(taperPts(S), z);
        trunkCov.push({ z: z, yB: yT - 0.05, yT: yT + 0.009, wB: wm * 0.9, wT: wm * 0.86, n: 4.6 });
      }
      blackParts.push({ g: loftGeo(trunkCov, 18, true) });
      // 警灯
      P(trimParts, new THREE.BoxGeometry(1.14, 0.055, 0.28), 0, b.roof + 0.07, (b.zRr + b.zRf) / 2 - 0.05);
      const redM = new THREE.MeshBasicMaterial({ color: 0xff2233, toneMapped: false });
      const blueM = new THREE.MeshBasicMaterial({ color: 0x2266ff, toneMapped: false });
      const rL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.24), redM); rL.position.set(-0.29, b.roof + 0.16, (b.zRr + b.zRf) / 2 - 0.05); g.add(rL);
      const bL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.24), blueM); bL.position.set(0.29, b.roof + 0.16, (b.zRr + b.zRf) / 2 - 0.05); g.add(bL);
      g.userData.lightBar = { redM: redM, blueM: blueM };
    }
    if (isTaxi) {
      // 出租车顶灯
      const sideM = new THREE.MeshBasicMaterial({ color: 0xffd84a, toneMapped: false });
      const texM = new THREE.MeshBasicMaterial({ map: taxiSignTex(), toneMapped: false });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.17, 0.26), [sideM, sideM, sideM, sideM, texM, texM]);
      sign.position.set(0, b.roof + 0.135, (b.zRr + b.zRf) / 2); g.add(sign);
      P(trimParts, new THREE.BoxGeometry(0.76, 0.045, 0.34), 0, b.roof + 0.05, (b.zRr + b.zRf) / 2);
    }
    // 警车 / 出租车侧面贴字（贴合车身侧面）
    if (isPolice || isTaxi) {
      const lMat = new THREE.MeshStandardMaterial({ map: isPolice ? NC.tex.policeSide : NC.tex.taxiSide, roughness: 0.4, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const dz = (b.zGr + b.zGf) / 2 + 0.24, dy = b.belt - 0.31;
      const dx = W / 2 - 0.012;
      for (const sx of [-1, 1]) {
        const dec = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.36), lMat);
        dec.position.set(sx * dx, dy, dz); dec.rotation.y = sx * Math.PI / 2;
        g.add(dec);
      }
    }

    // ---------- 组装合并网格 ----------
    const mkMesh = (parts, material, shadow) => {
      if (!parts.length) return null;
      const mesh = new THREE.Mesh(mergeParts(parts), material);
      mesh.castShadow = shadow !== false; mesh.receiveShadow = true; g.add(mesh); return mesh;
    };
    mkMesh(paintParts, paint);
    mkMesh(glassParts, glass);
    mkMesh(trimParts, dark);
    mkMesh(chromeParts, chrome);
    if (blackParts.length) mkMesh(blackParts, isPolice ? blackPaint : dark);
    mkMesh(headParts, headMat, false);
    mkMesh(tailParts, tailMat, false);

    // ---------- 车轮（前轮位置 = 前轴 axF，后轮 = 后轴 axR，与轮拱严格对齐） ----------
    const wheels = [], fronts = [];
    for (const p of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const wg = new THREE.Group(); wg.position.set(p[0] * wx, S.wr, p[1] > 0 ? S.axF : S.axR);
      const tire = new THREE.Mesh(tireGeo(S.wr), rubber); tire.castShadow = true; wg.add(tire);
      const rim = new THREE.Mesh(rimGeo(S.wr), alloy); rim.castShadow = false; wg.add(rim);
      const disc = new THREE.Mesh(discGeo(S.wr), steel); wg.add(disc);
      g.add(wg); wheels.push(wg); if (p[1] > 0) fronts.push(wg);
    }

    // 车底接触阴影
    const blob = NC.makeBlob(W * 1.42, S.l * 1.1, 0.6); blob.position.set(0, 0.05, 0); g.add(blob);
    g.userData = Object.assign({ spec: S, wheels: wheels, fronts: fronts, tailMats: [tailMat], headMat: headMat, paint: paint, lightBar: g.userData.lightBar || null, type: type, blob: blob }, {});
    return g;
  };

  NC.Particles = function (scene, max) {
    this.max = max; this.list = [];
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    for (let i = 0; i < max; i++) { this.pos[i * 3 + 1] = -999; }
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.35, 'rgba(255,255,255,0.7)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.PointsMaterial({ size: 0.75, map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.layers.set(2);
    scene.add(this.points);
    // 弹道拖尾（线段池）
    this.maxStreak = 96; this.streaks = [];
    const sg = new THREE.BufferGeometry();
    this.sPos = new Float32Array(this.maxStreak * 6); this.sCol = new Float32Array(this.maxStreak * 6);
    for (let i = 0; i < this.maxStreak; i++) { this.sPos[i * 6 + 1] = this.sPos[i * 6 + 4] = -999; }
    sg.setAttribute('position', new THREE.BufferAttribute(this.sPos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(this.sCol, 3));
    this.streakMesh = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.streakMesh.frustumCulled = false;
    this.streakMesh.layers.set(2);
    scene.add(this.streakMesh);
  };
  NC.Particles.prototype.add = function (o) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push(Object.assign({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0.5, max: 0.5, r: 1, g: 1, b: 1, grav: 0, drag: 1.5, pow: 1 }, o, { max: o.life || 0.5 }));
  };
  NC.Particles.prototype.update = function (dt) {
    const L = this.list, pos = this.pos, col = this.col;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      p.life -= dt;
      if (p.life <= 0) { L.splice(i, 1); continue; }
      p.vy -= p.grav * dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vz *= k; if (p.grav === 0) p.vy *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03) { p.y = 0.03; p.vy = Math.abs(p.vy) * 0.3; }
    }
    const n = Math.min(L.length, this.max);
    for (let i = 0; i < n; i++) {
      const p = L[L.length - 1 - i];
      const f = Math.pow(p.life / p.max, p.pow);
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      col[i * 3] = p.r * f; col[i * 3 + 1] = p.g * f; col[i * 3 + 2] = p.b * f;
    }
    for (let i = n; i < this.max; i++) { pos[i * 3 + 1] = -999; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
    // 弹道拖尾
    const S = this.streaks;
    for (let i = S.length - 1; i >= 0; i--) { S[i].life -= dt; if (S[i].life <= 0) S.splice(i, 1); }
    const nS = Math.min(S.length, this.maxStreak);
    for (let i = 0; i < nS; i++) {
      const st = S[S.length - 1 - i], f = Math.max(0, st.life / st.max), o = i * 6;
      this.sPos[o] = st.x0; this.sPos[o + 1] = st.y0; this.sPos[o + 2] = st.z0; this.sPos[o + 3] = st.x1; this.sPos[o + 4] = st.y1; this.sPos[o + 5] = st.z1;
      this.sCol[o] = st.r * f; this.sCol[o + 1] = st.g * f; this.sCol[o + 2] = st.b * f;
      this.sCol[o + 3] = st.r * f * 0.15; this.sCol[o + 4] = st.g * f * 0.15; this.sCol[o + 5] = st.b * f * 0.15;
    }
    for (let i = nS; i < this.maxStreak; i++) {
      const o = i * 6;
      this.sPos[o] = 0; this.sPos[o + 1] = -999; this.sPos[o + 2] = 0; this.sPos[o + 3] = 0; this.sPos[o + 4] = -999; this.sPos[o + 5] = 0;
      this.sCol[o] = this.sCol[o + 1] = this.sCol[o + 2] = this.sCol[o + 3] = this.sCol[o + 4] = this.sCol[o + 5] = 0;
    }
    this.streakMesh.geometry.attributes.position.needsUpdate = true;
    this.streakMesh.geometry.attributes.color.needsUpdate = true;
  };
  NC.Particles.prototype.streak = function (x0, y0, z0, x1, y1, z1, c) {
    if (this.streaks.length >= this.maxStreak) this.streaks.shift();
    this.streaks.push({ x0: x0, y0: y0, z0: z0, x1: x1, y1: y1, z1: z1, r: c[0], g: c[1], b: c[2], life: 0.085, max: 0.085 });
  };
  NC.Particles.prototype.impact = function (x, y, z, nx, ny, nz, c, dust) {
    c = c || [1, 0.82, 0.5];
    const n = dust ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const s = NC.rand(1.5, 6);
      this.add({ x: x, y: y, z: z, vx: nx * s * 0.4 + NC.rand(-3, 3), vy: NC.rand(0.5, 4), vz: nz * s * 0.4 + NC.rand(-3, 3), life: NC.rand(0.15, 0.42), r: c[0], g: c[1], b: c[2], grav: 13, drag: 1.4, pow: 1.3 });
    }
    if (dust) for (let i = 0; i < 3; i++) this.add({ x: x + NC.rand(-0.1, 0.1), y: y + NC.rand(-0.1, 0.1), z: z + NC.rand(-0.1, 0.1), vx: NC.rand(-0.7, 0.7), vy: NC.rand(0.2, 1.2), vz: NC.rand(-0.7, 0.7), life: NC.rand(0.4, 0.8), r: 0.42, g: 0.4, b: 0.38, grav: 0, drag: 1.6, pow: 1.5 });
  };
  NC.Particles.prototype.blood = function (x, y, z, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = NC.rand(1, 4.5);
      this.add({ x: x, y: y, z: z, vx: Math.cos(a) * s, vy: NC.rand(0.5, 3), vz: Math.sin(a) * s, life: NC.rand(0.18, 0.4), r: 0.85, g: 0.08, b: 0.06, grav: 15, drag: 1.2, pow: 1.1 });
    }
  };
  NC.Particles.prototype.shell = function (x, y, z, rx, rz) {
    const s = NC.rand(1.6, 2.8);
    this.add({ x: x, y: y, z: z, vx: rx * s + NC.rand(-0.4, 0.4), vy: NC.rand(1.6, 2.6), vz: rz * s + NC.rand(-0.4, 0.4), life: 0.75, r: 0.95, g: 0.72, b: 0.3, grav: 12, drag: 0.6, pow: 0.6 });
  };
  NC.Particles.prototype.sparks = function (x, y, z, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = NC.rand(2, 9);
      this.add({ x, y, z, vx: Math.cos(a) * s, vy: NC.rand(1, 5), vz: Math.sin(a) * s, life: NC.rand(0.2, 0.5), r: 1, g: 0.7, b: 0.25, grav: 14, drag: 1.2, pow: 1.3 });
    }
  };
  NC.Particles.prototype.smoke = function (x, y, z, s) {
    this.add({ x, y, z, vx: NC.rand(-0.6, 0.6) * s, vy: NC.rand(0.8, 1.8), vz: NC.rand(-0.6, 0.6) * s, life: NC.rand(0.6, 1.1), r: 0.32, g: 0.33, b: 0.38, grav: 0, drag: 1.2, pow: 1.6 });
  };
  NC.Particles.prototype.darkSmoke = function (x, y, z) {
    this.add({ x: x + NC.rand(-0.4, 0.4), y, z: z + NC.rand(-0.4, 0.4), vx: NC.rand(-0.4, 0.4), vy: NC.rand(1.5, 3), vz: NC.rand(-0.4, 0.4), life: NC.rand(1.2, 2.2), r: 0.22, g: 0.2, b: 0.22, grav: 0, drag: 0.8, pow: 1.4 });
  };
  NC.Particles.prototype.fire = function (x, y, z) {
    this.add({ x: x + NC.rand(-0.5, 0.5), y, z: z + NC.rand(-0.5, 0.5), vx: NC.rand(-0.5, 0.5), vy: NC.rand(2, 4.5), vz: NC.rand(-0.5, 0.5), life: NC.rand(0.3, 0.6), r: 1, g: 0.45, b: 0.1, grav: -2, drag: 0.6, pow: 1.2 });
  };
  NC.Particles.prototype.explosion = function (x, y, z) {
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2, s = NC.rand(3, 16), up = NC.rand(2, 12);
      this.add({ x, y, z, vx: Math.cos(a) * s, vy: up, vz: Math.sin(a) * s, life: NC.rand(0.4, 1.1), r: 1, g: NC.rand(0.35, 0.75), b: 0.15, grav: 6, drag: 1.6, pow: 1.4 });
    }
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2, s = NC.rand(1, 7);
      this.add({ x, y: y + 0.5, z, vx: Math.cos(a) * s, vy: NC.rand(2, 7), vz: Math.sin(a) * s, life: NC.rand(1.2, 2.4), r: 0.25, g: 0.22, b: 0.22, grav: 0, drag: 1.0, pow: 1.2 });
    }
  };
  NC.Particles.prototype.muzzle = function (x, y, z, dx, dz) {
    dx = dx || 0; dz = dz || 1;
    for (let i = 0; i < 7; i++) {
      const s = NC.rand(2, 9);
      this.add({ x: x, y: y, z: z, vx: dx * s + NC.rand(-1.6, 1.6), vy: NC.rand(-0.8, 1.8), vz: dz * s + NC.rand(-1.6, 1.6), life: NC.rand(0.04, 0.1), r: 1, g: 0.82, b: 0.42, grav: 0, drag: 5, pow: 0.8 });
    }
    this.add({ x: x + dx * 0.2, y: y, z: z + dz * 0.2, life: 0.07, r: 1, g: 0.95, b: 0.75, grav: 0, drag: 0, pow: 0.3 });
  };
  NC.Particles.prototype.tracer = function (x, y, z, c) {
    this.add({ x, y, z, life: 0.07, r: c[0], g: c[1], b: c[2], grav: 0, drag: 0, pow: 0.4 });
  };
  NC.Particles.prototype.ring = function (x, y, z, r, g, b, n) {
    for (let i = 0; i < (n || 14); i++) {
      const a = i / (n || 14) * Math.PI * 2;
      this.add({ x: x + Math.cos(a) * 1.2, y, z: z + Math.sin(a) * 1.2, vx: Math.cos(a) * 4, vy: NC.rand(1, 3), vz: Math.sin(a) * 4, life: 0.5, r, g, b, grav: 3, drag: 1.5, pow: 1.2 });
    }
  };
})(window.NC);

/* 星城长沙 3D — 真实城市 1:1 世界生成（数据源：OpenStreetMap，见 citydata.js）
   建筑轮廓/高度、道路、湘江与湖泊、绿地、铁路、招牌、地名全部按真实经纬度投影（1 单位 = 1 米） */
(function (NC) {
  'use strict';
  const PI = Math.PI;
  const CS = NC.CS;
  const C = window.NC_CITY;
  // 西侧扩到梅溪湖（js/meixihu.js 追加的数据，x 最远约 -10260）
  NC.BOUNDS = { x0: -10260, x1: 4480, z0: -3945, z1: 3945 };
  NC.WORLD_LIMIT = 10260;

  // 道路等级：宽度(m) 与颜色（cls 0 高速,1 trunk,2 primary,3 secondary,4 tertiary,5 residential,6 service,7 pedestrian,8 footway,9 link）
  const ROAD = [
    { w: 16, col: [0.185, 0.19, 0.205], y: 0.072 },
    { w: 14, col: [0.19, 0.195, 0.21], y: 0.068 },
    { w: 12, col: [0.195, 0.2, 0.215], y: 0.064 },
    { w: 10, col: [0.185, 0.19, 0.205], y: 0.060 },
    { w: 8, col: [0.18, 0.185, 0.2], y: 0.056 },
    { w: 6, col: [0.17, 0.175, 0.19], y: 0.052 },
    { w: 4, col: [0.16, 0.165, 0.18], y: 0.048 },
    { w: 5.5, col: [0.3, 0.27, 0.24], y: 0.054 },
    { w: 2.6, col: [0.28, 0.27, 0.24], y: 0.045 },
    { w: 6, col: [0.19, 0.195, 0.21], y: 0.062 },
  ];
  // 收敛后的真实街面店招色板：暖白/米黄灯箱、酒红/墨绿/茶色字牌为主，少量低饱和霓虹点缀，告别大片黑底荧光粉蓝
  // day / night 为相对 litI 的自发光倍率（Env.reg 内部会乘以 base=litI）
  const SIGN_STYLES = [
    { bg: '#efe8da', fg: '#2b2622', lit: true, litI: 0.3, day: 1.0, night: 2.7 },
    { bg: '#f4e7cb', fg: '#a82c1e', lit: true, litI: 0.3, day: 1.0, night: 2.5 },
    { bg: '#174d52', fg: '#f6e6b8', glow: '#f6e6b8', softGlow: true, lit: true, litI: 0.26, day: 0.85, night: 2.5 },
    { bg: '#8a231b', fg: '#fff1d6', lit: true, litI: 0.3, day: 1.0, night: 2.5 },
    { bg: '#2b241d', fg: '#f4d08a', glow: '#f4d08a', softGlow: true, lit: true, litI: 0.26, day: 0.85, night: 2.2 },
    { bg: '#d99a35', fg: '#261c14', lit: true, litI: 0.28, day: 0.95, night: 2.4 },
    { bg: '#216647', fg: '#f2fbf0', lit: true, litI: 0.3, day: 1.0, night: 2.4 },
    { bg: '#1b1622', fg: '#ff7a9e', glow: '#ff7a9e', softGlow: true, lit: true, litI: 0.28, day: 0.9, night: 2.1 },
  ];

  // ============================================================ 基础工具
  function hashf(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function lenOf(r) { let L = 0; for (let i = 4; i < r.length; i += 2) L += Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]); return L; }
  function bboxOf(pts, off) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = off; i < pts.length; i += 2) { const x = pts[i], z = pts[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    return { x0: x0, x1: x1, z0: z0, z1: z1 };
  }
  // 点是否在扁平数组多边形内（off 为起点偏移）
  function pip(x, z, a, off) {
    off = off || 0;
    let inside = false;
    const n = (a.length - off) >> 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = a[off + i * 2], zi = a[off + i * 2 + 1], xj = a[off + j * 2], zj = a[off + j * 2 + 1];
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
    }
    return inside;
  }
  function polyArea(pts, off) {
    let s = 0; const n = (pts.length - off) >> 1;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; s += pts[off + i * 2] * pts[off + j * 2 + 1] - pts[off + j * 2] * pts[off + i * 2 + 1]; }
    return s / 2;
  }
  function centroidOf(pts, off) {
    let sx = 0, sz = 0; const n = (pts.length - off) >> 1;
    for (let i = 0; i < n; i++) { sx += pts[off + i * 2]; sz += pts[off + i * 2 + 1]; }
    return { x: sx / n, z: sz / n };
  }
  function segDist(px, pz, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    let t = ((px - ax) * dx + (pz - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
  }

  // ============================================================ 立面贴图（256px = 4 列 × 4 层；幕墙 8 × 8）
  // ---------------- G 批：楼上窗户视差室内（Interior Mapping 注入立面材质） ----------------
  const winRoomU = [];
  const winTimeU = { value: 0 };
  NC.syncWindowRoom = function (night) {
    const n = night === undefined ? (NC.Env ? NC.Env.night : 0.8) : night;
    for (let i = 0; i < winRoomU.length; i++) winRoomU[i].value = n;
    winTimeU.value = performance.now() * 0.001;
  };
  function applyWindowRoom(mat, box, isGlass) {
    const uNight = { value: NC.Env ? NC.Env.night : 0.8 };
    winRoomU.push(uNight);
    mat.onBeforeCompile = function (shader) {
      shader.uniforms.uWinNightR = uNight;
      shader.uniforms.uWinTimeR = winTimeU;
      shader.uniforms.uWinBoxR = { value: new THREE.Vector4(box ? box[0] : 0.12, box ? box[1] : 0.2, box ? box[2] : 0.45, 0) };
      mat.customProgramCacheKey = function () { return isGlass ? 'nc-win-para-glass-v3' : 'nc-win-para-v3'; };
      const head = [
        'varying vec3 vWinW; varying vec3 vWinN;',
        'uniform float uWinNightR; uniform float uWinTimeR; uniform vec4 uWinBoxR;',
      ].join('\n');
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWinW; varying vec3 vWinN;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vWinW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vWinN = normalize(mat3(modelMatrix) * objectNormal);');
      const f = isGlass ? [
        '    vec2 g = fract(vUv * 8.0);',
        '    float inside = 1.0 - smoothstep(0.76, 0.83, g.y);',
        '    float u = g.x, v = g.y / 0.8;',
        '    float scaleB = 0.010;',
      ].join('\n') : [
        '    vec2 g = fract(vUv * vec2(6.0, 4.0));',
        '    float wl = uWinBoxR.x, wr = 1.0 - uWinBoxR.x, wb = 1.0 - uWinBoxR.y - uWinBoxR.z, wt = 1.0 - uWinBoxR.y;',
        '    float inside = step(wl, g.x) * step(g.x, wr) * step(wb, g.y) * step(g.y, wt);',
        '    float u = (g.x - wl) / max(0.02, wr - wl), v = (g.y - wb) / max(0.02, wt - wb);',
        '    float scaleB = 0.014;',
      ].join('\n');
      const body = f + [
        '    if (inside > 0.01) {',
        '      vec3 Nw = normalize(vWinN);',
        '      vec3 Tw = normalize(cross(vec3(0.0,1.0,0.0), Nw) + vec3(1e-5,0.0,0.0));',
        '      vec3 Vw = normalize(vWinW - cameraPosition);',
        '      vec2 off = vec2(dot(Vw, Tw), Vw.y) * scaleB;',
        '      vec2 uvIn = fract(vUv - off);',
        '      vec3 roomC = texture2D(map, uvIn).rgb;',
        '      vec3 emIn = texture2D(emissiveMap, uvIn).rgb;',
        '      float topLamp = smoothstep(0.5, 1.0, v) * (0.10 + 0.28 * uWinNightR);',
        '      float lowDim = (1.0 - smoothstep(0.0, 0.32, v)) * 0.35;',
        '      roomC *= (1.05 - lowDim);',
        '      roomC += vec3(0.28, 0.2, 0.11) * topLamp;',
        '      roomC *= (1.0 + 0.6 * uWinNightR * emIn.r);',
        '      float edge = smoothstep(0.0, 0.16, min(min(u, 1.0 - u), min(v, 1.0 - v)));',
        '      float blend = inside * edge * 0.86;',
        '      diffuseColor.rgb = mix(diffuseColor.rgb, roomC, blend);',
        '      vec3 emNew = emissive * emIn;',
        '      // 夜间窗内细节：随机百叶 / 站姿人影 / 电视蓝光（按窗格哈希决定，白天弱化）',
        '      vec2 cellId = floor(vUv * ' + (isGlass ? 'vec2(8.0)' : 'vec2(6.0, 4.0)') + ');',
        '      float wRnd = fract(sin(dot(cellId, vec2(127.1, 311.7))) * 43758.5453);',
        '      float patK = mix(0.35, 1.0, uWinNightR);',
        '      float blind = step(0.52, wRnd) * smoothstep(0.42, 0.62, 0.5 + 0.5 * sin(uvIn.y * 34.0 + wRnd * 6.0));',
        '      float blindK = 1.0 - 0.42 * blind * patK;',
        '      roomC *= blindK; emNew *= blindK;',
        '      float hasP = step(0.80, fract(wRnd * 7.13));',
        '      vec2 puv = (uvIn - vec2(0.46 + 0.12 * fract(wRnd * 3.7), 0.30)) * vec2(1.0, 0.55);',
        '      float pSh = hasP * (1.0 - smoothstep(0.07, 0.16, length(puv))) * patK;',
        '      roomC *= (1.0 - 0.58 * pSh); emNew *= (1.0 - 0.42 * pSh);',
        '      float hasTV = step(0.90, fract(wRnd * 13.7));',
        '      float tvF = 0.65 + 0.35 * sin(uWinTimeR * (5.0 + wRnd * 6.0) + wRnd * 31.0);',
        '      vec3 tvC = vec3(0.16, 0.32, 0.62) * hasTV * tvF * uWinNightR;',
        '      roomC += tvC * 0.45; emNew += tvC * 0.6;',
        '      totalEmissiveRadiance = mix(totalEmissiveRadiance, emNew, blend);',
        '    }',
      ].join('\n');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + head)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  {\n' + body + '\n  }');
    };
    mat.needsUpdate = true;
  }

  function facadeTex(o) {
    // F 批：逻辑坐标仍为 512，实际画布升到 1024（2× 采样），窗框/石材缝/雨渍锐度翻倍
    const S = 512, RES = 1024, K = RES / S;
    const c = document.createElement('canvas'); c.width = c.height = RES;
    const g = c.getContext('2d'); g.scale(K, K); const r = NC.mulberry32(o.seed || 1);
    const ce = document.createElement('canvas'); ce.width = ce.height = RES;
    const ge = ce.getContext('2d'); ge.scale(K, K); ge.fillStyle = '#000'; ge.fillRect(0, 0, S, S);
    const cr = document.createElement('canvas'); cr.width = cr.height = S; const gc = cr.getContext('2d'); gc.fillStyle = 'rgb(214,214,214)'; gc.fillRect(0, 0, S, S);
    g.fillStyle = o.wall; g.fillRect(0, 0, S, S);
    // CC0 实拍立面材质底纹（石材 / 铝板 / 涂料 / 混凝土），再叠程序化窗户与灯光
    if (NC.CC0 && NC.CC0.ready) {
      const wt = NC.CC0.get(o.texKey || 'concrete_diff');
      if (wt && wt.image) {
        g.save();
        g.globalAlpha = o.texAlpha === undefined ? 0.55 : o.texAlpha;
        if (o.tintTex) { g.globalCompositeOperation = 'multiply'; }
        g.drawImage(wt.image, 0, 0, S, S);
        g.restore();
      }
    }
    // 铝板 / 金属幕墙：细密竖向板缝与横向分格
    if (o.mat === 'aluminum') {
      for (let x = 0; x < S; x += 16) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x, 0, 1.5, S); g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x + 1.5, 0, 1, S); }
      for (let y = 0; y < S; y += 64) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, y, S, 2); }
    }
    // 石材干挂：横向石板缝
    if (o.mat === 'stone') {
      for (let y = 0; y < S; y += 42) { g.fillStyle = 'rgba(0,0,0,0.20)'; g.fillRect(0, y, S, 1.5); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, y + 1.5, S, 1); }
      for (let y = 0, row = 0; y < S; y += 42, row++) for (let x = (row % 2) * 52; x < S; x += 104) { g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(x, y, 1.5, 42); }
    }
    // 墙面噪点 + 竖向雨水渍（高分辨率下加密，保留颗粒感）
    for (let i = 0; i < 940; i++) { g.fillStyle = 'rgba(0,0,0,' + (0.012 + r() * 0.035).toFixed(3) + ')'; g.fillRect(r() * S, r() * S, 2 + r() * 11, 1 + r() * 4); }
    for (let i = 0; i < 46; i++) {
      const x = r() * S, w = 3 + r() * 9, y0 = r() * S * 0.7, h = 40 + r() * 190;
      const lg = g.createLinearGradient(0, y0, 0, y0 + h); lg.addColorStop(0, 'rgba(30,28,24,0.15)'); lg.addColorStop(1, 'rgba(30,28,24,0)');
      g.fillStyle = lg; g.fillRect(x, y0, w, h);
    }
    const COLS = 6, cell = S / COLS, rowH = S / 4;
    for (let row = 0; row < 4; row++) {
      const y = row * rowH;
      // 楼板分隔线
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(0, y, S, 3);
      g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, y + 3, S, 3);
      if (o.band) { g.fillStyle = o.band; g.fillRect(0, y + rowH - 12, S, 12); }
      for (let col = 0; col < COLS; col++) {
        const x = col * cell, m = o.margin * 1.35, wy = y + o.top * 2, wh = o.winH * 2, ww = cell - 2 * m;
        // 竖向壁柱微高光（打破大片均匀墙面）
        g.fillStyle = 'rgba(255,255,255,0.045)'; g.fillRect(x + 1, y, 2, rowH);
        g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(x + 3, y, 1.5, rowH);
        // 窗洞阴影 + 窗框
        g.fillStyle = 'rgba(0,0,0,0.26)'; g.fillRect(x + m - 5, wy - 5, ww + 10, wh + 10);
        g.fillStyle = o.frame || 'rgba(232,229,220,0.6)'; g.fillRect(x + m - 2.5, wy - 2.5, ww + 5, wh + 5);
        // 玻璃
        const lit = r() < o.lit;
        const gg = g.createLinearGradient(0, wy, 0, wy + wh);
        if (lit) { gg.addColorStop(0, '#fff1d2'); gg.addColorStop(0.5, o.litCol); gg.addColorStop(1, '#6a4526'); }
        else { gg.addColorStop(0, o.glass); gg.addColorStop(0.55, o.glass2); gg.addColorStop(1, o.glass); }
        g.fillStyle = gg; g.fillRect(x + m, wy, ww, wh);
        gc.fillStyle = 'rgb(34,34,34)'; gc.fillRect(x + m, wy, ww, wh);
        if (lit) {
          { const eg = ge.createLinearGradient(0, wy, 0, wy + wh); eg.addColorStop(0, '#fff0cc'); eg.addColorStop(0.5, o.litCol); eg.addColorStop(1, 'rgba(110,72,36,0.4)'); ge.fillStyle = eg; ge.fillRect(x + m, wy, ww, wh); }
          g.fillStyle = 'rgba(40,26,16,0.28)'; g.fillRect(x + m, wy + wh * 0.7, ww, wh * 0.3);
          if (r() < 0.55) { g.fillStyle = 'rgba(44,28,18,0.38)'; g.fillRect(x + m + ww * (0.15 + r() * 0.55), wy + wh * 0.42, ww * 0.15, wh * 0.58); }
          if (r() < 0.4) { g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(x + m, wy, ww, wh * 0.16); }
          if (r() < 0.45) { g.fillStyle = 'rgba(30,22,16,0.34)'; g.fillRect(x + m + ww * 0.1, wy + wh * 0.82, ww * 0.8, wh * 0.18); }
        } else {
          const p = r();
          if (p < 0.32) {
            g.fillStyle = 'rgba(228,220,204,' + (0.22 + r() * 0.32).toFixed(2) + ')';
            g.fillRect(x + m, wy, ww * (0.16 + r() * 0.3), wh); g.fillRect(x + m + ww * (0.68 + r() * 0.28), wy, ww * 0.32, wh);
          } else if (p < 0.52) {
            g.fillStyle = 'rgba(255,255,255,0.09)'; for (let yy = wy + 4; yy < wy + wh; yy += 9) g.fillRect(x + m, yy, ww, 3);
          } else {
            g.fillStyle = 'rgba(10,14,22,0.16)'; g.fillRect(x + m, wy + wh * 0.55, ww, wh * 0.45);
          }
        }
        // 玻璃斜向反光
        g.fillStyle = 'rgba(255,255,255,0.13)'; g.beginPath(); g.moveTo(x + m, wy); g.lineTo(x + m + ww * 0.52, wy); g.lineTo(x + m, wy + wh * 0.62); g.closePath(); g.fill();
        // 中梃 / 横档（按建筑类型分推拉窗 / 横向办公长窗 / 老式铁格窗）
        g.fillStyle = 'rgba(20,22,26,0.55)'; g.fillRect(x + m + ww * 0.5 - 1.2, wy, 2.4, wh);
        g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(x + m + ww * 0.5 + 1.2, wy, 0.9, wh);
        if (o.mullH || o.win === 'strip') g.fillRect(x + m, wy + wh * 0.34, ww, 2.5);
        if (o.win === 'strip') {
          // 办公横向长窗：细密竖梃 +  upper/lower 双横档
          g.fillStyle = 'rgba(24,28,34,0.42)';
          for (let sx = 1; sx <= 3; sx++) g.fillRect(x + m + ww * sx / 4, wy, 1.2, wh);
          g.fillRect(x + m, wy + wh * 0.68, ww, 1.6);
        } else if (o.win === 'casement') {
          // 老式铁窗：细格 + 中横档
          g.fillStyle = 'rgba(28,30,34,0.48)';
          for (let gy = 1; gy <= 2; gy++) g.fillRect(x + m, wy + wh * gy / 3, ww, 1.5);
          g.fillRect(x + m + ww * 0.26, wy, 1.3, wh);
          g.fillRect(x + m + ww * 0.74, wy, 1.3, wh);
        }
        // 窗台
        if (o.sill) { g.fillStyle = o.sill; g.fillRect(x + m - 6, wy + wh + 2, ww + 12, 5); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + m - 6, wy + wh + 7, ww + 12, 3); }
        // 空调外机
        if (o.ac && r() < o.ac) {
          const aw = 34, ah = 24, ax = x + m + ww - aw + 2, ay = wy + wh + 10;
          g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(ax - 2, ay - 2, aw + 4, ah + 4);
          g.fillStyle = '#c9c7c0'; g.fillRect(ax, ay, aw, ah);
          g.fillStyle = 'rgba(0,0,0,0.32)'; g.fillRect(ax, ay + ah - 3, aw, 3);
          g.fillStyle = '#8d8c88'; g.beginPath(); g.arc(ax + aw * 0.62, ay + ah * 0.5, ah * 0.34, 0, 6.283); g.fill();
          g.fillStyle = '#b9b7b1'; g.beginPath(); g.arc(ax + aw * 0.62, ay + ah * 0.5, ah * 0.14, 0, 6.283); g.fill();
          g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(ax + 3, ay + 4, aw * 0.3, ah - 8);
          g.fillStyle = 'rgba(40,36,30,0.15)'; g.fillRect(ax + 6, ay + ah, 5, 24);
        }
        // 阳台 / 栏杆
        if (o.balcony) {
          const by = wy + wh - 2;
          g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(x + 4, by + 20, cell - 8, 5);
          if (o.rail === 'bars') {
            g.fillStyle = o.balcony; g.fillRect(x + 4, by, cell - 8, 4); g.fillRect(x + 4, by + 17, cell - 8, 4);
            for (let bx = x + 9; bx < x + cell - 9; bx += 9) g.fillRect(bx, by, 2.5, 21);
          } else {
            g.fillStyle = o.balcony; g.fillRect(x + 4, by, cell - 8, 3);
            g.fillStyle = 'rgba(150,195,222,0.26)'; g.fillRect(x + 4, by + 3, cell - 8, 17);
            g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 4, by + 3, cell - 8, 2);
          }
        }
      }
    }
    const gr = g.createLinearGradient(0, 0, 0, S);
    gr.addColorStop(0, 'rgba(255,255,255,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0.17)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 16;
    const te = new THREE.CanvasTexture(ce); te.wrapS = te.wrapT = THREE.RepeatWrapping; te.encoding = THREE.sRGBEncoding; te.anisotropy = 16;
    t.emTex = te;
    t.roughTex = new THREE.CanvasTexture(cr); t.roughTex.wrapS = t.roughTex.wrapT = THREE.RepeatWrapping; t.roughTex.encoding = THREE.LinearEncoding; t.roughTex.anisotropy = 16;
    // G 批：供楼层视差室内 shader 定位每个窗洞（UV 自下而上，贴图 6 列 × 4 行）
    const mxCell = (o.margin * 1.35) / (S / COLS);
    t.boxParams = [mxCell, (o.top * 2) / rowH, (o.winH * 2) / rowH];
    return t;
  }
  function curtainTex(base, mull, lit, seed) {
    const S = 512, RES = 1024, K = RES / S;
    const c = document.createElement('canvas'); c.width = c.height = RES;
    const g = c.getContext('2d'); g.scale(K, K); const r = NC.mulberry32(seed);
    const ce = document.createElement('canvas'); ce.width = ce.height = RES;
    const ge = ce.getContext('2d'); ge.scale(K, K); ge.fillStyle = '#000'; ge.fillRect(0, 0, S, S);
    const gr = g.createLinearGradient(0, 0, S * 0.35, S);
    gr.addColorStop(0, base); gr.addColorStop(0.5, '#5385a6'); gr.addColorStop(1, '#356482');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    const P = S / 8;
    for (let row = 0; row < 8; row++) {
      // 层间窗槛墙（深色带）
      g.fillStyle = 'rgba(28,52,72,0.58)'; g.fillRect(0, row * P, S, P * 0.2);
      g.fillStyle = 'rgba(150,200,235,0.10)'; g.fillRect(0, row * P + P * 0.2, S, 2);
      for (let col = 0; col < 8; col++) {
        const x = col * P, y = row * P + P * 0.2 + 1, h = P * 0.8 - 2, w = P - 4;
        const p = r();
        if (p < 0.15) {
          { const eg = ge.createLinearGradient(0, y, 0, y + h); eg.addColorStop(0, '#fff2d6'); eg.addColorStop(0.55, lit); eg.addColorStop(1, 'rgba(140,104,60,0.45)'); ge.fillStyle = eg; ge.fillRect(x + 2, y, w, h); }
          const lg = g.createLinearGradient(0, y, 0, y + h);
          lg.addColorStop(0, '#fff2d6'); lg.addColorStop(0.55, lit); lg.addColorStop(1, 'rgba(180,140,86,0.65)');
          g.globalAlpha = 0.5 + r() * 0.4; g.fillStyle = lg; g.fillRect(x + 2, y, w, h); g.globalAlpha = 1;
          if (r() < 0.55) { g.fillStyle = 'rgba(18,22,28,0.4)'; g.fillRect(x + 2, y, w, h * (0.22 + r() * 0.34)); }
          if (r() < 0.35) { g.fillStyle = 'rgba(30,22,16,0.35)'; g.fillRect(x + 6 + r() * (w - 16), y + h * 0.5, 8, h * 0.5); }
        } else if (p < 0.44) {
          const lg = g.createLinearGradient(0, y, 0, y + h);
          lg.addColorStop(0, 'rgba(150,205,245,0.30)'); lg.addColorStop(1, 'rgba(90,140,180,0.05)');
          g.fillStyle = lg; g.fillRect(x + 2, y, w, h);
        } else {
          g.fillStyle = 'rgba(90,140,180,0.16)'; g.fillRect(x + 2, y, w, h);
        }
        if (r() < 0.2) { g.fillStyle = 'rgba(255,255,255,0.09)'; g.fillRect(x + 6 + r() * 28, y, 3, h); }
      }
    }
    // 竖梃（金属铝框：暗边 + 高光边）
    for (let col = 0; col <= 8; col++) {
      g.fillStyle = 'rgba(8,16,26,0.62)'; g.fillRect(col * P - 3, 0, 6, S);
      g.fillStyle = mull; g.globalAlpha = 0.62; g.fillRect(col * P - 1.5, 0, 2.5, S); g.globalAlpha = 1;
      g.fillStyle = 'rgba(220,240,255,0.22)'; g.fillRect(col * P + 1.5, 0, 1, S);
    }
    // 横梃
    for (let row = 0; row <= 8; row++) {
      g.fillStyle = 'rgba(8,16,26,0.45)'; g.fillRect(0, row * P - 2, S, 4);
      g.fillStyle = 'rgba(180,215,245,0.16)'; g.fillRect(0, row * P + 2, S, 1);
    }
    // 玻璃幕墙天光反射：大尺度斜向云影条带，增强金属玻璃通透感
    const gl = g.createLinearGradient(0, 0, S, S * 0.6);
    gl.addColorStop(0.0, 'rgba(215,238,255,0.24)'); gl.addColorStop(0.25, 'rgba(255,255,255,0.04)');
    gl.addColorStop(0.5, 'rgba(150,205,250,0.20)'); gl.addColorStop(0.72, 'rgba(255,255,255,0.02)');
    gl.addColorStop(1.0, 'rgba(195,225,255,0.16)');
    g.fillStyle = gl; g.fillRect(0, 0, S, S);
    for (let k = 0; k < 3; k++) {
      const x0 = (0.1 + k * 0.32) * S;
      g.fillStyle = 'rgba(255,255,255,0.09)'; g.beginPath();
      g.moveTo(x0, 0); g.lineTo(x0 + 34, 0); g.lineTo(x0 - 90, S); g.lineTo(x0 - 124, S); g.closePath(); g.fill();
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 16;
    const te = new THREE.CanvasTexture(ce); te.wrapS = te.wrapT = THREE.RepeatWrapping; te.encoding = THREE.sRGBEncoding; te.anisotropy = 16;
    t.emTex = te;
    return t;
  }

  // 长沙街头店招名（用于底层商铺贴图）
  const SHOP_NAMES = [
    '茶颜悦色', '文和友', '黑色经典', '湘菜馆', '口味虾', '长沙米粉', '臭豆腐', '糖油粑粑', '便利店', '美宜佳',
    '芙蓉兴盛', '大药房', '益丰大药房', '足浴', '按摩', '网咖', '烧烤', '小龙虾', '奶茶', '蜜雪冰城',
    '书亦烧仙草', '手机维修', '中国移动', '五金建材', '水果', '理发', '美容美发', '烟酒', '超市', '快餐',
    '麻辣烫', '火锅', '螺蛳粉', '兰州拉面', '沙县小吃', '眼镜', '服装', '洗衣', '快递', '菜鸟驿站',
    '彩票', '蛋糕', '咖啡', '宾馆', '棋牌室', '黄金珠宝', '数码', '打印', '鲜花', '宠物',
    '文具', '包点', '卤味', '绝味鸭脖', '炸鸡', '汉堡', '寿司', '烤肉', '盖码饭', '蒸菜',
    '粉面', '煲仔饭', '零食很忙', '赵一鸣', '良品铺子', '老长沙', '特产', '粮油', '茶叶', '白酒',
    '手机', '眼镜城', '照相', '裁缝', '修鞋', '开锁', '搬家', '家政', '中介', '招聘',
  ];
  const SHOP_SUBS = ['长沙老字号', '24H 营业', '全国连锁', '解放西店', '五一广场店', '正宗口味', '现做现卖', '欢迎光临', '扫码点单', '美团外卖'];

  // 底层商铺门面（512px = 4 开间 × 20m 宽、4.4m 高；修复底层全黑与霓虹撞色，供远景商铺使用；近景由 detail.js 真 3D 覆盖）
  function shopTex(seed, nameOff) {
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'); const r = NC.mulberry32(seed || 4242);
    const ce = document.createElement('canvas'); ce.width = ce.height = S;
    const ge = ce.getContext('2d'); ge.fillStyle = '#000'; ge.fillRect(0, 0, S, S);
    const signs = ['#b8282c', '#eee8dc', '#1f6e4e', '#20538f', '#c9821f', '#262b31', '#8f2226', '#ded4c2', '#2b5d4f', '#b54828', '#2f6584', '#f0ebe1'];
    const darkBg = ['#b8282c', '#1f6e4e', '#20538f', '#262b31', '#8f2226', '#2b5d4f', '#b54828', '#2f6584'];
    const goods = ['#d06a42', '#e0b048', '#4f96b8', '#62a86a', '#cc8298', '#dcd2ba', '#8070b4', '#c25848', '#efe4cc'];
    g.fillStyle = '#6b675f'; g.fillRect(0, 0, S, S);
    const BW = S / 4;
    for (let b = 0; b < 4; b++) {
      const x = b * BW;
      const nm = SHOP_NAMES[Math.floor(r() * SHOP_NAMES.length)];
      const sub = SHOP_SUBS[Math.floor(r() * SHOP_SUBS.length)];
      const sc = signs[Math.floor(r() * signs.length)];
      const dark = darkBg.indexOf(sc) >= 0;
      const txtCol = dark ? '#fff6e6' : '#2a1c12';
      // 招牌（灯箱）
      g.fillStyle = sc; g.fillRect(x + 3, 8, BW - 6, 74);
      const sg = g.createLinearGradient(0, 8, 0, 82); sg.addColorStop(0, 'rgba(255,255,255,0.18)'); sg.addColorStop(1, 'rgba(0,0,0,0.18)');
      g.fillStyle = sg; g.fillRect(x + 3, 8, BW - 6, 74);
      g.strokeStyle = 'rgba(40,36,30,0.45)'; g.lineWidth = 3; g.strokeRect(x + 4.5, 10, BW - 9, 70);
      ge.fillStyle = sc; ge.globalAlpha = 0.85; ge.fillRect(x + 4, 9, BW - 8, 72); ge.globalAlpha = 1;
      g.fillStyle = txtCol; g.textAlign = 'center'; g.textBaseline = 'middle';
      const fs = nm.length <= 2 ? 38 : nm.length === 3 ? 34 : nm.length === 4 ? 29 : 23;
      g.font = '900 ' + fs + 'px "Microsoft YaHei","SimHei",sans-serif';
      g.fillText(nm, x + BW / 2, 42);
      ge.font = g.font; ge.textAlign = 'center'; ge.textBaseline = 'middle'; ge.fillStyle = txtCol; ge.fillText(nm, x + BW / 2, 42);
      if (r() < 0.55) { g.font = '600 12px "Microsoft YaHei",sans-serif'; g.fillStyle = dark ? 'rgba(255,240,210,0.85)' : 'rgba(30,18,10,0.7)'; g.fillText(sub, x + BW / 2, 69); }
      // 雨棚 / 灯带檐
      const ay = 86, ah = 16;
      if (r() < 0.45) {
        const ac = ['#b3322c', '#2c6ea8', '#2f8a58', '#c9821f'][Math.floor(r() * 4)];
        for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#eee9dd' : ac; g.fillRect(x + 2 + k * (BW - 4) / 8, ay, (BW - 4) / 8, ah); }
      } else { g.fillStyle = '#3a3f46'; g.fillRect(x + 2, ay, BW - 4, ah * 0.7); }
      const gy = ay + ah + 4, kick = 30, gb = S - 8 - kick, gh = gb - gy;
      const gx = x + 10, gw = BW - 20;
      if (r() < 0.14) {
        // 卷帘门（浅灰金属，不死黑）
        g.fillStyle = '#8d939a'; g.fillRect(x + 6, gy, BW - 12, gh + kick);
        for (let yy = gy + 4; yy < gb + kick; yy += 7) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x + 6, yy, BW - 12, 2); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x + 6, yy + 2, BW - 12, 1); }
        g.fillStyle = '#454b52'; g.fillRect(x + 6, gb - 4, BW - 12, 8);
      } else {
        // 明亮的室内墙面 + 地板 + 天花（避免纯黑）
        const wallC = ['#cbbda2', '#d6ccb8', '#c6d0c6', '#d6c4b4'][Math.floor(r() * 4)];
        const ig = g.createLinearGradient(0, gy, 0, gb);
        ig.addColorStop(0, '#efe5ce'); ig.addColorStop(0.22, wallC); ig.addColorStop(1, '#9c917e');
        g.fillStyle = ig; g.fillRect(gx, gy, gw, gh);
        // 地板（下部 26%）
        g.fillStyle = '#b4a992'; g.fillRect(gx, gb - gh * 0.24, gw, gh * 0.24);
        // 天花灯 + 自发光（室内常亮基础光，杜绝黑洞）
        ge.fillStyle = 'rgba(255,214,152,0.34)'; ge.fillRect(gx, gy, gw, gh);
        for (let k = 0; k < 3; k++) {
          const lx = gx + gw * (0.2 + k * 0.3), ly = gy + 10;
          g.fillStyle = '#fffbe8'; g.fillRect(lx - 8, ly, 16, 5);
          ge.fillStyle = 'rgba(255,246,214,0.95)'; ge.fillRect(lx - 9, ly - 1, 18, 7);
        }
        // 货架与商品（清晰可辨、亮度适中）
        for (let si = 0; si < 3; si++) {
          const sy = gy + gh * (0.28 + si * 0.18);
          g.fillStyle = '#6b5b48'; g.fillRect(gx + 4, sy, gw - 8, 3);
          let xx = gx + 6;
          while (xx < gx + gw - 10) {
            const w = 6 + Math.floor(r() * 9), h = 12 + Math.floor(r() * 18);
            g.fillStyle = goods[Math.floor(r() * goods.length)];
            g.fillRect(xx, sy - h, w, h);
            xx += w + 2 + Math.floor(r() * 3);
          }
        }
        // 收银台 / 吧台
        const cside = r() < 0.5 ? 0 : 1;
        const cxp = cside ? gx + gw * 0.64 : gx + 4, cw = gw * 0.32;
        g.fillStyle = '#8a6c4e'; g.fillRect(cxp, gb - gh * 0.38, cw, gh * 0.22);
        g.fillStyle = '#d8c6a4'; g.fillRect(cxp - 1, gb - gh * 0.38, cw + 2, 4);
        // 玻璃天光反射（明亮通透的蓝白斜反光）
        g.save(); g.beginPath(); g.rect(gx, gy, gw, gh); g.clip();
        const gl = g.createLinearGradient(gx, gy, gx + gw * 0.6, gb);
        gl.addColorStop(0, 'rgba(175,215,245,0.30)'); gl.addColorStop(0.5, 'rgba(175,215,245,0.06)'); gl.addColorStop(1, 'rgba(175,215,245,0.20)');
        g.fillStyle = gl; g.fillRect(gx, gy, gw, gh);
        g.fillStyle = 'rgba(235,248,255,0.18)'; g.beginPath(); g.moveTo(gx + 6, gy); g.lineTo(gx + gw * 0.4, gy); g.lineTo(gx + gw * 0.1, gb); g.lineTo(gx - 12, gb); g.closePath(); g.fill();
        g.restore();
        // 门框与门把手（细金属框，不吞掉整面墙）
        g.fillStyle = '#3b4046'; g.fillRect(gx + gw * 0.5 - 1.5, gy, 3, gh); g.fillRect(gx, gy, gw, 3);
        g.fillStyle = '#d0c9b8'; g.fillRect(gx + gw * 0.5 + 6, gy + gh * 0.52, 3, 22);
        // 石材踢脚线（浅灰花岗岩）
        g.fillStyle = '#7a7872'; g.fillRect(x + 6, gb, BW - 12, kick);
        g.fillStyle = '#9d9b94'; g.fillRect(x + 6, gb, BW - 12, 4);
      }
      // 门柱（石材分格柱）
      g.fillStyle = '#8c887f'; g.fillRect(x, ay + ah, 8, S - ay - ah - 8); g.fillRect(x + BW - 8, ay + ah, 8, S - ay - ah - 8);
      g.fillStyle = '#a8a49a'; g.fillRect(x + 1, ay + ah, 2, S - ay - ah - 8);
    }
    g.fillStyle = '#6b675f'; g.fillRect(0, 0, S, 6); g.fillRect(0, S - 8, S, 8);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 16;
    const te = new THREE.CanvasTexture(ce); te.wrapS = te.wrapT = THREE.RepeatWrapping; te.encoding = THREE.sRGBEncoding; te.anisotropy = 16;
    t.emTex = te;
    return t;
  }

  // 芝麻灰花岗岩方砖贴图（4×4 块，细密麻点纹理 + 细灰缝，替代大黑缝脏混凝土）
  function granitePaverTex() {
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'); const r = NC.mulberry32(88231);
    g.fillStyle = '#8c8c89'; g.fillRect(0, 0, S, S);
    const N = 4, cell = S / N;
    for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
      const v = 0.96 + r() * 0.07, x0 = ix * cell, y0 = iy * cell;
      const base = Math.round(134 * v);
      g.fillStyle = 'rgb(' + base + ',' + (base + 1) + ',' + (base + 3) + ')';
      g.fillRect(x0 + 1.3, y0 + 1.3, cell - 2.6, cell - 2.6);
      // 细颗粒麻点（大量 1~2px 点，近似真花岗岩晶体）
      for (let k = 0; k < 2400; k++) {
        const px = x0 + 2 + r() * (cell - 4), py = y0 + 2 + r() * (cell - 4), p = r();
        g.fillStyle = p < 0.45 ? 'rgba(48,50,54,0.34)' : (p < 0.78 ? 'rgba(205,206,204,0.22)' : 'rgba(96,92,86,0.24)');
        g.fillRect(px, py, 1.4, 1.4);
      }
      // 倒角细边
      g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(x0 + 2, y0 + 2, cell - 4, 2); g.fillRect(x0 + 2, y0 + 2, 2, cell - 4);
      g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(x0 + 2, y0 + cell - 4, cell - 4, 2); g.fillRect(x0 + cell - 4, y0 + 2, 2, cell - 4);
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 16;
    return t;
  }

  // 人行道铺装（1 贴图 = 3m × 3m，4×4 块 0.75m 人行道砖 + 拼缝 + 色差）
  function paveTex() {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'); const r = NC.mulberry32(77123);
    g.fillStyle = '#6f6b64'; g.fillRect(0, 0, S, S);
    const N = 4, cell = S / N;
    for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
      const v = 0.86 + r() * 0.22, warm = (r() - 0.5) * 0.05;
      const R = Math.min(255, Math.round(176 * v + warm * 255)), G = Math.min(255, Math.round(170 * v + warm * 120)), B = Math.min(255, Math.round(158 * v));
      g.fillStyle = 'rgb(' + R + ',' + G + ',' + B + ')';
      g.fillRect(ix * cell + 1.5, iy * cell + 1.5, cell - 3, cell - 3);
      // 砖面细颗粒
      for (let k = 0; k < 26; k++) { g.fillStyle = 'rgba(' + (r() < 0.5 ? '0,0,0' : '255,255,255') + ',' + (0.03 + r() * 0.05).toFixed(3) + ')'; g.fillRect(ix * cell + 2 + r() * (cell - 6), iy * cell + 2 + r() * (cell - 6), 2 + r() * 5, 1 + r() * 3); }
      // 高光边
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(ix * cell + 1.5, iy * cell + 1.5, cell - 3, 1.5);
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(ix * cell + 1.5, iy * cell + cell - 3, cell - 3, 1.5);
    }
    // 零星污渍
    for (let k = 0; k < 14; k++) { const x = r() * S, y = r() * S, rad = 6 + r() * 22; const rg = g.createRadialGradient(x, y, 1, x, y, rad); rg.addColorStop(0, 'rgba(30,26,22,0.14)'); rg.addColorStop(1, 'rgba(30,26,22,0)'); g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 16;
    return t;
  }

  // 由贴图画布派生法线贴图（Sobel 近似，线性空间）
  function normalFromTex(t, strength) {
    if (!t || !t.image) return null;
    const src = t.image, S = src.width, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'); g.drawImage(src, 0, 0);
    let d; try { d = g.getImageData(0, 0, S, S); } catch (e) { return null; }
    const p = d.data, out = g.createImageData(S, S), o = out.data, st = strength || 1.0;
    const lum = new Float32Array(S * S);
    for (let i = 0, j = 0; i < p.length; i += 4, j++) lum[j] = (p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114) / 255;
    for (let y = 0; y < S; y++) {
      const ym = (y - 1 + S) % S, yp = (y + 1) % S;
      for (let x = 0; x < S; x++) {
        const xm = (x - 1 + S) % S, xp = (x + 1) % S;
        const dx = (lum[y * S + xp] - lum[y * S + xm]) * 2 + (lum[yp * S + xp] - lum[yp * S + xm]) + (lum[ym * S + xp] - lum[ym * S + xm]);
        const dy = (lum[yp * S + x] - lum[ym * S + x]) * 2 + (lum[yp * S + xp] - lum[ym * S + xp]) + (lum[yp * S + xm] - lum[ym * S + xm]);
        let nx = -dx * st * 2.4, ny = -dy * st * 2.4, nz = 1.0;
        const il = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= il; ny *= il; nz *= il;
        const k = (y * S + x) * 4;
        o[k] = (nx * 0.5 + 0.5) * 255; o[k + 1] = (ny * 0.5 + 0.5) * 255; o[k + 2] = (nz * 0.5 + 0.5) * 255; o[k + 3] = 255;
      }
    }
    g.putImageData(out, 0, 0);
    const nt = new THREE.CanvasTexture(c); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.encoding = THREE.LinearEncoding; nt.anisotropy = 16;
    return nt;
  }

  // 沥青路面贴图（低对比：大尺度磨损/油渍 + 轮迹 + 少量细裂缝与井盖）
  function asphaltTex() {
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'); const r = NC.mulberry32(55123);
    g.fillStyle = '#b9bbbe'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 46; i++) {
      const x = r() * S, y = r() * S, rad = 30 + r() * 110, d = r() < 0.5;
      const rg = g.createRadialGradient(x, y, 2, x, y, rad);
      rg.addColorStop(0, d ? 'rgba(52,54,58,0.16)' : 'rgba(188,190,194,0.14)');
      rg.addColorStop(1, 'rgba(128,128,128,0)');
      g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (const cx of [S * 0.28, S * 0.72]) {
      const lg = g.createLinearGradient(cx - 60, 0, cx + 60, 0);
      lg.addColorStop(0, 'rgba(60,62,66,0)'); lg.addColorStop(0.5, 'rgba(60,62,66,0.12)'); lg.addColorStop(1, 'rgba(60,62,66,0)');
      g.fillStyle = lg; g.fillRect(cx - 60, 0, 120, S);
    }
    for (let i = 0; i < 5200; i++) { const v = 140 + Math.floor(r() * 28); g.fillStyle = 'rgba(' + v + ',' + v + ',' + (v + 2) + ',' + (0.08 + r() * 0.10).toFixed(2) + ')'; g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2); }
    g.strokeStyle = 'rgba(50,50,54,0.13)'; g.lineWidth = 1;
    for (let i = 0; i < 4; i++) { let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 2; i++) {
      const x = 70 + r() * (S - 140), y = 70 + r() * (S - 140), rad = 15 + r() * 8;
      g.fillStyle = 'rgba(56,58,62,0.32)'; g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.fill();
      g.strokeStyle = 'rgba(32,32,36,0.4)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, rad - 2, 0, 6.283); g.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 16;
    return t;
  }

  // 无缝养护沥青：只取 CC0 实拍沥青的高频骨料细节（丢弃大尺度裂纹），叠加可平铺噪声做宏观斑驳
  function cleanAsphaltTex() {
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), img = g.createImageData(S, S), p = img.data;
    const src = NC.CC0 && NC.CC0.ready ? NC.CC0.get('asphalt_diff') : null;
    let hp = null;
    if (src && src.image) {
      const sc = document.createElement('canvas'); sc.width = sc.height = S;
      const sg = sc.getContext('2d'); sg.drawImage(src.image, 0, 0, S, S);
      let sd; try { sd = sg.getImageData(0, 0, S, S); } catch (e) { sd = null; }
      if (sd) {
        const d = sd.data, lum = new Float32Array(S * S), tmp = new Float32Array(S * S), mean = new Float32Array(S * S), R = 6;
        for (let i = 0, j = 0; i < d.length; i += 4, j++) lum[j] = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
        for (let y = 0; y < S; y++) {
          let s = 0; for (let k = -R; k <= R; k++) s += lum[y * S + ((k + S) % S)];
          for (let x = 0; x < S; x++) { tmp[y * S + x] = s / (2 * R + 1); s += lum[y * S + ((x + R + 1) % S)] - lum[y * S + ((x - R + S) % S)]; }
        }
        for (let x = 0; x < S; x++) {
          let s = 0; for (let k = -R; k <= R; k++) s += tmp[((k + S) % S) * S + x];
          for (let y = 0; y < S; y++) { mean[y * S + x] = s / (2 * R + 1); s += tmp[((y + R + 1) % S) * S + x] - tmp[((y - R + S) % S) * S + x]; }
        }
        hp = new Float32Array(S * S);
        for (let j = 0; j < S * S; j++) hp[j] = Math.max(-20, Math.min(20, (lum[j] - mean[j]) * 255));
      }
    }
    function tileNoise(N, seed) {
      const a = new Float32Array(N * N), r = NC.mulberry32(seed);
      for (let i = 0; i < a.length; i++) a[i] = r() * 2 - 1;
      return function (x, y) {
        const fx = x * N / S, fy = y * N / S, ix = Math.floor(fx), iy = Math.floor(fy);
        const tx = fx - ix, ty = fy - iy, ux = tx * tx * (3 - 2 * tx), uy = ty * ty * (3 - 2 * ty);
        const x0 = ((ix % N) + N) % N, y0 = ((iy % N) + N) % N, x1 = (x0 + 1) % N, y1 = (y0 + 1) % N;
        const a0 = a[y0 * N + x0] * (1 - ux) + a[y0 * N + x1] * ux;
        const a1 = a[y1 * N + x0] * (1 - ux) + a[y1 * N + x1] * ux;
        return a0 * (1 - uy) + a1 * uy;
      };
    }
    const n8 = tileNoise(8, 101), n24 = tileNoise(24, 202), r = NC.mulberry32(55123);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const j = y * S + x, k = j * 4;
      const macro = n8(x, y) * 9 + n24(x, y) * 5;
      const grain = (r() - 0.5) * 15 + (r() < 0.025 ? (r() - 0.35) * 32 : 0);
      const v = Math.max(86, Math.min(178, 130 + macro + grain + (hp ? hp[j] * 0.65 : 0)));
      p[k] = v; p[k + 1] = v + 1; p[k + 2] = v + 3; p[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 16;
    return t;
  }

  // 建筑风格表：st 0 低层住宅 1 中层住宅 2 高层住宅 3 商业 4 公共 5 工业 6 写字楼 7 商场
  const STYLE = [
    { key: 'res0', tileW: 11, floorH: 3.1, cols: 4, pal: [[0.72, 0.66, 0.58], [0.66, 0.62, 0.56], [0.6, 0.57, 0.52], [0.7, 0.64, 0.56], [0.56, 0.54, 0.52], [0.64, 0.55, 0.47], [0.62, 0.5, 0.44]], roof: [[0.15, 0.155, 0.175], [0.19, 0.125, 0.105], [0.17, 0.17, 0.19], [0.13, 0.14, 0.16]] },
    { key: 'res1', tileW: 12, floorH: 3.2, cols: 4, pal: [[0.68, 0.66, 0.62], [0.6, 0.6, 0.62], [0.66, 0.62, 0.56], [0.56, 0.58, 0.62], [0.7, 0.68, 0.64], [0.62, 0.52, 0.46]], roof: [[0.14, 0.15, 0.17], [0.16, 0.16, 0.18], [0.21, 0.135, 0.11]] },
    { key: 'tower', tileW: 12, floorH: 3.25, cols: 4, pal: [[0.68, 0.68, 0.66], [0.6, 0.63, 0.68], [0.7, 0.66, 0.6], [0.56, 0.59, 0.64], [0.64, 0.6, 0.56], [0.52, 0.52, 0.54]], roof: [[0.13, 0.14, 0.16], [0.16, 0.16, 0.18]] },
    { key: 'comm', tileW: 12, floorH: 3.4, cols: 4, pal: [[0.64, 0.62, 0.6], [0.56, 0.58, 0.62], [0.68, 0.63, 0.57], [0.6, 0.54, 0.5], [0.52, 0.55, 0.6], [0.58, 0.42, 0.36]], roof: [[0.13, 0.14, 0.16], [0.17, 0.17, 0.19]] },
    { key: 'public', tileW: 12, floorH: 3.6, cols: 4, pal: [[0.7, 0.68, 0.64], [0.64, 0.62, 0.58], [0.6, 0.62, 0.65], [0.68, 0.64, 0.56]], roof: [[0.15, 0.16, 0.18], [0.19, 0.19, 0.21]] },
    { key: 'ind', tileW: 14, floorH: 4.4, cols: 4, pal: [[0.56, 0.58, 0.62], [0.5, 0.53, 0.57], [0.6, 0.58, 0.54]], roof: [[0.19, 0.21, 0.24], [0.15, 0.21, 0.27]] },
    { key: 'glass', tileW: 12, floorH: 3.25, cols: 8, pal: [[0.9, 0.95, 1.0], [0.8, 0.88, 0.96], [0.95, 0.93, 0.9], [0.74, 0.82, 0.9], [0.86, 0.9, 0.98]], roof: [[0.12, 0.14, 0.18]] },
    { key: 'comm', tileW: 13, floorH: 4.0, cols: 4, pal: [[0.6, 0.58, 0.58], [0.54, 0.56, 0.6], [0.64, 0.6, 0.56], [0.56, 0.44, 0.4]], roof: [[0.13, 0.14, 0.16]] },
  ];
  // 核心商圈真实地标材质校准：依据 OSM 店招名称 + 实测坐标匹配到的建筑质心
  // 每项 [cx, cz, 匹配半径, 材质key, 顶点色调(rgb倍率), 小地图标签]
  // 真实外观依据：IFS/王府井/海信广场/万达=玻璃幕墙+石材，百货=石材+玻璃，商务大厦=玻璃幕墙/铝板
  const LANDMARKS = [
    [-243, 71, 40, 'glass', [0.92, 0.96, 1.0], ''],
    [-128, -12, 30, 'glassSilver', [0.92, 0.96, 1.0], ''],
    [-562, -156, 45, 'comm', [1.06, 1.04, 1.0], '王府井百货'],
    [-438, -211, 40, 'comm', [1.02, 1.0, 0.96], '平和堂'],
    [-320, -238, 35, 'comm', [1.02, 0.99, 0.94], '新世界百货'],
    [-1179, 198, 40, 'glassSilver', [1.0, 1.02, 1.04], '海信广场'],
    [-1031, -604, 60, 'glassSilver', [1.0, 1.02, 1.04], '开福万达广场'],
    [-535, 256, 30, 'aluDark', [1.0, 0.98, 0.95], '悦方ID MALL'],
    [-541, 699, 30, 'comm', [1.02, 0.98, 0.94], ''],
    [-566, 532, 35, 'comm', [1.02, 0.98, 0.94], ''],
    [-557, 370, 35, 'comm', [1.02, 0.98, 0.94], '黄兴路步行街'],
    [-545, 782, 30, 'comm', [1.02, 0.98, 0.94], ''],
    [-558, -245, 30, 'glassSilver', [0.98, 0.98, 1.0], '7mall'],
    [-1151, -51, 35, 'comm', [1.02, 0.99, 0.95], ''],
    [-170, 768, 25, 'glassSilver', [0.95, 0.97, 1.0], ''],
    [-486, 776, 25, 'glass', [0.95, 0.97, 1.0], ''],
    [-841, 57, 25, 'glassSilver', [0.95, 0.97, 1.0], ''],
    [462, -423, 30, 'glass', [0.95, 0.97, 1.0], ''],
    [-136, 193, 30, 'glass', [0.96, 0.98, 1.0], ''],
    [223, 236, 30, 'glassSilver', [0.96, 0.98, 1.0], ''],
    [-566, -365, 25, 'glass', [0.96, 0.98, 1.0], ''],
    [483, -696, 35, 'glass', [0.97, 0.97, 0.98], ''],
    [471, 326, 30, 'glassSilver', [0.96, 0.98, 1.0], ''],
    [-436, -117, 30, 'glass', [0.96, 0.98, 1.0], ''],
    [-125, 327, 25, 'tower', [0.98, 0.98, 0.98], ''],
    [-412, -663, 25, 'glass', [0.96, 0.98, 1.0], 'TX年轻力中心'],
  ];

  // ============================================================ I 批：地面微结构图集
  // 4 格 128×128：铸铁井盖 / 路缘雨水篦 / 沥青修补块 / 盲道转角提示砖
  function microAtlas() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    const r = NC.mulberry32(8821);
    g.clearRect(0, 0, 256, 256);
    // [0,0] 铸铁井盖
    g.save(); g.translate(64, 64);
    g.fillStyle = '#5c6064'; g.beginPath(); g.arc(0, 0, 58, 0, 6.283); g.fill();
    g.strokeStyle = '#8c9194'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 56, 0, 6.283); g.stroke();
    g.strokeStyle = '#34373a'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 45, 0, 6.283); g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      g.strokeStyle = i % 2 ? '#7d8184' : '#42464a'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(Math.cos(a) * 16, Math.sin(a) * 16); g.lineTo(Math.cos(a) * 44, Math.sin(a) * 44); g.stroke();
    }
    g.fillStyle = '#6b6f72'; g.beginPath(); g.arc(0, 0, 15, 0, 6.283); g.fill();
    g.strokeStyle = '#969894'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 15, 0, 6.283); g.stroke();
    for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(120,86,54,' + (0.08 + r() * 0.18).toFixed(2) + ')'; g.fillRect(r() * 100 - 50, r() * 100 - 50, 2 + r() * 6, 2 + r() * 5); }
    g.restore();
    // [1,0] 路缘雨水篦（横向铸铁栅条）
    g.fillStyle = '#25282b'; g.fillRect(132, 8, 116, 112);
    g.strokeStyle = '#6b6f72'; g.lineWidth = 3; g.strokeRect(134, 10, 112, 108);
    for (let y = 18; y <= 110; y += 12) {
      g.fillStyle = '#4d5154'; g.fillRect(138, y, 104, 6);
      g.fillStyle = 'rgba(180,185,188,0.22)'; g.fillRect(138, y, 104, 1.5);
    }
    g.fillStyle = '#3a3d40'; g.fillRect(186, 10, 8, 108);
    // [0,1] 沥青修补块（不规则深色补丁 + 热沥青封边）
    g.fillStyle = '#4c4f53';
    g.beginPath(); g.moveTo(4, 144); g.lineTo(40, 134); g.lineTo(96, 137); g.lineTo(122, 150);
    g.lineTo(118, 216); g.lineTo(80, 232); g.lineTo(22, 224); g.lineTo(3, 202); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(18,20,22,0.55)'; g.lineWidth = 5; g.stroke();
    for (let i = 0; i < 120; i++) { g.fillStyle = 'rgba(20,22,25,' + (0.05 + r() * 0.14).toFixed(2) + ')'; g.fillRect(8 + r() * 108, 140 + r() * 84, 2 + r() * 5, 1 + r() * 3); }
    // [1,1] 盲道转角提示砖（黄底 + 圆点凸纹）
    g.fillStyle = '#c6a44e'; g.fillRect(130, 130, 120, 120);
    g.strokeStyle = '#a98b3f'; g.lineWidth = 3; g.strokeRect(132, 132, 116, 116);
    for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx < 4; xx++) {
      const px = 148 + xx * 28, py = 148 + yy * 28;
      g.fillStyle = '#dfc06e'; g.beginPath(); g.arc(px, py, 8, 0, 6.283); g.fill();
      g.fillStyle = 'rgba(90,70,30,0.3)'; g.beginPath(); g.arc(px + 1.5, py + 2, 8, 0, 6.283); g.fill();
      g.fillStyle = '#dfc06e'; g.beginPath(); g.arc(px, py, 7, 0, 6.283); g.fill();
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
  }

  let MAT = null;
  function initMaterials() {
    if (MAT) return;
    const T = {
      // 涂料类（真石漆 / 灰泥）：住宅，细腻柔和墙面
      res0: facadeTex({ mat: 'paint', texKey: 'stucco_diff', texAlpha: 0.42, wall: '#e2d8c8', glass: '#5b7893', glass2: '#4a657e', litCol: '#ffd9a0', lit: 0.13, margin: 14, top: 13, winH: 30, balcony: 'rgba(72,58,48,0.72)', rail: 'bars', band: 'rgba(0,0,0,0.13)', sill: 'rgba(255,255,255,0.22)', ac: 0.34, win: 'casement', seed: 11 }),
      res1: facadeTex({ mat: 'paint', texKey: 'plaster_diff', texAlpha: 0.46, wall: '#d6d2ca', glass: '#5f7d97', glass2: '#4e6a84', litCol: '#ffe0a8', lit: 0.11, margin: 13, top: 12, winH: 32, balcony: '#9a958b', rail: 'glass', band: 'rgba(0,0,0,0.12)', sill: 'rgba(255,255,255,0.2)', ac: 0.3, seed: 23 }),
      // 铝板幕墙类：高层住宅 / 公寓，金属板缝 + 带窗
      tower: facadeTex({ mat: 'aluminum', texKey: 'cladding_diff', texAlpha: 0.62, wall: '#d8d5cf', glass: '#5d809f', glass2: '#4c6d8c', litCol: '#ffe2b0', lit: 0.13, margin: 8, top: 10, winH: 36, balcony: '#a3a199', rail: 'glass', band: 'rgba(0,0,0,0.1)', mullH: true, win: 'strip', ac: 0.14, seed: 37 }),
      // 石材干挂类：商业 / 公共建筑，石缝 + 大窗
      comm: facadeTex({ mat: 'stone', texKey: 'stonetile_diff', texAlpha: 0.72, wall: '#d6d2c8', glass: '#567a96', glass2: '#466680', litCol: '#ffd898', lit: 0.18, margin: 5, top: 8, winH: 42, band: '#6c675f', mullH: true, win: 'strip', ac: 0.20, seed: 51 }),
      public: facadeTex({ mat: 'stone', texKey: 'granite_wall' in (NC.CC0 && NC.CC0.tex || {}) ? 'granite_wall' : 'stone_diff', texAlpha: 0.68, wall: '#e0dbd0', glass: '#658199', glass2: '#536d86', litCol: '#ffe6b8', lit: 0.09, margin: 10, top: 12, winH: 38, band: 'rgba(0,0,0,0.1)', mullH: true, win: 'strip', seed: 67 }),
      // 涂料 / 工业
      ind: facadeTex({ mat: 'paint', texKey: 'plaster_diff', texAlpha: 0.4, wall: '#a8aeb4', glass: '#6a7c8c', glass2: '#596b7b', litCol: '#ffe0a8', lit: 0.05, margin: 24, top: 22, winH: 12, band: '#7c828a', win: 'casement', seed: 79 }),
      // 玻璃幕墙：写字楼 / CBD
      glass: curtainTex('#1c4666', '#4a96ba', '#e2f4ff', 911),
      // 四类细分变体
      glassSilver: curtainTex('#3d5a72', '#a8c6de', '#eef7ff', 1207),
      aluDark: facadeTex({ mat: 'aluminum', texKey: 'ftile_diff', texAlpha: 0.62, wall: '#b6bcc4', glass: '#52738f', glass2: '#42607b', litCol: '#ffe0a8', lit: 0.16, margin: 4, top: 6, winH: 44, mullH: true, win: 'strip', seed: 91 }),
      stoneWarm: facadeTex({ mat: 'stone', texKey: 'stonetile_diff', texAlpha: 0.74, wall: '#dfd6c8', glass: '#617d96', glass2: '#506a83', litCol: '#ffdca0', lit: 0.12, margin: 9, top: 11, winH: 34, sill: 'rgba(255,255,255,0.2)', win: 'casement', seed: 103 }),
      paintCream: facadeTex({ mat: 'paint', texKey: 'stucco_diff', texAlpha: 0.36, wall: '#ede4d4', glass: '#627f99', glass2: '#526c87', litCol: '#ffdfa4', lit: 0.12, margin: 12, top: 11, winH: 33, balcony: 'rgba(120,104,88,0.7)', rail: 'glass', ac: 0.28, win: 'casement', seed: 117 }),
      pave: paveTex(),
      shop0: shopTex(4242, 0), shop1: shopTex(9117, 13), shop2: shopTex(5521, 29), shop3: shopTex(8834, 47),
      asphalt: cleanAsphaltTex(), gp: granitePaverTex(),
    };
    // PBR：法线贴图 + 自发光遮罩（亮灯的窗户/店招/橱窗）
    const N = {}, E = {};
    ['res0', 'res1', 'tower', 'comm', 'public', 'ind', 'glass', 'glassSilver', 'aluDark', 'stoneWarm', 'paintCream', 'pave', 'gp', 'shop0', 'shop1', 'shop2', 'shop3'].forEach(function (k) {
      N[k] = normalFromTex(T[k], k === 'glass' || k === 'glassSilver' ? 0.55 : 0.95);
      if (T[k].emTex) E[k] = T[k].emTex;
    });
    N.asphalt = normalFromTex(T.asphalt, 0.20);
    // CC0 写实贴图（若有）：路面与人行道使用实拍漫反射/法线/粗糙度
    const cc0 = NC.CC0 && NC.CC0.ready ? NC.CC0 : null;
    if (cc0) {
      const ar = cc0.get('asphalt_rough'); if (ar) T.asphaltRough = ar;
      const pr = cc0.get('pave_rough'); if (pr) T.paveRough = pr;
    }
    T.normal = N; T.emissive = E;
    T.roughMapMap = {}; ['res0', 'res1', 'tower', 'comm', 'public', 'ind', 'aluDark', 'stoneWarm', 'paintCream'].forEach(function (k) { if (T[k].roughTex) T.roughMapMap[k] = T[k].roughTex; });
    const std = function (map, nk, o) {
      return new THREE.MeshStandardMaterial(Object.assign({
        map: map, normalMap: N[nk] || null, normalScale: new THREE.Vector2(0.8, 0.8),
        roughness: 0.86, metalness: 0.0, envMapIntensity: 0.55, vertexColors: true, roughnessMap: T.roughMapMap ? T.roughMapMap[nk] : null,
      }, o || {}));
    };
    const facadeMat = function (k, o) { return std(T[k], k, Object.assign({ emissive: 0xffffff, emissiveMap: E[k] || null, emissiveIntensity: 0.62 }, o || {})); };
    const shopMat = function (k) { return std(T[k], k, { normalMap: null, roughnessMap: null, roughness: 0.38, metalness: 0.05, envMapIntensity: 0.75, emissive: 0xffffff, emissiveMap: E[k] || null, emissiveIntensity: 1.1 }); };
    // 四类真实材质的 PBR 参数：玻璃幕墙(高金属/低粗糙/强反射)、铝板(金属板缝)、石材(粗糙干挂)、涂料(柔光)
    const glassMat = function (k) { return new THREE.MeshStandardMaterial({ map: T[k], normalMap: N[k], normalScale: new THREE.Vector2(0.14, 0.14), vertexColors: true, roughness: 0.12, metalness: 0.24, envMapIntensity: 1.85, emissive: 0xffffff, emissiveMap: E[k] || null, emissiveIntensity: 0.65 }); };
    const nrm = function (k, fb) { return cc0 ? cc0.get(k) || fb : fb; };
    MAT = {
      // 涂料：非金属、粗糙、柔光
      res0: facadeMat('res0', { roughness: 0.9, metalness: 0.0, envMapIntensity: 0.25, normalMap: nrm('stucco_nor', N.res0) }),
      res1: facadeMat('res1', { roughness: 0.88, metalness: 0.0, envMapIntensity: 0.26, normalMap: nrm('plaster_nor', N.res1) }),
      paintCream: facadeMat('paintCream', { roughness: 0.9, metalness: 0.0, envMapIntensity: 0.24, normalMap: nrm('stucco_nor', N.paintCream) }),
      ind: facadeMat('ind', { roughness: 0.92, metalness: 0.0, envMapIntensity: 0.22, normalMap: nrm('plaster_nor', N.ind) }),
      // 铝板幕墙：中等金属度、较低粗糙度、板缝法线
      tower: facadeMat('tower', { roughness: 0.42, metalness: 0.52, envMapIntensity: 0.85, normalMap: nrm('cladding_nor', N.tower) }),
      aluDark: facadeMat('aluDark', { roughness: 0.34, metalness: 0.62, envMapIntensity: 0.95, normalMap: nrm('ftile_nor', N.aluDark) }),
      // 石材干挂：粗糙、低反射、石材法线
      comm: facadeMat('comm', { roughness: 0.78, metalness: 0.04, envMapIntensity: 0.36, normalMap: nrm('stonetile_nor', N.comm) }),
      public: facadeMat('public', { roughness: 0.76, metalness: 0.05, envMapIntensity: 0.38, normalMap: nrm('stone_nor', N.public) }),
      stoneWarm: facadeMat('stoneWarm', { roughness: 0.8, metalness: 0.03, envMapIntensity: 0.34, normalMap: nrm('stone_nor', N.stoneWarm) }),
      // 玻璃幕墙
      glass: glassMat('glass'), glassSilver: glassMat('glassSilver'),
      shop0: shopMat('shop0'), shop1: shopMat('shop1'), shop2: shopMat('shop2'), shop3: shopMat('shop3'),
      // 人行道：花岗岩方砖（CC0 precast_stone_paving）
      pave: std(T.gp, 'gp', {
        color: 0xf6f4f0, roughness: 0.82, metalness: 0.02, envMapIntensity: 0.32,
        normalMap: N.gp, roughnessMap: null,
        normalScale: new THREE.Vector2(0.26, 0.26),
      }),
      // 广场铺装：小方砖（CC0 square_brick_paving）
      plaza: new THREE.MeshStandardMaterial({
        map: cc0 ? cc0.get('plaza_diff') || T.pave : T.pave,
        normalMap: cc0 ? cc0.get('plaza_nor') || N.pave : N.pave,
        roughnessMap: cc0 ? cc0.get('plaza_rough') || null : null,
        normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.84, metalness: 0.02,
        envMapIntensity: 0.28, vertexColors: true, color: 0xf0ede8,
      }),
      // 绿地草地（CC0 grass_ground）
      lawn: new THREE.MeshStandardMaterial({
        map: cc0 ? cc0.get('lawn_diff') || null : null,
        normalMap: cc0 ? cc0.get('lawn_nor') || null : null,
        normalScale: new THREE.Vector2(0.32, 0.32), roughness: 0.96, metalness: 0.0,
        envMapIntensity: 0.14, vertexColors: true,
      }),
      // 盲道（行进盲道条状凸棱，CC0 程序化贴图；无贴图时退回顶点黄色）
      tactile: new THREE.MeshStandardMaterial({
        map: cc0 ? cc0.get('tactile_diff') || null : null,
        roughness: 0.72, metalness: 0.0, envMapIntensity: 0.22, vertexColors: true,
        color: cc0 && cc0.get('tactile_diff') ? 0xffffff : 0xffffff,
      }),
      // 城市底面铺装：OSM 数据缺口（如五一广场步行区）显示为花岗岩铺装，避免大片纯灰底
      ground: (function () {
        const m = std(T.gp, 'gp', {
          color: 0xeae8e4, roughness: 0.84, metalness: 0.02, envMapIntensity: 0.25,
          normalMap: N.gp,
          normalScale: new THREE.Vector2(0.32, 0.32),
        });
        m.vertexColors = false;
        return m;
      })(),
      // 路缘石（花岗岩条石：顶面 + 朝车行道立面）
      curb: new THREE.MeshStandardMaterial({
        map: cc0 ? cc0.get('curb_diff') || null : null,
        roughness: 0.76, metalness: 0.02, envMapIntensity: 0.28, vertexColors: true,
        color: 0xf4f3f0,
      }),
      road: std(T.asphalt, 'asphalt', {
        color: 0xd9dde3, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.07,
        normalMap: N.asphalt,
        roughnessMap: T.asphaltRough || null, normalScale: new THREE.Vector2(0.36, 0.36),
      }),
      roof: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.2 }),
    };
    // 注册到环境系统：昼夜控制窗户/店铺/幕墙自发光，雨天控制路面潮湿反光
    if (NC.Env) {
      NC.Env.reg(MAT.res0, 0.18, 1.15); NC.Env.reg(MAT.res1, 0.18, 1.15); NC.Env.reg(MAT.paintCream, 0.18, 1.15); NC.Env.reg(MAT.ind, 0.1, 1.2);
      NC.Env.reg(MAT.tower, 0.18, 1.15); NC.Env.reg(MAT.aluDark, 0.18, 1.15);
      NC.Env.reg(MAT.comm, 0.16, 1.18); NC.Env.reg(MAT.public, 0.16, 1.15); NC.Env.reg(MAT.stoneWarm, 0.16, 1.15);
      NC.Env.reg(MAT.glass, 0.15, 1.15); NC.Env.reg(MAT.glassSilver, 0.15, 1.15);
      NC.Env.reg(MAT.shop0, 0.38, 1.15); NC.Env.reg(MAT.shop1, 0.38, 1.15); NC.Env.reg(MAT.shop2, 0.38, 1.15); NC.Env.reg(MAT.shop3, 0.38, 1.15);
      NC.Env.regWet(MAT.road, 0.34, 0.42, 0.78);
      NC.Env.regWet(MAT.pave, 0.42, 0.35, 0.82);
      NC.Env.regWet(MAT.plaza, 0.40, 0.38, 0.80);
      NC.Env.regWet(MAT.curb, 0.46, 0.32, 0.80);
      NC.Env.regWet(MAT.ground, 0.20, 0.50, 0.80);
    }
    // G 批：楼上窗户视差室内（底商橱窗技术向上推广）
    ['res0', 'res1', 'paintCream', 'ind', 'tower', 'aluDark', 'comm', 'public', 'stoneWarm'].forEach(function (k) {
      applyWindowRoom(MAT[k], T[k].boxParams, false);
    });
    applyWindowRoom(MAT.glass, null, true);
    applyWindowRoom(MAT.glassSilver, null, true);
  }

  // ============================================================ 合并几何容器
  function WallGeo() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  function FlatGeo() { this.p = []; this.n = []; this.c = []; this.i = []; this.uv = []; this.uvOn = false; this.uvScale = 0.09; }
  FlatGeo.prototype.tri = function (x1, y1, z1, x2, y2, z2, x3, y3, z3, r, g, b) {
    const k = this.p.length / 3;
    // 统一为法线朝上（+y）的绕序，避免水平面被背面剔除
    const flip = (z2 - z1) * (x3 - x1) - (x2 - x1) * (z3 - z1) < 0;
    if (flip) this.p.push(x1, y1, z1, x3, y3, z3, x2, y2, z2);
    else this.p.push(x1, y1, z1, x2, y2, z2, x3, y3, z3);
    if (this.uvOn) {
      const s = this.uvScale;
      if (flip) this.uv.push(x1 * s, z1 * s, x3 * s, z3 * s, x2 * s, z2 * s);
      else this.uv.push(x1 * s, z1 * s, x2 * s, z2 * s, x3 * s, z3 * s);
    }
    this.n.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    this.c.push(r, g, b, r, g, b, r, g, b);
    this.i.push(k, k + 1, k + 2);
  };
  FlatGeo.prototype.mesh = function (mat, receive) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.uvOn) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = receive !== false; m.frustumCulled = false; m.matrixAutoUpdate = false;
    return m;
  };

  // 带 UV 的水平面容器（人行道铺装）
  function WalkGeo() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  WalkGeo.prototype.tri = function (x1, y, z1, u1, v1, x2, z2, u2, v2, x3, z3, u3, v3, r, g, b) {
    const k = this.p.length / 3;
    if ((z2 - z1) * (x3 - x1) - (x2 - x1) * (z3 - z1) < 0) {
      this.p.push(x1, y, z1, x3, y, z3, x2, y, z2); this.uv.push(u1, v1, u3, v3, u2, v2);
    } else {
      this.p.push(x1, y, z1, x2, y, z2, x3, y, z3); this.uv.push(u1, v1, u2, v2, u3, v3);
    }
    this.n.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    this.c.push(r, g, b, r, g, b, r, g, b);
    this.i.push(k, k + 1, k + 2);
  };
  WalkGeo.prototype.mesh = function (mat, receive) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = receive !== false; m.frustumCulled = false; m.matrixAutoUpdate = false;
    return m;
  };

  // 通用四边形（显式法线 + UV）：路缘石顶面与朝车行道的立面
  function QuadGeo() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  QuadGeo.prototype.quad = function (x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, nx, ny, nz, u0, v0, u1, v1, u2, v2, u3, v3, r, g, b) {
    const k = this.p.length / 3;
    this.p.push(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3);
    for (let j = 0; j < 4; j++) this.n.push(nx, ny, nz);
    this.uv.push(u0, v0, u1, v1, u2, v2, u3, v3);
    for (let j = 0; j < 4; j++) this.c.push(r, g, b);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  // 朝上四边形（自动修正绕序）：参数顺序 内起点、内终点、外终点、外起点
  function quadUp(q, x0, z0, x1, z1, x2, z2, x3, z3, y, u0, v0, u1, v1, u2, v2, u3, v3, r, g, b) {
    const cr = (z1 - z0) * (x2 - x0) - (x1 - x0) * (z2 - z0);
    if (cr >= 0) q.quad(x0, y, z0, x1, y, z1, x2, y, z2, x3, y, z3, 0, 1, 0, u0, v0, u1, v1, u2, v2, u3, v3, r, g, b);
    else q.quad(x0, y, z0, x3, y, z3, x2, y, z2, x1, y, z1, 0, 1, 0, u0, v0, u3, v3, u2, v2, u1, v1, r, g, b);
  }
  // 任意朝向四边形（自动修正绕序以匹配给定法线）
  function quadN(q, p, nx, ny, nz, uv, r, g, b) {
    const ax = p[3] - p[0], ay = p[4] - p[1], az = p[5] - p[2], bx = p[6] - p[0], by = p[7] - p[1], bz = p[8] - p[2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    if (cx * nx + cy * ny + cz * nz >= 0) q.quad(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8], p[9], p[10], p[11], nx, ny, nz, uv[0], uv[1], uv[2], uv[3], uv[4], uv[5], uv[6], uv[7], r, g, b);
    else q.quad(p[0], p[1], p[2], p[9], p[10], p[11], p[6], p[7], p[8], p[3], p[4], p[5], nx, ny, nz, uv[0], uv[1], uv[6], uv[7], uv[4], uv[5], uv[2], uv[3], r, g, b);
  }
  QuadGeo.prototype.mesh = function (mat, receive) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = receive !== false; m.frustumCulled = false; m.matrixAutoUpdate = false;
    return m;
  };

  // 把扁平数组多边形（可能凹）按 y 高度铺到 FlatGeo
  function addPolyFlat(fg, pts, off, y, r, g, b) {
    const n = (pts.length - off) >> 1;
    if (n < 3) return;
    const contour = [];
    for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(pts[off + i * 2], pts[off + i * 2 + 1]));
    let faces;
    try { faces = THREE.ShapeUtils.triangulateShape(contour, []); } catch (e) { faces = null; }
    if (!faces || !faces.length) { for (let i = 1; i < n - 1; i++) addTriUp(fg, contour[0], contour[i], contour[i + 1], y, r, g, b); return; }
    for (let k = 0; k < faces.length; k++) {
      const f = faces[k]; addTriUp(fg, contour[f[0]], contour[f[1]], contour[f[2]], y, r, g, b);
    }
  }
  function addTriUp(fg, a, b, c, y, r, g, bl) {
    // 保证朝上（法线 +y）
    const cy = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y);
    if (cy > 0) fg.tri(a.x, y, a.y, b.x, y, b.y, c.x, y, c.y, r, g, bl);
    else fg.tri(a.x, y, a.y, c.x, y, c.y, b.x, y, b.y, r, g, bl);
  }

  // ============================================================ 红绿灯相位
  // 相位循环：轴0 绿9s → 黄2.5s → 全红0.8s → 轴1 绿9s → 黄2.5s → 全红0.8s（周期 24.6s，按路口错峰）
  // 返回 0=绿 1=黄 2=红
  NC.TL_G = 9.0; NC.TL_Y = 2.5; NC.TL_R = 0.8; NC.TL_CYCLE = 24.6;
  NC.tlPhase = function (ci, axis, t) {
    let p = (t + ci * 3.7) % 24.6;
    if (p < 0) p += 24.6;
    if (p < 9.0) return axis === 0 ? 0 : 2;
    p -= 9.0;
    if (p < 2.5) return axis === 0 ? 1 : 2;
    p -= 2.5;
    if (p < 0.8) return 2;
    p -= 0.8;
    if (p < 9.0) return axis === 1 ? 0 : 2;
    p -= 9.0;
    if (p < 2.5) return axis === 1 ? 1 : 2;
    return 2;
  };

  // ============================================================ 主入口
  NC.buildWorld = function (scene) {
    const _WT = window.__NC_WORLD_T = { t0: performance.now() };
    const _wp = function (k) { _WT[k] = Math.round(performance.now() - _WT.t0); };
    const rnd = NC.mulberry32(20261218);
    const W = {
      aabbs: [], blocks: [], pickups: [], parked: [], trees: [], lamps: [], spinners: [], labels: [], walk: [],
      roadsEW: [], roadsNS: [], signs: [],
    };
    NC.WORLD = W;
    CS.initTextures();
    initMaterials();

    // ---------------------------------------------------------- 水系
    const river = C.w[0], islands = [], lakes = [], lakeBB = [];
    for (let i = 1; i < C.w.length; i++) {
      const w = C.w[i];
      if (w[0] === 1) islands.push(w);
      else { const bb = bboxOf(w, 1); bb.poly = w; lakes.push(w); lakeBB.push(bb); }
    }
    const riverBB = bboxOf(river, 1);
    const islandBB = islands.map(function (w) { return bboxOf(w, 1); });
    // 跨水桥梁：凡是路段上有采样点落在水面（江 / 湖）上的，整段视为桥面可通行。
    // 旧逻辑只认 bridge 标记且只看中点，长桥 / 支流上的路经常整段被判成水域走不上去。
    function rawWet(x, z) {
      if (pip(x, z, river, 1) && !isIsland(x, z)) return true;
      for (let i = 0; i < lakeBB.length; i++) {
        const bb = lakeBB[i];
        if (x >= bb.x0 && x <= bb.x1 && z >= bb.z0 && z <= bb.z1 && pip(x, z, bb.poly, 1)) return true;
      }
      return false;
    }
    const bridgeSegs = [];
    for (let ri = 0; ri < C.r.length; ri++) {
      const r = C.r[ri];
      if (r[0] > 5) continue;
      const hw = ROAD[r[0]].w * 0.5 + 1.2;
      for (let i = 2; i < r.length - 2; i += 2) {
        const ax = r[i], az = r[i + 1], bx = r[i + 2], bz = r[i + 3];
        const L = Math.hypot(bx - ax, bz - az) || 1;
        const n = Math.max(1, Math.ceil(L / 10));
        let wet = false;
        for (let k = 0; k <= n && !wet; k++) { const t = k / n; if (rawWet(ax + (bx - ax) * t, az + (bz - az) * t)) wet = true; }
        if (!wet) continue;
        bridgeSegs.push({ ax: ax, az: az, bx: bx, bz: bz, hw: hw, y: ROAD[r[0]].y + 0.02, cls: r[0], x0: Math.min(ax, bx) - 14, x1: Math.max(ax, bx) + 14, z0: Math.min(az, bz) - 14, z1: Math.max(az, bz) + 14 });
      }
    }
    function isIsland(x, z) {
      for (let i = 0; i < islands.length; i++) {
        const bb = islandBB[i];
        if (x < bb.x0 || x > bb.x1 || z < bb.z0 || z > bb.z1) continue;
        if (pip(x, z, islands[i], 1)) return true;
      }
      return false;
    }
    NC.isIsland = isIsland;
    NC.inRiver = function (x, z) {
      if (x < riverBB.x0 || x > riverBB.x1 || z < riverBB.z0 || z > riverBB.z1) return false;
      return pip(x, z, river, 1) && !isIsland(x, z);
    };
    NC.inWater = function (x, z) {
      let wet = false;
      for (let i = 0; i < lakeBB.length; i++) {
        const bb = lakeBB[i];
        if (x >= bb.x0 && x <= bb.x1 && z >= bb.z0 && z <= bb.z1 && pip(x, z, bb.poly, 1)) { wet = true; break; }
      }
      if (!wet && NC.inRiver(x, z)) wet = true;
      if (!wet) return false;
      if (isIsland(x, z)) return false;   // 湖中岛（如梅溪湖节庆岛）为陆地，可步行
      for (let i = 0; i < bridgeSegs.length; i++) {
        const s = bridgeSegs[i];
        if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
        if (segDist(x, z, s.ax, s.az, s.bx, s.bz) < s.hw) return false;
      }
      return true;
    };
    W.inWalk = function () { return false; };
    NC.groundH = function () { return 0.03; };

    _wp('water');
    // ---------------------------------------------------------- 地面 / 水面 / 岛屿 / 绿地
    const gGeo = new THREE.PlaneGeometry(15400, 8800, 1, 1);
    {
      const uv = gGeo.attributes.uv, pos = gGeo.attributes.position, gs = 1 / 2.4;   // 每 2.4m 一周期（0.6m 花岗岩砖）
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * gs, pos.getY(i) * gs);
    }
    const groundM = new THREE.Mesh(gGeo, MAT.ground);
    // 底面下沉到 -0.6：与广场/草地/水面拉开深度差，避免远距离深度精度不足导致共面条纹（z-fighting）
    groundM.rotation.x = -PI / 2; groundM.position.set(-2750, -0.02, 0); groundM.receiveShadow = true; scene.add(groundM);
    W.wetReflectMeshes = [groundM];

    // 程序化江面波纹法线贴图（世界坐标 UV 平铺，多组斜交波纹叠加，消除平面镜子式灰白天空反光）
    const wNormTex = (function () {
      const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
      const ctx = c.getContext('2d'), img = ctx.createImageData(S, S), d = img.data;
      const h = new Float32Array(S * S);
      // 整数周期频率保证贴图四方连续无缝，消除水面平铺网格缝
      const waves = [[2, 1, 2, 1], [-1, 3, 3, 0.62], [3, -1, 5, 0.35], [-4, -3, 7, 0.18]];
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        let v = 0;
        for (const w of waves) v += Math.sin((x * w[0] + y * w[1]) * Math.PI * 2 / S + w[2]) * w[3];
        h[y * S + x] = v;
      }
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const dx = (h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S]) * 0.55;
        const dy = (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * 0.55;
        let nx = -dx, ny = -dy, nz = 1, l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
        const i = (y * S + x) * 4; d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
      return t;
    })();
    NC._waterNormal = wNormTex;
    // 江面满屏时 PBR+PMREM 采样开销极高；改用轻量 Lambert 保留波纹法线，
    // 镜面倒影由 Reflection 注入提供，白天用自发光补回天光亮度
    const waterMat = new THREE.MeshLambertMaterial({ color: 0x0d2628, normalMap: wNormTex, normalScale: new THREE.Vector2(0.4, 0.4), emissive: 0x0e3a4a, emissiveIntensity: 0.36 });
    const fgWater = new FlatGeo(); fgWater.uvOn = true; fgWater.uvScale = 0.045;
    addPolyFlat(fgWater, river, 1, 0.012, 1, 1, 1);
    // 湖泊与河道存在重叠多边形时，湖泊略低 4mm 绘制，消除共面 z-fighting 条带
    for (let i = 0; i < lakes.length; i++) addPolyFlat(fgWater, lakes[i], 1, 0.008, 1, 1, 1);
    const waterMesh = fgWater.mesh(waterMat, true); scene.add(waterMesh);
    NC._waterMat = waterMat;
    W.waterMesh = waterMesh;
    // 沿湘江岸线向内铺两道渐隐泡沫/浅水带（合并为单个 Mesh，不影响碰撞与地面判定）
    (function () {
      const n = (river.length - 1) >> 1;
      if (n < 3) return;
      const q = new QuadGeo();
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ax = river[1 + i * 2], az = river[2 + i * 2];
        const bx = river[1 + j * 2], bz = river[2 + j * 2];
        const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
        if (L < 0.5 || L > 120) continue;
        const nx = -dz / L, nz = dx / L;
        const mx = (ax + bx) * 0.5 + nx * 1.2, mz = (az + bz) * 0.5 + nz * 1.2;
        const sgn = (pip(mx, mz, river, 1) && !isIsland(mx, mz)) ? 1 : -1;
        const ix = nx * sgn, iz = nz * sgn;
        const h0 = Math.abs(Math.sin(ax * 12.9898 + az * 78.233) * 43758.5453) % 1;
        const h1 = Math.abs(Math.sin(bx * 12.9898 + bz * 78.233) * 43758.5453) % 1;
        const w1a = 1.0 + h0 * 0.5, w1b = 1.0 + h1 * 0.5;
        const w2a = 2.3 + h0 * 0.9, w2b = 2.3 + h1 * 0.9;
        quadUp(q, ax + ix * 0.10, az + iz * 0.10, bx + ix * 0.10, bz + iz * 0.10,
                  bx + ix * w1b, bz + iz * w1b, ax + ix * w1a, az + iz * w1a, 0.0162,
                  0, 0, 1, 0, 1, 1, 0, 1, 0.74, 0.86, 0.88);
        quadUp(q, ax + ix * w1a, az + iz * w1a, bx + ix * w1b, bz + iz * w1b,
                  bx + ix * w2b, bz + iz * w2b, ax + ix * w2a, az + iz * w2a, 0.0158,
                  0, 0, 1, 0, 1, 1, 0, 1, 0.16, 0.34, 0.36);
      }
      if (q.p.length) {
        // 泡沫带为水平铺面，使用单面避免 Three.js 透明+双面每帧两次 needsUpdate 导致着色器重编译
        const fm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.FrontSide });
        const mesh = q.mesh(fm, false); scene.add(mesh);
        NC._foamMat = fm;
      }
    })();
    // ============================================================ 桥梁：整桥聚类 + 桥体结构 + 主桥桥型
    (function buildBridges() {
      if (!bridgeSegs.length) return;
      // ---- 1) 端点连通聚类（桥段 ~10m 一段，端点重合/相邻即同桥） ----
      const nSeg = bridgeSegs.length;
      const par = new Int32Array(nSeg); for (let i = 0; i < nSeg; i++) par[i] = i;
      function find(a) { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; }
      function union(a, b) { a = find(a); b = find(b); if (a !== b) par[a] = b; }
      const ek = function (x, z) { return Math.round(x * 0.5) + ',' + Math.round(z * 0.5); };
      const emap = new Map();
      for (let i = 0; i < nSeg; i++) {
        const s = bridgeSegs[i];
        const k1 = ek(s.ax, s.az), k2 = ek(s.bx, s.bz);
        if (!emap.has(k1)) emap.set(k1, []); emap.get(k1).push(i);
        if (!emap.has(k2)) emap.set(k2, []); emap.get(k2).push(i);
      }
      emap.forEach(function (arr) { for (let i = 1; i < arr.length; i++) union(arr[0], arr[i]); });
      const gmap = new Map();
      for (let i = 0; i < nSeg; i++) { const r = find(i); if (!gmap.has(r)) gmap.set(r, []); gmap.get(r).push(bridgeSegs[i]); }

      function orderChain(raw) {
        if (raw.length <= 1) return raw.slice();
        const rem = raw.slice(), out = [];
        const cnt = new Map();
        raw.forEach(function (s) { [ek(s.ax, s.az), ek(s.bx, s.bz)].forEach(function (k) { cnt.set(k, (cnt.get(k) || 0) + 1); }); });
        let start = rem[0], endA = true;
        for (let i = 0; i < rem.length; i++) {
          const s = rem[i];
          if (cnt.get(ek(s.ax, s.az)) === 1) { start = s; endA = true; break; }
          if (cnt.get(ek(s.bx, s.bz)) === 1) { start = s; endA = false; break; }
        }
        rem.splice(rem.indexOf(start), 1);
        let cx, cz;
        if (endA) { out.push(start); cx = start.bx; cz = start.bz; }
        else { out.push({ ax: start.bx, az: start.bz, bx: start.ax, bz: start.az, hw: start.hw, y: start.y, cls: start.cls }); cx = start.ax; cz = start.az; }
        let guard = rem.length + 2;
        while (rem.length && guard-- > 0) {
          let bi = -1, flip = false, best = 1e9;
          for (let i = 0; i < rem.length; i++) {
            const s = rem[i], d1 = Math.hypot(s.ax - cx, s.az - cz), d2 = Math.hypot(s.bx - cx, s.bz - cz);
            if (d1 < best) { best = d1; bi = i; flip = false; }
            if (d2 < best) { best = d2; bi = i; flip = true; }
          }
          if (bi < 0 || best > 8) break;
          const s = rem.splice(bi, 1)[0];
          if (flip) { out.push({ ax: s.bx, az: s.bz, bx: s.ax, bz: s.az, hw: s.hw, y: s.y, cls: s.cls }); cx = s.ax; cz = s.az; }
          else { out.push(s); cx = s.bx; cz = s.bz; }
        }
        return out;
      }

      // ---- 2) 几何容器与通用面片 ----
      const qC = new QuadGeo();   // 桥体：箱梁 / 桥墩 / 桥台 / 护栏 / 塔 / 拱 / 斜拉索 / 灯杆
      const qD = new QuadGeo();   // 桥面附属：人行道板 / 标线 / 伸缩缝
      const qL = new QuadGeo();   // 自发光灯头 / 塔顶航标
      const qG = new QuadGeo();   // 夜景灯带（夜间淡入）
      const UV8 = [0, 0, 1, 0, 1, 1, 0, 1];
      let nBridge = 0, nCable = 0, nArch = 0, nPier = 0;

      function qN(q, p0, p1, p2, p3, nx, ny, nz, r, g, b) {
        quadN(q, [p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]], nx, ny, nz, UV8, r, g, b);
      }
      function qU(q, x0, z0, x1, z1, x2, z2, x3, z3, y, r, g, b) {
        quadUp(q, x0, z0, x1, z1, x2, z2, x3, z3, y, 0, 0, 1, 0, 1, 1, 0, 1, r, g, b);
      }
      // 箱体：中心 (px,pz)，沿桥轴 ±ha、侧向 ±hs、竖向 y0..y1
      function box(q, px, pz, tx, tz, nx, nz, ha, hs, y0, y1, r, g, b, r2, g2, b2) {
        const c = [
          [px - tx * ha - nx * hs, pz - tz * ha - nz * hs],
          [px + tx * ha - nx * hs, pz + tz * ha - nz * hs],
          [px + tx * ha + nx * hs, pz + tz * ha + nz * hs],
          [px - tx * ha + nx * hs, pz - tz * ha + nz * hs],
        ];
        const nn = [[-nx, -nz], [tx, tz], [nx, nz], [-tx, -tz]];
        for (let i = 0; i < 4; i++) {
          const a = c[i], bb = c[(i + 1) % 4], m = nn[i];
          qN(q, [a[0], y0, a[1]], [bb[0], y0, bb[1]], [bb[0], y1, bb[1]], [a[0], y1, a[1]], m[0], 0, m[1], r, g, b);
        }
        qN(q, [c[0][0], y1, c[0][1]], [c[1][0], y1, c[1][1]], [c[2][0], y1, c[2][1]], [c[3][0], y1, c[3][1]], 0, 1, 0, r, g, b);
        if (r2 !== undefined) qN(q, [c[0][0], y0, c[0][1]], [c[3][0], y0, c[3][1]], [c[2][0], y0, c[2][1]], [c[1][0], y0, c[1][1]], 0, -1, 0, r2, g2, b2);
      }
      function at(chain, dist) {
        let acc = 0;
        for (let i = 0; i < chain.length; i++) {
          const s = chain[i], L = Math.hypot(s.bx - s.ax, s.bz - s.az) || 0.01;
          if (acc + L >= dist || i === chain.length - 1) {
            const t = Math.max(0, Math.min(1, (dist - acc) / L));
            const tx = (s.bx - s.ax) / L, tz = (s.bz - s.az) / L;
            return { x: s.ax + (s.bx - s.ax) * t, z: s.az + (s.bz - s.az) * t, tx: tx, tz: tz, nx: -tz, nz: tx, hw: s.hw, y: s.y, cls: s.cls };
          }
          acc += L;
        }
        const s = chain[chain.length - 1];
        return { x: s.bx, z: s.bz, tx: 0, tz: 1, nx: -1, nz: 0, hw: s.hw, y: s.y, cls: s.cls };
      }

      // ---- 3) 逐桥生成 ----
      gmap.forEach(function (raw) {
        const chain = orderChain(raw);
        let len = 0; for (let i = 0; i < chain.length; i++) len += Math.hypot(chain[i].bx - chain[i].ax, chain[i].bz - chain[i].az);
        if (len < 26) return;
        nBridge++;
        let hwSum = 0; for (let i = 0; i < chain.length; i++) hwSum += chain[i].hw;
        const outer = hwSum / chain.length;      // 含人行道总半宽（bridgeSegs.hw = 车行道半宽 + 1.2）
        const roadHalf = outer - 1.2;
        const y0Avg = chain[0].y;
        const mid = at(chain, len * 0.5);
        let type = 'beam';
        if (len > 900) type = 'cable';
        else if (len >= 360 && len <= 900 && mid.x < -600 && Math.abs(mid.z) < 700) type = 'arch';
        if (type === 'cable') nCable++; else if (type === 'arch') nArch++;

        // 3.1 桥面 / 梁体 / 人行道 / 护栏 / 标线 / 伸缩缝
        let acc = 0;
        for (let i = 0; i < chain.length; i++) {
          const s = chain[i];
          const dx = s.bx - s.ax, dz = s.bz - s.az, L = Math.hypot(dx, dz) || 0.01;
          const tx = dx / L, tz = dz / L, nx = -tz, nz = tx;
          const y = s.y, outerS = s.hw, roadH = outerS - 1.2;
          const beamH = 1.45, yBot = y - beamH, yWalk = y + 0.13;
          const ex = tx * 0.15, ez = tz * 0.15;
          const Ax = s.ax - ex, Az = s.az - ez, Bx = s.bx + ex, Bz = s.bz + ez;
          for (let side = -1; side <= 1; side += 2) {
            const ox = nx * outerS * side, oz = nz * outerS * side;
            const ix = nx * roadH * side, iz = nz * roadH * side;
            // 梁侧上段 / 下段湿痕
            qN(qC, [Ax + ox, yWalk, Az + oz], [Bx + ox, yWalk, Bz + oz], [Bx + ox, yBot + 0.5, Bz + oz], [Ax + ox, yBot + 0.5, Az + oz], nx * side, 0, nz * side, 0.46, 0.47, 0.46);
            qN(qC, [Ax + ox, yBot + 0.5, Az + oz], [Bx + ox, yBot + 0.5, Bz + oz], [Bx + ox, yBot, Bz + oz], [Ax + ox, yBot, Az + oz], nx * side, 0, nz * side, 0.28, 0.31, 0.32);
            // 人行道顶面 + 内侧面
            qU(qD, Ax + ix, Az + iz, Bx + ix, Bz + iz, Bx + ox, Bz + oz, Ax + ox, Az + oz, yWalk, 0.44, 0.43, 0.41);
            qN(qC, [Ax + ix, y, Az + iz], [Bx + ix, y, Bz + iz], [Bx + ix, yWalk, Bz + iz], [Ax + ix, yWalk, Az + iz], -nx * side, 0, -nz * side, 0.42, 0.42, 0.41);
            // 护栏混凝土墙 + 两道金属横杆
            const fx = nx * (outerS - 0.13) * side, fz = nz * (outerS - 0.13) * side;
            box(qC, (Ax + Bx) * 0.5 + fx, (Az + Bz) * 0.5 + fz, tx, tz, nx, nz, L * 0.5 + 0.1, 0.08, yWalk, yWalk + 0.36, 0.56, 0.56, 0.54);
            for (let rr = 0; rr < 2; rr++) {
              const yh = yWalk + 0.66 + rr * 0.24;
              qN(qC, [Ax + fx, yh, Az + fz], [Bx + fx, yh, Bz + fz], [Bx + fx, yh + 0.055, Bz + fz], [Ax + fx, yh + 0.055, Az + fz], nx * side, 0, nz * side, 0.42, 0.45, 0.48);
            }
            // 栏杆立柱（每 ~3.2m）
            const nPost = Math.max(1, Math.round(L / 4.5));
            for (let pp = 0; pp <= nPost; pp++) {
              const t = (pp + 0.5) / (nPost + 1);
              const px = s.ax + dx * t + fx, pz = s.az + dz * t + fz;
              box(qC, px, pz, tx, tz, nx, nz, 0.045, 0.045, yWalk + 0.36, yWalk + 0.94, 0.40, 0.43, 0.46);
            }
          }
          // 梁底
          qN(qC, [Ax - nx * outerS, yBot, Az - nz * outerS], [Ax + nx * outerS, yBot, Az + nz * outerS], [Bx + nx * outerS, yBot, Bz + nz * outerS], [Bx - nx * outerS, yBot, Bz - nz * outerS], 0, -1, 0, 0.16, 0.18, 0.20);
          // 中线双黄线
          for (let k2 = -1; k2 <= 1; k2 += 2) {
            const a = 0.045 * k2, b = 0.155 * k2;
            qU(qD, Ax + nx * a, Az + nz * a, Bx + nx * a, Bz + nz * a, Bx + nx * b, Bz + nz * b, Ax + nx * b, Az + nz * b, y + 0.012, 0.84, 0.70, 0.25);
          }
          // 车道虚线（路宽 >= 12m，每侧一条；9m 周期 3m 实线）
          if (roadH >= 5.8) {
            for (let side = -1; side <= 1; side += 2) {
              const off = nx * roadH * 0.5 * side, ofz = nz * roadH * 0.5 * side;
              const dashStart = Math.floor(acc / 9) * 9;
              for (let d = dashStart; d < acc + L; d += 9) {
                const t0 = Math.max(0, (d - acc) / L), t1 = Math.min(1, (d + 3 - acc) / L);
                if (t1 <= t0) continue;
                const x0 = s.ax + dx * t0 + off, z0 = s.az + dz * t0 + ofz, x1 = s.ax + dx * t1 + off, z1 = s.az + dz * t1 + ofz;
                qU(qD, x0 - nx * 0.055, z0 - nz * 0.055, x1 - nx * 0.055, z1 - nz * 0.055, x1 + nx * 0.055, z1 + nz * 0.055, x0 + nx * 0.055, z0 + nz * 0.055, y + 0.012, 0.84, 0.84, 0.80);
              }
            }
          }
          // 伸缩缝（每 64m 一条）
          const jointStart = Math.floor(acc / 64) * 64;
          for (let d = jointStart; d < acc + L; d += 64) {
            const t = (d - acc) / L;
            if (t < 0.02 || t > 0.98) continue;
            const cx = s.ax + dx * t, cz = s.az + dz * t;
            qU(qD, cx - tx * 0.11 - nx * roadH, cz - tz * 0.11 - nz * roadH, cx + tx * 0.11 - nx * roadH, cz + tz * 0.11 - nz * roadH,
                      cx + tx * 0.11 + nx * roadH, cz + tz * 0.11 + nz * roadH, cx - tx * 0.11 + nx * roadH, cz - tz * 0.11 + nz * roadH, y + 0.010, 0.10, 0.11, 0.12);
          }
          // 桥面路灯（长度 >= 80m，每 28m 双侧）
          if (len >= 80) {
            const lampStart = Math.ceil((acc - 0) / 28) * 28;
            for (let d = lampStart; d < acc + L; d += 28) {
              const t = (d - acc) / L;
              if (t < 0.03 || t > 0.97) continue;
              const bx = s.ax + dx * t, bz = s.az + dz * t;
              for (let side = -1; side <= 1; side += 2) {
                const px = bx + nx * (outerS - 0.3) * side, pz = bz + nz * (outerS - 0.3) * side;
                box(qC, px, pz, tx, tz, nx, nz, 0.075, 0.075, yWalk, yWalk + 6.2, 0.30, 0.33, 0.36);
                // 灯臂向车行道内伸
                const ax2 = bx + nx * (outerS - 1.25) * side, az2 = bz + nz * (outerS - 1.25) * side;
                box(qC, ax2, az2, tx, tz, nx, nz, 0.055, 0.95, yWalk + 6.05, yWalk + 6.17, 0.30, 0.33, 0.36);
                // 灯头（自发光）
                const hx2 = bx + nx * (outerS - 2.15) * side, hz2 = bz + nz * (outerS - 2.15) * side;
                box(qL, hx2, hz2, tx, tz, nx, nz, 0.3, 0.14, yWalk + 5.9, yWalk + 6.03, 1.0, 0.90, 0.70);
              }
            }
          }
          // 护栏顶夜景灯带（每 8m 一段 0.35m 间隔）+ 灯杆灯点
          for (let side = -1; side <= 1; side += 2) {
            const fx = nx * (outerS - 0.13) * side, fz = nz * (outerS - 0.13) * side;
            const segStart = Math.floor(acc / 8) * 8;
            for (let d = segStart; d < acc + L; d += 8) {
              const t0 = Math.max(0, (d + 0.35 - acc) / L), t1 = Math.min(1, (d + 7.4 - acc) / L);
              if (t1 <= t0) continue;
              const x0 = s.ax + dx * t0 + fx, z0 = s.az + dz * t0 + fz, x1 = s.ax + dx * t1 + fx, z1 = s.az + dz * t1 + fz;
              qU(qG, x0 - nx * 0.08, z0 - nz * 0.08, x1 - nx * 0.08, z1 - nz * 0.08, x1 + nx * 0.08, z1 + nz * 0.08, x0 + nx * 0.08, z0 + nz * 0.08, yWalk + 1.02, 1.0, 0.82, 0.52);
            }
            if (len >= 80) {
              const lp = Math.ceil(acc / 28) * 28;
              for (let d = lp; d < acc + L; d += 28) {
                const t = (d - acc) / L;
                if (t < 0.03 || t > 0.97) continue;
                const px = s.ax + dx * t + nx * (outerS - 2.15) * side, pz = s.az + dz * t + nz * (outerS - 2.15) * side, r = 0.32;
                qU(qG, px - r, pz - r, px + r, pz - r, px + r, pz + r, px - r, pz + r, yWalk + 5.86, 1.0, 0.94, 0.80);
              }
            }
          }
          acc += L;
        }

        // 3.2 桥台（两端封口箱体）
        [0, len].forEach(function (d) {
          const p = at(chain, d);
          box(qC, p.x, p.z, p.tx, p.tz, p.nx, p.nz, 2.2, outer + 0.5, -0.9, p.y + 0.06, 0.46, 0.46, 0.44);
        });

        // 3.3 桥墩（每 ~30m 一组双柱墩；主跨区留空避免挡船）
        let mainGap = Math.max(46, Math.min(96, len * 0.14));
        if (type === 'cable') mainGap = Math.min(170, len * 0.36);
        if (type === 'arch') mainGap = 54;
        for (let d = 14; d < len - 14; d += 40) {
          if (Math.abs(d - len * 0.5) < mainGap * 0.5) continue;
          const p = at(chain, d);
          const yBot = p.y - 1.45;
          // 盖梁
          box(qC, p.x, p.z, p.tx, p.tz, p.nx, p.nz, 0.95, roadHalf * 0.86, yBot - 0.85, yBot, 0.42, 0.43, 0.42);
          // 双柱（水上 / 水线湿痕 / 水下）
          for (let side = -1; side <= 1; side += 2) {
            const px = p.x + p.nx * roadHalf * 0.55 * side, pz = p.z + p.nz * roadHalf * 0.55 * side;
            box(qC, px, pz, p.tx, p.tz, p.nx, p.nz, 0.72, 0.72, 0.30, yBot - 0.85, 0.40, 0.42, 0.42);
            box(qC, px, pz, p.tx, p.tz, p.nx, p.nz, 0.75, 0.75, -0.35, 0.30, 0.22, 0.26, 0.27);
            box(qC, px, pz, p.tx, p.tz, p.nx, p.nz, 0.78, 0.78, -1.6, -0.35, 0.16, 0.20, 0.22);
          }
          nPier++;
        }

        // 3.4 主桥桥型
        if (type === 'cable') {
          const Ht = 58 + Math.min(26, len * 0.012);
          [0.27, 0.73].forEach(function (fr) {
            const d = len * fr, p = at(chain, d);
            const off = outer * 0.52;
            for (let side = -1; side <= 1; side += 2) {
              const px = p.x + p.nx * off * side, pz = p.z + p.nz * off * side;
              box(qC, px, pz, p.tx, p.tz, p.nx, p.nz, 0.9, 0.9, p.y, p.y + Ht, 0.62, 0.65, 0.68);
              // 塔柱外侧竖向夜景灯带（细长竖面）
              const w0 = 0.10;
              const lx = p.tx * w0, lz = p.tz * w0;
              qN(qG, [px + p.nx * 0.95 * side - lx, p.y + 2.5, pz + p.nz * 0.95 * side - lz], [px + p.nx * 0.95 * side + lx, p.y + 2.5, pz + p.nz * 0.95 * side + lz], [px + p.nx * 0.95 * side + lx, p.y + Ht - 2.5, pz + p.nz * 0.95 * side + lz], [px + p.nx * 0.95 * side - lx, p.y + Ht - 2.5, pz + p.nz * 0.95 * side - lz], p.nx * side, 0, p.nz * side, 0.72, 0.86, 1.0);
            }
            // 塔顶横梁 / 中部横梁
            box(qC, p.x, p.z, p.tx, p.tz, p.nx, p.nz, 0.95, off + 0.9, p.y + Ht - 2.2, p.y + Ht, 0.62, 0.65, 0.68);
            box(qC, p.x, p.z, p.tx, p.tz, p.nx, p.nz, 0.75, off + 0.7, p.y + Ht * 0.52, p.y + Ht * 0.52 + 1.4, 0.58, 0.62, 0.66);
            // 塔顶航空障碍灯
            box(qL, p.x, p.z, p.tx, p.tz, p.nx, p.nz, 0.5, 0.5, p.y + Ht, p.y + Ht + 0.95, 1.0, 0.22, 0.16);
            // 斜拉索（两侧各 9 根）
            for (let side = -1; side <= 1; side += 2) {
              for (let dir = -1; dir <= 1; dir += 2) {
                for (let ci = 0; ci < 9; ci++) {
                  const dd = d + dir * (22 + ci * 13);
                  if (dd < 6 || dd > len - 6) continue;
                  const bp = at(chain, dd);
                  const ax = bp.x + bp.nx * (outer - 0.22) * side, az = bp.z + bp.nz * (outer - 0.22) * side, ay = bp.y + 1.05;
                  const bx = p.x + p.nx * off * side, bz = p.z + p.nz * off * side, by = p.y + Ht * (0.62 + 0.34 * ci / 8);
                  const wx = p.nx * side * 0.075, wz = p.nz * side * 0.075;
                  qN(qC, [ax - wx, ay, az - wz], [ax + wx, ay, az + wz], [bx + wx, by, bz + wz], [bx - wx, by, bz - wz], p.nx * side, 0, p.nz * side, 0.68, 0.72, 0.76);
                  // 索中点灯点
                  const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5, my = (ay + by) * 0.5, r = 0.26;
                  qU(qG, mx - r, mz - r, mx + r, mz - r, mx + r, mz + r, mx - r, mz + r, my, 1.0, 0.92, 0.78);
                }
              }
            }
          });
        } else if (type === 'arch') {
          const span = 52, rise = 8.5;
          const nSpan = Math.max(1, Math.floor((len - 8) / span));
          const startD = (len - nSpan * span) * 0.5;
          for (let k = 0; k < nSpan; k++) {
            const d0 = startD + k * span;
            for (let side = -1; side <= 1; side += 2) {
              const off = outer + 0.25;
              for (let j = 0; j < 10; j++) {
                const t0 = j / 10, t1 = (j + 1) / 10;
                const p0 = at(chain, d0 + t0 * span), p1 = at(chain, d0 + t1 * span);
                const ya = p0.y + 0.25 + rise * 4 * t0 * (1 - t0), yb = p0.y + 0.25 + rise * 4 * t1 * (1 - t1);
                const x0 = p0.x + p0.nx * off * side, z0 = p0.z + p0.nz * off * side;
                const x1 = p1.x + p1.nx * off * side, z1 = p1.z + p1.nz * off * side;
                qN(qC, [x0, ya - 0.38, z0], [x1, yb - 0.38, z1], [x1, yb + 0.38, z1], [x0, ya + 0.38, z0], p0.nx * side, 0, p0.nz * side, 0.58, 0.62, 0.66);
                // 拱肋轮廓夜景灯带
                qN(qG, [x0, ya + 0.42, z0], [x1, yb + 0.42, z1], [x1, yb + 0.58, z1], [x0, ya + 0.58, z0], p0.nx * side, 0, p0.nz * side, 1.0, 0.80, 0.46);
              }
              // 拱上立柱
              for (let m = 1; m <= 7; m++) {
                const t = m / 8, p = at(chain, d0 + t * span);
                const px = p.x + p.nx * off * side, pz = p.z + p.nz * off * side;
                const yr = p.y + 0.25 + rise * 4 * t * (1 - t);
                const wx = p.nx * side * 0.08, wz = p.nz * side * 0.08;
                qN(qC, [px - wx, p.y + 0.13, pz - wz], [px + wx, p.y + 0.13, pz + wz], [px + wx, yr, pz + wz], [px - wx, yr, pz - wz], p.nx * side, 0, p.nz * side, 0.52, 0.55, 0.58);
              }
            }
          }
          // 桥头堡
          [5, len - 5].forEach(function (d) {
            const p = at(chain, d);
            box(qC, p.x, p.z, p.tx, p.tz, p.nx, p.nz, 2.4, 3.2, 0, p.y + 13, 0.62, 0.58, 0.50);
            box(qC, p.x, p.z, p.tx, p.tz, p.nx, p.nz, 2.7, 3.5, p.y + 13, p.y + 13.8, 0.52, 0.46, 0.38);
            // 桥头堡檐口灯带
            const w0 = 3.6, w1 = 2.8;
            qU(qG, p.x - p.tx * w0 - p.nx * w0, p.z - p.tz * w0 - p.nz * w0, p.x + p.tx * w0 - p.nx * w0, p.z + p.tz * w0 - p.nz * w0,
                      p.x + p.tx * w0 + p.nx * w0, p.z + p.tz * w0 + p.nz * w0, p.x - p.tx * w0 + p.nx * w0, p.z - p.tz * w0 + p.nz * w0, p.y + 13.85, 1.0, 0.82, 0.50);
          });
        }
      });

      // ---- 4) 合并 Mesh ----
      if (qC.p.length) {
        const cm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.06, envMapIntensity: 0.22, side: THREE.DoubleSide });
        scene.add(qC.mesh(cm, true));
      }
      if (qD.p.length) {
        const dm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.12, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
        scene.add(qD.mesh(dm, true));
      }
      if (qL.p.length) {
        const lm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, toneMapped: false });
        scene.add(qL.mesh(lm, false));
        NC._bridgeLampMat = lm;
        if (NC.Env) NC.Env.regNeon(lm, 0.55, 1.0);
      }
      if (qG.p.length) {
        const bm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
        const mesh = qG.mesh(bm, false); mesh.renderOrder = 2; scene.add(mesh);
        NC._bridgeGlowMat = bm;
        if (NC.Env) NC.Env.regNeon(bm, 0, 0.78);
      }
      NC.__BRIDGES = { n: nBridge, cable: nCable, arch: nArch, piers: nPier };
    })();

    const fgIsland = new FlatGeo();
    for (let i = 0; i < islands.length; i++) addPolyFlat(fgIsland, islands[i], 1, 0.036, 0.2, 0.42, 0.28);
    const islandMesh = fgIsland.mesh(new THREE.MeshLambertMaterial({ vertexColors: true }), true); scene.add(islandMesh);

    // 广场铺装（g[0]=4 或核心区公共广场）与绿地草地：均铺 CC0 世界坐标 UV
    // 绿地色调（偏绿）；广场用中性暖灰，避免把铺装染成绿色
    const GREEN_COL = [[0.82, 0.94, 0.80], [0.74, 0.90, 0.72], [0.86, 0.96, 0.82], [0.80, 0.96, 0.78], [0.96, 0.95, 0.92]];
    const PLAZA_COL = [[0.95, 0.94, 0.92], [0.92, 0.91, 0.89], [0.97, 0.95, 0.92], [0.93, 0.92, 0.90]];
    // 贴图周期：广场小方砖（16 格/周期）约 3.2m → 0.31；草地约 3.2m → 0.31
    const fgPlaza = new FlatGeo(); fgPlaza.uvOn = true; fgPlaza.uvScale = 0.31;
    const fgLawn = new FlatGeo(); fgLawn.uvOn = true; fgLawn.uvScale = 0.2;
    for (let i = 0; i < C.g.length; i++) {
      const g = C.g[i], kind = g[0];
      let cx = 0, cz = 0, nn = (g.length - 1) >> 1;
      for (let k = 0; k < nn; k++) { cx += g[1 + k * 2]; cz += g[2 + k * 2]; }
      cx /= nn; cz /= nn;
      // 核心商圈广场（五一广场/黄兴广场/芙蓉广场等）与 g[0]=4 用石板铺装，其余为草地
      const isSquare = kind === 4 || (Math.hypot(cx + 498, cz + 287) < 850 && Math.abs(polyArea(g, 1)) < 22000);
      const col = isSquare ? (kind === 4 ? PLAZA_COL[0] : PLAZA_COL[i % PLAZA_COL.length]) : (GREEN_COL[kind] || GREEN_COL[0]);
      // 高度分层：广场 0.028~0.0316、草地 0.0332~0.0368（互不重叠，且都低于车行道 0.045+），避免共面闪烁
      const fg = isSquare ? fgPlaza : fgLawn;
      const y = isSquare ? 0.028 + (i % 5) * 0.0009 : 0.0332 + (i % 5) * 0.0005;
      addPolyFlat(fg, g, 1, y, col[0], col[1], col[2]);
    }
    if (fgPlaza.p.length) { const pm = fgPlaza.mesh(MAT.plaza, true); scene.add(pm); W.wetReflectMeshes.push(pm); }
    if (fgLawn.p.length) { const lm = fgLawn.mesh(MAT.lawn, true); scene.add(lm); }

    // 铁路
    const fgRail = new FlatGeo();
    for (let i = 0; i < C.l.length; i++) {
      const r = C.l[i];   // C.l 格式为 [type, x0, z0, x1, z1...]（单头字段，坐标从索引 1 开始，区别于道路的 2 个头字段）
      for (let k = 1; k + 3 < r.length; k += 2) {
        const ax = r[k], az = r[k + 1], bx = r[k + 2], bz = r[k + 3];
        const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, nx = -dz / L * 1.3, nz = dx / L * 1.3;
        const y = 0.042;
        const v = [[ax - nx, az - nz], [ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz]];
        for (const tri of [[0, 1, 2], [0, 2, 3]]) fgRail.tri(v[tri[0]][0], y, v[tri[0]][1], v[tri[1]][0], y, v[tri[1]][1], v[tri[2]][0], y, v[tri[2]][1], 0.2, 0.2, 0.22);
      }
    }
    scene.add(fgRail.mesh(new THREE.MeshLambertMaterial({ vertexColors: true }), true));

    // 道路（按等级合并 + 桥面提亮）；两侧人行道 / 路缘石 / 车道线
    const SW = [5.5, 5, 4.2, 3.6, 3, 2.2, 1.6, 0, 0, 2]; // 人行道宽度(m)
    const fgRoad = new FlatGeo();
    fgRoad.uvOn = true; fgRoad.uvScale = 0.32;
    const fgWalk = new WalkGeo();
    const fgTactile = new WalkGeo();
    const fgCurb = new QuadGeo();
    const fgMark = new FlatGeo();
    // I 批：地面微结构（井盖/雨水篦/沥青补丁/盲道提示砖）+ 路侧停车泊位线
    const fgMicro = new QuadGeo();
    const fgPark = new QuadGeo();
    function microQuad(q, cx, cz, ux, uz, nx, nz, hu, hv, y, u0, v0, u1, v1, r, g, b) {
      const x0 = cx - ux * hu - nx * hv, z0 = cz - uz * hu - nz * hv;
      const x1 = cx + ux * hu - nx * hv, z1 = cz + uz * hu - nz * hv;
      const x2 = cx + ux * hu + nx * hv, z2 = cz + uz * hu + nz * hv;
      const x3 = cx - ux * hu + nx * hv, z3 = cz - uz * hu + nz * hv;
      quadUp(q, x0, z0, x1, z1, x2, z2, x3, z3, y, u0, v0, u1, v0, u1, v1, u0, v1, r, g, b);
    }
    const MIC_UV = {
      manhole: [0.005, 0.505, 0.495, 0.995],
      grate:   [0.505, 0.505, 0.995, 0.995],
      patch:   [0.005, 0.005, 0.495, 0.495],
      tactile: [0.505, 0.005, 0.995, 0.495],
    };
    function emitMicro(i, k, ax, az, bx, bz, y, wy, hw, sw, cls, bridge, ux, uz, nx, nz, L) {
      if (bridge || cls > 6 || L < 14) return;
      const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
      if (Math.abs(mx) > 2100 || Math.abs(mz) > 2100) return;
      const my = y + 0.017, py = y + 0.009, ty = wy + 0.005;
      // 铸铁井盖：车行道靠近路缘，沿路每 ~48m 交替左右
      const uM = MIC_UV.manhole;
      for (let d = 10 + hashf(i * 7.3 + k * 2.1) * 22; d < L - 8; d += 46 + hashf(i * 3.1 + d * 0.13) * 12) {
        const s = ((Math.floor(d / 46) + i + k) & 1) ? 1 : -1;
        const px = ax + ux * d + nx * (hw - 1.25) * s, pz = az + uz * d + nz * (hw - 1.25) * s;
        const v = 0.88 + hashf(i * 5.7 + d) * 0.18;
        microQuad(fgMicro, px, pz, ux, uz, nx, nz, 0.37, 0.37, my, uM[0], uM[1], uM[2], uM[3], v, v, v);
      }
      // 路缘雨水篦：紧贴路缘石内侧，每 ~34m
      const uG = MIC_UV.grate;
      for (let d = 8 + hashf(i * 4.1 + k * 5.7) * 18; d < L - 6; d += 34 + hashf(i * 9.7 + d * 0.21) * 10) {
        const s = ((Math.floor(d / 34) + i) & 1) ? 1 : -1;
        const px = ax + ux * d + nx * (hw - 0.34) * s, pz = az + uz * d + nz * (hw - 0.34) * s;
        microQuad(fgMicro, px, pz, ux, uz, nx, nz, 0.30, 0.18, my, uG[0], uG[1], uG[2], uG[3], 1, 1, 1);
      }
      // 沥青修补块：稀疏分布，打破新铺沥青的均一感
      const uP = MIC_UV.patch;
      if (hashf(i * 2.9 + k * 1.7) < 0.55) {
        for (let d = 16 + hashf(i * 6.1 + k) * 20; d < L - 12; d += 76 + hashf(i * 8.3 + d) * 36) {
          const s = hashf(i * 3.7 + d) < 0.5 ? -1 : 1;
          const px = ax + ux * d + nx * (hw * 0.36) * s, pz = az + uz * d + nz * (hw * 0.36) * s;
          const hu = 1.2 + hashf(i * 7.1 + d * 0.3) * 1.6, hv = 0.65 + hashf(i * 4.3 + d * 0.7) * 0.7;
          const v = 0.86 + hashf(i * 5.9 + d) * 0.12;
          microQuad(fgMicro, px, pz, ux, uz, nx, nz, hu, hv, py, uP[0], uP[1], uP[2], uP[3], v, v, v);
        }
      }
      // 盲道转角提示砖：有人行道与盲道的路段，每 ~38m
      if (sw > 2.4) {
        const uT = MIC_UV.tactile;
        for (let d = 12 + hashf(i * 1.9 + k * 3.3) * 16; d < L - 6; d += 38 + hashf(i * 6.7 + d) * 12) {
          const s = ((Math.floor(d / 38) + k) & 1) ? 1 : -1;
          const px = ax + ux * d + nx * (hw + 1.08) * s, pz = az + uz * d + nz * (hw + 1.08) * s;
          microQuad(fgMicro, px, pz, ux, uz, nx, nz, 0.18, 0.18, ty, uT[0], uT[1], uT[2], uT[3], 1, 1, 1);
        }
      }
      // 路侧停车泊位线：次干道/支路，白线 U 形框（5.0m × 2.2m，间隔 6.4m）
      if (cls >= 3 && cls <= 6 && hw >= 4 && hashf(i * 5.3 + k * 0.9) < 0.52) {
        const bw = 0.048, bl = 2.5, bwid = 1.1;
        for (let s = -1; s <= 1; s += 2) {
          // 内移 0.55m，避免泊位外框与既有路缘白色实线重合
          const off = (hw - 2 * bwid - 0.55) * s;
          for (let d = 7; d < L - 8; d += 6.4) {
            if (hashf(i * 8.9 + k * 2.3 + d + s) < 0.14) continue;
            const px = ax + ux * d + nx * off, pz = az + uz * d + nz * off;
            const c = 0.56 + hashf(i * 3.3 + d * 0.7 + s) * 0.14;
            microQuad(fgPark, px - nx * bwid * s, pz - nz * bwid * s, ux, uz, nx, nz, bl, bw, my - 0.003, 0, 0, 1, 1, c, c, c * 0.98);
            microQuad(fgPark, px + nx * bwid * s, pz + nz * bwid * s, ux, uz, nx, nz, bl, bw, my - 0.003, 0, 0, 1, 1, c, c, c * 0.98);
            microQuad(fgPark, px + ux * bl, pz + uz * bl, ux, uz, nx, nz, bw, bwid, my - 0.003, 0, 0, 1, 1, c, c, c * 0.98);
          }
        }
      }
    }
    for (let i = 0; i < C.r.length; i++) {
      const r = C.r[i], cls = r[0], rc = ROAD[cls] || ROAD[5];
      const bridge = (r[1] & 1) !== 0;
      const tintK = cls === 0 ? 0.78 : (cls <= 2 ? 0.84 : 0.90);
      let cr = tintK, cg = tintK, cb = tintK * 1.02;
      if (bridge) { cr += 0.06; cg += 0.06; cb += 0.06; }
      const hw = rc.w * 0.5, y = rc.y + (bridge ? 0.02 : 0);
      const sw = SW[cls] || 0;
      const wj = (hashf(i * 1.37) - 0.5) * 0.06;
      const wr = 0.40 + wj, wg = 0.39 + wj, wb = 0.365 + wj * 0.8;
      const wy = rc.y + 0.026 + (i % 3) * 0.0006;   // 人行道略高于车行道（路缘石露出约 3cm）
      for (let k = 2; k < r.length - 2; k += 2) {
        const ax = r[k], az = r[k + 1], bx = r[k + 2], bz = r[k + 3];
        const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
        const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
        const ex = ux * Math.min(hw * 0.6, L * 0.5), ez = uz * Math.min(hw * 0.6, L * 0.5);
        const a0x = ax - ex - nx * hw, a0z = az - ez - nz * hw, a1x = ax - ex + nx * hw, a1z = az - ez + nz * hw;
        const b0x = bx + ex - nx * hw, b0z = bz + ez - nz * hw, b1x = bx + ex + nx * hw, b1z = bz + ez + nz * hw;
        // 分段宏观色差：打破长直路同一张沥青贴图的机械重复
        const mv = 0.94 + hashf(i * 3.17 + k * 0.73) * 0.10, mr = cr * mv, mg = cg * mv, mb = cb * mv;
        fgRoad.tri(a0x, y, a0z, b0x, y, b0z, b1x, y, b1z, mr, mg, mb);
        fgRoad.tri(a0x, y, a0z, b1x, y, b1z, a1x, y, a1z, mr, mg, mb);
        // 人行道（两侧）：花岗岩方砖贴图（4×4 块/周期，约 2.2m 一周期）+ 盲道 + 路缘石
        if (sw > 0 && !bridge) {
          const vl = L / 2.4, vw = sw / 2.4, br = 0.96 + hashf(i * 2.3 + k) * 0.08;
          for (let s = -1; s <= 1; s += 2) {
            const i0x = ax - ex + nx * hw * s, i0z = az - ez + nz * hw * s;
            const i1x = bx + ex + nx * hw * s, i1z = bz + ez + nz * hw * s;
            const o0x = ax - ex + nx * (hw + sw) * s, o0z = az - ez + nz * (hw + sw) * s;
            const o1x = bx + ex + nx * (hw + sw) * s, o1z = bz + ez + nz * (hw + sw) * s;
            fgWalk.tri(i0x, wy, i0z, 0, 0, i1x, i1z, vl, 0, o1x, o1z, vl, vw, br, br * 0.995, br * 0.985);
            fgWalk.tri(i0x, wy, i0z, 0, 0, o1x, o1z, vl, vw, o0x, o0z, 0, vw, br, br * 0.995, br * 0.985);
            // 盲道（距路缘 0.9m，宽 0.35m，行进盲道条状凸棱贴图，0.3m 一块砖）
            if (sw > 2.4) {
              const t0 = 0.9, t1 = 1.25;
              const a0x = ax - ex + nx * (hw + t0) * s, a0z = az - ez + nz * (hw + t0) * s;
              const a1x = bx + ex + nx * (hw + t0) * s, a1z = bz + ez + nz * (hw + t0) * s;
              const b0x = ax - ex + nx * (hw + t1) * s, b0z = az - ez + nz * (hw + t1) * s;
              const b1x = bx + ex + nx * (hw + t1) * s, b1z = bz + ez + nz * (hw + t1) * s;
              const ty = wy + 0.003, tu = L / 0.3, tv = (t1 - t0) / 0.3;
              fgTactile.tri(a0x, ty, a0z, 0, 0, a1x, a1z, tu, 0, b1x, b1z, tu, tv, 1, 1, 0.98);
              fgTactile.tri(a0x, ty, a0z, 0, 0, b1x, b1z, tu, tv, b0x, b0z, 0, tv, 1, 1, 0.98);
            }
            // 路缘石：顶面（花岗岩条石，0.5m 一块）+ 朝车行道的立面
            const cw = 0.3, cy = wy + 0.004, ry = rc.y;
            const c0x = i0x, c0z = i0z, c1x = i1x, c1z = i1z;
            const c2x = ax - ex + nx * (hw + cw) * s, c2z = az - ez + nz * (hw + cw) * s;
            const c3x = bx + ex + nx * (hw + cw) * s, c3z = bz + ez + nz * (hw + cw) * s;
            const cvl = L / 1.0, cb = 0.90 + hashf(i * 3.1 + k) * 0.08;
            // 顶面：内→外 为 u(0..1)，沿路为 v
            quadUp(fgCurb, c0x, c0z, c1x, c1z, c3x, c3z, c2x, c2z, cy, 0, 0, 0, cvl, 1, cvl, 1, 0, cb, cb * 0.995, cb * 0.985);
            // 立面（法线朝车行道 -n*s）：底边 ry，顶边 cy
            quadN(fgCurb, [c0x, ry, c0z, c1x, ry, c1z, c1x, cy, c1z, c0x, cy, c0z], -nx * s, 0, -nz * s,
              [0, 0, 0, cvl, 1, cvl, 1, 0], cb * 0.62, cb * 0.615, cb * 0.60);
          }
        }
        // 标线
        if (!bridge && L > 6) {
          const my = y + 0.014;
          if (cls <= 3) {
            // 中心黄色虚线
            for (let d = 4; d < L - 4; d += 14) {
              const c0x = ax + ux * d, c0z = az + uz * d, c1x = ax + ux * (d + 5), c1z = az + uz * (d + 5);
              const mw = cls <= 1 ? 0.16 : 0.14;
              const q0x = c0x - nx * mw, q0z = c0z - nz * mw, q1x = c0x + nx * mw, q1z = c0z + nz * mw;
              const q2x = c1x + nx * mw, q2z = c1z + nz * mw, q3x = c1x - nx * mw, q3z = c1z - nz * mw;
              const ww = 0.84 + hashf(i * 5.1 + d * 0.37) * 0.16;
              fgMark.tri(q0x, my, q0z, q2x, my, q2z, q1x, my, q1z, 0.72 * ww, 0.56 * ww, 0.22 * ww);
              fgMark.tri(q0x, my, q0z, q3x, my, q3z, q2x, my, q2z, 0.72 * ww, 0.56 * ww, 0.22 * ww);
            }
          }
          if (cls <= 2) {
            // 白色车道虚线（两侧各一条）+ 路缘实线
            const laneOff = cls === 0 ? [hw * 0.33, hw * 0.66] : cls === 1 ? [hw * 0.5] : [hw * 0.5];
            for (let li = 0; li < laneOff.length; li++) {
              const off = laneOff[li];
              for (let s = -1; s <= 1; s += 2) {
                for (let d = 3; d < L - 3; d += 10) {
                  const c0x = ax + ux * d + nx * off * s, c0z = az + uz * d + nz * off * s;
                  const c1x = c0x + ux * 3.2, c1z = c0z + uz * 3.2, mw = 0.068;
                  const ww = 0.84 + hashf(i * 4.7 + d * 0.53 + li) * 0.16;
                  fgMark.tri(c0x - nx * mw, my, c0z - nz * mw, c1x - nx * mw, my, c1z - nz * mw, c1x + nx * mw, my, c1z + nz * mw, 0.57 * ww, 0.57 * ww, 0.55 * ww);
                  fgMark.tri(c0x - nx * mw, my, c0z - nz * mw, c1x + nx * mw, my, c1z + nz * mw, c0x + nx * mw, my, c0z + nz * mw, 0.57 * ww, 0.57 * ww, 0.55 * ww);
                }
              }
            }
            const eo = hw - 0.32;
            for (let s = -1; s <= 1; s += 2) {
              const c0x = ax - ex + nx * eo * s, c0z = az - ez + nz * eo * s, c1x = bx + ex + nx * eo * s, c1z = bz + ez + nz * eo * s;
              const mw = 0.06;
              const ew = 0.86 + hashf(i * 2.9 + s) * 0.12;
              fgMark.tri(c0x - nx * mw, my, c0z - nz * mw, c1x - nx * mw, my, c1z - nz * mw, c1x + nx * mw, my, c1z + nz * mw, 0.52 * ew, 0.52 * ew, 0.50 * ew);
              fgMark.tri(c0x - nx * mw, my, c0z - nz * mw, c1x + nx * mw, my, c1z + nz * mw, c0x + nx * mw, my, c0z + nz * mw, 0.52 * ew, 0.52 * ew, 0.50 * ew);
            }
            // 车道导向箭头（直行）
            if (cls <= 1 && L > 26) {
              const lanes = cls === 0 ? [hw * 0.33, hw * 0.66] : [hw * 0.5];
              for (let li = 0; li < lanes.length; li++) {
                const off = lanes[li];
                for (let s = -1; s <= 1; s += 2) {
                  const dirS = s;           // 右侧车道向 +u 行驶，左侧向 -u
                  for (let d0 = 16; d0 < L - 14; d0 += 46) {
                    const base = dirS > 0 ? d0 : L - d0 - 5.2;
                    const px = ax + ux * base + nx * off * s, pz = az + uz * base + nz * off * s;
                    const fwd = dirS > 0 ? 1 : -1;
                    const fx = ux * fwd, fz = uz * fwd;
                    const P = function (along, across) { return [px + fx * along + nx * across, pz + fz * along + nz * across]; };
                    const a0 = P(0, -0.09), a1 = P(0, 0.09), a2 = P(3.0, 0.09), a3 = P(3.0, -0.09);
                    const h0 = P(3.0, -0.42), h1 = P(3.0, 0.42), h2 = P(5.0, 0);
                    const AR = 0.58, AG = 0.58, AB = 0.56;
                    fgMark.tri(a0[0], my, a0[1], a1[0], my, a1[1], a2[0], my, a2[1], AR, AG, AB);
                    fgMark.tri(a0[0], my, a0[1], a2[0], my, a2[1], a3[0], my, a3[1], AR, AG, AB);
                    fgMark.tri(h0[0], my, h0[1], h1[0], my, h1[1], h2[0], my, h2[1], AR, AG, AB);
                  }
                }
              }
            }
          }
        }
        // I 批：沿真实道路撒布井盖、雨水篦、沥青补丁、盲道提示砖与停车泊位线
        emitMicro(i, k, ax, az, bx, bz, y, wy, hw, sw, cls, bridge, ux, uz, nx, nz, L);
      }
    }
    NC.__MICRO = { quads: fgMicro.i.length / 6, park: fgPark.i.length / 6 };
    _wp('ground');
    // ---------------------------------------------------------- 路口检测：斑马线 + 红绿灯
    {
      const cs = 90, cells = new Map(), segs = [];
      for (let ri = 0; ri < C.r.length; ri++) {
        const r = C.r[ri]; if (r[0] > 4 || (r[1] & 1)) continue;
        for (let k = 2; k < r.length - 2; k += 2) {
          const ax = r[k], az = r[k + 1], bx = r[k + 2], bz = r[k + 3];
          const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
          if (mx < -2100 || mx > 2100 || mz < -2100 || mz > 2100) continue;
          if (Math.hypot(bx - ax, bz - az) < 4) continue;
          const sg = { ax: ax, az: az, bx: bx, bz: bz, cls: r[0], ri: ri };
          segs.push(sg);
          const i0 = Math.floor((Math.min(ax, bx) + 5000) / cs), i1 = Math.floor((Math.max(ax, bx) + 5000) / cs);
          const j0 = Math.floor((Math.min(az, bz) + 5000) / cs), j1 = Math.floor((Math.max(az, bz) + 5000) / cs);
          for (let ii = i0; ii <= i1; ii++) for (let jj = j0; jj <= j1; jj++) {
            const key = ii * 4096 + jj; let arr = cells.get(key); if (!arr) { arr = []; cells.set(key, arr); } arr.push(sg);
          }
        }
      }
      const inter = [];
      for (const arr of cells.values()) {
        for (let a = 0; a < arr.length; a++) for (let b = a + 1; b < arr.length; b++) {
          const s1 = arr[a], t1 = arr[b]; if (s1.ri === t1.ri) continue;
          const d1x = s1.bx - s1.ax, d1z = s1.bz - s1.az, d2x = t1.bx - t1.ax, d2z = t1.bz - t1.az;
          const den = d1x * d2z - d1z * d2x; if (Math.abs(den) < 1e-6) continue;
          const u = ((t1.ax - s1.ax) * d2z - (t1.az - s1.az) * d2x) / den;
          const v = ((t1.ax - s1.ax) * d1z - (t1.az - s1.az) * d1x) / den;
          if (u < -0.02 || u > 1.02 || v < -0.02 || v > 1.02) continue;
          // 近似平行（同一道路的延伸/共线）不算路口
          const dl1 = Math.hypot(d1x, d1z) || 1, dl2 = Math.hypot(d2x, d2z) || 1;
          if (Math.abs((d1x * d2x + d1z * d2z) / (dl1 * dl2)) > 0.9) continue;
          const x = s1.ax + d1x * u, z = s1.az + d1z * u;
          let dup = false;
          for (let q = inter.length - 1; q >= 0 && q > inter.length - 120; q--) { if (Math.hypot(inter[q].x - x, inter[q].z - z) < 20) { dup = true; break; } }
          if (dup) continue;
          const l1 = Math.hypot(d1x, d1z) || 1, l2 = Math.hypot(d2x, d2z) || 1;
          const c1 = s1.cls, c2 = t1.cls;
          inter.push({ x: x, z: z, d1x: d1x / l1, d1z: d1z / l1, d2x: d2x / l2, d2z: d2z / l2, cls: Math.min(c1, c2), w1: ROAD[c1].w, w2: ROAD[c2].w });
        }
      }
      // 斑马线（沿行车方向的白色长条，铺在四个路口方向）
      const my = 0.061;
      for (let q = 0; q < inter.length; q++) {
        const it = inter[q];
        const pairs = [[it.d1x, it.d1z, it.w1, it.w2], [it.d2x, it.d2z, it.w2, it.w1]];
        for (let pi = 0; pi < 2; pi++) {
          const dx = pairs[pi][0], dz = pairs[pi][1], wSelf = pairs[pi][2], wOther = pairs[pi][3];
          const nx = -dz, nz = dx;
          const span = wSelf * 0.5 - 0.55;
          const bar = 0.45, gap = 0.55, depth = 3.2;
          const cnt = Math.max(2, Math.floor((span * 2) / (bar + gap)));
          const step = (span * 2) / cnt;
          for (let sgn = -1; sgn <= 1; sgn += 2) {
            const off = wOther * 0.5 + 1.6 + depth * 0.5;
            const cx = it.x + dx * off * sgn, cz = it.z + dz * off * sgn;
            for (let k = 0; k < cnt; k++) {
              const o = -span + (k + 0.5) * step;
              const bx = cx + nx * o, bz = cz + nz * o;
              const a0x = bx - nx * bar * 0.5 - dx * depth * 0.5, a0z = bz - nz * bar * 0.5 - dz * depth * 0.5;
              const a1x = bx + nx * bar * 0.5 - dx * depth * 0.5, a1z = bz + nz * bar * 0.5 - dz * depth * 0.5;
              const a2x = bx + nx * bar * 0.5 + dx * depth * 0.5, a2z = bz + nz * bar * 0.5 + dz * depth * 0.5;
              const a3x = bx - nx * bar * 0.5 + dx * depth * 0.5, a3z = bz - nz * bar * 0.5 + dz * depth * 0.5;
              const zw = 0.84 + hashf(q * 7.3 + pi * 3.1 + sgn + k * 0.41) * 0.16;
              fgMark.tri(a0x, my, a0z, a2x, my, a2z, a1x, my, a1z, 0.54 * zw, 0.54 * zw, 0.52 * zw);
              fgMark.tri(a0x, my, a0z, a3x, my, a3z, a2x, my, a2z, 0.54 * zw, 0.54 * zw, 0.52 * zw);
            }
            // 停止线（斑马线外侧，来车方向）
            {
              const sOff = off + depth * 0.5 + 0.55;
              const sx = it.x + dx * sOff * sgn, sz = it.z + dz * sOff * sgn;
              const hwSelf = wSelf * 0.5 - 0.35;
              const q0x = sx - nx * hwSelf, q0z = sz - nz * hwSelf, q1x = sx + nx * hwSelf, q1z = sz + nz * hwSelf;
              const q2x = q1x + dx * 0.42, q2z = q1z + dz * 0.42, q3x = q0x + dx * 0.42, q3z = q0z + dz * 0.42;
              fgMark.tri(q0x, my, q0z, q1x, my, q1z, q2x, my, q2z, 0.56, 0.56, 0.54);
              fgMark.tri(q0x, my, q0z, q2x, my, q2z, q3x, my, q3z, 0.56, 0.56, 0.54);
            }
          }
        }
      }
      W.crossings = inter;
      // 路口查找网格（供交通 AI 查询前方红绿灯）
      {
        const cg = new Map(), CGS = 140;
        for (let q = 0; q < inter.length; q++) {
          const it = inter[q]; it.ci = q;
          if (it.cls > 3) continue;
          const i0 = Math.floor((it.x - 20) / CGS), i1 = Math.floor((it.x + 20) / CGS), j0 = Math.floor((it.z - 20) / CGS), j1 = Math.floor((it.z + 20) / CGS);
          for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 10000 + j; let a = cg.get(k); if (!a) { a = []; cg.set(k, a); } a.push(q); }
        }
        NC.crossingsNear = function (x, z, r) {
          const out = []; const i0 = Math.floor((x - r) / CGS), i1 = Math.floor((x + r) / CGS), j0 = Math.floor((z - r) / CGS), j1 = Math.floor((z + r) / CGS);
          for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
            const a = cg.get(i * 10000 + j); if (!a) continue;
            for (let k = 0; k < a.length; k++) { const it = inter[a[k]]; if (Math.abs(it.x - x) <= r && Math.abs(it.z - z) <= r) out.push(it); }
          }
          return out;
        };
      }
      // 红绿灯（主干道路口四角，实例化；灯色由信号相位动态驱动）
      const tl = [], heads = [];
      for (let q = 0; q < inter.length; q++) {
        const it = inter[q];
        if (it.cls > 3) continue;
        // 每条轴线、每个行驶方向各设一个灯头：立在来车方向路口远端的右侧转角，悬臂朝向路口中心（灯面正对来车）
        for (let axis = 0; axis < 2; axis++) {
          for (let s = -1; s <= 1; s += 2) {
            const tx = (axis === 0 ? it.d1x : it.d2x) * s, tz = (axis === 0 ? it.d1z : it.d2z) * s;
            const rx = tz, rz = -tx;   // 行驶方向右侧
            const wSelf = axis === 0 ? it.w1 : it.w2, wOther = axis === 0 ? it.w2 : it.w1;
            const px = it.x + tx * (wOther * 0.5 + 1.4) + rx * (wSelf * 0.5 + 1.4);
            const pz = it.z + tz * (wOther * 0.5 + 1.4) + rz * (wSelf * 0.5 + 1.4);
            if (NC.hitAABB(px, pz, 0.35)) continue;
            const ry = Math.atan2(it.x - px, it.z - pz);
            tl.push({ x: px, z: pz, ry: ry });
            heads.push({ ci: q, axis: axis, st: -1 });
          }
        }
      }
      W.tlHeads = heads;
      if (tl.length) {
        const dummy = new THREE.Object3D();
        const mkInst = (geo, mat) => {
          const im = new THREE.InstancedMesh(geo, mat, tl.length);
          for (let i = 0; i < tl.length; i++) {
            const o = tl[i];
            dummy.position.set(o.x, 0.05, o.z); dummy.rotation.set(0, o.ry, 0); dummy.scale.set(1, 1, 1);
            dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
          }
          im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; im.castShadow = false; scene.add(im);
          return im;
        };
        const poleG = new THREE.CylinderGeometry(0.075, 0.1, 5.7, 6); poleG.translate(0, 2.85, 0);
        const armG = new THREE.BoxGeometry(0.075, 0.075, 2.9); armG.translate(0, 5.55, 1.45);
        const boxG = new THREE.BoxGeometry(0.36, 0.98, 0.24); boxG.translate(0, 5.05, 2.78);
        const darkM = new THREE.MeshLambertMaterial({ color: 0x1d2027 });
        mkInst(poleG, darkM); mkInst(armG, darkM); mkInst(boxG, darkM);
        // 三盏灯分别实例化，逐实例着色（亮=高动态颜色触发泛光，灭=暗色）
        const mkLamp = function (y) {
          const g2 = new THREE.SphereGeometry(0.125, 8, 6); g2.translate(0, y, 2.92);
          const im = mkInst(g2, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
          const dk = new THREE.Color(0.05, 0.05, 0.055);
          for (let i = 0; i < tl.length; i++) im.setColorAt(i, dk);
          im.instanceColor.needsUpdate = true;
          return im;
        };
        W.tl = { red: mkLamp(5.34), amber: mkLamp(5.05), green: mkLamp(4.76), n: tl.length };
      }
    }
    const walkMesh = fgWalk.mesh(MAT.pave, true); scene.add(walkMesh); W.wetReflectMeshes.push(walkMesh);
    if (fgTactile.p.length) scene.add(fgTactile.mesh(MAT.tactile, true));
    scene.add(fgCurb.mesh(MAT.curb, true));
    W.roadMesh = fgRoad.mesh(MAT.road, true);
    scene.add(W.roadMesh);
    scene.add(fgMark.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.12 }), false));
    // I 批：地面微结构（图集 + alphaTest，单 Mesh）与停车泊位线（单 Mesh）
    if (fgMicro.p.length) {
      const microMat = new THREE.MeshStandardMaterial({
        map: microAtlas(), vertexColors: true, alphaTest: 0.45, transparent: false,
        roughness: 0.86, metalness: 0.06, envMapIntensity: 0.18,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      scene.add(fgMicro.mesh(microMat, false));
    }
    if (fgPark.p.length) {
      const parkMat = new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.12,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      });
      scene.add(fgPark.mesh(parkMat, false));
    }

    // 雨天局部积水洼：沿城区道路靠路缘低洼处铺椭圆深色水面（单 Mesh，随湿度淡入，接入平面反射）
    (function () {
      const q = new QuadGeo();
      let count = 0;
      const NSEG = 9;
      for (let i = 0; i < C.r.length; i++) {
        const r = C.r[i], cls = r[0];
        if (cls > 5 || (r[1] & 1)) continue;   // 跳过步行道与桥梁
        const rc = ROAD[cls] || ROAD[5];
        const hw = rc.w * 0.5;
        for (let k = 2; k < r.length - 2; k += 2) {
          const ax = r[k], az = r[k + 1], bx = r[k + 2], bz = r[k + 3];
          const cx0 = (ax + bx) * 0.5, cz0 = (az + bz) * 0.5;
          if (Math.abs(cx0 + 498) > 1700 || Math.abs(cz0 + 287) > 1700) continue;  // 仅核心城区
          const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
          if (L < 7) continue;
          const h = Math.abs(Math.sin(ax * 12.9898 + az * 78.233 + k) * 43758.5453) % 1;
          if (h > 0.24) continue;
          const tx = dx / L, tz = dz / L, nx = -tz, nz = tx;
          const h2 = Math.abs(Math.sin(ax * 3.7 + az * 9.1 + k * 1.7) * 43758.5453) % 1;
          const side = h2 < 0.5 ? -1 : 1;
          const along = (0.18 + h2 * 0.64) * L;
          const off = side * (hw - 1.3 - h2 * 0.7);
          const px = ax + tx * along + nx * off, pz = az + tz * along + nz * off;
          const rAlong = 1.5 + h2 * 2.0, rCross = 0.8 + h2 * 1.0;
          const y = rc.y + 0.006 + (count % 4) * 0.0005;
          for (let s = 0; s < NSEG; s++) {
            const a0 = s / NSEG * Math.PI * 2, a1 = (s + 1) / NSEG * Math.PI * 2;
            const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
            const x0 = px + tx * c0 * rAlong + nx * s0 * rCross, z0 = pz + tz * c0 * rAlong + nz * s0 * rCross;
            const x1 = px + tx * c1 * rAlong + nx * s1 * rCross, z1 = pz + tz * c1 * rAlong + nz * s1 * rCross;
            const k0 = q.p.length / 3;
            q.p.push(px, y, pz, x0, y, z0, x1, y, z1);
            q.n.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
            q.uv.push(0.5, 0.5, 0.5 + c0 * 0.5, 0.5 + s0 * 0.5, 0.5 + c1 * 0.5, 0.5 + s1 * 0.5);
            q.c.push(1, 1, 1, 1, 1, 1, 1, 1, 1);
            q.i.push(k0, k0 + 2, k0 + 1);
          }
          count++;
        }
      }
      if (q.p.length) {
        const pMat = new THREE.MeshStandardMaterial({
          color: 0x060c11, roughness: 0.035, metalness: 0.0, envMapIntensity: 1.05,
          transparent: true, opacity: 0, depthWrite: false,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        });
        const pm = q.mesh(pMat, false); pm.renderOrder = 1; scene.add(pm);
        NC._puddleMat = pMat; NC._puddleMesh = pm;
      }
      NC.__PUDDLE = count;
    })();

    _wp('junction');
    // ---------------------------------------------------------- 建筑（分块合并，控制 draw call）
    const CH = 1000, GX0 = -10500, GZ0 = -3985, GNX = 16, GNZ = 9;
    const chunks = [];
    for (let i = 0; i < GNX * GNZ; i++) chunks.push({ x0: GX0 + (i % GNX) * CH, z0: GZ0 + Math.floor(i / GNX) * CH, meshes: [], cast: false });
    const buckets = new Map();
    function getBucket(ci, key) {
      const k = ci * 16 + KEY_IDX[key];
      let bk = buckets.get(k);
      if (!bk) { bk = { ci: ci, key: key, g: new WallGeo() }; buckets.set(k, bk); }
      return bk;
    }
    const KEY_IDX = { res0: 0, res1: 1, tower: 2, comm: 3, public: 4, ind: 5, glass: 6, shop0: 7, shop1: 8, shop2: 9, shop3: 10, glassSilver: 11, aluDark: 12, stoneWarm: 13, paintCream: 14 };
    const roofs = [];
    for (let i = 0; i < GNX * GNZ; i++) roofs.push(new FlatGeo());

    function addBuilding(bi, b) {
      const st = b[0], h = b[1];
      const n = (b.length - 3) >> 1;
      if (n < 3) return;
      // 复制环并规整为顺时针（在 x-z 平面，S<0 → 外法线 (-dz, dx)）
      let pts = new Array(n * 2);
      let S = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        S += b[3 + i * 2] * b[3 + j * 2 + 1] - b[3 + j * 2] * b[3 + i * 2 + 1];
      }
      if (S > 0) { for (let i = 0; i < n; i++) { const j = n - 1 - i; pts[i * 2] = b[3 + j * 2]; pts[i * 2 + 1] = b[3 + j * 2 + 1]; } }
      else { for (let i = 0; i < n * 2; i++) pts[i] = b[3 + i]; }
      // bbox / centroid
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, sx = 0, sz = 0;
      for (let i = 0; i < n; i++) { const x = pts[i * 2], z = pts[i * 2 + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; sx += x; sz += z; }
      const cx = sx / n, cz = sz / n;
      const ci = Math.floor((cz - GZ0) / CH) * GNX + Math.floor((cx - GX0) / CH);
      if (ci < 0 || ci >= chunks.length) return;
      W.aabbs.push({ x0: x0, x1: x1, z0: z0, z1: z1, h: h, poly: pts });
      // 行人 / 任务可用街区（排除超大建筑）
      const bw = x1 - x0, bd = z1 - z0;
      if (bw >= 4 && bd >= 4 && bw <= 95 && bd <= 95) W.blocks.push({ cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, hx: bw / 2, hz: bd / 2, type: 'city' });

      const stl = STYLE[st] || STYLE[0];
      // 按真实城市规律分配四类立面材质：玻璃幕墙 / 铝板 / 涂料 / 石材
      // 依据：用途 st、高度 h、是否核心商圈（五一广场/IFS 一带）、稳定哈希
      let key = stl.key;
      const rndMat = hashf(bi * 1.37 + 0.5);
      const core = Math.hypot(cx + 400, cz + 250) < 950;   // 五一商圈 / 解放西 / 黄兴路
      const mid = Math.hypot(cx - 150, cz + 250) < 1100;   // 芙蓉中路 CBD
      if (st === 6 || st === 7) {
        // 写字楼 / 商场：玻璃幕墙为主，少量铝板或石材
        key = rndMat < 0.80 ? (rndMat < 0.42 ? 'glass' : 'glassSilver') : (rndMat < 0.92 ? 'aluDark' : 'public');
      } else if (st === 1 || st === 2) {
        // 中高层住宅：铝板 / 玻璃幕墙（高楼）/ 涂料
        if (h >= 65 || (core && h >= 40)) key = rndMat < 0.62 ? (rndMat < 0.34 ? 'glass' : 'glassSilver') : 'tower';
        else key = rndMat < 0.60 ? 'tower' : (rndMat < 0.86 ? 'paintCream' : 'res1');
      } else if (st === 3) {
        // 商业：石材 / 铝板 / 玻璃
        key = rndMat < 0.40 ? 'comm' : (rndMat < 0.70 ? 'aluDark' : 'glassSilver');
      } else if (st === 4) {
        // 公共建筑：浅色石材为主
        key = rndMat < 0.70 ? (rndMat < 0.45 ? 'public' : 'comm') : 'glassSilver';
      } else if (st === 0) {
        // 低层住宅：涂料为主，核心区混铝板/浅石材
        if (core || mid) key = rndMat < 0.40 ? 'paintCream' : (rndMat < 0.65 ? 'res0' : (rndMat < 0.85 ? 'tower' : 'comm'));
        else key = rndMat < 0.52 ? 'res0' : (rndMat < 0.84 ? 'paintCream' : 'res1');
      }
      // 核心商圈真实地标：按实测坐标精确校准材质与色调
      let lm = null;
      for (let li = 0; li < LANDMARKS.length; li++) {
        const L = LANDMARKS[li];
        if (Math.hypot(cx - L[0], cz - L[1]) < L[2]) { lm = L; break; }
      }
      if (lm) { key = lm[3]; if (lm[5]) W.labels.push({ x: cx, z: cz, t: lm[5], kind: 1 }); }
      const lastAabb = W.aabbs[W.aabbs.length - 1]; if (lastAabb) { lastAabb.bkey = key; lastAabb.st = st; }
      const bk = getBucket(ci, key).g;
      const pal = stl.pal[Math.floor(hashf(bi * 3.7) * stl.pal.length)];
      const bright = 0.8 + hashf(bi * 9.1) * 0.2;
      const tint = lm ? lm[4] : [1, 1, 1];
      // F 批：楼体级暖冷色温微扰，消除相邻楼的塑料同色感
      const warm = (hashf(bi * 13.3) - 0.5) * 0.09;
      const cr = pal[0] * bright * tint[0] * (1 + warm), cg = pal[1] * bright * tint[1] * (1 + warm * 0.25), cb = pal[2] * bright * tint[2] * (1 - warm * 0.7);
      const y0 = -0.25;
      const floors = Math.max(1, Math.round((h - 0.2) / stl.floorH));
      const vTop = floors / 4;
      // 墙体
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[j * 2], bz = pts[j * 2 + 1];
        const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
        if (L < 0.08) continue;
        const nx = -dz / L, nz = dx / L;
        const uT = Math.max(1, Math.round(L / stl.tileW)) / 4;
        // 底层商铺门面（非工业建筑且足够高）
        const SH = 4.4;
        let yb = 0;
        if (stl.key !== 'ind' && h > SH + 3.4 && L > 4) {
          const sbk = getBucket(ci, 'shop' + ((bi * 7 + i * 3) % 4)).g;
          const base0 = sbk.p.length / 3;
          const uS = Math.max(1, Math.round(L / 5)) / 4;   // 每个开间约 5m，避免店招被横向拉伸
          const sc = 0.82 + hashf(bi * 4.3 + i * 1.7) * 0.22;
          sbk.p.push(ax, 0, az, bx, 0, bz, bx, SH, bz, ax, SH, az);
          sbk.n.push(nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz);
          sbk.uv.push(0, 0, uS, 0, uS, 1, 0, 1);
          sbk.c.push(sc, sc, sc, sc, sc, sc, sc, sc, sc, sc, sc, sc);
          sbk.i.push(base0, base0 + 1, base0 + 2, base0, base0 + 2, base0 + 3);
          yb = SH;
        }
        const base = bk.p.length / 3;
        const vH = Math.max(0.25, (h - yb) / (stl.floorH * 4));
        // F 批：每栋楼/每面独立 UV 相位与镜像，按整周期与整行对齐，消除全城立面重复
        const uO = Math.floor(hashf(bi * 9.7 + i * 2.3) * 4);
        const vO = Math.floor(hashf(bi * 6.1 + i * 4.7) * 4) * 0.25;
        const uFlip = hashf(bi * 3.3 + i * 5.9) < 0.5 ? -1 : 1;
        bk.p.push(ax, yb, az, bx, yb, bz, bx, h, bz, ax, h, az);
        bk.n.push(nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz);
        bk.uv.push(uO, vO, uO + uT * uFlip, vO, uO + uT * uFlip, vO + vH, uO, vO + vH);
        bk.c.push(cr, cg, cb, cr, cg, cb, cr, cg, cb, cr, cg, cb);
        bk.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
      // 屋顶
      const rpal = stl.roof[Math.floor(hashf(bi * 5.3) * stl.roof.length)];
      const rb = 0.78 + hashf(bi * 2.1) * 0.34;
      const contour = [];
      for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(pts[i * 2], pts[i * 2 + 1]));
      let faces = null;
      try { faces = THREE.ShapeUtils.triangulateShape(contour, []); } catch (e) { faces = null; }
      const rf = roofs[ci];
      if (faces && faces.length) {
        for (let k = 0; k < faces.length; k++) { const f = faces[k]; addTriUp(rf, contour[f[0]], contour[f[1]], contour[f[2]], h + 0.02, rpal[0] * rb, rpal[1] * rb, rpal[2] * rb); }
      } else {
        for (let k = 1; k < n - 1; k++) addTriUp(rf, contour[0], contour[k], contour[k + 1], h + 0.02, rpal[0] * rb, rpal[1] * rb, rpal[2] * rb);
      }
      // 高层顶部退台 / 电梯机房体块：给天际线增加轮廓层次，避免整片平顶方盒
      if (h > 28 && stl.key !== 'ind' && n >= 4 && n <= 10 && hashf(bi * 7.7) < 0.72) {
        const kIn = 0.62 + hashf(bi * 3.9) * 0.18, ch = 2.2 + hashf(bi * 9.1) * 3.6;
        const cp = [], cc = [];
        for (let i = 0; i < n; i++) {
          const px = cx + (pts[i * 2] - cx) * kIn, pz = cz + (pts[i * 2 + 1] - cz) * kIn;
          cp.push([px, pz]); cc.push(new THREE.Vector2(px, pz));
        }
        const cbk = getBucket(ci, key).g;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n, ax = cp[i][0], az = cp[i][1], bx = cp[j][0], bz = cp[j][1];
          const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
          if (L < 0.6) continue;
          const nx = -dz / L, nz = dx / L, uT = Math.max(0.4, Math.round(L / stl.tileW) / 6);
          const base = cbk.p.length / 3;
          cbk.p.push(ax, h, az, bx, h, bz, bx, h + ch, bz, ax, h + ch, az);
          cbk.n.push(nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz);
          cbk.uv.push(0, 0, uT, 0, uT, ch / (stl.floorH * 4), 0, ch / (stl.floorH * 4));
          cbk.c.push(cr, cg, cb, cr, cg, cb, cr, cg, cb, cr, cg, cb);
          cbk.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
        let cf = null; try { cf = THREE.ShapeUtils.triangulateShape(cc, []); } catch (e) { cf = null; }
        if (cf && cf.length) {
          for (let k2 = 0; k2 < cf.length; k2++) { const f = cf[k2]; addTriUp(rf, cc[f[0]], cc[f[1]], cc[f[2]], h + ch + 0.02, rpal[0] * rb * 0.92, rpal[1] * rb * 0.92, rpal[2] * rb * 0.92); }
        }
      }
    }
    for (let bi = 0; bi < C.b.length; bi++) addBuilding(bi, C.b[bi]);
    // 生成网格
    buckets.forEach(function (bk) {
      const g = bk.g; if (!g.p.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3));
      geo.setIndex(g.i);
      const mesh = new THREE.Mesh(geo, MAT[bk.key]);
      mesh.castShadow = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      scene.add(mesh); chunks[bk.ci].meshes.push(mesh);
    });
    for (let ci = 0; ci < roofs.length; ci++) {
      if (!roofs[ci].p.length) continue;
      const mesh = roofs[ci].mesh(MAT.roof, true); mesh.matrixAutoUpdate = false; scene.add(mesh); chunks[ci].meshes.push(mesh);
    }
    NC.updateChunks = function (fx, fz) {
      for (let i = 0; i < chunks.length; i++) {
        const c = chunks[i];
        const dx = Math.max(c.x0 - fx, 0, fx - (c.x0 + CH)), dz = Math.max(c.z0 - fz, 0, fz - (c.z0 + CH));
        const d = Math.hypot(dx, dz);
        const want = d < 150;
        if (want !== c.cast) { c.cast = want; for (let k = 0; k < c.meshes.length; k++) c.meshes[k].castShadow = want; }
      }
    };

    _wp('buildings');
    // ---------------------------------------------------------- 地名标签 & 招牌
    for (let i = 0; i < C.p.length; i++) W.labels.push({ x: C.p[i][0], z: C.p[i][1], t: C.p[i][2], kind: C.p[i][3] });
    W.addLabel = function (x, z, t) {
      for (let i = 0; i < W.labels.length; i++) { const l = W.labels[i]; if (l.t === t && Math.hypot(l.x - x, l.z - z) < 90) return; }
      W.labels.push({ x: x, z: z, t: t, kind: 0 });
    };
    for (let i = 0; i < C.s.length; i++) {
      const s = C.s[i];
      const st = SIGN_STYLES[(s[7] + (s[7] % 3 === 0 ? 5 : 0)) % SIGN_STYLES.length];
      const mesh = CS.sign(scene, C.n[s[6]], s[4], s[5], s[0], s[1], s[2], s[3], { bg: st.bg, fg: st.fg, glow: st.glow, softGlow: true, lit: true, litI: st.litI, font: 0.6 });
      if (NC.Env && NC.Env.reg && mesh.material && mesh.material.emissive) NC.Env.reg(mesh.material, st.day, st.night);
      W.signs.push(mesh);
    }

    _wp('labels');
    // ---------------------------------------------------------- 空间索引：AABB（先建索引，地标/种树/摆放道具的碰撞检测才不会全表线性扫描）
    buildAabbGrid(W);
    // ---------------------------------------------------------- 地标 / 山体 / 橘子洲
    if (NC.OSM_HEROES) NC.OSM_HEROES.buildAll(scene, W);
    _wp('heroes');
    buildIsland(scene, W, rnd);
    _wp('island');
    buildLampsAndTrees(scene, W, rnd);
    _wp('lampsTrees');

    _wp('landmarks');
    // ---------------------------------------------------------- 街区索引（行车路线要按真实建筑轮廓避让）
    buildBlockGrid(W);

    // ---------------------------------------------------------- 行车路线（沿真实主干道双向车道）
    buildRoutes(W);

    // ---------------------------------------------------------- 出生点 / 停放车辆 / 现金
    W.spawn = findSpawn(W);
    buildParked(W);
    buildPickups(W, rnd);

    // ---------------------------------------------------------- 小地图底图
    W.minimap = buildMinimapBase();
    _wp('end');

    return W;
  };

  // ============================================================ 橘子洲：牌坊、橘树、路灯
  function buildIsland(scene, W, rnd) {
    const isle = C.w[2]; // 橘子洲环
    const bb = bboxOf(isle, 1);
    // 中轴 x(z)
    function centerX(z) {
      const xs = [];
      const a = isle, n = (a.length - 1) >> 1;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const z1 = a[1 + i * 2 + 1], z2 = a[1 + j * 2 + 1];
        if ((z1 - z) * (z2 - z) <= 0 && z1 !== z2) { const t = (z - z1) / (z2 - z1); xs.push(a[1 + i * 2] + (a[1 + j * 2] - a[1 + i * 2]) * t); }
      }
      if (!xs.length) return null;
      xs.sort(function (p, q) { return p - q; });
      return (xs[0] + xs[xs.length - 1]) / 2;
    }
    // 洲上树木（橘树 / 棕榈）
    for (let t = 0; t < 900 && W.trees.length < 1500; t++) {
      const z = bb.z0 + rnd() * (bb.z1 - bb.z0), cx = centerX(z);
      if (cx === null) continue;
      const x = cx + (rnd() * 2 - 1) * 70;
      if (!pip(x, z, isle, 1)) continue;
      if (Math.hypot(x + 2078, z - 2855) < 34) continue; // 雕塑广场留空
      if (Math.abs(x - cx) < 5 && rnd() < 0.6) continue;
      W.trees.push({ x: x, z: z, s: 0.8 + rnd() * 0.5, palm: rnd() < 0.4, y: 0.04 });
    }
    // 洲上路灯
    for (let z = bb.z0 + 60; z < bb.z1 - 40; z += 55) {
      const cx = centerX(z); if (cx === null) continue;
      for (const s of [-1, 1]) W.lamps.push({ x: cx + s * 5.5, z: z, y: 0.05 });
    }
    // 橘子洲牌坊（橘子洲大桥南侧）
    const az = -250, cx = centerX(az) || -1918;
    const g = new THREE.Group(); scene.add(g);
    const red = CS.mat(0x8a2c24, { roughness: 0.7 });
    for (const s of [-1, 1]) CS.box(g, 1.3, 8.2, 1.3, cx + s * 7.2, 0.04, az, red);
    CS.box(g, 17.4, 1.9, 1.5, cx, 8.2, az, red);
    CS.box(g, 18.6, 0.5, 2.1, cx, 10.1, az, CS.mat(0x2f3a42, { roughness: 0.7 }));
    CS.sign(g, '橘子洲', 11, 1.9, cx, 9.15, az + 0.82, 0, { bg: '#1a0c08', fg: '#ffd84a', glow: '#ff9a1f', font: 0.7 });
    CS.sign(g, '橘子洲', 11, 1.9, cx, 9.15, az - 0.82, PI, { bg: '#1a0c08', fg: '#ffd84a', glow: '#ff9a1f', font: 0.7 });
    CS.solid(W, cx - 7.2, az, 1.4, 1.4, 8); CS.solid(W, cx + 7.2, az, 1.4, 1.4, 8);
    W.addLabel(cx, 120, '橘子洲');
  }

  // ============================================================ 树木 / 路灯（实例化）
  function buildLampsAndTrees(scene, W, rnd) {
    // 公园 / 林地树木
    let budget = 1500;
    for (let gi = 0; gi < C.g.length && budget > 0; gi++) {
      const g = C.g[gi], kind = g[0];
      if (kind === 3) continue;
      const bb = bboxOf(g, 1), area = Math.abs(polyArea(g, 1));
      if (area < 900) continue;
      let cnt = Math.min(kind === 1 ? 34 : 18, Math.max(1, Math.round(area / (kind === 1 ? 5200 : 9000))));
      cnt = Math.min(cnt, budget);
      let placed = 0;
      for (let t = 0; t < cnt * 5 && placed < cnt; t++) {
        const x = bb.x0 + rnd() * (bb.x1 - bb.x0), z = bb.z0 + rnd() * (bb.z1 - bb.z0);
        if (!pip(x, z, g, 1)) continue;
        if (NC.inWater(x, z)) continue;
        if (rnd() < 0.12) W.trees.push({ x: x, z: z, s: 0.8 + rnd() * 0.45, palm: rnd() < 0.4, y: 0.04 });
        else W.trees.push({ x: x, z: z, s: 0.85 + rnd() * 0.6, palm: false, y: 0.04 });
        placed++; budget--;
      }
    }
    // 主干道路灯（中心城区）
    let lampN = 0;
    for (let ri = 0; ri < C.r.length && lampN < 900; ri++) {
      const r = C.r[ri]; if (r[0] > 4 || (r[1] & 1)) continue;
      const hw = ROAD[r[0]].w * 0.5 + 1.3;
      let acc = 30 + (ri % 5) * 9;
      for (let k = 2; k < r.length - 2 && lampN < 900; k += 2) {
        const ax = r[k], az = r[k + 1], bx = r[k + 2], bz = r[k + 3];
        const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
        const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
        let d = acc;
        while (d < L && lampN < 900) {
          const x = ax + ux * d, z = az + uz * d;
          if (x > -1800 && x < 1600 && z > -1600 && z < 2200 && !NC.inWater(x + nx * hw, z + nz * hw)) {
            const s = (lampN % 2) ? 1 : -1;
            W.lamps.push({ x: x + nx * hw * s, z: z + nz * hw * s, y: 0.06 }); lampN++;
          }
          d += 48;
        }
        acc = d - L;
      }
    }
    // 行道树（主干道两侧，避开建筑与水面）
    let stN = 0;
    for (let ri = 0; ri < C.r.length && stN < 820; ri++) {
      const r = C.r[ri]; if (r[0] > 2 || (r[1] & 1)) continue;
      const hwT = ROAD[r[0]].w * 0.5 + ([5.5, 5, 4.2, 3.6, 3, 2.2, 1.6, 0, 0, 2][r[0]] || 3) + 1.1;
      let accT = 16 + (ri % 4) * 6;
      for (let k = 2; k < r.length - 2 && stN < 820; k += 2) {
        const ax = r[k], az = r[k + 1], bx = r[k + 2], bz = r[k + 3];
        const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
        const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
        let d = accT;
        while (d < L && stN < 820) {
          const x = ax + ux * d, z = az + uz * d;
          if (x > -1700 && x < 1500 && z > -1500 && z < 2000) {
            for (let sgn = -1; sgn <= 1; sgn += 2) {
              const tx = x + nx * hwT * sgn, tz = z + nz * hwT * sgn;
              if (NC.inWater(tx, tz) || NC.hitAABB(tx, tz, 0.9)) continue;
              if (rnd() < 0.6) { W.trees.push({ x: tx, z: tz, s: 0.85 + rnd() * 0.4, palm: rnd() < 0.22, y: 0.05 }); stN++; }
            }
          }
          d += 30;
        }
        accT = d - L;
      }
    }
    // 实例化
    const dummy = new THREE.Object3D();
    function inst(geo, mat, items, defY) {
      if (!items.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, items.length);
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        dummy.position.set(it.x, it.y !== undefined ? it.y : (defY !== undefined ? defY : 0.05), it.z);
        dummy.rotation.set(0, it.ry || 0, 0); dummy.scale.set(it.sx || 1, it.sy || 1, it.sz || 1);
        dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; im.castShadow = false; scene.add(im); return im;
    }
    if (NC.CityLife) {
      NC.CityLife.buildTrees(scene, W);
    } else {
      const broad = W.trees.filter(function (t) { return !t.palm; }), palms = W.trees.filter(function (t) { return t.palm; });
      const item = function (t) { return { x: t.x, z: t.z, y: t.y !== undefined ? t.y : 0.05, sx: t.s, sy: t.s, sz: t.s, ry: (t.x * 13.7) % 6.28 }; };
      const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 4.8, 6); trunkGeo.translate(0, 2.4, 0);
      const leafGeo = new THREE.IcosahedronGeometry(2.2, 0); leafGeo.scale(1, 0.62, 1); leafGeo.translate(0, 5.6, 0);
      const leafGeo2 = new THREE.IcosahedronGeometry(1.5, 0); leafGeo2.scale(1, 0.7, 1); leafGeo2.translate(0.6, 6.8, -0.3);
      if (broad.length) {
        inst(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x5e4330 }), broad.map(item));
        inst(leafGeo, new THREE.MeshLambertMaterial({ color: 0x2f7d52, flatShading: true }), broad.map(item));
        inst(leafGeo2, new THREE.MeshLambertMaterial({ color: 0x3a9460, flatShading: true }), broad.map(item));
      }
      if (palms.length) {
        const pTrunk = new THREE.CylinderGeometry(0.14, 0.3, 6.8, 6); pTrunk.translate(0, 3.4, 0);
        const pCrown = CS.palmCrownGeo(); pCrown.translate(0, 6.6, 0);
        inst(pTrunk, new THREE.MeshLambertMaterial({ color: 0x8a7350 }), palms.map(item));
        inst(pCrown, new THREE.MeshLambertMaterial({ color: 0x3f9450, flatShading: true }), palms.map(item));
      }
    }
    if (W.lamps.length) {
      const poleGeo = new THREE.CylinderGeometry(0.09, 0.13, 6.6, 6); poleGeo.translate(0, 3.3, 0);
      inst(poleGeo, new THREE.MeshLambertMaterial({ color: 0x262932 }), W.lamps);
      const headGeo = new THREE.BoxGeometry(0.85, 0.16, 0.36); headGeo.translate(0, 6.68, 0);
      const lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8 });
      inst(headGeo, lampHeadMat, W.lamps);
      // 灯头光晕
      const gc = document.createElement('canvas'); gc.width = gc.height = 64;
      const gg = gc.getContext('2d');
      const grd = gg.createRadialGradient(32, 32, 0, 32, 32, 32);
      grd.addColorStop(0, 'rgba(255,232,180,1)'); grd.addColorStop(0.22, 'rgba(255,196,120,0.6)'); grd.addColorStop(0.55, 'rgba(255,150,70,0.18)'); grd.addColorStop(1, 'rgba(255,130,50,0)');
      gg.fillStyle = grd; gg.fillRect(0, 0, 64, 64);
      const gt = new THREE.CanvasTexture(gc);
      const gp = new Float32Array(W.lamps.length * 3);
      for (let i = 0; i < W.lamps.length; i++) { gp[i * 3] = W.lamps[i].x; gp[i * 3 + 1] = 6.72; gp[i * 3 + 2] = W.lamps[i].z; }
      const ggeo = new THREE.BufferGeometry(); ggeo.setAttribute('position', new THREE.BufferAttribute(gp, 3));
      const gpts = new THREE.Points(ggeo, new THREE.PointsMaterial({ map: gt, size: 4.6, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.8 }));
      gpts.frustumCulled = false; scene.add(gpts);
      if (NC.Env) NC.Env.regLamp(lampHeadMat, gpts.material);
    }
  }

  // ============================================================ 行车路线
  // 沿中心线右偏 lane 生成车道点；若车道点贴进建筑轮廓（OSM 建筑偶尔侵入路面），逐级向中心线收回，保证留出车宽
  // 中心线先按 ≤6m 加密，长直路中段侵入路面的建筑也能被检测到
  function offsetLine(flat, start, lane, clear) {
    const n = (flat.length - start) >> 1, out = [];
    const cx = [], cz = [];
    for (let i = 0; i < n; i++) {
      const px = flat[start + i * 2], pz = flat[start + i * 2 + 1];
      if (i > 0) {
        const ax = flat[start + (i - 1) * 2], az = flat[start + (i - 1) * 2 + 1];
        const segL = Math.hypot(px - ax, pz - az), sub = Math.max(0, Math.ceil(segL / 6) - 1);
        for (let k = 1; k <= sub; k++) { cx.push(ax + (px - ax) * k / (sub + 1)); cz.push(az + (pz - az) * k / (sub + 1)); }
      }
      cx.push(px); cz.push(pz);
    }
    const m = cx.length;
    for (let i = 0; i < m; i++) {
      const px = cx[i], pz = cz[i];
      let ax, az, bx, bz;
      if (i === 0) { ax = px; az = pz; bx = cx[1]; bz = cz[1]; }
      else if (i === m - 1) { ax = cx[i - 1]; az = cz[i - 1]; bx = px; bz = pz; }
      else { ax = cx[i - 1]; az = cz[i - 1]; bx = cx[i + 1]; bz = cz[i + 1]; }
      let dx = bx - ax, dz = bz - az; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const ox = -dz * lane, oz = dx * lane;
      let k = 1;
      if (clear && NC.hitAABB) {
        while (k > 0.15) {
          if (!NC.hitAABB(px + ox * k, pz + oz * k, clear)) break;
          k -= 0.2;
        }
        if (k <= 0.15) k = 0;
      }
      out.push({ x: px + ox * k, z: pz + oz * k });
    }
    return out;
  }
  function buildRoutes(W) {
    const routes = [], samples = new Map();
    const CELL = 300;
    for (let ri = 0; ri < C.r.length; ri++) {
      const r = C.r[ri], cls = r[0];
      if (cls > 4) continue;
      const L = lenOf(r);
      if (cls <= 2 ? L < 50 : cls === 3 ? L < 80 : L < 160) continue;
      // 车道靠右但不贴边：偏移量收小一些（0.16×路宽，上限 2.4m），减少 OSM 建筑侵入路面时刮墙
      const lane = Math.min(2.4, Math.max(1.2, ROAD[cls].w * 0.16));
      const clear = Math.min(1.35, ROAD[cls].w * 0.5 - 0.9);
      const fwd = offsetLine(r, 2, lane, clear);
      // 反向：反转点序后再右偏
      const rev = [];
      for (let i = r.length - 2; i >= 2; i -= 2) rev.push(r[i], r[i + 1]);
      const revFlat = [0, 0].concat(rev);
      const bwd = offsetLine(revFlat, 2, lane, clear);
      const pts = fwd.concat(bwd);
      const n = pts.length;
      let total = 0; const cum = [0];
      for (let i = 0; i < n; i++) { const q = pts[(i + 1) % n]; total += Math.hypot(q.x - pts[i].x, q.z - pts[i].z); cum.push(total); }
      if (total < 90) continue;
      const route = { pts: pts, cum: cum, total: total };
      routes.push(route);
      // 采样进空间网格
      for (let d = 0; d < total; d += 26) {
        const p = NC.routePoint(route, d);
        const key = Math.floor((p.x + 5000) / CELL) * 1000 + Math.floor((p.z + 5000) / CELL);
        let arr = samples.get(key); if (!arr) { arr = []; samples.set(key, arr); }
        if (arr.length < 90) arr.push({ r: route, d: d, x: p.x, z: p.z });
      }
    }
    W.routes = routes;
    W.routeSamples = samples;
    NC.nearRoutes = function (fx, fz, minD, maxD) {
      const out = [];
      const i0 = Math.floor((fx - maxD + 5000) / CELL), i1 = Math.floor((fx + maxD + 5000) / CELL);
      const j0 = Math.floor((fz - maxD + 5000) / CELL), j1 = Math.floor((fz + maxD + 5000) / CELL);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const arr = samples.get(i * 1000 + j); if (!arr) continue;
        for (let k = 0; k < arr.length; k++) {
          const s = arr[k], d = Math.hypot(s.x - fx, s.z - fz);
          if (d >= minD && d <= maxD && !NC.inWater(s.x, s.z)) out.push(s);
        }
      }
      return out;
    };
  }
  NC.routePoint = function (route, dist) {
    const n = route.pts.length;
    dist = ((dist % route.total) + route.total) % route.total;
    let i = 0; while (i < n - 1 && route.cum[i + 1] <= dist) i++;
    const a = route.pts[i], b = route.pts[(i + 1) % n];
    const seg = Math.max(0.001, route.cum[i + 1] - route.cum[i]);
    const t = (dist - route.cum[i]) / seg;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, ang: Math.atan2(b.x - a.x, b.z - a.z), idx: (i + 1) % n };
  };

  // ============================================================ 空间索引
  function buildAabbGrid(W) {
    const cs = 80, map = new Map(), A = W.aabbs;
    for (let i = 0; i < A.length; i++) {
      const a = A[i];
      const i0 = Math.floor(a.x0 / cs), i1 = Math.floor(a.x1 / cs), j0 = Math.floor(a.z0 / cs), j1 = Math.floor(a.z1 / cs);
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) continue; // 超大碰撞体不进格（直接全表扫兜底）—— 实际不会出现
      for (let ii = i0; ii <= i1; ii++) for (let jj = j0; jj <= j1; jj++) {
        const k = ii * 4096 + jj; let arr = map.get(k); if (!arr) { arr = []; map.set(k, arr); } arr.push(i);
      }
    }
    NC.aabbGrid = { cs: cs, map: map, A: A };
  }
  NC.queryAABBs = function (x0, z0, x1, z1) {
    const G = NC.aabbGrid; if (!G) return NC.WORLD ? NC.WORLD.aabbs : [];
    const cs = G.cs, map = G.map, A = G.A, out = [];
    const i0 = Math.floor(x0 / cs), i1 = Math.floor(x1 / cs), j0 = Math.floor(z0 / cs), j1 = Math.floor(z1 / cs);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 64) {
      for (let i = 0; i < A.length; i++) { const a = A[i]; if (a.x1 >= x0 && a.x0 <= x1 && a.z1 >= z0 && a.z0 <= z1) out.push(a); }
      return out;
    }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const arr = map.get(i * 4096 + j); if (!arr) continue;
      for (let k = 0; k < arr.length; k++) { const a = A[arr[k]]; if (a.x1 < x0 || a.x0 > x1 || a.z1 < z0 || a.z0 > z1) continue; out.push(a); }
    }
    return out;
  };
  function buildBlockGrid(W) {
    const cs = 150, map = new Map();
    for (let i = 0; i < W.blocks.length; i++) {
      const b = W.blocks[i];
      const ii = Math.floor(b.cx / cs), jj = Math.floor(b.cz / cs);
      const k = ii * 1000 + jj; let arr = map.get(k); if (!arr) { arr = []; map.set(k, arr); } arr.push(i);
    }
    W.blockGrid = map; W.blockCell = cs;
  }
  NC.nearBlocks = function (x, z, rmin, rmax) {
    const Wd = NC.WORLD, map = Wd.blockGrid, cs = Wd.blockCell || 150, out = [];
    const i0 = Math.floor((x - rmax) / cs), i1 = Math.floor((x + rmax) / cs), j0 = Math.floor((z - rmax) / cs), j1 = Math.floor((z + rmax) / cs);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const arr = map.get(i * 1000 + j); if (!arr) continue;
      for (let k = 0; k < arr.length; k++) {
        const b = Wd.blocks[arr[k]], d = Math.hypot(b.cx - x, b.cz - z);
        if (d >= rmin && d <= rmax) out.push(b);
      }
    }
    return out;
  };

  // ============================================================ 出生点 / 停放 / 现金
  function findSpawn(W) {
    // 目标：国金中心南侧的东西向主干道（解放西路一带）
    const tx = -250, tz = 140;
    let best = null;
    for (let ri = 0; ri < C.r.length; ri++) {
      const r = C.r[ri]; if (r[0] > 3) continue;
      for (let i = 2; i < r.length - 2; i += 2) {
        const ax = r[i], az = r[i + 1], bx = r[i + 2], bz = r[i + 3];
        const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        let t = ((tx - ax) * dx + (tz - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(tx - px, tz - pz);
        if (!best || d < best.d) best = { d: d, x: px, z: pz, dx: dx, dz: dz, cls: r[0] };
      }
    }
    if (!best) return { x: -250, z: 144, angle: -PI / 2 };
    let dx = best.dx, dz = best.dz; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    // 朝向：沿路向西（让国金中心位于前方右侧）
    if (dx > 0) { dx = -dx; dz = -dz; }
    const angle = Math.atan2(dx, dz);
    // 右车道偏移
    const rx = -dz, rz = dx, lane = 2.2;
    let sx = best.x + rx * lane, sz = best.z + rz * lane;
    if (NC.inWater(sx, sz) || NC.hitAABB(sx, sz, 0.8)) { sx = best.x; sz = best.z; }
    return { x: sx, z: sz, angle: angle, dx: dx, dz: dz, cls: best.cls };
  }
  function buildParked(W) {
    const sp = W.spawn;
    const types = ['sedan', 'suv', 'taxi', 'sport', 'sedan', 'suv', 'taxi', 'sedan'];
    const cols = [0xd94b4b, 0x3f7fd6, 0xf0f0f0, 0x2b2d36, 0x14a3b8, 0xe8c33a, 0x39a86b, 0x9aa4b2];
    // 路侧斜列 / 平行停放
    const rx = -sp.dz, rz = sp.dx;
    for (let i = 0; i < 10; i++) {
      const along = -36 + i * 8.5 + (i % 2) * 1.2;
      const side = (i % 2 === 0) ? 1 : -1;
      const x = sp.x + sp.dx * along + rx * side * 4.6;
      const z = sp.z + sp.dz * along + rz * side * 4.6;
      if (NC.inWater(x, z) || NC.hitAABB(x, z, 1.4)) continue;
      // 不要停在行车路线（车道）上，否则玩家 / AI 沿车道行驶会直接撞上停放车辆
      if (NC.nearRoutes && NC.nearRoutes(x, z, 0, 2.8).length) continue;
      W.parked.push({ x: x, z: z, angle: sp.angle + (side > 0 ? 0 : PI) + (i % 3 - 1) * 0.04, type: types[i % types.length], color: cols[i % cols.length] });
    }
    // 橘子洲头观光车
    W.parked.push({ x: -2000, z: 2620, angle: 0.2, type: 'suv', color: 0x3f9a6a }, { x: -1975, z: 2560, angle: 0.2, type: 'taxi', color: 0xf7c531 });
    // 火车站广场出租车
    for (let i = 0; i < 6; i++) W.parked.push({ x: 3030 + (i % 2) * 6, z: -210 + Math.floor(i / 2) * 14, angle: PI / 2, type: 'taxi', color: 0xf7c531 });
  }
  function buildPickups(W, rnd) {
    const used = [];
    function tryPickup(x, z, val) {
      if (NC.inWater(x, z) || NC.hitAABB(x, z, 0.6)) return false;
      if (used.some(function (u) { return Math.hypot(u.x - x, u.z - z) < 40; })) return false;
      used.push({ x: x, z: z }); W.pickups.push({ x: x, z: z, val: val }); return true;
    }
    // 地标附近固定点
    const fixed = [[-2078, 2790, 260], [-2100, 2500, 150], [-1920, -150, 150], [-405, -400, 120], [-700, 500, 140], [-24, 1005, 150], [-1269, 870, 140], [-4005, 1395, 200], [-4300, 1355, 180], [-520, 505, 100], [135, 1700, 150], [393, 1555, 140], [3100, -60, 150], [1180, -2080, 140]];
    for (let i = 0; i < fixed.length; i++) tryPickup(fixed[i][0], fixed[i][1], fixed[i][2]);
    // 中心城区街区随机点
    const sp = W.spawn;
    let tries = 0;
    while (used.length < 28 && tries < 400) {
      tries++;
      const blk = W.blocks[Math.floor(rnd() * W.blocks.length)];
      if (Math.hypot(blk.cx - sp.x, blk.cz - sp.z) > 1100) continue;
      const per = 4 * (blk.hx + blk.hz + 1.9), tt = rnd() * per, pad = 0.95;
      const hx = blk.hx + pad, hz = blk.hz + pad;
      let x, z; const s0 = hx * 2, s1 = s0 + hz * 2, s2 = s1 + hx * 2;
      if (tt < s0) { x = blk.cx - hx + tt; z = blk.cz - hz; }
      else if (tt < s1) { x = blk.cx + hx; z = blk.cz - hz + (tt - s0); }
      else if (tt < s2) { x = blk.cx + hx - (tt - s1); z = blk.cz + hz; }
      else { x = blk.cx - hx; z = blk.cz + hz - (tt - s2); }
      tryPickup(x, z, [40, 60, 80, 100, 150, 200][Math.floor(rnd() * 6)]);
    }
  }

  // ============================================================ 小地图底图（预渲染）
  function buildMinimapBase() {
    // 覆盖范围：西到梅溪湖（x -10560）东到原边界（4940），南北 ±4405
    const wx0 = -10560, wz0 = -4405, ww = 15500, wh = 8810;
    const BW = 2400, sc = BW / ww, BH = Math.ceil(wh * sc);
    const c = document.createElement('canvas'); c.width = BW; c.height = BH;
    const g = c.getContext('2d');
    const tx = function (x) { return (x - wx0) * sc; }, tz = function (z) { return (z - wz0) * sc; };
    function path(flat, off) {
      const n = (flat.length - off) >> 1;
      g.beginPath(); g.moveTo(tx(flat[off]), tz(flat[off + 1]));
      for (let i = 1; i < n; i++) g.lineTo(tx(flat[off + i * 2]), tz(flat[off + i * 2 + 1]));
      g.closePath();
    }
    g.fillStyle = '#182031'; g.fillRect(0, 0, BW, BH);
    // 水面
    g.fillStyle = '#123a55';
    path(C.w[0], 1); g.fill();
    for (let i = 0; i < C.w.length; i++) { if (C.w[i][0] === 2) { path(C.w[i], 1); g.fill(); } }
    // 岛屿 / 绿地
    for (let i = 0; i < C.w.length; i++) { if (C.w[i][0] === 1) { g.fillStyle = '#24583c'; path(C.w[i], 1); g.fill(); } }
    for (let i = 0; i < C.g.length; i++) {
      const gr = C.g[i]; if (gr[0] === 3) continue;
      g.fillStyle = gr[0] === 1 ? '#1f4c35' : '#28603f'; path(gr, 1); g.fill();
    }
    // 道路
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let cls = 4; cls >= 0; cls--) {
      g.strokeStyle = cls <= 2 ? '#5a6478' : '#474f60';
      g.lineWidth = Math.max(1.0, ROAD[cls].w * sc);
      g.beginPath();
      for (let i = 0; i < C.r.length; i++) {
        const r = C.r[i]; if (r[0] !== cls) continue;
        g.moveTo(tx(r[2]), tz(r[3]));
        for (let k = 4; k < r.length; k += 2) g.lineTo(tx(r[k]), tz(r[k + 1]));
      }
      g.stroke();
    }
    // 建筑
    const bcol = ['#39435a', '#414c66', '#4f5f80', '#665a4a', '#6b665c', '#4a4f5a', '#56708f', '#6a5a4c'];
    for (let i = 0; i < C.b.length; i++) {
      const b = C.b[i]; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let k = 3; k < b.length; k += 2) { const x = b[k], z = b[k + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      g.fillStyle = bcol[b[0]] || '#39435a';
      g.fillRect(tx(x0), tz(z0), Math.max(0.9, (x1 - x0) * sc), Math.max(0.9, (z1 - z0) * sc));
    }
    // 地标标记
    if (C.h) for (let i = 0; i < C.h.length; i++) {
      const h = C.h[i]; g.fillStyle = '#ffd166';
      g.fillRect(tx(h.x) - 1.6, tz(h.z) - 1.6, 3.2, 3.2);
    }
    return { canvas: c, x0: wx0, z0: wz0, sc: sc, w: ww, h: wh };
  }
})(window.NC);

/* NEON CITY 3D — 环境系统：昼夜循环 + 天气（晴 / 多云 / 小雨） */
(function (NC) {
  'use strict';
  const lerp = function (a, b, t) { return a + (b - a) * t; };
  const clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  const col = function (h) { return new THREE.Color(h); };

  // 一天 24 小时的关键帧（颜色/强度/雾/曝光/夜化程度）
  const KF = [
    { h: 0.0, top: 0x060a1a, mid: 0x0c1430, hor: 0x18223e, sun: 0x9cb2e2, sunI: 0.24, hs: 0x3c4e84, hg: 0x222840, hi: 0.58, fog: 0x101a2e, fn: 240, ff: 1250, exp: 1.22, night: 1.0 },
    { h: 4.8, top: 0x081026, mid: 0x14203e, hor: 0x2a3352, sun: 0xa8b8e2, sunI: 0.24, hs: 0x3c4e84, hg: 0x222840, hi: 0.58, fog: 0x18223a, fn: 240, ff: 1300, exp: 1.2, night: 1.0 },
    { h: 6.2, top: 0x1c3a70, mid: 0xe0704e, hor: 0xffb47c, sun: 0xff9a5c, sunI: 0.80, hs: 0xffc8a6, hg: 0x3c4668, hi: 0.52, fog: 0xe6a07c, fn: 280, ff: 1500, exp: 1.00, night: 0.62 },
    { h: 7.6, top: 0x2a5cba, mid: 0x74a6de, hor: 0xd2e4f4, sun: 0xffe4c0, sunI: 1.10, hs: 0xcfe0f8, hg: 0x6c6c66, hi: 0.72, fog: 0xc2d6e8, fn: 360, ff: 1900, exp: 0.93, night: 0.06 },
    { h: 12.5, top: 0x2b66cc, mid: 0x7ab0ea, hor: 0xc8e2f8, sun: 0xfff6e6, sunI: 1.35, hs: 0xc8dcff, hg: 0x78746a, hi: 0.80, fog: 0xbcd6ea, fn: 380, ff: 2000, exp: 0.88, night: 0.0 },
    { h: 16.6, top: 0x2a56b2, mid: 0x8ea4d8, hor: 0xf2d4b4, sun: 0xffdfae, sunI: 1.20, hs: 0xffe0c8, hg: 0x5e5c68, hi: 0.70, fog: 0xe6cab4, fn: 340, ff: 1800, exp: 0.94, night: 0.05 },
    { h: 18.5, top: 0x142a7a, mid: 0xff5f4a, hor: 0xffc182, sun: 0xffb377, sunI: 1.20, hs: 0xffd9bd, hg: 0x44527e, hi: 0.62, fog: 0xff9c70, fn: 340, ff: 1750, exp: 0.98, night: 0.80 },
    { h: 19.7, top: 0x0a1238, mid: 0x3a2a5a, hor: 0x7a4a6a, sun: 0xff8a5a, sunI: 0.42, hs: 0x4c5086, hg: 0x20263a, hi: 0.5, fog: 0x2a2440, fn: 280, ff: 1400, exp: 1.08, night: 0.95 },
    { h: 21.0, top: 0x060a1a, mid: 0x0c1430, hor: 0x18223e, sun: 0x9cb2e2, sunI: 0.24, hs: 0x3c4e84, hg: 0x222840, hi: 0.58, fog: 0x101a2e, fn: 240, ff: 1250, exp: 1.22, night: 1.0 },
    { h: 24.0, top: 0x060a1a, mid: 0x0c1430, hor: 0x18223e, sun: 0x9cb2e2, sunI: 0.24, hs: 0x3c4e84, hg: 0x222840, hi: 0.58, fog: 0x101a2e, fn: 240, ff: 1250, exp: 1.22, night: 1.0 },
  ];
  const CK = ['top', 'mid', 'hor', 'sun', 'hs', 'hg', 'fog'];
  KF.forEach(function (k) { CK.forEach(function (c) { k[c] = col(k[c]); }); });

  // 天气预设
  const WEATHER = {
    clear: { name: '晴', cloud: 0.0, sunK: 1.0, hemiK: 1.0, fogK: 1.0, wet: 0.0, rain: 0.0, sat: 1.08 },
    cloudy: { name: '多云', cloud: 0.66, sunK: 0.5, hemiK: 1.1, fogK: 0.74, wet: 0.0, rain: 0.0, sat: 1.0 },
    rain: { name: '雨后', cloud: 0.95, sunK: 0.18, hemiK: 1.32, fogK: 0.70, wet: 1.0, rain: 0.28, sat: 0.90 },
  };
  const ORDER = ['clear', 'cloudy', 'rain'];
  const WK = ['cloud', 'sunK', 'hemiK', 'fogK', 'wet', 'rain', 'sat'];

  const S = {
    tod: 18.4,          // 当前时刻（小时）
    rate: 1 / 42,       // 每现实秒推进的游戏小时数（约 17 分钟一昼夜）
    weather: 'clear',
    cur: Object.assign({}, WEATHER.clear),
    sunDir: new THREE.Vector3(-0.5, 0.34, -0.8).normalize(),
    night: 0.8,
  };
  const TMP = {}; CK.forEach(function (c) { TMP[c] = new THREE.Color(); });

  let renderer, scene, camera, sun, hemi, sky;
  const regs = [], wets = [], neons = [];
  const _waterDay = col(0x163b44), _waterNight = col(0x081824);
  let envMats = [], envScanTick = 0, envScanInit = false;
  function scanEnvMats() {
    if (!scene) return;
    const wetSet = new Set();
    for (let i = 0; i < wets.length; i++) wetSet.add(wets[i].m);
    const seen = new Set(), out = [];
    scene.traverse(function (o) {
      if (!o.isMesh || !o.material) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (let j = 0; j < ms.length; j++) {
        const m = ms[j];
        if (!m || !m.isMeshStandardMaterial || typeof m.envMapIntensity !== 'number') continue;
        if (wetSet.has(m) || seen.has(m)) continue;
        seen.add(m);
        if (!m.userData) m.userData = {};
        if (typeof m.userData._envBase !== 'number') m.userData._envBase = m.envMapIntensity;
        out.push(m);
      }
    });
    envMats = out; envScanInit = true;
  }
  let lampHead = null, lampGlow = null, fill = null;
  let rain = null, rainPos = null, rainDrops = null, rainGeo = null;
  const RAIN_N = 1500;
  // 雨滴涟漪（相机周边贴地扩散圆环）与夜间闪电状态
  const RIP_N = 46;
  let ripMesh = null, ripData = null;
  let flashT = 0, flashNext = 12, flashPulse = 0, thunderT = -1, thunderVol = 0.6, rainAudT = 0;
  const _rm = new THREE.Matrix4(), _rq = new THREE.Quaternion(), _rp = new THREE.Vector3(), _rs = new THREE.Vector3(), _rc = new THREE.Color();
  const _sunCol = new THREE.Color(), _gray = new THREE.Color(0.62, 0.66, 0.72), _fogOv = new THREE.Color(0.58, 0.62, 0.68), _fogNight = new THREE.Color(0.07, 0.09, 0.14);
  let lastLabel = '';

  // ---------- 注册：自发光材质 / 潮湿材质 / 路灯 ----------
  function reg(mat, day, night) {
    if (!mat) return;
    // 稳定的个体亮度分级：窗光/店招不再整齐划一，夜间呈现疏密明暗层次
    const hv = Math.abs(Math.sin((regs.length + 1) * 12.9898) * 43758.5453) % 1;
    const varK = 0.78 + hv * 0.44;
    regs.push({ m: mat, day: day, night: night, base: mat.emissiveIntensity, varK: varK });
  }
  function regWet(mat, wetRough, wetEnv, wetDark) {
    if (!mat) return;
    wets.push({ m: mat, r0: mat.roughness, e0: mat.envMapIntensity || 0, c0: mat.color.clone(), wr: wetRough, we: wetEnv, wd: wetDark });
  }
  function regLamp(headMat, glowMat) {
    lampHead = headMat || null; lampGlow = glowMat || null;
  }
  // 夜景灯带 / 航空障碍灯（透明自发光材质，按夜化程度淡入；blink 为低频同步闪烁）
  function regNeon(mat, day, night, blink) {
    if (!mat) return;
    neons.push({ m: mat, day: day || 0, night: night === undefined ? 1 : night, blink: !!blink });
  }

  // ---------- 关键帧采样 ----------
  function sample(h) {
    h = ((h % 24) + 24) % 24;
    let i = 0;
    while (i < KF.length - 2 && KF[i + 1].h <= h) i++;
    const a = KF[i], b = KF[i + 1];
    const t = clamp((h - a.h) / Math.max(1e-5, b.h - a.h), 0, 1);
    CK.forEach(function (c) { TMP[c].copy(a[c]).lerp(b[c], t); });
    TMP.sunI = lerp(a.sunI, b.sunI, t);
    TMP.hi = lerp(a.hi, b.hi, t);
    TMP.fn = lerp(a.fn, b.fn, t);
    TMP.ff = lerp(a.ff, b.ff, t);
    TMP.exp = lerp(a.exp, b.exp, t);
    TMP.night = lerp(a.night, b.night, t);
    return TMP;
  }

  function phaseName(h) {
    if (h < 5) return '深夜';
    if (h < 7) return '清晨';
    if (h < 11) return '上午';
    if (h < 14) return '正午';
    if (h < 17) return '午后';
    if (h < 19) return '黄昏';
    if (h < 21) return '入夜';
    return '夜晚';
  }
  function clockText() {
    const h = ((S.tod % 24) + 24) % 24;
    const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }
  function label() {
    return clockText() + ' · ' + phaseName(S.tod) + ' · ' + WEATHER[S.weather].name;
  }

  // ---------- 雨天粒子 ----------
  function makeRain() {
    rainGeo = new THREE.BufferGeometry();
    rainPos = new Float32Array(RAIN_N * 6);
    rainDrops = new Float32Array(RAIN_N * 5); // x, y, z, speed, len
    for (let i = 0; i < RAIN_N; i++) {
      rainDrops[i * 5] = (Math.random() * 2 - 1) * 17;
      rainDrops[i * 5 + 1] = Math.random() * 17;
      rainDrops[i * 5 + 2] = (Math.random() * 2 - 1) * 17;
      rainDrops[i * 5 + 3] = 20 + Math.random() * 9;
      rainDrops[i * 5 + 4] = 0.45 + Math.random() * 0.5;
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xbcd4ee, transparent: true, opacity: 0.0, depthWrite: false, fog: false });
    rain = new THREE.LineSegments(rainGeo, mat);
    rain.frustumCulled = false; rain.renderOrder = 6; rain.visible = false;
    rain.layers.set(2);
    scene.add(rain);
  }
  function updateRain(dt) {
    if (!rain) return;
    const amt = S.cur.rain;
    if (amt < 0.02 || !camera) { if (rain.visible) rain.visible = false; return; }
    rain.visible = true;
    rain.material.opacity = 0.42 * amt;
    const cx = camera.position.x, cz = camera.position.z;
    rain.position.set(cx, 0, cz);
    const wind = 2.2;
    for (let i = 0; i < RAIN_N; i++) {
      const o = i * 5;
      let y = rainDrops[o + 1] - rainDrops[o + 3] * dt;
      let x = rainDrops[o] + wind * dt;
      if (y < -0.5) { y = 15 + Math.random() * 4; x = (Math.random() * 2 - 1) * 17; rainDrops[o + 2] = (Math.random() * 2 - 1) * 17; }
      if (x > 17) x -= 34;
      rainDrops[o] = x; rainDrops[o + 1] = y;
      const z = rainDrops[o + 2], len = rainDrops[o + 4];
      const p = i * 6;
      rainPos[p] = x; rainPos[p + 1] = y; rainPos[p + 2] = z;
      rainPos[p + 3] = x - wind * 0.035 * len * 3; rainPos[p + 4] = y + len; rainPos[p + 5] = z;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }

  // ---------- 雨滴涟漪：相机周边地面随机落点，圆环扩散并淡出 ----------
  function makeRipples() {
    const geo = new THREE.RingGeometry(0.22, 0.34, 14);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    ripMesh = new THREE.InstancedMesh(geo, mat, RIP_N);
    ripMesh.frustumCulled = false; ripMesh.renderOrder = 5; ripMesh.visible = false;
    ripMesh.layers.set(2);
    ripMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(RIP_N * 3), 3);
    ripData = [];
    for (let i = 0; i < RIP_N; i++) ripData.push({ x: 0, y: 0, z: 0, t: 1, life: 0.6, s: 1 });
    scene.add(ripMesh);
  }
  function updateRipples(dt) {
    if (!ripMesh) return;
    const amt = S.cur.rain;
    if (amt < 0.03 || !camera) { if (ripMesh.visible) ripMesh.visible = false; return; }
    ripMesh.visible = true;
    const cx = camera.position.x, cz = camera.position.z;
    for (let i = 0; i < RIP_N; i++) {
      const r = ripData[i];
      r.t += dt;
      if (r.t >= r.life) {
        const a = Math.random() * Math.PI * 2, d = 1.5 + Math.random() * 19;
        const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        r.x = x; r.z = z; r.t = 0; r.life = 0.45 + Math.random() * 0.5; r.s = 0.7 + Math.random() * 1.3;
        // 高于车行道(0.072)/人行道/水洼/车灯光池，避免被地面网格盖住；江面则贴水面
        r.y = (NC.inWater && NC.inWater(x, z)) ? 0.03 : 0.105;
      }
      const k = r.t / r.life, sc = r.s * (0.35 + k * 2.2);
      _rp.set(r.x, r.y, r.z); _rq.identity(); _rs.set(sc, 1, sc);
      _rm.compose(_rp, _rq, _rs);
      ripMesh.setMatrixAt(i, _rm);
      const b = (1 - k) * (1 - k) * amt * 2.6;
      ripMesh.setColorAt(i, _rc.setRGB(b * 0.72, b * 0.84, b));
    }
    ripMesh.instanceMatrix.needsUpdate = true;
    if (ripMesh.instanceColor) ripMesh.instanceColor.needsUpdate = true;
  }

  // ---------- 夜间雨天闪电：低频触发 + 双闪脉冲 + 延迟雷声 ----------
  function updateLightning(dt) {
    const can = S.weather === 'rain' && S.cur.rain > 0.12 && S.night > 0.3;
    if (!can) { flashPulse = 0; flashT = 0; return; }
    flashT += dt;
    if (flashT >= flashNext) {
      flashT = 0; flashNext = 14 + Math.random() * 18;
      flashPulse = 1;
      thunderT = 0.45 + Math.random() * 1.1;
      thunderVol = 0.45 + Math.random() * 0.4;
    }
    if (flashPulse > 0) flashPulse = Math.max(0, flashPulse - dt * 5.2);
    if (thunderT >= 0) {
      thunderT -= dt;
      if (thunderT < 0) { thunderT = -1; if (NC.audio && NC.audio.thunder) NC.audio.thunder(thunderVol); }
    }
  }

  // ---------- 每帧应用 ----------
  function apply() {
    const k = sample(S.tod), w = S.cur;
    S.night = k.night;
    const fl = flashPulse > 0 ? flashPulse * (0.55 + 0.45 * Math.abs(Math.sin(flashPulse * 26))) : 0;
    S.flash = fl;
    // 太阳/月亮方向：随时刻沿弧线移动
    const tt = clamp((S.tod - 5.5) / 13.5, 0, 1);
    const elev = 0.2 + 0.6 * Math.sin(tt * Math.PI);
    const az = -2.58 + (S.tod - 18.5) * 0.2;
    S.sunDir.set(Math.cos(elev) * Math.sin(az), Math.sin(elev), Math.cos(elev) * Math.cos(az)).normalize();
    if (sky) {
      const u = sky.material.uniforms;
      u.cTop.value.copy(k.top); u.cMid.value.copy(k.mid); u.cHor.value.copy(k.hor);
      u.sunDir.value.copy(S.sunDir);
      if (u.uNight) u.uNight.value = k.night;
      if (u.uCloud) u.uCloud.value = w.cloud;
      if (u.uWarm) {
        // 太阳高度低时云呈暖金色，正午前后转为自然白灰云
        const sinEl = Math.sin(elev), warm = clamp(1 - (sinEl - 0.32) / 0.42, 0, 1);
        u.uWarm.value = clamp(warm * 0.75 + k.night * 0.3, 0, 1);
      }
      if (u.uFlash) u.uFlash.value = fl;
    }
    if (sun) {
      sun.color.copy(k.sun).lerp(_gray, w.cloud * 0.55 * (1 - k.night * 0.5));
      sun.intensity = k.sunI * w.sunK + fl * 0.65;
    }
    if (hemi) {
      hemi.color.copy(k.hs).lerp(_gray, w.cloud * 0.35);
      hemi.groundColor.copy(k.hg);
      hemi.intensity = k.hi * w.hemiK + fl * 1.15;
    }
    if (scene && scene.fog) {
      // 雾色向地平线色靠拢形成大气透视分层（白天更明显，雨天/夜晚减弱）
      scene.fog.color.copy(k.fog).lerp(k.night > 0.5 ? _fogNight : _fogOv, w.cloud * 0.62).lerp(k.hor, 0.16 + 0.12 * (1 - k.night));
      scene.fog.near = k.fn * w.fogK;
      scene.fog.far = k.ff * w.fogK;
    }
    // 白天云影：地面/铺装/水面随时间漂移的云影压暗
    if (NC.Reflection && NC.Reflection.setCloud) NC.Reflection.setCloud(w.cloud * (1 - k.night) * 0.36);
    const exp = k.exp * (1 + 0.05 * w.cloud);
    if (NC.PostFX && NC.PostFX.setExposure) { NC.PostFX.setExposure(exp); if (NC.PostFX.setSat) NC.PostFX.setSat(w.sat); }
    else if (renderer) renderer.toneMappingExposure = exp;
    // 建筑窗户 / 店铺 / 幕墙自发光
    for (let i = 0; i < regs.length; i++) {
      const r = regs[i];
      r.m.emissiveIntensity = r.base * (r.day + (r.night - r.day) * k.night) * (1 + (r.varK - 1) * k.night);
    }
    // 路灯
    if (lampHead) {
      lampHead.color.setRGB(lerp(0.42, 1.0, k.night), lerp(0.44, 0.94, k.night), lerp(0.48, 0.78, k.night));
    }
    if (lampGlow) lampGlow.opacity = 0.82 * k.night * (0.8 + 0.2 * w.cloud);
    // 夜间随身环境补光
    if (fill && camera) {
      fill.position.set(camera.position.x, camera.position.y + 1.4, camera.position.z);
      fill.intensity = k.night * 0.85;
    }
    // 潮湿路面
    for (let i = 0; i < wets.length; i++) {
      const e = wets[i], t = w.wet;
      e.m.roughness = lerp(e.r0, e.wr + 0.06 * k.night, t);
      e.m.envMapIntensity = lerp(e.e0, e.we, t) * (1 - 0.65 * k.night * t);
      const dk = lerp(1, e.wd, t) * (1 - 0.2 * k.night * t);
      e.m.color.setRGB(e.c0.r * dk, e.c0.g * dk, e.c0.b * dk);
    }
    // HDRI 环境反射昼夜/阴晴强度调制（夜晚压暗避免玻璃像白天一样发亮）
    envScanTick++;
    if (!envScanInit || envScanTick >= 300) { envScanTick = 0; scanEnvMats(); }
    if (envMats.length) {
      const ek = (1 - 0.84 * k.night) * (1 - 0.16 * w.cloud * (1 - k.night));
      for (let i = 0; i < envMats.length; i++) {
        const m = envMats[i];
        m.envMapIntensity = m.userData._envBase * ek;
      }
    }
    // 湘江昼夜水色与岸线泡沫
    if (NC._waterMat) {
      NC._waterMat.color.copy(_waterDay).lerp(_waterNight, k.night);
      NC._waterMat.roughness = 0.24 + 0.08 * k.night;
      NC._waterMat.envMapIntensity = 0.62 - 0.30 * k.night;
    }
    if (NC._foamMat) NC._foamMat.opacity = 0.46 - 0.16 * k.night;
    // 雨天局部积水洼：随湿度淡入淡出
    if (NC._puddleMat) {
      NC._puddleMat.opacity = 0.58 * w.wet;
      if (NC._puddleMesh) NC._puddleMesh.visible = w.wet > 0.03;
    }
    // 夜景轮廓灯带与楼顶航空障碍灯
    if (neons.length) {
      const blinkOn = (Math.sin(performance.now() * 0.0046) > 0.25) ? 1 : 0.12;
      for (let i = 0; i < neons.length; i++) {
        const e = neons[i];
        e.m.opacity = (e.day + (e.night - e.day) * k.night) * (e.blink ? blinkOn : 1);
      }
    }
  }

  function update(dt) {
    dt = dt || 0;
    if (dt > 0) {
      const g = NC.game;
      if (!g || (g.state !== 'menu' && g.state !== 'play')) dt = 0;
      if (g && g.panelOpen) dt = 0;
      S.tod = (S.tod + dt * S.rate) % 24;
    }
    // 天气平滑过渡；路面余湿单独处理（淋湿快、雨停后缓慢蒸发）
    const target = WEATHER[S.weather];
    const kk = Math.min(1, (dt > 0 ? dt : 0.016) * 0.7);
    for (let i = 0; i < WK.length; i++) { const key = WK[i]; if (key !== 'wet') S.cur[key] = lerp(S.cur[key], target[key], kk); }
    const wetRate = target.wet > S.cur.wet ? 0.7 : 0.11;
    S.cur.wet = lerp(S.cur.wet, target.wet, Math.min(1, (dt > 0 ? dt : 0.016) * wetRate));
    if (Math.abs(S.cur.cloud - target.cloud) < 0.002) S.cur.cloud = target.cloud;
    updateLightning(dt);
    apply();
    updateRain(dt);
    updateRipples(dt);
    // 雨声随雨量变化（节流更新）
    rainAudT -= dt;
    if (rainAudT <= 0) {
      rainAudT = 0.2;
      if (NC.audio && NC.audio.rain) NC.audio.rain(S.cur.rain);
    }
  }

  function attach(o) {
    renderer = o.renderer; scene = o.scene; camera = o.camera; sun = o.sun; hemi = o.hemi; sky = o.sky;
    if (!rain) makeRain();
    if (!ripplesReady) { makeRipples(); ripplesReady = true; }
    if (!fill) { fill = new THREE.PointLight(0xbcd0ff, 0, 26, 1.5); scene.add(fill); }
    apply();
  }
  let ripplesReady = false;
  function setTime(h) { S.tod = ((h % 24) + 24) % 24; apply(); }
  function addTime(dh) { S.tod = ((S.tod + dh) % 24 + 24) % 24; apply(); }
  function setWeather(name) {
    if (!WEATHER[name]) return;
    S.weather = name;
  }
  function cycleWeather() {
    const i = ORDER.indexOf(S.weather);
    S.weather = ORDER[(i + 1) % ORDER.length];
    return WEATHER[S.weather].name;
  }

  NC.Env = {
    S: S, sunDir: S.sunDir, attach: attach, update: update, reg: reg, regWet: regWet, regLamp: regLamp, regNeon: regNeon,
    setTime: setTime, addTime: addTime, setWeather: setWeather, cycleWeather: cycleWeather,
    label: label, clockText: clockText, WEATHER: WEATHER,
    flashNow: function () { flashPulse = 1; flashT = 0; thunderT = 0.5; thunderVol = 0.6; },
    get tod() { return S.tod; }, get weather() { return S.weather; }, get night() { return S.night; }, get flash() { return S.flash || 0; },
  };
})(window.NC = window.NC || {});

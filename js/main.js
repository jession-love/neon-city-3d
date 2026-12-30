/* NEON CITY 3D — 主循环 / 玩家 / 镜头 / 警察 / 任务 / HUD */
(function (NC) {
  'use strict';
  const W = () => NC.WORLD;
  const I = NC.input;
  const $ = (id) => document.getElementById(id);

  let renderer, scene, camera, sun, sky, hemi;
  let missionMark, deliveryMark, storyMark;
  const SUN_DIR = new THREE.Vector3(-0.5, 0.34, -0.8).normalize();

  // ---------------- 武器表 ----------------
  const WKEYS = ['fist', 'pistol', 'smg', 'shotgun', 'rpg', 'grenade'];
  const WEAPONS = {
    fist: { name: '徒手', dmg: 26, rate: 0.42, melee: true },
    pistol: { name: '手枪', dmg: 34, rate: 0.16, speed: 170, spread: 0.01, pellets: 1, sfx: 1, pitch: 1, mag: 12, reload: 1.15, auto: false, kick: 1.0, bloomAdd: 0.5 },
    smg: { name: '冲锋枪', dmg: 19, rate: 0.075, speed: 190, spread: 0.026, pellets: 1, sfx: 0.9, pitch: 1.18, mag: 30, reload: 1.55, auto: true, kick: 0.55, bloomAdd: 0.2 },
    shotgun: { name: '霰弹枪', dmg: 14, rate: 0.8, speed: 130, spread: 0.06, pellets: 8, sfx: 1.25, pitch: 0.68, range: 44, mag: 6, reload: 2.0, auto: false, kick: 2.4, bloomAdd: 1.1 },
    rpg: { name: '火箭筒', dmg: 260, rate: 1.1, speed: 58, spread: 0.004, pellets: 1, sfx: 1.7, pitch: 0.48, mag: 1, reload: 2.4, auto: false, kick: 3.0, bloomAdd: 0.8, rocket: true },
    grenade: { name: '手榴弹', dmg: 190, rate: 0.95, speed: 15.5, spread: 0.01, pellets: 1, sfx: 0.8, pitch: 0.6, mag: 4, reload: 1.7, auto: false, kick: 0.7, bloomAdd: 0.2, throwable: true },
  };
  const WANTED_MAX = 6;
  // 每星通缉强度：警车数 / 射击间隔 / 散布 / 伤害 / 特警比例 / 警员血量 / 直升机 / 军队（坦克+装甲车+士兵）
  const WANTED_CFG = [
    null,
    { cars: 1, fire: [1.0, 1.5], spread: 0.12, dmg: 6, swat: 0, copHp: 70, heli: false, army: false },
    { cars: 2, fire: [0.85, 1.25], spread: 0.105, dmg: 7, swat: 0, copHp: 80, heli: false, army: false },
    { cars: 3, fire: [0.7, 1.05], spread: 0.09, dmg: 8, swat: 0.3, copHp: 90, heli: false, army: false },
    { cars: 4, fire: [0.55, 0.85], spread: 0.08, dmg: 9, swat: 0.7, copHp: 100, heli: true, army: false },
    { cars: 5, fire: [0.45, 0.7], spread: 0.07, dmg: 10, swat: 0.9, copHp: 110, heli: true, army: false },
    { cars: 3, fire: [0.5, 0.8], spread: 0.075, dmg: 10, swat: 0.9, copHp: 120, heli: true, army: true },
  ];
  function wantedCfg() { return WANTED_CFG[Math.max(1, Math.min(WANTED_MAX, G.wanted))] || WANTED_CFG[1]; }
  const RADIO_NAMES = ['关闭', 'FM 98.6 星城交通广播', 'FM 101.7 长沙音乐台', 'FM 90.1 湘江之声', 'FM 106.1 橘子洲夜话', 'FM 94.2 星城说唱', 'FM 103.5 深夜电波'];
  const PLAYER_CFG = { model: 'RPM_Male_02', skin: '#d9a273', shirt: '#0b8f86', sleeve: '#0b8f86', longSleeve: true, tee: '#e8e5dc', pants: '#20283f', shoes: '#e9e9ea', hair: '#1c1310', gun: false };

  const G = NC.game = {
    state: 'menu', time: 0, shake: 0, wanted: 0, heat: 0, pedCd: 0, dmgFlash: 0, hitT: 0, hitHead: false, hitKill: false,
    vehicles: [], peds: [], bullets: [], pickups: [], proj: [],
    mission: { stage: 0, x: 130, z: 5, tx: 0, tz: 0, timer: 0, maxTimer: 55, cool: 0.5, type: 'deliver', hintT: 0 },
    wastedT: 0, policeTimer: 0, pedSpawnT: 0, copNear: false,
    heli: null, panelOpen: false, wheelOpen: false, phoneOpen: false, dialogOpen: false, radio: 0, sens: 1, armyTimer: 0,
    camMode: 0, aimSens: 0.75,
    search: false, lostT: 0, lastSeen: { x: 0, z: 0 }, roadblockT: 0, dropT: 0, bustT: 0, bustNotified: false,
    focusX() { return player.car ? player.car.x : player.x; },
    focusZ() { return player.car ? player.car.z : player.z; },
  };
  const player = NC.player = {
    onFoot: true, car: null, x: 122, z: -32.6, y: 0.16, vy: 0, angle: -Math.PI / 2, hp: 100, money: 250,
    speed: 0, phase: 0, mesh: null, fireT: 0, hitCd: 0, regenT: 0, aiming: false, jump: false,
    weapon: 'pistol', owned: { smg: false, shotgun: false, rpg: false, grenade: false }, ammo: { pistol: 48, smg: 0, shotgun: 0, rpg: 0, grenade: 0 }, mag: { pistol: 12, smg: 0, shotgun: 0, rpg: 0, grenade: 0 }, punchT: 0,
    ch: null, reloadT: 0, reloadMax: 0, bloom: 0, shootAnimT: 0, jumpAnimT: 0, gunKick: 0,
    sprinting: false, accelT: 1, landT: 0, slideT: 0, slideCd: 0, slideDx: 0, slideDz: 0,
    vaultT: 0, vaultT0: 0.42, vaultX0: 0, vaultZ0: 0, vaultX1: 0, vaultZ1: 0, inCover: false,
    swimming: false, underwater: false, stamina: 100, swimT: 0, swimSplashT: 0,
    cfg: Object.assign({}, PLAYER_CFG),
  };
  const cam = NC.cam = { yaw: Math.PI / 2 - 0.3, pitch: 0.22, x: 0, y: 3, z: 0, dist: 0, manualT: 0, kickP: 0, kickY: 0 };
  let insideCell = null;   // 当前所在室内单元（null = 室外）
  let muzzleLight = null;
  let swimRing = null;

  // ============================================================ 初始化
  function init() {
    if (window.__NC_LOAD_T) window.__NC_LOAD_T.init0 = Math.round(performance.now() - window.__NC_LOAD_T.t0);
    const canvas = $('game');
    // 原生 MSAA 关闭：后处理已用 SMAA / FXAA 抗锯齿，避免同一份像素带宽开销叠加
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;

    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xff9c70, 340, 1750);
    camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 2800);
    // layer 2 = 只参与主相机渲染、不进入反射镜像相机的物体（植被/小件/粒子/立面近景构件等）
    camera.layers.enable(2);
    scene.add(camera);
    // 后处理管线（线性 HDR + 泛光 + 电影调色 + SMAA）；失败时自动回退到直接渲染
    if (NC.PostFX) NC.PostFX.init(renderer, scene, camera);

    // 黄昏天空穹顶（渐变 + 太阳光晕 + 程序化云层）
    sky = new THREE.Mesh(
      new THREE.SphereGeometry(2300, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: {
          cTop: { value: new THREE.Color(0x142a7a) },
          cMid: { value: new THREE.Color(0xff5f4a) },
          cHor: { value: new THREE.Color(0xffc182) },
          sunDir: { value: SUN_DIR.clone() },
          uTime: { value: 0 },
          uNight: { value: 0.8 },
          uCloud: { value: 0 },
          uWarm: { value: 0.6 },
          uFlash: { value: 0 },
        },
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'varying vec3 vDir; uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cHor; uniform vec3 sunDir; uniform float uTime; uniform float uNight; uniform float uCloud; uniform float uWarm; uniform float uFlash;',
          // 无 sin 哈希 + 3 层 FBM：云层观感基本一致，但江景满屏天空时的片元开销大幅降低
          'float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
          'float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }',
          'float fbm(vec2 p){ float v = 0.0, a = 0.55; for (int i = 0; i < 3; i++) { v += a * vnoise(p); p = p * 2.04 + vec2(17.3, 9.1); a *= 0.48; } return v; }',
          'void main(){',
          '  vec3 d = normalize(vDir);',
          '  float h = clamp(d.y, -1.0, 1.0);',
          '  vec3 col = mix(cHor, cMid, smoothstep(0.0, 0.14, h));',
          '  col = mix(col, cTop, smoothstep(0.10, 0.62, h));',
          '  float dayK = 1.0 - smoothstep(0.55, 0.92, uNight);',
          '  float starK = smoothstep(0.86, 0.98, uNight);',
          '  float moonK = smoothstep(0.84, 0.97, uNight);',
          '  float s = max(dot(d, normalize(sunDir)), 0.0);',
          '  col += vec3(1.0, 0.74, 0.42) * pow(max(s, 0.0001), 420.0) * 4.5 * dayK;',
          '  col += vec3(1.0, 0.90, 0.70) * smoothstep(0.99955, 0.99985, s) * 7.0 * dayK;',
          '  col += vec3(1.0, 0.5, 0.28) * pow(max(s, 0.0001), 14.0) * 0.42 * dayK;',
          '  if ((starK > 0.001 || moonK > 0.001) && d.y > 0.06) {',
          '    vec2 sp = d.xz / (d.y + 0.42) * 46.0;',
          '    vec2 cell = floor(sp); vec2 f = fract(sp) - 0.5;',
          '    float rnd = h21(cell);',
          '    vec2 jit = (vec2(h21(cell + 7.1), h21(cell + 3.3)) - 0.5) * 0.5;',
          '    float star = step(0.974, rnd) * (1.0 - smoothstep(0.03, 0.28, length(f + jit)));',
          '    float tw = 0.68 + 0.32 * sin(uTime * 1.4 + rnd * 60.0);',
          '    vec3 tint = mix(vec3(0.78, 0.87, 1.0), vec3(1.0, 0.93, 0.82), h21(cell + 19.7));',
          '    col += tint * star * tw * starK * (1.0 - uCloud * 0.9) * 1.2;',
          '    float m = max(dot(d, normalize(vec3(0.42, 0.46, 0.62))), 0.0);',
          '    col += vec3(0.82, 0.88, 1.0) * (pow(max(m, 0.0001), 900.0) * 2.4 + pow(max(m, 0.0001), 40.0) * 0.07) * moonK * (1.0 - uCloud * 0.85);',
          '    col += vec3(0.92, 0.95, 1.0) * smoothstep(0.9993, 0.9997, m) * 3.2 * moonK * (1.0 - uCloud * 0.85);',
          '  }',
          '  if (d.y > 0.005) {',
          '    vec2 uv = d.xz / (d.y + 0.16) * 0.42;',
          '    float c1 = fbm(uv * 1.15 + vec2(uTime * 0.004, 0.0));',
          '    float c2 = fbm(uv * 2.6 + vec2(uTime * 0.009 + 5.0, 3.0));',
          '    float cl = smoothstep(0.40 - uCloud * 0.22, 0.63 - uCloud * 0.2, c1 * 0.75 + c2 * 0.25);',
          '    float fadeH = smoothstep(0.0, 0.10, d.y) * (1.0 - smoothstep(0.62, 0.98, d.y) * 0.55);',
          '    vec3 dayLit = mix(vec3(0.98, 1.0, 1.03), vec3(1.18, 0.86, 0.62), uWarm);',
          '    vec3 lit = mix(dayLit * (0.85 + 0.35 * pow(max(s, 0.0001), 3.0)), vec3(1.18, 0.72, 0.46), uWarm * 0.35) * dayK + vec3(0.16, 0.2, 0.34) * uNight;',
          '    vec3 dayShade = mix(vec3(0.50, 0.55, 0.64), vec3(0.34, 0.26, 0.36), uWarm);',
          '    vec3 shade = mix(dayShade, vec3(0.06, 0.08, 0.14), uNight);',
          '    vec3 ccol = mix(shade, lit, smoothstep(0.45, 0.85, c1));',
          '    col = mix(col, ccol, cl * fadeH * (0.86 + 0.1 * uCloud));',
          '  }',
          '  vec3 grayTop = mix(vec3(0.60, 0.66, 0.76), vec3(0.05, 0.07, 0.12), uNight);',
          '  vec3 grayHor = mix(vec3(0.84, 0.86, 0.88), vec3(0.11, 0.13, 0.19), uNight);',
          '  vec3 ovc = mix(grayHor, grayTop, smoothstep(0.0, 0.55, h));',
          '  col = mix(col, ovc, uCloud * 0.82);',
          '  col = mix(col, vec3(0.55, 0.42, 0.5) * (1.0 - uNight * 0.75), (1.0 - smoothstep(-0.25, 0.0, h)) * 0.6);',
          '  col += vec3(0.72, 0.82, 1.0) * uFlash * (0.32 + 0.6 * smoothstep(0.0, 0.7, h));',
          '  gl_FragColor = vec4(col, 1.0);',
          '  #include <tonemapping_fragment>',
          '  #include <encodings_fragment>',
          '}',
        ].join('\n'),
      })
    );
    sky.renderOrder = -10;
    NC._sky = sky;
    scene.add(sky);

    // 环境反射贴图（PMREM 由渐变天空生成：车漆 / 玻璃 / 幕墙获得真实反射）
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const es = new THREE.Scene();
      const em = new THREE.Mesh(
        new THREE.SphereGeometry(50, 24, 12),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: 'varying vec3 vD; void main(){ vec3 d = normalize(vD); float h = clamp(d.y, -1.0, 1.0); vec3 c = mix(vec3(0.9, 0.55, 0.34), vec3(0.42, 0.15, 0.2), smoothstep(0.0, 0.16, h)); c = mix(c, vec3(0.06, 0.1, 0.32), smoothstep(0.10, 0.7, h)); float s = max(dot(d, normalize(vec3(-0.5, 0.34, -0.8))), 0.0); c += vec3(1.0, 0.75, 0.45) * pow(s, 36.0) * 2.4; if (d.y < 0.0) c = mix(vec3(0.09, 0.09, 0.12), c, smoothstep(-0.25, 0.0, d.y)); gl_FragColor = vec4(c, 1.0); }'
        })
      );
      es.add(em);
      const rt = pmrem.fromScene(es, 0.03, 0.1, 120);
      scene.environment = rt.texture;
      pmrem.dispose();
    } catch (e) {}
    // 建模四期：CC0 实拍城市 HDRI（Poly Haven Shanghai Riverside）生成 PMREM 环境反射，用于玻璃幕墙/车漆/水面
    const hdrUrl = NC.Loader ? NC.Loader.uri('NC_HDRI_ENV') : null;
    if (hdrUrl && THREE.RGBELoader) {
      try {
        new THREE.RGBELoader().setDataType(THREE.FloatType).load(hdrUrl, function (tex) {
          try {
            // 清洗超亮像素（>600 或 Inf/NaN）防止 HalfFloat 溢出产生 Inf/NaN，进而通过泛光模糊扩散成黑色斑块
            const td = tex.image && tex.image.data;
            if (td) {
              for (let i = 0; i < td.length; i += 4) {
                for (let c = 0; c < 3; c++) { const v = td[i + c]; td[i + c] = !isFinite(v) ? 0.5 : (v > 600 ? 600 : (v < 0 ? 0 : v)); }
              }
              tex.needsUpdate = true;
            }
            // 把 HDRI 地平线以下的拍摄者脚下地面（水泥步道砖）替换为深灰地面色，防止水面/低粗糙车漆反射出广场砖
            const w = tex.image && tex.image.width, hgt = tex.image && tex.image.height, arr = tex.image && tex.image.data;
            if (arr && w && hgt && arr.length >= w * hgt * 4) {
              const meanLum = function (y0, y1) { let s = 0, n = 0; for (let y = Math.floor(y0); y < Math.floor(y1); y++) for (let x = 0; x < w; x += 4) { const i = (y * w + x) * 4; s += arr[i] * 0.2126 + arr[i + 1] * 0.7152 + arr[i + 2] * 0.0722; n++; } return s / Math.max(1, n); };
              const topL = meanLum(0, hgt * 0.12), botL = meanLum(hgt * 0.88, hgt);
              // arr 行方向：标准 RGBELoader 文件顺序首行为天空；若首行亮度反而低于末行则反向处理
              const groundAtEnd = botL <= topL; // true: 底部行在最后索引；false: 底部行在索引 0
              const yr0 = groundAtEnd ? Math.floor(hgt * 0.52) : 0, yr1 = groundAtEnd ? hgt : Math.ceil(hgt * 0.48);
              for (let y = yr0; y < yr1; y++) {
                const frac = groundAtEnd ? (y / hgt - 0.52) / 0.20 : (0.48 - y / hgt) / 0.20;
                const k = Math.max(0, Math.min(1, frac)); const sk = k * k * (3 - 2 * k);
                if (sk <= 0) continue;
                for (let x = 0; x < w; x++) {
                  const i = (y * w + x) * 4;
                  arr[i] = arr[i] * (1 - sk) + 0.055 * sk; arr[i + 1] = arr[i + 1] * (1 - sk) + 0.06 * sk; arr[i + 2] = arr[i + 2] * (1 - sk) + 0.065 * sk;
                }
              }
              tex.needsUpdate = true;
            }
            const pm = new THREE.PMREMGenerator(renderer);
            pm.compileEquirectangularShader();
            tex.mapping = THREE.EquirectangularReflectionMapping;
            const hrt = pm.fromEquirectangular(tex, 0);
            scene.environment = hrt.texture;
            NC._hdriEnvReady = true;
            tex.dispose(); pm.dispose();
          } catch (e2) { console.warn('HDRI PMREM failed, keep fallback env', e2 && e2.message); }
        }, undefined, function (e) { console.warn('HDRI load failed, keep fallback env'); });
      } catch (e) {}
    }

    // 光照
    hemi = new THREE.HemisphereLight(0xffd9bd, 0x44527e, 0.62);
    scene.add(hemi);
    sun = new THREE.DirectionalLight(0xffb377, 1.2);
    sun.castShadow = true;
    const sc = sun.shadow.camera;
    sc.near = 20; sc.far = 520;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
    applyShadowQuality(G.quality || 'high');
    scene.add(sun); scene.add(sun.target);

    // 世界
    NC.initTextures();
    NC.buildWorld(scene);
    if (window.__NC_LOAD_T) window.__NC_LOAD_T.world = Math.round(performance.now() - window.__NC_LOAD_T.t0);
    if (NC.Env) NC.Env.attach({ renderer: renderer, scene: scene, camera: camera, sun: sun, hemi: hemi, sky: sky });
    NC.particles = new NC.Particles(scene, 760);
    if (NC.Skid) NC.Skid.init(scene);
    if (NC.Props && NC.Props.ready) { try { NC.Props.place(scene, W()); } catch (e) { console.warn('props place failed', e); } }
    // 可进入建筑：街边入口门面 + 室内场景
    if (NC.Interiors) { try { NC.Interiors.init(scene, W()); } catch (e) { console.warn('interiors init failed', e); } }
    NC.Camera.init({ G: G, player: player, cam: cam, I: I, camera: camera, insideCell: function () { return insideCell; }, camRay: camRay });
    if (NC.StreetLife) NC.StreetLife.init({ G: G, NC: NC, notify: notify });
    // 湿路面平面镜面反射
    if (NC.Reflection) { try { NC.Reflection.attach(renderer, scene, camera, W()); } catch (e) { console.warn('reflection init failed', e); } }
    // 长沙真实主次干道路名路牌
    if (NC.Streets) { try { NC.Streets.build(scene, W()); } catch (e) { console.warn('streets init failed', e); } }
    if (NC.Detail) { try { NC.Detail.build(scene, W()); } catch (e) { console.warn('detail init failed', e); } }
    if (NC.Facade) { try { NC.Facade.build(scene, W()); } catch (e) { console.warn('facade init failed', e); } }
    if (NC.CityLife) { try { NC.CityLife.init(scene, W()); } catch (e) { console.warn('citylife init failed', e); } }
    if (NC.GroundAO) { try { NC.GroundAO.build(scene, W()); } catch (e) { console.warn('groundao init failed', e); } }
    // 橘子洲烟花秀（粒子池）
    if (NC.Fireworks) { try { NC.Fireworks.init(scene); } catch (e) { console.warn('fireworks init failed', e); } }
    if (window.__NC_LOAD_T) window.__NC_LOAD_T.decor = Math.round(performance.now() - window.__NC_LOAD_T.t0);

    // 枪口闪光灯（开火瞬间照亮周围）
    muzzleLight = new THREE.PointLight(0xffb45a, 0, 18, 2);
    scene.add(muzzleLight);

    // 游泳水面波纹圈：共享材质、单面，随玩家划水脉动，避免每帧新建材质触发着色器编译
    swimRing = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 0.92, 28),
      new THREE.MeshBasicMaterial({ color: 0xa8ecff, transparent: true, opacity: 0.35, side: THREE.FrontSide, depthWrite: false, toneMapped: false })
    );
    swimRing.rotation.x = -Math.PI / 2;
    swimRing.visible = false;
    swimRing.layers.set(2);
    scene.add(swimRing);

    // 玩家角色（骨骼蒙皮模型；加载失败时回退到程序化人物）
    player.mesh = null; player.ch = null;
    rebuildPlayerMesh();

    // 任务标记
    missionMark = makeMarker(0xffd84a);
    deliveryMark = makeMarker(0x45f0d8);
    deliveryMark.visible = false;
    storyMark = makeMarker(0xffc24a);
    storyMark.visible = false;
    scene.add(missionMark, deliveryMark, storyMark);
    NC.StoryAPI = storyApi;
    initShops();

    // 通缉星
    const starsEl = $('stars');
    for (let i = 0; i < WANTED_MAX; i++) { const s = document.createElement('span'); s.textContent = '★'; starsEl.appendChild(s); }

    // 输入与界面
    NC.initInput(canvas, onKey);
    addEventListener('wheel', (e) => {
      if (G.state !== 'play' || G.panelOpen || G.wheelOpen) return;
      if (G.photoMode) { if (photoSt) photoSt.fov = Math.max(18, Math.min(75, photoSt.fov + e.deltaY * 0.04)); return; }
      if (player.onFoot) cycleWeapon(e.deltaY > 0 ? 1 : -1);
    }, { passive: true });
    $('shopPanel').addEventListener('click', (e) => {
      const t = e.target;
      if (t.id === 'shopClose') { closeShop(); return; }
      const i = t.getAttribute && t.getAttribute('data-i');
      if (i === null || i === undefined) return;
      const it = window.__shopItems && window.__shopItems[+i];
      if (!it || !it.ok || player.money < it.p) { NC.audio.hurt(); return; }
      player.money -= it.p; it.fn();
      if (shopOpen && (shopOpen.kind === 'barber' || shopOpen.kind === 'clothes')) rebuildPlayerMesh();
      NC.audio.cash();
      if (it.p > 0) notify('已购买：' + it.t, '#7dffb2'); else notify(it.t + (it.d ? ' · ' + it.d : ''), '#7dffb2');
      renderShop();
    });
    const wheelEl = $('wheel');
    if (wheelEl) wheelEl.addEventListener('click', (e) => {
      const sl = e.target.closest ? e.target.closest('.wslot') : null;
      if (!sl) return;
      const k = sl.getAttribute('data-k'); if (k) { selectWeapon(k); updateWheel(); }
    });
    NC.onCanvasDown = () => {
      if (G.dialogOpen) return;
      NC.audio.init(); NC.audio.resume();
      if (G.state === 'play' && !I.mouse.locked && !I.mouse.lockFail) requestLock();
    };
    NC.onLockChange = (locked) => {
      const h = $('lockHint');
      if (locked || G.state !== 'play' || G.dialogOpen) { h.classList.add('hidden'); return; }
      // 内嵌预览等环境无法锁定指针 → 提示用鼠标位置控制视角
      h.textContent = I.mouse.lockFail ? '鼠标移向屏幕边缘转动视角瞄准 · 移到画面中间保持稳定' : '点击画面锁定鼠标视角 · ESC 释放';
      h.classList.remove('hidden');
      if (I.mouse.lockFail) { clearTimeout(NC._lhT); NC._lhT = setTimeout(function () { if (!I.mouse.locked) h.classList.add('hidden'); }, 5000); }
    };
    $('startBtn').addEventListener('click', () => { NC.audio.init(); NC.audio.resume(); NC.audio.ui(); startGame(); });
    addEventListener('resize', onResize);

    resetGame();
    if (window.__NC_LOAD_T) window.__NC_LOAD_T.reset = Math.round(performance.now() - window.__NC_LOAD_T.t0);
    initJobs();
    initEvents();
    initEconomy();
    initLandmarks();
    initLife();
    const lb = $('loadBtn');
    if (lb && NC.Economy && NC.Economy.hasSave()) {
      lb.classList.remove('hidden');
      lb.addEventListener('click', () => { NC.audio.init(); NC.audio.resume(); NC.audio.ui(); startGame(true); });
    }
    try { const sv = parseFloat(localStorage.getItem('nc3d_sens')); if (sv >= 0.4 && sv <= 2.5) G.sens = Math.round(sv * 10) / 10; } catch (e) {}
    try { navOn = localStorage.getItem('nc3d_nav') === '1'; } catch (e) {}
    G.state = 'menu';
  }

  function onResize() {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    if (NC.PostFX) NC.PostFX.setSize(innerWidth, innerHeight);
  }
  function renderFrame(dt) {
    if (NC.Reflection && NC.Reflection.enabled) {
      const wet = NC.Env && NC.Env.S && NC.Env.S.cur ? NC.Env.S.cur.wet : 0;
      NC.Reflection.update(wet);
    }
    if (NC.PostFX && NC.PostFX.enabled) NC.PostFX.render(dt);
    else renderer.render(scene, camera);
  }

  // ============================================================ 标记
  function makeMarker(color) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.35, 2.95, 36),
      new THREE.MeshBasicMaterial({ color, side: THREE.FrontSide, transparent: true, opacity: 0.92, toneMapped: false, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.22; g.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.5, 24, 24, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, side: THREE.FrontSide, depthWrite: false, toneMapped: false }));
    beam.position.y = 12.2; g.add(beam);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.5, 4), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    cone.rotation.x = Math.PI; cone.position.y = 5.2; g.add(cone);
    g.userData = { ring, beam, cone };
    return g;
  }
  function animateMarkers(dt) {
    const arr = [missionMark, deliveryMark, storyMark];
    for (let i = 0; i < arr.length; i++) {
      const mk = arr[i];
      if (!mk.visible) continue;
      const u = mk.userData;
      const s = 1 + Math.sin(G.time * 3.6) * 0.08;
      u.ring.scale.set(s, s, s);
      u.cone.position.y = 5.0 + Math.sin(G.time * 3) * 0.5;
      u.cone.rotation.y += dt * 2.6;
      u.beam.material.opacity = 0.12 + Math.sin(G.time * 4) * 0.05;
      // 剧情光柱：走到跟前（<6.5m）就收掉光柱，只留地面光环，避免贴近时整屏泛黄挡住 NPC
      if (mk === storyMark) {
        const dd = Math.hypot(player.x - mk.position.x, player.z - mk.position.z);
        u.beam.visible = dd > 6.5;
      }
    }
  }

  // 开局赠送的「霓虹摩托」：停在出生点旁边（3.7m 内，开局按 F 就能上车）
  function giftMotoSpot(sp) {
    const fx = sp.dx || Math.sin(sp.angle), fz = sp.dz || Math.cos(sp.angle);
    const rx = -fz, rz = fx;
    const cands = [[3.2, -1.8], [-3.2, -1.8], [3.2, 2.2], [-3.2, 2.2], [3.4, -5.2], [-3.4, -5.2], [3.4, 5.4], [-3.4, 5.4], [0, -4.2], [0, 4.4]];
    for (let i = 0; i < cands.length; i++) {
      const c = cands[i], x = sp.x + rx * c[0] + fx * c[1], z = sp.z + rz * c[0] + fz * c[1];
      if (NC.inWater(x, z) || NC.hitAABB(x, z, 1.0)) continue;
      if (vehicleNear(x, z, 3.0)) continue;
      if (NC.nearRoutes && NC.nearRoutes(x, z, 0, 1.6).length) continue;
      return { x: x, z: z, angle: sp.angle };
    }
    return { x: sp.x + rx * 3.2, z: sp.z + rz * 3.2, angle: sp.angle };
  }

  // ============================================================ 重置 / 生成
  function resetGame() {
    if (NC.Cinema) NC.Cinema.reset();
    exitInterior(true);
    for (const v of G.vehicles) scene.remove(v.mesh);
    for (const p of G.peds) { scene.remove(p.mesh); if (p.ch) p.ch.dispose(); }
    for (const pr of G.proj) scene.remove(pr.mesh);
    G.vehicles = []; G.peds = []; G.bullets = []; G.proj = [];
    storyGang = []; storyNpcs.clear(); storyCars.clear();
    G.storyShots = 0;
    for (const sp of W().parked) addVehicle(new NC.Vehicle(sp.type, sp.color, sp.x, sp.z, sp.angle, { driver: 'none' }));
    for (let i = 0; i < 28; i++) spawnTraffic(true);
    for (let i = 0; i < 40; i++) spawnPed(true);
    buildPickups();

    player.onFoot = true; player.car = null; player.hp = 100; player.money = 250; player.vy = 0; player.speed = 0;
    player.weapon = 'pistol'; player.owned = { smg: false, shotgun: false, rpg: false, grenade: false }; player.ammo = { pistol: 48, smg: 0, shotgun: 0, rpg: 0, grenade: 0 }; player.mag = { pistol: 12, smg: 0, shotgun: 0, rpg: 0, grenade: 0 }; player.punchT = 0;
    player.reloadT = 0; player.reloadMax = 0; player.bloom = 0; player.shootAnimT = 0; player.jumpAnimT = 0; player.gunKick = 0;
    player.cfg = Object.assign({}, PLAYER_CFG);
    if (player.ch) rebuildPlayerMesh(); else if (player.mesh) NC.setHumanWeapon(player.mesh, 'pistol');
    if (player.ch) player.ch.setWeapon('pistol');
    if (G.heli) { scene.remove(G.heli.mesh); G.heli = null; }
    G.photoMode = false;
    if ($('photoBar')) $('photoBar').classList.add('hidden');
    if ($('hud')) $('hud').classList.remove('hidden');
    G.radio = 0; G.panelOpen = false; G.wheelOpen = false; G.phoneOpen = false; G.jobBoardOpen = false; G.econOpen = false; G.lmBoardOpen = false; G.foodBuff = 0; G.homieMode = 'follow'; G.peakWanted = 0; G.bribed = false; player.rollT = 0; player.rollCd = 0;
    player.slideT = 0; player.slideCd = 0; player.vaultT = 0; player.landT = 0; player.inCover = false; player.sprinting = false; player.accelT = 1; G.camMode = 0;
    player.swimming = false; player.underwater = false; player.stamina = 100; player.swimT = 0; player.swimSplashT = 0;
    G.search = false; G.lostT = 0; G.roadblockT = 0; G.dropT = 0; G.bustT = 0; G.bustNotified = false;
    homieStopT = 0; homieRefreshCd = 0;
    navCache = null;
    if ($('shop')) $('shop').classList.add('hidden');
    if ($('jobBoard')) $('jobBoard').classList.add('hidden');
    if ($('econBoard')) $('econBoard').classList.add('hidden');
    if ($('lmBoard')) $('lmBoard').classList.add('hidden');
    if ($('lmBar')) $('lmBar').classList.add('hidden');
    if (NC.Landmarks) NC.Landmarks.resetActive();
    if (NC.Life) NC.Life.resetSession();
    if ($('phone')) $('phone').classList.add('hidden');
    if ($('wheel')) $('wheel').classList.add('hidden');
    if (NC.Jobs) NC.Jobs.resetActive();
    if (NC.Economy) NC.Economy.resetActive();
    const sp = W().spawn || { x: -250, z: 144, angle: -Math.PI / 2 };
    // 开局赠送：霓虹摩托
    const mp = giftMotoSpot(sp);
    const giftMoto = addVehicle(new NC.Vehicle('moto', 0xff5a2d, mp.x, mp.z, mp.angle, { driver: 'none' }));
    giftMoto.gift = true;
    if (NC.Economy && NC.Economy.P.cars.length) giftMoto.garageId = NC.Economy.P.cars[0].id;
    player.x = sp.x; player.z = sp.z; player.y = NC.groundH(sp.x, sp.z); player.angle = sp.angle;
    player.fireT = 0; player.hitCd = 0; player.regenT = 0; player.jump = false; player.aiming = false;
    player.mesh.visible = true; player.mesh.position.set(player.x, player.y, player.z); player.mesh.rotation.set(0, player.angle, 0);
    if (player.ch) { player.ch.play('idle', { fade: 0 }); player.ch.setWeapon('pistol'); player.ch.setGrip('pistol'); player.ch.setLean(0); } else NC.poseHuman(player.mesh, 0, 0, {});

    G.wanted = 0; G.heat = 0; G.policeTimer = 0; G.armyTimer = 0; G.pedCd = 0; G.shake = 0; G.wastedT = 0; G.dmgFlash = 0; G.pedSpawnT = 0;
    G.mission.stage = 0; G.mission.timer = 0; G.mission.cool = 0.5;
    deliveryMark.visible = false;
    if (storyMark) storyMark.visible = false;
    G.dialogOpen = false;
    if (NC.Story) NC.Story.reset();
    pickMissionStart();
    cam.yaw = sp.angle - 0.6; cam.pitch = 0.22; cam.manualT = 0;
    $('wasted').classList.add('hidden');
    $('dmg').classList.remove('on');
    $('notes').innerHTML = '';
    shopOpen = null;
  }

  function addVehicle(v) { scene.add(v.mesh); G.vehicles.push(v); return v; }
  function removeVehicle(v) {
    const i = G.vehicles.indexOf(v);
    if (i >= 0) G.vehicles.splice(i, 1);
    scene.remove(v.mesh);
  }

  const CAR_COLORS = [0xd94b4b, 0x3f7fd6, 0xf0f0f0, 0x2b2d36, 0x39a86b, 0x8a5cd6, 0xe87a3c, 0x9aa4b2, 0x14a3b8, 0xe8c33a, 0xb83a6a, 0x1f6f8b];

  function vehicleNear(x, z, r) {
    for (const v of G.vehicles) { if (!v.dead && Math.hypot(v.x - x, v.z - z) < r) return true; }
    return false;
  }

  function spawnTraffic(initial) {
    const fx = G.focusX(), fz = G.focusZ();
    const routes = W().routes;
    const near = NC.nearRoutes ? NC.nearRoutes(fx, fz, initial ? 55 : 82, initial ? 200 : 230) : [];
    for (let t = 0; t < 40; t++) {
      let r, p;
      if (near.length) {
        const s = NC.pick(near);
        r = s.r; p = NC.routePoint(r, s.d);
      } else {
        r = NC.pick(routes);
        p = NC.routePoint(r, Math.random() * r.total);
        const dd = Math.hypot(p.x - fx, p.z - fz);
        if (dd < (initial ? 55 : 82) || dd > 230) continue;
      }
      if (vehicleNear(p.x, p.z, 12)) continue;
      const type = NC.pick(['sedan', 'sedan', 'suv', 'taxi', 'sport', 'suv', 'sedan', 'bus', 'pickup', 'sedan', 'taxi', 'pickup', 'ambulance']);
      const color = type === 'taxi' ? 0xf7c531 : NC.pick(CAR_COLORS);
      const sp = type === 'bus' ? NC.rand(9, 12) : NC.rand(11, 16);
      const v = new NC.Vehicle(type, color, p.x, p.z, p.ang, { driver: 'traffic', ai: { route: r, idx: p.idx, baseSpeed: sp } });
      v.vx = Math.sin(p.ang) * sp; v.vz = Math.cos(p.ang) * sp; v.speed = sp;
      addVehicle(v);
      return v;
    }
    return null;
  }

  function spawnPolice() {
    const fx = G.focusX(), fz = G.focusZ();
    const routes = W().routes;
    const near = NC.nearRoutes ? NC.nearRoutes(fx, fz, 85, 200) : [];
    for (let t = 0; t < 90; t++) {
      let p;
      if (near.length) {
        const s = NC.pick(near);
        p = NC.routePoint(s.r, s.d);
      } else {
        const r = NC.pick(routes);
        p = NC.routePoint(r, Math.random() * r.total);
        const dd = Math.hypot(p.x - fx, p.z - fz);
        if (dd < 85 || dd > 200) continue;
      }
      const ang = Math.atan2(fx - p.x, fz - p.z);
      const v = new NC.Vehicle('police', 0xf2f4f8, p.x, p.z, ang, { driver: 'police', ai: { mode: 'chase', shootT: 1.0, exitT: 0, stuckT: 0, reverseT: 0 } });
      addVehicle(v);
      NC.particles.ring(p.x, 0.6, p.z, 1, 0.3, 0.3, 10);
      return v;
    }
    return null;
  }

  const SKINS = ['#f0c8a0', '#e0a878', '#c98d5e', '#8d5a3b', '#f5d6b8', '#a86f45'];
  const SHIRTS = ['#e85d75', '#4a90e2', '#f2b134', '#39c18a', '#9b6be8', '#f07c3c', '#e8e8e8', '#2ec4d6', '#ff6fa5', '#6b7cff', '#ffd84a'];
  const PANTS = ['#27324a', '#1c1f2b', '#3b4252', '#5a4632', '#2b3a4a', '#d9d4c8', '#31405e'];
  function randomPedCfg() {
    const longSleeve = Math.random() < 0.5;
    const shirt = NC.pick(SHIRTS);
    return {
      skin: NC.pick(SKINS), shirt, sleeve: shirt, longSleeve, pants: NC.pick(PANTS),
      shoes: NC.pick(['#1b1b22', '#f2f2f2', '#6b3a2a', '#2a2d36']),
      hair: NC.pick(['#1c1310', '#3a2416', '#6b4a2a', '#c9a24a', '#111111', '#8a8a8a', '#b5473a']),
      hat: Math.random() < 0.24 ? NC.pick(['#e85d75', '#2b3a67', '#f2b134', '#1f9d7a', '#f2f2f2', '#111318']) : null,
      tee: !longSleeve && Math.random() < 0.45 ? '#ffffff' : null,
    };
  }
  // 矩形街区人行道周长上的点
  function blockPoint(blk, tt, pad) {
    const hx = blk.hx + (pad || 0), hz = blk.hz + (pad || 0), per = 4 * (hx + hz);
    tt = ((tt % per) + per) % per;
    const s0 = hx * 2, s1 = s0 + hz * 2, s2 = s1 + hx * 2;
    if (tt < s0) return [blk.cx - hx + tt, blk.cz - hz];
    if (tt < s1) return [blk.cx + hx, blk.cz - hz + (tt - s0)];
    if (tt < s2) return [blk.cx + hx - (tt - s1), blk.cz + hz];
    return [blk.cx - hx, blk.cz + hz - (tt - s2)];
  }
  const PAD = 0.95;
  function spawnPed(initial, forcedLook) {
    const fx = G.focusX(), fz = G.focusZ();
    const cands = NC.nearBlocks ? NC.nearBlocks(fx, fz, initial ? 12 : 34, initial ? 80 : 105) : [];
    for (let t = 0; t < 40; t++) {
      let blk;
      if (cands.length) blk = NC.pick(cands);
      else {
        blk = NC.pick(W().blocks);
        // 岳麓山/公园等无街区区域不随机挑全城街区（会生成在几公里外立刻被回收），
        // 限制在玩家周边，找不到就走下方本地空地兜底
        if (Math.hypot(blk.cx - fx, blk.cz - fz) > 110) continue;
      }
      const per = 4 * (blk.hx + blk.hz + PAD * 2), tt = NC.rand(0, per), dir = Math.random() < 0.5 ? 1 : -1;
      const q = blockPoint(blk, tt, PAD);
      if (NC.inWater(q[0], q[1]) || NC.hitAABB(q[0], q[1], 0.45)) continue;
      if (!initial && Math.hypot(q[0] - fx, q[1] - fz) < 28) continue;
      const p = new NC.Ped(scene, null, forcedLook || (NC.Chars && NC.Chars.ready ? NC.Chars.randomLook() : randomPedCfg()));
      p.setBlock(blk.cx, blk.cz, tt, dir, blk.hx + PAD, blk.hz + PAD);
      G.peds.push(p);
      return p;
    }
    // 兜底：周边建筑外沿被底商台阶/开间构件占用时，改在人行道/广场空地铺一块 14×14m 小绕行矩形
    for (let t = 0; t < 36; t++) {
      const a = Math.random() * Math.PI * 2, r = initial ? NC.rand(16, 75) : NC.rand(30, 92);
      const cx = fx + Math.sin(a) * r, cz = fz + Math.cos(a) * r, hx = 7, hz = 7;
      let ok = true;
      for (let s = -hx; s <= hx && ok; s += 3.5) {
        if (NC.hitAABB(cx + s, cz - hz, 0.5) || NC.hitAABB(cx + s, cz + hz, 0.5) || NC.hitAABB(cx - hx, cz + s, 0.5) || NC.hitAABB(cx + hx, cz + s, 0.5) || NC.inWater(cx + s, cz - hz)) ok = false;
      }
      if (!ok) continue;
      const tt = NC.rand(0, 4 * (hx + hz)), dir = Math.random() < 0.5 ? 1 : -1;
      const p = new NC.Ped(scene, null, forcedLook || (NC.Chars && NC.Chars.ready ? NC.Chars.randomLook() : randomPedCfg()));
      p.setBlock(cx, cz, tt, dir, hx, hz);
      G.peds.push(p);
      return p;
    }
    return null;
  }
  function spawnFootCop(x, z) {
    const skin = NC.pick(SKINS);
    const cfg = { skin: skin, shirt: '#2a4696', sleeve: '#2a4696', longSleeve: true, pants: '#161c30', shoes: '#0d0d10', hair: '#1c1310', hat: '#16224a', gun: true };
    const oldLook = { parts: { hair: 'hair_short', top: 'top_long', bottom: 'bottom_trousers', boots: 'boots_tall', hat: 'hat_cap' }, colors: { skin: skin, hair: '#1c1310', shirt: '#2a4696', linen: '#1b2f66', trousers: '#161c30', boots: '#0d0d10', hat: '#16224a', belt: '#0d0d10' } };
    const wc = wantedCfg();
    const useSwat = !!(NC.Chars && NC.Chars.ready && (Math.random() < wc.swat));
    const look = (NC.Chars && NC.Chars.ready) ? (useSwat ? NC.Chars.swatLook() : NC.Chars.randomCopLook()) : oldLook;
    const p = new NC.Ped(scene, cfg, look);
    p.isCop = true; p.state = 'cop'; p.swat = useSwat; p.hp = useSwat ? wc.copHp + 25 : wc.copHp; p.maxHp = p.hp; p.mesh.visible = true;
    p.shootT = NC.rand(wc.fire[0], wc.fire[1]) + 0.3;
    p.x = x; p.z = z; p.angle = Math.atan2(player.x - x, player.z - z);
    p.mesh.position.set(x, NC.groundH(x, z), z); p.mesh.rotation.set(0, p.angle, 0);
    if (p.ch) { p.ch.setWeapon('pistol'); p.ch.play('aim1', { fade: 0 }); } else NC.poseHuman(p.mesh, 0, 0, { aim: true });
    G.peds.push(p);
    return p;
  }
  // 军队士兵（6★ 从装甲运兵车下车）：普通步枪兵 / 火箭筒兵
  function spawnMil(x, z, rpg) {
    const skin = NC.pick(SKINS);
    const cfg = { skin: skin, shirt: '#3f4d33', sleeve: '#3f4d33', longSleeve: true, pants: '#2c3524', shoes: '#14150f', hair: '#1c1310', hat: '#2c3524', gun: true };
    const look = (NC.Chars && NC.Chars.ready) ? NC.Chars.swatLook() : null;
    const p = new NC.Ped(scene, cfg, look);
    p.isCop = false; p.mil = true; p.rpg = !!rpg; p.state = 'cop'; p.swat = false;
    p.hp = rpg ? 95 : 85; p.maxHp = p.hp; p.mesh.visible = true;
    p.shootT = NC.rand(0.8, 1.8);
    p.x = x; p.z = z; p.angle = Math.atan2(player.x - x, player.z - z);
    p.mesh.position.set(x, NC.groundH(x, z), z); p.mesh.rotation.set(0, p.angle, 0);
    const kind = rpg ? 'rpg' : 'smg';
    if (p.ch) { p.ch.setWeapon(kind); p.ch.play('aim1', { fade: 0 }); } else NC.poseHuman(p.mesh, 0, 0, { aim: true, long: true });
    G.peds.push(p);
    return p;
  }
  // 军队载具：主战坦克 / 装甲运兵车（6★ 通缉到场）
  function spawnArmy(kind) {
    const fx = G.focusX(), fz = G.focusZ();
    const routes = W().routes;
    const near = NC.nearRoutes ? NC.nearRoutes(fx, fz, 110, 230) : [];
    for (let t = 0; t < 80; t++) {
      let p;
      if (near.length) { const s = NC.pick(near); p = NC.routePoint(s.r, s.d); }
      else { const r = NC.pick(routes); p = NC.routePoint(r, Math.random() * r.total); const dd = Math.hypot(p.x - fx, p.z - fz); if (dd < 110 || dd > 230) continue; }
      if (NC.hitAABB(p.x, p.z, 2.2) || NC.inWater(p.x, p.z)) continue;
      const ang = Math.atan2(fx - p.x, fz - p.z);
      const v = new NC.Vehicle(kind, undefined, p.x, p.z, ang, { driver: 'army', ai: { mode: 'chase', shootT: kind === 'tank' ? 2.4 : 1.0, dropT: 0, dropped: false, stuckT: 0, reverseT: 0, recoil: 0 } });
      v.army = true;
      addVehicle(v);
      NC.particles.ring(p.x, 0.6, p.z, 1, 0.3, 0.3, 12);
      notify(kind === 'tank' ? '军队出动 · 主战坦克已进场！' : '军队出动 · 装甲运兵车正在接近！', '#ff8b6b');
      return v;
    }
    return null;
  }
  function clearArmy() {
    for (const v of G.vehicles) {
      if (!v.dead && v.driver === 'army') { v.ai = { mode: 'leave', t: 0 }; }
    }
    for (const p of G.peds) { if (!p.dead && p.mil) p.remove = true; }
  }
  // 附近可收编的路人（按距离排序）
  function recruitablePeds(radius) {
    const out = [];
    for (const p of G.peds) {
      if (p.dead || p.homie || p.isCop || p.gang || p.mil || p.story || p.state === 'cop') continue;
      const d = Math.hypot(p.x - player.x, p.z - player.z);
      if (d < radius) out.push({ p: p, d: d });
    }
    out.sort((a, b) => a.d - b.d);
    return out;
  }
  // 按 H 收编附近路人为小弟（最多 4 人）：跟随玩家、遇敌自动开火
  function recruitHomie() {
    if (G.state !== 'play' || insideCell) return;
    const cap = NC.Jobs ? NC.Jobs.homieCap() : 4;
    const n = G.peds.filter(p => p.homie && !p.dead).length;
    if (n >= cap) { notify('小弟已满（' + n + ' / ' + cap + '）', '#ffd166'); return; }
    if (player.car) {
      if (Math.abs(player.car.speed) > 8) { notify('先减速停车，再按 H 收小弟', '#ffd166'); return; }
      exitCar();
    }
    const cand = recruitablePeds(18);
    if (!cand.length) { notify('附近没有可收编的路人（走近 18 米内按 H）', '#ffd166'); return; }
    const best = cand[0].p;
    best.homie = true; best.state = 'homie'; best.isCop = false;
    best.hp = 120; best.maxHp = 120; best.shootT = 0.4; best.mesh.visible = true;
    if (best.ch) best.ch.setWeapon('smg'); else NC.setHumanWeapon(best.mesh, 'smg');
    NC.particles.ring(best.x, 1.2, best.z, 0.3, 0.8, 0.5, 12);
    NC.audio.ok();
    notify('收编小弟（' + (n + 1) + ' / ' + cap + '）· 会跟着你并自动开火', '#7dffb2');
  }
  function spawnFleePed(x, z) {
    const p = new NC.Ped(scene, null, NC.Chars && NC.Chars.ready ? NC.Chars.randomLook() : randomPedCfg());
    let blk = W().blocks[0], bd = 1e9;
    const near = NC.nearBlocks ? NC.nearBlocks(x, z, 0, 45) : [];
    if (near.length) { for (const b of near) { const d = Math.hypot(b.cx - x, b.cz - z); if (d < bd) { bd = d; blk = b; } } }
    else for (const b of W().blocks) { const d = Math.hypot(b.cx - x, b.cz - z); if (d < bd) { bd = d; blk = b; } }
    const per = 4 * (blk.hx + blk.hz + PAD * 2);
    let bestT = 0, bestD = 1e9;
    for (let tt = 0; tt < per; tt += 2.2) {
      const q = blockPoint(blk, tt, PAD);
      const d = Math.hypot(q[0] - x, q[1] - z);
      if (d < bestD) { bestD = d; bestT = tt; }
    }
    p.setBlock(blk.cx, blk.cz, bestT, Math.random() < 0.5 ? 1 : -1, blk.hx + PAD, blk.hz + PAD);
    p.state = 'flee'; p.panicT = 8;
    G.peds.push(p);
    return p;
  }

  let cashMatCache = null;
  function makeCashMesh() {
    if (!cashMatCache) {
      cashMatCache = {
        bill: new THREE.MeshStandardMaterial({ color: 0x3ddc84, emissive: 0x1a9c5c, emissiveIntensity: 0.9, roughness: 0.4, metalness: 0.3 }),
        band: new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffe08a, emissiveIntensity: 0.8, roughness: 0.4 }),
      };
    }
    const g = new THREE.Group();
    const m1 = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.34, 0.22), cashMatCache.bill);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.37, 0.24), cashMatCache.band);
    g.add(m1, band);
    return g;
  }
  // 打死路人 / 敌人掉落的现金：直接掉在尸体旁，45 秒不捡会消失
  function dropCash(x, z, val) {
    if (!scene) return;
    const g = makeCashMesh();
    g.position.set(x, 1.0, z);
    scene.add(g);
    G.pickups.push({ x: x, z: z, val: val, mesh: g, taken: false, respawnT: 0, temp: true, life: 45 });
  }
  function dropItem(x, z, kind) {
    if (!scene) return;
    const g = new THREE.Group();
    if (kind === 'ammo') {
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.42), new THREE.MeshStandardMaterial({ color: 0x4d6b3a, emissive: 0x274418, emissiveIntensity: 0.6, roughness: 0.5 })));
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.4, 0.44), new THREE.MeshBasicMaterial({ color: 0xffd84a, toneMapped: false })));
    } else {
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.46), new THREE.MeshStandardMaterial({ color: 0xf4f6f8, emissive: 0x888888, emissiveIntensity: 0.25, roughness: 0.4 })));
      const rc = new THREE.MeshBasicMaterial({ color: 0xff3b5c, toneMapped: false });
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.48), rc), b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.48), rc);
      g.add(a, b);
    }
    g.position.set(x, 1.0, z);
    scene.add(g);
    G.pickups.push({ kind: kind, x: x, z: z, val: 0, mesh: g, taken: false, respawnT: 0, temp: true, life: 45 });
  }
  function cashDropValue(p) {
    if (p.gang) return 80 + Math.floor(Math.random() * 90);
    if (p.mil) return 40 + Math.floor(Math.random() * 50);
    if (p.isCop) return 25 + Math.floor(Math.random() * 45);
    const base = 12 + Math.floor(Math.random() * 38);
    return Math.random() < 0.14 ? base + 60 : base;
  }
  function buildPickups() {
    for (const p of G.pickups) scene.remove(p.mesh);
    G.pickups = [];
    for (const sp of W().pickups) {
      const g = makeCashMesh();
      g.position.set(sp.x, 1.0, sp.z);
      scene.add(g);
      G.pickups.push({ x: sp.x, z: sp.z, val: sp.val, mesh: g, taken: false, respawnT: 0 });
    }
  }

  function pickMissionStart() {
    G.mission.type = NC.pick(['deliver', 'deliver', 'taxi', 'courier']);
    const fx = G.focusX(), fz = G.focusZ();
    const cands = NC.nearBlocks ? NC.nearBlocks(fx, fz, 26, 95) : [];
    for (let t = 0; t < 180 && cands.length; t++) {
      const blk = NC.pick(cands);
      const q = blockPoint(blk, NC.rand(0, 4 * (blk.hx + blk.hz + PAD * 2)), PAD);
      const d = Math.hypot(q[0] - fx, q[1] - fz);
      if (d < 26 || d > 95) continue;
      if (NC.inWater(q[0], q[1]) || NC.hitAABB(q[0], q[1], 0.7)) continue;
      G.mission.x = q[0]; G.mission.z = q[1];
      missionMark.position.set(q[0], NC.groundH(q[0], q[1]), q[1]);
      return;
    }
    const sp = W().spawn || { x: -250, z: 144 };
    G.mission.x = sp.x + 5; G.mission.z = sp.z - 5;
    missionMark.position.set(G.mission.x, NC.groundH(G.mission.x, G.mission.z), G.mission.z);
  }
  function pickDelivery() {
    const fx = G.focusX(), fz = G.focusZ();
    const cands = NC.nearBlocks ? NC.nearBlocks(fx, fz, 95, 280) : [];
    for (let t = 0; t < 240 && cands.length; t++) {
      const blk = NC.pick(cands);
      const q = blockPoint(blk, NC.rand(0, 4 * (blk.hx + blk.hz + PAD * 2)), PAD);
      const d = Math.hypot(q[0] - fx, q[1] - fz);
      if (d < 95 || d > 280) continue;
      if (NC.inWater(q[0], q[1]) || NC.hitAABB(q[0], q[1], 0.7)) continue;
      G.mission.tx = q[0]; G.mission.tz = q[1];
      deliveryMark.position.set(q[0], NC.groundH(q[0], q[1]), q[1]);
      return;
    }
    const sp = W().spawn || { x: -250, z: 144 };
    G.mission.tx = sp.x - 10; G.mission.tz = sp.z + 12;
    deliveryMark.position.set(G.mission.tx, NC.groundH(G.mission.tx, G.mission.tz), G.mission.tz);
  }

  // ============================================================ 通知
  function notify(text, color) {
    const box = $('notes');
    if (!box) return;
    const d = document.createElement('div');
    d.className = 'note'; d.textContent = text; if (color) d.style.color = color;
    box.appendChild(d);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    setTimeout(() => { d.classList.add('out'); setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 420); }, 2500);
  }
  G.notify = notify;

  // ============================================================ 玩家
  // 玩家骨骼动画状态机：待机 / 行走 / 奔跑 / 瞄准 / 奔跑持枪 / 开火 / 换弹 / 出拳 / 跳跃
  function playerAnimUpdate(moving, sprint) {
    const ch = player.ch;
    if (!ch) return;
    const long = player.weapon === 'smg' || player.weapon === 'shotgun' || player.weapon === 'rpg';
    if (player.reloadT > 0) {
      const sp = (long ? 1.58 : 1.17) / Math.max(0.3, player.reloadMax);
      ch.setLean(0);
      ch.play(long ? 'reload2' : 'reload1', { once: true, fade: 0.08, speed: sp });
      return;
    }
    if (player.jumpAnimT > 0) { ch.setLean(moving ? 0.1 : 0.03); return; }
    if (player.punchT > 0) return;
    if (player.shootAnimT > 0) {
      if (long && I.mouse.left) { ch.play(long ? 'fireLong' : 'fire1', { speed: 2.1, fade: 0.04 }); player.shootAnimT = 0.24; }
      else if (player.weapon === 'pistol' && I.mouse.left) { ch.play('fire1', { speed: 2.1, fade: 0.04 }); player.shootAnimT = 0.24; }
      return;
    }
    // 躯干前倾：冲刺大幅前倾、慢跑轻微前倾、瞄准/站立回正
    ch.setLean(player.aiming ? 0.035 : moving ? (sprint ? 0.15 : 0.055) : 0);
    // 步频按实际地面速度匹配（保留 4.9 / 8.2 m/s 手感）：4.9 用慢跑、8.2 用冲刺，倍率按片段自然速度换算
    if (player.aiming) {
      if (moving) ch.play(long ? 'rifleWalk' : 'pistolWalk', { ground: 3.4, tsMax: 2.1, fade: 0.15 });
      else ch.play(long ? 'aim2' : 'aim1', { fade: 0.15 });
      return;
    }
    if (moving) {
      const spd = sprint ? (insideCell ? 6.0 : 8.2) : 4.9;
      // 起步混合：0.18s 内步频从 0.72× 平滑加速到正常，避免原地“弹射起步”
      const ramp = 0.72 + 0.28 * (player.accelT === undefined ? 1 : player.accelT);
      ch.play(sprint ? 'run2' : 'run', { ground: spd * ramp, tsMax: sprint ? 2.35 : 2.45, fade: 0.15 });
    } else ch.play('idle', { fade: 0.2 });
  }

  // 翻越矮障碍：沿移动方向探测高度 0.55~1.35m 的矮墙 / 护栏 / 花坛，找到可越过的落点
  function findVault(x, z, dx, dz) {
    const A = NC.queryAABBs ? NC.queryAABBs(x - 3, z - 3, x + 3, z + 3) : [];
    for (let i = 0; i < A.length; i++) {
      const b = A[i];
      if (b.poly || !(b.h >= 0.5 && b.h <= 1.4)) continue;
      let tIn = -1, tOut = -1;
      for (let t = 0.45; t <= 4.2; t += 0.15) {
        const px = x + dx * t, pz = z + dz * t;
        const inside = px > b.x0 - 0.38 && px < b.x1 + 0.38 && pz > b.z0 - 0.38 && pz < b.z1 + 0.38;
        if (inside) { if (tIn < 0) tIn = t; tOut = t; }
        else if (tIn > 0) break;
      }
      if (tIn < 0 || tOut < 0) continue;
      const span = tOut - tIn;
      if (span > 2.8) continue;
      const lx = x + dx * (tOut + 0.6), lz = z + dz * (tOut + 0.6);
      if (NC.hitAABB(lx, lz, 0.45) || NC.inWater(lx, lz)) continue;
      return { x: lx, z: lz };
    }
    return null;
  }

  // ============================================================ 游泳（湘江 / 梅溪湖 / 湖泊）
  const WATER_Y = 0.012;
  function enterWater() {
    if (player.swimming) return;
    player.swimming = true; player.underwater = false;
    player.vy = 0; player.jump = false; player.aiming = false;
    player.slideT = 0; player.vaultT = 0; player.rollT = 0; player.jumpAnimT = 0; player.landT = 0;
    player.inCover = false; player.sprinting = false;
    player.y = -0.02; player.swimT = 0; player.swimSplashT = 0;
    player.mesh.rotation.set(0, player.angle, 0);
    if (NC.particles) NC.particles.ring(player.x, WATER_Y + 0.05, player.z, 0.62, 0.88, 1, 18);
    if (NC.audio && NC.audio.splash) NC.audio.splash(1);
    notify('已入水 · WASD 划水 / Shift 加速 / Space 上浮 / C 下潜', '#8ee9ff');
  }
  function exitWater() {
    if (!player.swimming) return;
    player.swimming = false; player.underwater = false;
    if (swimRing) swimRing.visible = false;
    player.y = insideCell ? 0.035 : NC.groundH(player.x, player.z);
    player.vy = 0; player.stamina = Math.max(player.stamina, 55);
    player.mesh.rotation.set(0, player.angle, 0);
    if (player.ch) {
      player.ch.swimActive = false; player.ch.ik = true; player.ch.setLean(0);
      player.ch.play('land', { once: true, restart: true, fade: 0.08, speed: 1.5 }); player.jumpAnimT = 0.14;
    }
    if (NC.particles) NC.particles.ring(player.x, WATER_Y + 0.05, player.z, 0.55, 0.82, 0.98, 10);
    if (NC.audio && NC.audio.splash) NC.audio.splash(0.55);
  }
  function updatePlayerSwim(dt) {
    const f = { x: Math.sin(cam.yaw), z: Math.cos(cam.yaw) };
    const r = { x: -Math.cos(cam.yaw), z: Math.sin(cam.yaw) };
    let mx = 0, mz = 0;
    if (I.keys.KeyW || I.keys.ArrowUp) { mx += f.x; mz += f.z; }
    if (I.keys.KeyS || I.keys.ArrowDown) { mx -= f.x; mz -= f.z; }
    if (I.keys.KeyD || I.keys.ArrowRight) { mx += r.x; mz += r.z; }
    if (I.keys.KeyA || I.keys.ArrowLeft) { mx -= r.x; mz -= r.z; }
    const ml = Math.hypot(mx, mz), moving = ml > 0.01;
    const sprint = (I.keys.ShiftLeft || I.keys.ShiftRight) && player.stamina > 4 && moving;
    player.sprinting = sprint;
    const dive = !!I.keys.KeyC || !!I.keys.ControlLeft || !!I.keys.ControlRight;
    const rise = !!I.keys.Space;
    // 体力：冲刺划水消耗，普通划水微耗，漂浮恢复
    if (sprint) player.stamina = Math.max(0, player.stamina - 20 * dt);
    else player.stamina = Math.min(100, player.stamina + (moving ? 1.5 : 18) * dt);
    const sp = sprint ? 5.4 : (player.stamina <= 1 ? 2.1 : 3.2);
    if (moving) {
      mx /= ml; mz /= ml;
      const nx = player.x + mx * sp * dt, nz = player.z + mz * sp * dt;
      // 水中只受建筑 / 桥墩与地图边界约束，可自由游向岸边
      if (!NC.hitAABB(nx, player.z, 0.45)) player.x = nx;
      if (!NC.hitAABB(player.x, nz, 0.45)) player.z = nz;
      const B = NC.BOUNDS;
      player.x = NC.clamp(player.x, B.x0, B.x1); player.z = NC.clamp(player.z, B.z0, B.z1);
      player.angle = NC.angleTo(player.angle, Math.atan2(mx, mz), dt * 8);
      player.swimT += dt * (sprint ? 9.5 : 6.4);
      player.speed = sp;
      player.swimSplashT -= dt;
      if (player.swimSplashT <= 0 && !player.underwater && NC.particles) {
        player.swimSplashT = sprint ? 0.22 : 0.42;
        NC.particles.impact(player.x - mx * 0.5, WATER_Y + 0.04, player.z - mz * 0.5, 0, 0.4, 0, [0.65, 0.9, 1], false);
        if (NC.audio && NC.audio.stroke) NC.audio.stroke();
      }
    } else { player.speed = 0; player.swimT += dt * 1.8; }
    // 浮力 / 下潜：Space 上浮，C / Ctrl 下潜
    const targetY = dive ? -1.35 : (rise ? 0.16 : -0.02);
    player.y += (targetY - player.y) * Math.min(1, dt * 4.5);
    player.underwater = dive && player.y < -0.45;
    player.vy = 0; player.jump = false; player.aiming = false; player.fireT = Math.max(0, player.fireT - dt);
    // 游到陆地 / 桥面自动上岸
    if (!NC.inWater(player.x, player.z)) { exitWater(); return; }
    const pitch = dive ? 0.95 : 1.15;
    const bob = Math.sin(player.swimT * 0.65) * (moving ? 0.05 : 0.025);
    const roll = Math.sin(player.swimT) * (moving ? 0.045 : 0.015);
    player.mesh.position.set(player.x, player.y + bob, player.z);
    player.mesh.rotation.set(pitch, player.angle, roll, 'YXZ');
    player.mesh.visible = !G.camClose;
    if (swimRing) {
      swimRing.visible = !player.underwater;
      swimRing.position.set(player.x, WATER_Y + 0.03, player.z);
      const s = 0.92 + Math.sin(player.swimT * 1.3) * 0.08 + (moving ? 0.12 : 0);
      swimRing.scale.set(s, s, s);
    }
    if (player.ch) {
      player.ch.ik = false; player.ch.setLean(0);
      player.ch.play('idle', { fade: 0.2 });
      player.ch.setSwim(player.swimT, moving);
    } else NC.poseHuman(player.mesh, player.swimT, 0, {});
  }

  function updatePlayerFoot(dt) {
    const wet = !insideCell && !!NC.inWater(player.x, player.z);
    if (wet && !player.swimming) enterWater();
    else if (!wet && player.swimming) exitWater();
    if (player.swimming) {
      if (G.panelOpen) { player.speed = 0; player.mesh.position.set(player.x, player.y, player.z); return; }
      updatePlayerSwim(dt);
      return;
    }
    if (G.panelOpen) {
      player.aiming = false; player.speed = 0;
      if (player.ch) player.ch.play('idle', { fade: 0.15 }); else NC.poseHuman(player.mesh, player.phase, 0, {});
      player.mesh.position.set(player.x, player.y, player.z); player.mesh.rotation.set(0, player.angle, 0);
      return;
    }
    const f = { x: Math.sin(cam.yaw), z: Math.cos(cam.yaw) };
    const r = { x: -Math.cos(cam.yaw), z: Math.sin(cam.yaw) };
    let mx = 0, mz = 0;
    if (I.keys.KeyW || I.keys.ArrowUp) { mx += f.x; mz += f.z; }
    if (I.keys.KeyS || I.keys.ArrowDown) { mx -= f.x; mz -= f.z; }
    if (I.keys.KeyD || I.keys.ArrowRight) { mx += r.x; mz += r.z; }
    if (I.keys.KeyA || I.keys.ArrowLeft) { mx -= r.x; mz -= r.z; }
    if ((player.rollCd || 0) > 0) player.rollCd = Math.max(0, player.rollCd - dt);
    if ((player.slideCd || 0) > 0) player.slideCd = Math.max(0, player.slideCd - dt);
    if ((player.landT || 0) > 0) player.landT = Math.max(0, player.landT - dt);
    // 滑铲（冲刺中按 C）：低姿态高速滑行 0.6s，速度由 12.7 递减到 3.2 m/s
    if ((player.slideT || 0) > 0) {
      player.slideT = Math.max(0, player.slideT - dt);
      const k = player.slideT / 0.62, sp = 3.2 + 9.5 * k * k;
      const nx = player.x + (player.slideDx || 0) * sp * dt, nz = player.z + (player.slideDz || 1) * sp * dt;
      if (insideCell ? !NC.Interiors.hit(insideCell, nx, player.z, 0.34) : (!NC.hitAABB(nx, player.z, 0.45) && !NC.inWater(nx, player.z))) player.x = nx;
      if (insideCell ? !NC.Interiors.hit(insideCell, player.x, nz, 0.34) : (!NC.hitAABB(player.x, nz, 0.45) && !NC.inWater(player.x, nz))) player.z = nz;
      player.speed = sp; player.aiming = false; player.sprinting = false; player.inCover = false;
      player.y = insideCell ? 0.035 : NC.groundH(player.x, player.z);
      player.mesh.position.set(player.x, player.y, player.z);
      player.mesh.rotation.set(0, player.angle, 0);
      player.mesh.visible = !G.camClose;
      if (player.slideT <= 0) { player.rollCd = 0.22; if (player.ch) { player.ch.setLean(0); player.ch.play('idle', { fade: 0.12 }); } }
      return;
    }
    // 翻越矮障碍：沿抛物线越过并落到障碍另一侧
    if ((player.vaultT || 0) > 0) {
      player.vaultT = Math.max(0, player.vaultT - dt);
      const k = 1 - player.vaultT / player.vaultT0, e = k * k * (3 - 2 * k);
      const px = player.vaultX0 + (player.vaultX1 - player.vaultX0) * e, pz = player.vaultZ0 + (player.vaultZ1 - player.vaultZ0) * e;
      const ghv = NC.groundH(px, pz);
      player.x = px; player.z = pz; player.y = ghv + Math.sin(k * Math.PI) * 0.82; player.vy = 0; player.speed = 5;
      player.aiming = false; player.sprinting = false; player.inCover = false;
      player.mesh.position.set(player.x, player.y, player.z);
      player.mesh.rotation.set(0, player.angle, 0);
      player.mesh.visible = !G.camClose;
      if (player.vaultT <= 0) {
        player.y = NC.groundH(player.x, player.z);
        if (player.ch) { player.ch.play('land', { once: true, restart: true, fade: 0.06, speed: 1.8 }); player.jumpAnimT = 0.1; }
      }
      return;
    }
    if ((player.rollT || 0) > 0) {
      player.rollT = Math.max(0, player.rollT - dt);
      const rx = player.rollDx || 0, rz = player.rollDz || 1, rsp = 11.5;
      const nx = player.x + rx * rsp * dt, nz = player.z + rz * rsp * dt;
      if (insideCell ? !NC.Interiors.hit(insideCell, nx, player.z, 0.34) : (!NC.hitAABB(nx, player.z, 0.45) && !NC.inWater(nx, player.z))) player.x = nx;
      if (insideCell ? !NC.Interiors.hit(insideCell, player.x, nz, 0.34) : (!NC.hitAABB(player.x, nz, 0.45) && !NC.inWater(player.x, nz))) player.z = nz;
      player.speed = rsp; player.aiming = false;
      player.mesh.position.set(player.x, player.y, player.z);
      player.mesh.rotation.set((1 - player.rollT / 0.42) * Math.PI * 2, player.angle, 0, 'YXZ');
      if (player.rollT <= 0) { player.mesh.rotation.set(0, player.angle, 0); if (player.ch) player.ch.play('idle', { fade: 0.1 }); }
      return;
    }
    const ml = Math.hypot(mx, mz);
    const moving = ml > 0.01;
    player.aiming = !insideCell && player.weapon !== 'fist' && !!(I.mouse.right || I.mouse.left);
    const sprint = (I.keys.ShiftLeft || I.keys.ShiftRight) && !player.aiming;
    const sp = player.aiming ? 3.4 : sprint ? (insideCell ? 6.0 : 8.2) : 4.9;
    if (moving) {
      mx /= ml; mz /= ml;
      const nx = player.x + mx * sp * dt, nz = player.z + mz * sp * dt;
      if (insideCell) {
        // 室内：墙体 / 家具碰撞
        if (!NC.Interiors.hit(insideCell, nx, player.z, 0.34)) player.x = nx;
        if (!NC.Interiors.hit(insideCell, player.x, nz, 0.34)) player.z = nz;
      } else {
        if (!NC.hitAABB(nx, player.z, 0.45) && !NC.inWater(nx, player.z)) player.x = nx;
        if (!NC.hitAABB(player.x, nz, 0.45) && !NC.inWater(player.x, nz)) player.z = nz;
        const B = NC.BOUNDS;
        player.x = NC.clamp(player.x, B.x0, B.x1); player.z = NC.clamp(player.z, B.z0, B.z1);
      }
      player.angle = NC.angleTo(player.angle, Math.atan2(mx, mz), dt * 12);
      player.phase += sp * dt * 1.9;
      player.speed = sp;
      player.accelT = Math.min(1, (player.accelT === undefined ? 0 : player.accelT) + dt / 0.18);
    } else { player.speed = 0; player.accelT = 0; }
    player.sprinting = moving && sprint && !player.aiming;
    // 贴墙掩体：四周 1 米内有墙体 / 掩体时自动进入掩体状态（瞄准镜头更近、敌人更难命中）
    if (!insideCell) {
      let near = false;
      for (let i = 0; i < 4 && !near; i++) {
        const a = i * Math.PI * 0.5;
        if (NC.hitAABB(player.x + Math.sin(a) * 0.95, player.z + Math.cos(a) * 0.95, 0.4)) near = true;
      }
      player.inCover = near;
    } else player.inCover = false;
    // 车辆碰撞：步行时不能穿过车身（把玩家沿最小穿透方向推出车体）
    if (G.vehicles && !insideCell) {
      for (let i = 0; i < G.vehicles.length; i++) {
        const v = G.vehicles[i]; if (v.dead || !v.spec) continue;
        const dx = player.x - v.x, dz = player.z - v.z;
        if (dx * dx + dz * dz > 49) continue;
        const ca = Math.cos(v.angle), sa = Math.sin(v.angle);
        let lx = dx * ca - dz * sa, lz = dx * sa + dz * ca;   // 车体局部坐标：+z 车头，+x 车左
        const hw = (v.spec.w || 1.9) * 0.5 + 0.42, hl = (v.spec.l || 4.4) * 0.5 + 0.42;
        if (Math.abs(lx) < hw && Math.abs(lz) < hl) {
          const px = hw - Math.abs(lx), pz = hl - Math.abs(lz);
          if (px < pz) lx = (lx < 0 ? -1 : 1) * hw; else lz = (lz < 0 ? -1 : 1) * hl;
          player.x = v.x + lx * ca + lz * sa;
          player.z = v.z - lx * sa + lz * ca;
        }
      }
    }
    if (player.punchT > 0) player.punchT = Math.max(0, player.punchT - dt);
    if (player.aiming) player.angle = NC.angleTo(player.angle, cam.yaw, dt * 24);
    // 跳跃
    const gh = insideCell ? 0.035 : NC.groundH(player.x, player.z);
    if (player.jump) {
      player.jump = false;
      if (player.y <= gh + 0.03 && player.vy === 0) {
        // 朝向矮障碍起跳 → 翻越（冲刺/奔跑/行走时自动触发）
        let vx = moving ? mx : Math.sin(player.angle), vz = moving ? mz : Math.cos(player.angle);
        const vt = (!insideCell && moving) ? findVault(player.x, player.z, vx, vz) : null;
        if (vt) {
          player.vaultT = 0.42; player.vaultT0 = 0.42; player.vaultX0 = player.x; player.vaultZ0 = player.z; player.vaultX1 = vt.x; player.vaultZ1 = vt.z;
          player.vy = 0; player.angle = Math.atan2(vx, vz);
          if (player.ch) { player.ch.play('jumpRun', { once: true, restart: true, fade: 0.06, speed: 1.9 }); player.jumpAnimT = 0.42; }
          NC.audio.ui();
        } else {
          player.vy = 7.4; NC.audio.ui();
          if (player.ch) { player.ch.play('jump', { once: true, restart: true, fade: 0.06, speed: 1.5 }); player.jumpAnimT = 0.42; }
        }
      }
    }
    if (player.vy !== 0 || player.y > gh + 0.001) {
      const vyBefore = player.vy;
      player.vy -= 24 * dt; player.y += player.vy * dt;
      if (player.y <= gh) {
        player.y = gh; player.vy = 0;
        // 落地缓冲：从高处落下时屈膝卸力（land 动作 + 短暂硬直）
        if (vyBefore < -6.5 && player.landT <= 0) {
          player.landT = 0.16;
          if (player.ch) { player.ch.play('land', { once: true, restart: true, fade: 0.06, speed: 1.75 }); player.jumpAnimT = 0.16; }
          NC.audio.land ? NC.audio.land() : 0;
        }
      }
      if (insideCell && player.y > 2.55) { player.y = 2.55; if (player.vy > 0) player.vy = 0; }   // 室内天花板
    } else player.y = gh;
    // 脚底 IK：地面行走时锁地，跳跃 / 滑铲 / 翻越 / 翻滚时关闭
    if (player.ch) player.ch.ik = !(player.vy !== 0 || player.y > gh + 0.05 || (player.vaultT || 0) > 0 || (player.slideT || 0) > 0 || (player.rollT || 0) > 0);
    // 动画
    if (player.ch) playerAnimUpdate(moving, sprint);
    else NC.poseHuman(player.mesh, player.phase, moving ? 1 : 0, { aim: player.aiming, lean: sprint ? 0.17 : 0.04, run: sprint, long: player.weapon === 'smg' || player.weapon === 'shotgun' });
    // 射击
    player.fireT -= dt;
    if (!insideCell && I.mouse.left && player.fireT <= 0 && G.state === 'play') playerShoot();
    player.mesh.position.set(player.x, player.y, player.z);
    player.mesh.rotation.set(0, player.angle, 0);
    player.mesh.visible = !G.camClose;
  }

  function updatePlayerCar(dt) {
    const c = player.car;
    if (!c || c.dead) { exitCar(true); return; }
    player.jump = false;
      c.throttle = (I.keys.KeyW || I.keys.ArrowUp) ? 1 : 0;
      c.brake = (I.keys.KeyS || I.keys.ArrowDown) ? 1 : 0;
      c.reverse = true;
      c.steerInput = ((I.keys.KeyA || I.keys.ArrowLeft) ? 1 : 0) - ((I.keys.KeyD || I.keys.ArrowRight) ? 1 : 0);
      c.handbrake = !!I.keys.Space;
      c.braking = c.brake > 0 && c.speed > 0.5;
      player.x = c.x; player.z = c.z; player.y = 0;
      if (c.type === 'tank') {
        // 坦克：炮塔跟随镜头，左键发射主炮
        player.mesh.visible = false;
        const u = c.mesh.userData;
        if (u.turret) u.turret.rotation.y = NC.angleTo(u.turret.rotation.y, cam.yaw - c.angle, dt * 6);
        if (u.barrel) u.barrel.position.z = 1.5 - (c.recoil || 0);
        c.recoil = Math.max(0, (c.recoil || 0) - dt * 5);
        c.cannonT = Math.max(0, (c.cannonT || 0) - dt);
        if (I.mouse.left && c.cannonT <= 0 && G.state === 'play') {
          c.cannonT = 1.6; c.recoil = 0.75;
          camera.getWorldDirection(_aimV);
          let sx = c.x, sy = 2.5, sz = c.z;
          if (u.turret && u.muzzle) { const m = new THREE.Vector3().copy(u.muzzle); u.turret.localToWorld(m); sx = m.x; sy = m.y; sz = m.z; }
          spawnShell('player', sx, sy, sz, _aimV.x, _aimV.y + 0.02, _aimV.z, 66);
          NC.audio.explode(); cam.kickP += 0.12; G.shake = Math.max(G.shake, 8);
          c.vx -= Math.sin(c.angle) * 1.5; c.vz -= Math.cos(c.angle) * 1.5;
        }
        return;
      }
    // 氮气加速（按住 Shift，改装氮气后更强且回复更快）
    const nitroMax = (c.upg && c.upg.nitro) ? 1 : 0.62;
    const wantBoost = (I.keys.ShiftLeft || I.keys.ShiftRight) && c.throttle > 0 && Math.abs(c.speed) > 2 && (c.nitro || 0) > 1 && c.type !== 'tank' && c.type !== 'apc';
    if (wantBoost) c.nitro = Math.max(0, (c.nitro || 0) - 32 * dt);
    else c.nitro = Math.min(100, (c.nitro || 0) + ((c.upg && c.upg.nitro) ? 18 : 11) * dt);
    c.boost += ((wantBoost ? nitroMax : 0) - c.boost) * Math.min(1, dt * 8);
    if (c.boost < 0.01) c.boost = 0;
    if (NC.Economy && NC.Economy.ensureModParts) {
      const mp = NC.Economy.ensureModParts(c, NC.CAR_SPECS[c.type] || c.spec);
      if (mp && mp.flames) {
        mp.flames.visible = c.boost > 0.08;
        if (mp.flames.visible) { const fs = 0.7 + c.boost * 1.6 + Math.random() * 0.4; mp.flames.scale.set(1, fs, 1); }
      }
    }
    // 漂移轮胎烟
    const lx = Math.cos(c.angle), lz = -Math.sin(c.angle);
    const slip = Math.abs(c.vx * lx + c.vz * lz);
    if ((slip > 4.2 || (c.handbrake && Math.abs(c.speed) > 5)) && Math.abs(c.speed) > 2) {
      c.smokeT -= dt;
      if (c.smokeT <= 0) {
        c.smokeT = 0.03;
        const bx = c.x - Math.sin(c.angle) * (c.spec.l * 0.32), bz = c.z - Math.cos(c.angle) * (c.spec.l * 0.32);
        NC.particles.smoke(bx + lx * 0.85 + NC.rand(-0.3, 0.3), 0.3, bz + lz * 0.85 + NC.rand(-0.3, 0.3), 0.8);
        NC.particles.smoke(bx - lx * 0.85 + NC.rand(-0.3, 0.3), 0.3, bz - lz * 0.85 + NC.rand(-0.3, 0.3), 0.8);
      }
    }
    if (c.type === 'moto') {
      // 摩托：玩家当骑手（坐姿），跟着车身大幅压弯（倾斜角取车辆实际 roll）
      player.mesh.visible = !G.camClose && G.camMode !== 1;
      const bx = -Math.sin(c.angle) * 0.34, bz = -Math.cos(c.angle) * 0.34;
      player.mesh.position.set(c.x + bx, 0.16, c.z + bz);
      player.mesh.rotation.set(c.pitch || 0, c.angle, (c.leanZ || 0) * 0.92);
      if (player.ch) { player.ch.play('sit', { fade: 0.14 }); player.ch.update(dt); }
    } else {
      player.mesh.visible = false;
    }
  }

  // ---------------- 瞄准点：相机准星射线与世界求交（枪口子弹向准星命中点收敛） ----------------
  const _aimV = new THREE.Vector3(), _muz = new THREE.Vector3(), _aim = { x: 0, y: 0, z: 0, kind: 'sky', t: 0 };
  function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
    const mx = ox - cx, my = oy - cy, mz = oz - cz;
    const b = mx * dx + my * dy + mz * dz;
    const c = mx * mx + my * my + mz * mz - r * r;
    if (c > 0 && b > 0) return -1;
    const disc = b * b - c;
    if (disc < 0) return -1;
    const t = -b - Math.sqrt(disc);
    return t >= 0 ? t : -1;
  }
  function aimPoint(maxD) {
    camera.getWorldDirection(_aimV);
    const ox = camera.position.x, oy = camera.position.y, oz = camera.position.z;
    const dx = _aimV.x, dy = _aimV.y, dz = _aimV.z;
    let best = maxD, kind = 'sky';
    if (dy < -0.0001) { const t = (0.06 - oy) / dy; if (t > 0 && t < best) { best = t; kind = 'ground'; } }
    const ex = ox + dx * maxD, ez = oz + dz * maxD;
    const A = NC.queryAABBs ? NC.queryAABBs(Math.min(ox, ex) - 2, Math.min(oz, ez) - 2, Math.max(ox, ex) + 2, Math.max(oz, ez) + 2) : W().aabbs;
    for (let i = 0; i < A.length; i++) {
      const b = A[i], h = b.h + 0.2;
      let t0 = 0, t1 = best, a, c, tmp;
      if (Math.abs(dx) < 1e-6) { if (ox < b.x0 || ox > b.x1) continue; }
      else { a = (b.x0 - ox) / dx; c = (b.x1 - ox) / dx; if (a > c) { tmp = a; a = c; c = tmp; } if (a > t0) t0 = a; if (c < t1) t1 = c; }
      if (t0 > t1) continue;
      if (Math.abs(dy) < 1e-6) { if (oy > h || oy < -1) continue; }
      else { a = (h - oy) / dy; c = (-1 - oy) / dy; if (a > c) { tmp = a; a = c; c = tmp; } if (a > t0) t0 = a; if (c < t1) t1 = c; }
      if (t0 > t1) continue;
      if (Math.abs(dz) < 1e-6) { if (oz < b.z0 || oz > b.z1) continue; }
      else { a = (b.z0 - oz) / dz; c = (b.z1 - oz) / dz; if (a > c) { tmp = a; a = c; c = tmp; } if (a > t0) t0 = a; if (c < t1) t1 = c; }
      if (t0 > t1) continue;
      if (b.poly) {
        // 多边形建筑：沿射线在 [t0,t1] 内采样找第一个真正落在轮廓内的位置（外接矩形的空角不算命中）
        const tEnd = Math.min(t1, best), span = tEnd - t0;
        if (span <= 0) continue;
        let hitT = -1, pt = t0;
        if (NC.polyHit(b, ox + dx * t0, oz + dz * t0, 0.03)) hitT = t0;
        else {
          const n = Math.max(2, Math.min(48, Math.ceil(span * maxD / 0.6)));
          for (let k = 1; k <= n; k++) {
            const tt = t0 + span * k / n;
            if (NC.polyHit(b, ox + dx * tt, oz + dz * tt, 0.03)) { hitT = tt; break; }
            pt = tt;
          }
        }
        if (hitT < 0) continue;
        if (hitT > t0) { let lo = pt, hi = hitT; for (let it = 0; it < 6; it++) { const mid = (lo + hi) * 0.5; if (NC.polyHit(b, ox + dx * mid, oz + dz * mid, 0.03)) hi = mid; else lo = mid; } hitT = hi; }
        if (hitT > 0.01 && hitT < best) { best = hitT; kind = 'wall'; }
        continue;
      }
      if (t0 > 0.01 && t0 < best) { best = t0; kind = 'wall'; }
    }
    for (let i = 0; i < G.peds.length; i++) {
      const p = G.peds[i]; if (p.dead) continue;
      const gy = p.mesh.position.y;
      let t = raySphere(ox, oy, oz, dx, dy, dz, p.x, gy + 1.1, p.z, 0.5);
      const th = raySphere(ox, oy, oz, dx, dy, dz, p.x, gy + 1.56, p.z, 0.3);
      if (th >= 0 && (t < 0 || th < t)) t = th;
      if (t >= 0 && t < best) { best = t; kind = 'ped'; }
    }
    for (let i = 0; i < G.vehicles.length; i++) {
      const v = G.vehicles[i]; if (v.dead) continue;
      const t = raySphere(ox, oy, oz, dx, dy, dz, v.x, 1.0, v.z, 1.9);
      if (t >= 0 && t < best) { best = t; kind = 'car'; }
    }
    _aim.x = ox + dx * best; _aim.y = oy + dy * best; _aim.z = oz + dz * best; _aim.kind = kind; _aim.t = best;
    return _aim;
  }

  function startReload() {
    const k = player.weapon;
    if (k === 'fist') return false;
    const wp = WEAPONS[k];
    if (player.reloadT > 0 || player.mag[k] >= wp.mag || player.ammo[k] <= 0) return false;
    player.reloadMax = wp.reload; player.reloadT = wp.reload;
    player.shootAnimT = 0;
    if (player.ch) player.ch.play(k === 'pistol' ? 'reload1' : 'reload2', { once: true, restart: true, fade: 0.08, speed: (k === 'pistol' ? 1.17 : 1.58) / wp.reload });
    NC.audio.reload(wp.reload);
    return true;
  }

  function hitMark(head, kill) { G.hitT = 0.24; G.hitHead = !!head; G.hitKill = !!kill; }

  function updateWeaponState(dt) {
    const k = player.weapon;
    G.hitT = Math.max(0, G.hitT - dt);
    player.bloom = Math.max(0, player.bloom - dt * 2.8);
    player.gunKick = Math.max(0, player.gunKick - dt * 8);
    if (player.shootAnimT > 0) player.shootAnimT -= dt;
    if (player.jumpAnimT > 0) player.jumpAnimT -= dt;
    if (player.reloadT > 0) {
      player.reloadT -= dt;
      if (player.reloadT <= 0) {
        player.reloadT = 0;
        const wp = WEAPONS[k], need = wp.mag - player.mag[k], take = Math.min(need, player.ammo[k]);
        player.mag[k] += take; player.ammo[k] -= take;
        NC.audio.reloadDone();
        player.bloom = 0;
      }
    } else if (k !== 'fist' && player.mag[k] === 0 && player.ammo[k] > 0 && player.fireT <= 0 && G.state === 'play' && player.onFoot && !player.swimming) {
      startReload();
    }
    if (muzzleLight) { if (muzzleLight.intensity > 0.05) muzzleLight.intensity *= Math.exp(-dt * 30); else muzzleLight.intensity = 0; }
    if (player.ch && player.ch.gunMount && !(player.ch.gun && player.ch.gun.userData && player.ch.gun.userData.glb)) {
      // 仅旧版拼装枪使用固定 rotation.x=π 翻转；GLB 精模枪由 chars.js 按骨骼四元数动态对准
      const g = player.ch.gunMount;
      g.rotation.x = Math.PI + player.gunKick * 0.2;
      g.position.z = 0.05 - player.gunKick * 0.06;
    } else if (player.ch && player.ch.gunMount && player.ch.gun && player.ch.gun.userData && player.ch.gun.userData.glb) {
      player.ch.gun.position.z = -player.gunKick * 0.03;
    }
  }

  function playerShoot() {
    const wp = WEAPONS[player.weapon];
    if (wp.melee) {
      if (player.punchT > 0) return;
      player.punchT = 0.36; player.fireT = wp.rate;
      NC.audio.punch();
      G.shake = Math.max(G.shake, 0.8);
      if (player.ch) { player.ch.play('punch', { once: true, restart: true, fade: 0.05, speed: 3.1 }); player.shootAnimT = 0; }
      const fx = Math.sin(player.angle), fz = Math.cos(player.angle);
      const hx = player.x + fx * 1.15, hz = player.z + fz * 1.15;
      let hit = false;
      for (const p of G.peds) {
        if (p.dead || p.story || p.homie) continue;
        const dx = p.x - hx, dz = p.z - hz;
        if (dx * dx + dz * dz < 1.8) {
          hit = true;
          let killed = true;
          p.byPlayer = true;
          if (p.hit) killed = p.hit(wp.dmg, fx, fz, 'body'); else p.kill(fx * 5.5 + NC.rand(-1, 1), fz * 5.5 + NC.rand(-1, 1));
          NC.particles.impact(p.x, 1.25, p.z, fx, 0.3, fz, [1, 0.85, 0.6]);
          NC.audio.hit(false); hitMark(false, killed);
          if (killed) {
            if (p.gang) notify('击倒九码头打手', '#ffd166');
            else if (!p.isCop && !p.mil) { if (G.pedCd <= 0) { addWanted(1); G.pedCd = 0.6; notify('当街斗殴 · 通缉 +1', '#ff8b6b'); } }
            else notify(p.mil ? '击倒士兵' : '击倒警察', '#ffd166');
          }
          break;
        }
      }
      if (!hit) for (const v of G.vehicles) {
        if (v.dead) continue; const dx = v.x - hx, dz = v.z - hz;
        if (dx * dx + dz * dz < 3.4) { v.damage(4); NC.particles.impact(hx, 1.0, hz, fx, 0, fz, [1, 0.85, 0.6]); hit = true; break; }
      }
      scarePeds(player.x, player.z, 16);
      return;
    }
    G.storyShots = (G.storyShots || 0) + 1;
    if (player.reloadT > 0) return;
    if (player.mag[player.weapon] <= 0) {
      if (player.ammo[player.weapon] > 0) { startReload(); return; }
      player.fireT = 0.3; NC.audio.empty();
      notify('弹药耗尽 · 按 1 切回徒手，或去武装国度补给', '#ff8b6b');
      return;
    }
    // 手榴弹：抛物线投掷，2.2 秒后爆炸
    if (wp.throwable) {
      player.mag[player.weapon]--;
      player.fireT = wp.rate;
      camera.getWorldDirection(_aimV);
      const ox = player.x + Math.sin(player.angle) * 0.55, oz = player.z + Math.cos(player.angle) * 0.55;
      const vx = _aimV.x * wp.speed, vz = _aimV.z * wp.speed;
      spawnProj('grenade', 'player', ox, player.y + 1.45, oz, vx, NC.clamp(_aimV.y * wp.speed + 5.2, 2, 11), vz, 2.2);
      if (player.ch) { player.ch.play('punch', { once: true, restart: true, fade: 0.05, speed: 1.6 }); player.shootAnimT = 0.2; }
      NC.audio.shot(0.6, 0.65);
      if (player.mag[player.weapon] === 0 && player.ammo[player.weapon] > 0) notify('手榴弹打空 · 自动补充', '#ffd166');
      return;
    }
    // 火箭筒：发射火箭弹，命中范围爆炸
    if (wp.rocket) {
      player.mag[player.weapon]--;
      let mx, my, mz;
      if (player.ch) { player.ch.muzzleWorld(_muz); mx = _muz.x; my = _muz.y; mz = _muz.z; }
      else { mx = player.x + Math.sin(player.angle) * 0.7; my = player.y + 1.45; mz = player.z + Math.cos(player.angle) * 0.7; }
      const ap = aimPoint(140);
      let dx = ap.x - mx, dy = ap.y - my, dz = ap.z - mz;
      let L = Math.hypot(dx, dy, dz) || 1;
      if (L < 3) { camera.getWorldDirection(_aimV); dx = _aimV.x; dy = _aimV.y; dz = _aimV.z; L = 1; }
      dx /= L; dy /= L; dz /= L;
      spawnProj('rocket', 'player', mx, my, mz, dx * wp.speed, dy * wp.speed, dz * wp.speed, 5.0);
      NC.particles.muzzle(mx, my, mz, dx, dz);
      if (muzzleLight) { muzzleLight.position.set(mx + dx * 0.4, my + 0.1, mz + dz * 0.4); muzzleLight.intensity = 14; }
      NC.audio.shot(1.8, 0.45);
      player.fireT = wp.rate; player.bloom = 1.0;
      cam.kickP += 0.09; cam.kickY += NC.rand(-1, 1) * 0.02;
      G.shake = Math.max(G.shake, 5.5);
      if (player.ch) { player.ch.play('shoot2', { once: true, restart: true, fade: 0.04, speed: 1.7 }); player.shootAnimT = 0.42; }
      scarePeds(player.x, player.z, 70);
      if (player.mag[player.weapon] === 0 && player.ammo[player.weapon] > 0) notify('装填下一发火箭弹…', '#ffd166');
      else if (player.mag[player.weapon] === 0) notify('火箭弹耗尽 · 去武装国度补给', '#ff8b6b');
      return;
    }
    player.mag[player.weapon]--;
    // 枪口世界坐标
    let mx, my, mz;
    if (player.ch) { player.ch.muzzleWorld(_muz); mx = _muz.x; my = _muz.y; mz = _muz.z; }
    else { mx = player.x + Math.sin(player.angle) * 0.55 + Math.cos(player.angle) * 0.18; my = player.y + 1.42; mz = player.z + Math.cos(player.angle) * 0.55 - Math.sin(player.angle) * 0.18; }
    // 子弹朝准星命中点收敛
    const ap = aimPoint(95);
    let dx = ap.x - mx, dy = ap.y - my, dz = ap.z - mz;
    let L = Math.hypot(dx, dy, dz) || 1;
    if (L < 2.2) { camera.getWorldDirection(_aimV); dx = _aimV.x; dy = _aimV.y; dz = _aimV.z; L = 1; }
    dx /= L; dy /= L; dz /= L;
    const sp = wp.speed;
    const spread = wp.spread * (1 + player.bloom + (player.speed > 5 ? 0.45 : player.speed > 0.5 ? 0.2 : 0));
    for (let i = 0; i < wp.pellets; i++) {
      const sx = (Math.random() - 0.5) * 2 * spread, sy = (Math.random() - 0.5) * 2 * spread, sz = (Math.random() - 0.5) * 2 * spread;
      G.bullets.push({ x: mx, y: my, z: mz, vx: (dx + sx) * sp, vy: (dy + sy) * sp, vz: (dz + sz) * sp, life: wp.range ? wp.range / sp : 1.1, owner: 'player', dmg: wp.dmg });
    }
    // 特效与手感反馈
    NC.particles.muzzle(mx, my, mz, dx, dz);
    if (muzzleLight) { muzzleLight.position.set(mx + dx * 0.3, my + 0.05, mz + dz * 0.3); muzzleLight.intensity = player.weapon === 'shotgun' ? 11 : player.weapon === 'smg' ? 5 : 7; }
    const rx = Math.cos(player.angle), rz = -Math.sin(player.angle);
    NC.particles.shell(mx - dx * 0.15, my, mz - dz * 0.15, rx, rz);
    NC.audio.shot(wp.sfx, wp.pitch, insideCell ? 0.85 : 0.18);   // 室内 / 高楼间枪声混响
    player.fireT = wp.rate;
    player.bloom = Math.min(2.4, player.bloom + wp.bloomAdd);
    cam.kickP += wp.kick * 0.032; cam.kickY += NC.rand(-1, 1) * wp.kick * 0.012;
    player.gunKick = Math.min(1.8, player.gunKick + (player.weapon === 'shotgun' ? 1.6 : player.weapon === 'pistol' ? 1 : 0.5));
    G.shake = Math.max(G.shake, wp.kick * 0.9 + 0.25);
    if (player.ch) {
      if (player.weapon === 'smg') { player.ch.play('fire1', { speed: 2.1, fade: 0.04 }); player.shootAnimT = 0.24; }
      else { player.ch.play(player.weapon === 'shotgun' ? 'shoot2' : 'shoot1', { once: true, restart: true, fade: 0.04, speed: 2.6 }); player.shootAnimT = 0.34; }
    }
    if (player.weapon !== 'smg' || Math.random() < 0.5) scarePeds(player.x, player.z, 42);
    if (player.mag[player.weapon] === 0 && player.ammo[player.weapon] > 0) notify('弹匣已空 · 自动换弹', '#ffd166');
    else if (player.mag[player.weapon] === 0) notify(wp.name + '弹药耗尽', '#ff8b6b');
  }

  // ============================================================ 火箭 / 手榴弹 / 坦克炮弹
  function makeProjMesh(kind) {
    const g = new THREE.Group();
    if (kind === 'grenade') {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), NC.mat(0x435034, { roughness: 0.55, metalness: 0.35 }));
      m.scale.set(1, 1.2, 1);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.06, 8), NC.mat(0x262a24));
      cap.position.y = 0.15; g.add(m, cap);
    } else {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.9, 10), NC.mat(kind === 'shell' ? 0x8a8f7a : 0x5b6b47, { roughness: 0.5, metalness: 0.4 }));
      body.rotation.x = Math.PI / 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 10), NC.mat(0xb04828, { roughness: 0.45 }));
      tip.rotation.x = Math.PI / 2; tip.position.z = 0.58;
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb347, toneMapped: false }));
      flame.position.z = -0.52; g.add(body, tip, flame);
    }
    return g;
  }
  function spawnProj(kind, owner, x, y, z, vx, vy, vz, fuse) {
    const mesh = (kind === 'grenade' && NC.Assets3D) ? (NC.Assets3D.makeGrenadeModel() || makeProjMesh(kind)) : makeProjMesh(kind);
    mesh.position.set(x, y, z); scene.add(mesh);
    const pr = { kind: kind, owner: owner, x: x, y: y, z: z, vx: vx, vy: vy, vz: vz, fuse: fuse || 4, life: 5.5, mesh: mesh };
    G.proj.push(pr); return pr;
  }
  function spawnShell(owner, x, y, z, dx, dy, dz, speed) {
    const L = Math.hypot(dx, dy, dz) || 1;
    spawnProj('shell', owner, x, y, z, dx / L * speed, dy / L * speed, dz / L * speed, 5.5);
    NC.particles.muzzle(x, y, z, dx / L, dz / L);
    NC.audio.shot(1.9, 0.4);
    G.shake = Math.max(G.shake, NC.clamp(16 - Math.hypot(x - G.focusX(), z - G.focusZ()) * 0.1, 0, 6));
  }
  function explodeAt(x, y, z, opt) {
    opt = opt || {};
    const rad = opt.rad || 8.5, owner = opt.owner || 'player';
    const dmgPed = opt.dmgPed || 230, dmgVeh = opt.dmgVeh || 300, dmgPlayer = opt.dmgPlayer || 42;
    NC.particles.explosion(x, Math.max(0.8, y), z);
    if (rad > 8) NC.particles.explosion(x + NC.rand(-2, 2), Math.max(0.8, y) + 1, z + NC.rand(-2, 2));
    NC.particles.smoke(x, Math.max(0.8, y), z, 2.2);
    NC.audio.explode();
    const pd = Math.hypot(x - G.focusX(), z - G.focusZ());
    G.shake = Math.max(G.shake, NC.clamp(24 - pd * 0.22, 0, 18));
    for (let i = 0; i < G.peds.length; i++) {
      const p = G.peds[i];
      if (p.dead || p.story || (p.homie && owner === 'player') || (owner === 'army' && (p.mil || p.isCop))) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d > rad) continue;
      const dx = p.x - x, dz = p.z - z, dd = Math.hypot(dx, dz) || 1;
      p.byPlayer = (owner === 'player');
      if (d < rad * 0.45) p.kill(dx / dd * 9, dz / dd * 9);
      else if (p.hit) p.hit(dmgPed * (1 - 0.55 * d / rad), dx / dd, dz / dd, 'body');
      else p.kill(dx / dd * 7, dz / dd * 7);
    }
    for (let i = 0; i < G.vehicles.length; i++) {
      const v = G.vehicles[i];
      if (v.dead || (owner === 'army' && v.driver === 'army')) continue;
      const dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz);
      if (d > rad + 1.5) continue;
      const dd = d || 1, force = (1 - d / (rad + 1.5)) * 13;
      v.vx += dx / dd * force; v.vz += dz / dd * force;
      if (v === player.car && owner === 'player') continue;
      v.damage(dmgVeh * (1 - 0.55 * d / (rad + 1.5)));
    }
    const self = owner === 'player';
    const dp = player.car ? Math.hypot(player.car.x - x, player.car.z - z) : Math.hypot(player.x - x, player.z - z);
    if (dp < rad) {
      const falloff = 1 - 0.55 * dp / rad;
      if (player.car) {
        const c = player.car;
        if (!(self && c.spec.tank)) c.damage(dmgPlayer * falloff * (self ? 0.45 : 1.4));
        damagePlayer(dmgPlayer * falloff * (self ? 0.25 : 0.65) * (c.spec.tank ? 0.25 : 1), x, z, false);
      } else damagePlayer(dmgPlayer * falloff * (self ? 0.42 : 1), x, z, false);
    }
  }
  function updateProjectiles(dt) {
    for (let i = G.proj.length - 1; i >= 0; i--) {
      const p = G.proj[i];
      let boom = false;
      const ox = p.x, oy = p.y, oz = p.z;
      p.fuse -= dt; p.life -= dt;
      p.vy -= (p.kind === 'grenade' ? 18 : 0) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.kind === 'grenade') {
        if (p.y < 0.14) {
          p.y = 0.14; p.vy = Math.abs(p.vy) > 2.2 ? -p.vy * 0.38 : 0;
          p.vx *= 0.72; p.vz *= 0.72;
          if (p.vy === 0) { p.vx *= 0.9; p.vz *= 0.9; }
        }
        if (p.fuse <= 0) boom = true;
      } else {
        if (p.y < 0.15) boom = true;
        if (!boom) {
          const A = NC.queryAABBs ? NC.queryAABBs(p.x - 0.4, p.z - 0.4, p.x + 0.4, p.z + 0.4) : W().aabbs;
          for (let k = 0; k < A.length && !boom; k++) {
            const a = A[k];
            if (p.y > a.h) continue;
            if (a.poly ? NC.polyHit(a, p.x, p.z, 0.1) : (p.x > a.x0 && p.x < a.x1 && p.z > a.z0 && p.z < a.z1)) boom = true;
          }
        }
        if (!boom) for (let k = 0; k < G.peds.length && !boom; k++) {
          const q = G.peds[k];
          if (q.dead || (q.homie && p.owner === 'player') || (p.owner === 'army' && (q.mil || q.isCop))) continue;
          if (Math.hypot(q.x - p.x, q.z - p.z) < 0.95 && p.y > q.mesh.position.y - 0.2 && p.y < q.mesh.position.y + 2.1) boom = true;
        }
        if (!boom) for (let k = 0; k < G.vehicles.length && !boom; k++) {
          const v = G.vehicles[k];
          if (v.dead || (v === player.car && p.owner !== 'army') || (p.owner === 'army' && v.driver === 'army')) continue;
          if (Math.hypot(v.x - p.x, v.z - p.z) < (v.spec.tank ? 3.4 : 2.0) && p.y < 2.7) boom = true;
        }
        if (!boom && p.owner !== 'player' && p.y > player.y - 0.3 && p.y < player.y + 2.1) {
          if (player.car ? Math.hypot(player.car.x - p.x, player.car.z - p.z) < 2.6 : Math.hypot(player.x - p.x, player.z - p.z) < 0.9) boom = true;
        }
        if (p.fuse <= 0 || p.life <= 0) boom = true;
      }
      const B = NC.BOUNDS;
      if (p.x < B.x0 - 20 || p.x > B.x1 + 20 || p.z < B.z0 - 20 || p.z > B.z1 + 20) boom = true;
      if (p.kind !== 'grenade' && Math.random() < 0.65) NC.particles.smoke(ox, oy, oz, 0.45);
      if (boom) {
        scene.remove(p.mesh); G.proj.splice(i, 1);
        const opt = p.kind === 'grenade'
          ? { rad: 9, dmgPed: 220, dmgVeh: 260, dmgPlayer: 42, owner: p.owner }
          : p.kind === 'shell'
            ? { rad: 9.5, dmgPed: 280, dmgVeh: 360, dmgPlayer: 46, owner: p.owner }
            : p.owner === 'player'
              ? { rad: 8.5, dmgPed: 260, dmgVeh: 320, dmgPlayer: 45, owner: 'player' }
              : { rad: 8, dmgPed: 170, dmgVeh: 180, dmgPlayer: 40, owner: 'army' };
        explodeAt(p.x, p.y, p.z, opt);
      } else {
        p.mesh.position.set(p.x, p.y, p.z);
        if (p.kind === 'grenade') p.mesh.rotation.x += dt * 8;
        else p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      }
    }
  }

  function scarePeds(x, z, r) {
    const r2 = r * r;
    for (const p of G.peds) {
      if (p.dead || p.isCop || p.homie) continue;
      const dx = p.x - x, dz = p.z - z;
      if (dx * dx + dz * dz < r2) p.scare(6);
    }
  }

  function copShoot(x, y, z, spread, dmg) {
    const tx = player.x + NC.rand(-1, 1), tz = player.z + NC.rand(-1, 1);
    const ty = player.car ? 1.1 : player.y + 1.1;
    let dx = tx - x, dy = ty - y, dz = tz - z;
    const d = Math.hypot(dx, dz) || 1;
    const sp2 = (spread || 0.11) * (player.inCover ? 1.5 : 1);   // 贴墙掩体：受弹面小，敌人更难打中
    const a = Math.atan2(dx, dz) + NC.rand(-sp2, sp2);
    const sp = 72;
    G.bullets.push({ x, y, z, vx: Math.sin(a) * sp, vy: (dy / d) * sp * 0.45, vz: Math.cos(a) * sp, life: 1.3, owner: 'cop', dmg: dmg || 7 });
    NC.particles.muzzle(x, y, z);
    NC.audio.shot(0.55, 0.85, insideCell ? 0.6 : 0.12);
  }
  G.copShoot = copShoot;
  // 军队火箭筒兵
  G.enemyRocket = function (ped, sx, sy, sz) {
    const tx = player.car ? player.car.x : player.x, ty = player.car ? 1.0 : player.y + 1.1, tz = player.car ? player.car.z : player.z;
    let dx = tx - sx, dy = ty - sy, dz = tz - sz;
    const L = Math.hypot(dx, dy, dz) || 1;
    spawnProj('rocket', 'army', sx, sy, sz, dx / L * 34, dy / L * 34, dz / L * 34, 4.5);
    NC.particles.muzzle(sx, sy, sz, dx / L, dz / L);
    NC.audio.shot(1.5, 0.5);
  };
  // 小弟开火
  G.homieShoot = function (ped, sx, sy, sz, foe) {
    const tx = foe.x + NC.rand(-0.8, 0.8), ty = foe.mesh.position.y + 1.2, tz = foe.z + NC.rand(-0.8, 0.8);
    let dx = tx - sx, dy = ty - sy, dz = tz - sz;
    const L = Math.hypot(dx, dy, dz) || 1;
    const sp = 145, spread = 0.045;
    const a = Math.atan2(dx, dz) + NC.rand(-spread, spread);
    G.bullets.push({ x: sx, y: sy, z: sz, vx: Math.sin(a) * sp, vy: dy / L * sp, vz: Math.cos(a) * sp, life: 0.85, owner: 'homie', dmg: 22 });
    NC.particles.muzzle(sx, sy, sz, dx / L, dz / L);
    NC.audio.shot(0.5, 1.25);
  };

  // ---------------- 三期：翻滚 / 小弟分工 / 贿赂警察 ----------------
  function doRoll() {
    if (!player.onFoot || G.panelOpen || G.dialogOpen) return;
    if ((player.rollCd || 0) > 0 || (player.rollT || 0) > 0 || (player.slideT || 0) > 0 || (player.vaultT || 0) > 0 || (player.slideCd || 0) > 0) return;
    let dx = Math.sin(cam.yaw), dz = Math.cos(cam.yaw);
    const f = { x: Math.sin(cam.yaw), z: Math.cos(cam.yaw) }, r = { x: -Math.cos(cam.yaw), z: Math.sin(cam.yaw) };
    let mx = 0, mz = 0;
    if (I.keys.KeyW || I.keys.ArrowUp) { mx += f.x; mz += f.z; }
    if (I.keys.KeyS || I.keys.ArrowDown) { mx -= f.x; mz -= f.z; }
    if (I.keys.KeyD || I.keys.ArrowRight) { mx += r.x; mz += r.z; }
    if (I.keys.KeyA || I.keys.ArrowLeft) { mx -= r.x; mz -= r.z; }
    const ml = Math.hypot(mx, mz);
    if (ml > 0.01) { dx = mx / ml; dz = mz / ml; }
    // 冲刺中按 C → 滑铲（低姿态高速滑行）；其余情况为翻滚闪避
    if (player.sprinting && !insideCell) {
      player.slideDx = dx; player.slideDz = dz; player.slideT = 0.62; player.slideCd = 1.15;
      player.angle = Math.atan2(dx, dz); player.aiming = false; player.reloadT = 0; player.reloadMax = 0;
      if (player.ch) { player.ch.setLean(0.16); player.ch.play('runStealth', { ground: 6.5, tsMax: 2.2, fade: 0.08, restart: true }); }
      NC.audio.ui();
      return;
    }
    player.rollDx = dx; player.rollDz = dz; player.angle = Math.atan2(dx, dz);
    player.rollT = 0.42; player.rollCd = 0.95; player.aiming = false;
    player.reloadT = 0; player.reloadMax = 0;
    NC.audio.ui();
  }
  function cycleHomieMode() {
    const list = G.peds.filter(p => p.homie && !p.dead);
    if (!list.length) { notify('还没有小弟 · 走近路人 18 米内按 H 收编', '#ffd166'); return; }
    G.homieMode = G.homieMode === 'hold' ? 'follow' : 'hold';
    const hold = G.homieMode === 'hold';
    for (const p of list) { p.holdMode = hold; if (hold) { p.holdX = p.x; p.holdZ = p.z; } else { p.holdX = undefined; } }
    notify(hold ? '小弟指令：原地驻守警戒（按 U 切回跟随）' : '小弟指令：跟随作战（按 U 原地驻守）', hold ? '#ffd166' : '#7dffb2');
    NC.audio.ui();
    updatePhone();
  }
  // 小弟掉队自动归队：玩家停车 / 停步后，把距离过远的小弟刷新到身边（驻守模式除外）
  let homieStopT = 0, homieRefreshCd = 0;
  function updateHomieFollow(dt) {
    const car = player.car;
    const tx = car ? car.x : player.x, tz = car ? car.z : player.z;
    const moving = car ? Math.abs(car.speed) > 1.2 : player.speed > 0.8;
    if (moving) { homieStopT = 0; homieRefreshCd = 0; return; }
    homieStopT += dt;
    homieRefreshCd -= dt;
    if (homieStopT < 0.45 || homieRefreshCd > 0) return;
    homieRefreshCd = 0.45;
    const far = car ? 46 : 40;
    let back = 0;
    for (const p of G.peds) {
      if (!p.homie || p.dead || p.holdMode) continue;
      if (Math.hypot(p.x - tx, p.z - tz) <= far) continue;
      let q = null;
      for (let k = 0; k < 3; k++) {
        const s = freeSpot(tx, tz, 3.4, 10);
        if (s && Math.hypot(s.x - tx, s.z - tz) < 30) { q = s; break; }
      }
      if (!q) continue;
      p.x = q.x; p.z = q.z; p.holdMode = false; p.holdX = undefined;
      p.state = 'homie'; p.fall = 0; p.hitT = 0; p.phase = 0;
      p.angle = Math.atan2(tx - q.x, tz - q.z);
      p.mesh.visible = true;
      p.mesh.position.set(q.x, NC.groundH(q.x, q.z), q.z);
      p.mesh.rotation.set(0, p.angle, 0);
      NC.particles.ring(q.x, 1.0, q.z, 0.35, 0.9, 0.5, 10);
      back++;
    }
    if (back > 0) {
      notify(back > 1 ? back + ' 名小弟已归队' : '小弟已归队', '#7dffb2');
      NC.audio.ok();
    }
  }
  function bribePolice() {
    if (G.wanted <= 0) { notify('当前没有通缉，无需贿赂', '#9fe8ff'); return; }
    if (G.wanted >= 5) { notify('警方高层已介入（5★ 以上），无法贿赂', '#ff8b6b'); return; }
    const cost = G.wanted * 400;
    if (player.money < cost) { notify('贿赂需要 $' + cost, '#ff8b6b'); return; }
    player.money -= cost;
    G.wanted = Math.max(0, G.wanted - 1);
    G.heat = G.wanted > 0 ? 5 : 0;
    G.bribed = true;
    if (G.wanted === 0) { G.peakWanted = 0; clearPolice(); notify('贿赂成功 · 警方撤走（-$' + cost + '）', '#7dffb2'); }
    else { for (const v of G.vehicles) if (v.driver === 'police' && v.ai && v.ai.mode === 'chase') v.ai.mode = 'parked'; clearPolice(); notify('贿赂成功 · 通缉降至 ' + G.wanted + ' 星（-$' + cost + '）', '#7dffb2'); }
    NC.audio.cash();
  }

  function damagePlayer(amount, sx, sz, force) {
    if (G.state !== 'play' || G.dialogOpen) return;
    if (!force && (player.hitCd > 0 || (player.rollT || 0) > 0)) return;
    player.hp -= amount; player.regenT = 6.5;
    if (!force) player.hitCd = 0.45;
    G.shake = Math.max(G.shake, Math.min(10, 2 + amount * 0.3));
    G.dmgFlash = Math.min(1, G.dmgFlash + 0.6 + amount * 0.012);
    NC.audio.hurt();
    if (player.hp <= 0) { player.hp = 0; triggerWasted(); }
  }
  G.damagePlayer = damagePlayer;

  function triggerWasted() {
    if (G.state !== 'play') return;
    G.state = 'wasted'; G.wastedT = 3.6;
    if (player.car) {
      const c = player.car;
      c.driver = 'none'; c.throttle = 0; c.brake = 0; c.steerInput = 0; c.handbrake = true; c.ai = null;
      player.car = null;
    }
    player.onFoot = true; player.hp = 0; player.swimming = false; player.underwater = false;
    player.mesh.visible = true; player.mesh.position.set(player.x, player.y, player.z);
    player.mesh.rotation.set(0, player.angle, 0);
    if (player.ch) player.ch.play('death1', { once: true, restart: true, fade: 0.08, speed: 1.15, hold: 1.55 });   // 定格在倒地姿势（片段末尾会自己站起来）
    else { NC.poseHuman(player.mesh, 0, 0, {}); player.mesh.rotation.set(-Math.PI / 2, player.angle, 0); }
    player.reloadT = 0; player.shootAnimT = 0; player.jumpAnimT = 0;
    NC.audio.engine(0, 0, false);
    NC.audio.wasted();
    $('wasted').classList.remove('hidden');
    if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) {} }
  }

  function respawn() {
    exitInterior(true);
    player.money = Math.floor(player.money * 0.85);
    player.hp = 100; player.onFoot = true; player.car = null; player.vy = 0; player.speed = 0; player.hitCd = 0; player.regenT = 0;
    player.swimming = false; player.underwater = false; player.stamina = 100;
    const sp = W().spawn || { x: -250, z: 144, angle: -Math.PI / 2 };
    player.x = sp.x; player.z = sp.z; player.y = NC.groundH(sp.x, sp.z); player.angle = sp.angle;
    player.mesh.visible = true; player.mesh.rotation.set(0, player.angle, 0);
    player.mesh.position.set(player.x, player.y, player.z);
    if (player.ch) player.ch.play('idle', { fade: 0 }); else NC.poseHuman(player.mesh, 0, 0, {});
    cam.yaw = sp.angle - 0.6; cam.pitch = 0.22; cam.manualT = 0; cam.kickP = 0; cam.kickY = 0;
    player.reloadT = 0; player.shootAnimT = 0; player.jumpAnimT = 0; player.bloom = 0; player.gunKick = 0;
    for (const pr of G.proj) scene.remove(pr.mesh); G.proj = [];
    if (NC.Jobs) NC.Jobs.resetActive();
    G.wanted = 0; G.heat = 0; clearPolice();
    G.state = 'play';
    $('wasted').classList.add('hidden');
    $('dmg').classList.remove('on');
    G.dmgFlash = 0;
    snapCamera();
    requestLock();
    notify('已从湘雅医院出院 · 医疗费扣除 15% 现金', '#9fe8ff');
  }

  // ============================================================ 武器系统
  function rebuildPlayerMesh() {
    const old = player.mesh, oldCh = player.ch;
    let m = null, ch = null;
    if (NC.Chars && NC.Chars.ready) {
      ch = NC.Chars.make(NC.Chars.lookFromCfg(player.cfg), 1.8);
      if (ch) { m = ch.holder; if (player.weapon !== 'fist') ch.setWeapon(player.weapon); ch.setGrip(player.weapon === 'fist' ? 'fist' : (player.weapon === 'pistol' ? 'pistol' : 'long')); }
    }
    if (!m) {
      m = NC.makeHuman(Object.assign({}, player.cfg, { gun: player.weapon !== 'fist' }));
      if (player.weapon !== 'fist') NC.setHumanWeapon(m, player.weapon);
    }
    if (old) { m.position.copy(old.position); m.rotation.copy(old.rotation); m.visible = old.visible; scene.remove(old); }
    // 玩家本人保留在反射里（layer 0），与 NPC 的 layer 2 区分
    m.traverse(function (o) { if (o.isMesh) o.layers.set(0); });
    scene.add(m);
    if (oldCh) oldCh.dispose();
    player.mesh = m; player.ch = ch;
    if (ch) ch.play('idle', { fade: 0 });
  }
  function hasWeapon(k) { return k === 'fist' || k === 'pistol' || !!(player.owned && player.owned[k]); }
  function selectWeapon(k) {
    if (!WEAPONS[k]) return;
    if (!hasWeapon(k)) { const nm = WEAPONS[k].name; notify('尚未拥有' + nm + ' · 可前往武装国度购买', '#ffd166'); return; }
    if (player.weapon === k) return;
    player.weapon = k; player.cfg.gun = k !== 'fist';
    player.reloadT = 0; player.shootAnimT = 0; player.bloom = 0; player.gunKick = 0; player.punchT = 0;
    if (player.ch) { player.ch.setWeapon(k === 'fist' ? null : k); player.ch.setGrip(k === 'fist' ? 'fist' : (k === 'pistol' ? 'pistol' : 'long')); }
    else if (k === 'fist') NC.setHumanWeapon(player.mesh, null); else NC.setHumanWeapon(player.mesh, k);
    NC.audio.ui();
    updateWheel();
  }
  function cycleWeapon(dir) {
    const n = WKEYS.length;
    let i = WKEYS.indexOf(player.weapon);
    for (let k = 0; k < n; k++) {
      i = (i + dir + n) % n;
      const key = WKEYS[i];
      if (!hasWeapon(key)) continue;
      selectWeapon(key); return;
    }
  }
  function updateWheel() {
    const el = $('wheel'); if (!el) return;
    const slots = el.querySelectorAll('.wslot');
    for (let i = 0; i < slots.length; i++) {
      const k = slots[i].getAttribute('data-k');
      if (!k) continue;
      const owned = hasWeapon(k);
      slots[i].classList.toggle('sel', k === player.weapon);
      slots[i].style.opacity = owned ? 1 : 0.36;
      const wa = slots[i].querySelector('.wa');
      if (wa) wa.textContent = owned ? (k === 'fist' ? '近战' : player.mag[k] + ' / ' + player.ammo[k]) : '未拥有';
    }
  }
  function toggleWheel(on) {
    G.wheelOpen = !!on;
    $('wheel').classList.toggle('hidden', !G.wheelOpen);
    if (G.wheelOpen) updateWheel();
  }

  // ============================================================ 可进入建筑（入口门面 → 室内场景）
  const _inSave = { x: 0, z: 0, y: 0, yaw: 0, pitch: 0 };
  G.interior = null;
  function nearestDoor() {
    if (insideCell || player.car || !NC.Interiors || !NC.Interiors.doors) return null;
    const D = NC.Interiors.doors; let best = null, bd = 6.8;
    for (let i = 0; i < D.length; i++) {
      const d = D[i], dx = player.x - d.x, dz = player.z - d.z, d2 = dx * dx + dz * dz;
      if (d2 < bd) { bd = d2; best = d; }
    }
    return best;
  }
  function enterInterior(d) {
    if (!d || insideCell || !NC.Interiors) return false;
    const cell = NC.Interiors.cells[d.cell]; if (!cell) return false;
    _inSave.x = player.x; _inSave.z = player.z; _inSave.y = player.y; _inSave.yaw = cam.yaw; _inSave.pitch = cam.pitch;
    insideCell = cell; G.interior = cell;
    cell.group.visible = true;
    if (G.phoneOpen) togglePhone();
    if (G.wheelOpen) toggleWheel(false);
    player.x = cell.entry.x; player.z = cell.entry.z; player.y = 0.035; player.vy = 0; player.speed = 0;
    player.angle = Math.PI; player.aiming = false; player.jump = false; player.punchT = 0;
    player.swimming = false; player.underwater = false;
    cam.yaw = Math.PI; cam.pitch = 0.14; cam.manualT = 0; cam.kickP = 0; cam.kickY = 0;
    snapCamera();
    NC.audio.ui();
    notify('进入「' + cell.name + '」· 走到柜台前按 E 消费，走到门口按 E 离开', cell.css);
    return true;
  }
  function exitInterior(silent) {
    const cell = insideCell; if (!cell) return false;
    cell.group.visible = false;
    insideCell = null; G.interior = null;
    if (player.car) { player.car = null; player.onFoot = true; }
    player.x = _inSave.x; player.z = _inSave.z; player.y = _inSave.y || NC.groundH(player.x, player.z); player.vy = 0; player.aiming = false;
    player.angle = _inSave.yaw; cam.yaw = _inSave.yaw; cam.pitch = _inSave.pitch || 0.2;
    snapCamera();
    if (!silent) { NC.audio.ui(); notify('已离开 · ' + cell.short, '#9fe8ff'); }
    return true;
  }
  function insideProp(cell) {
    const lx = player.x - cell.cx, lz = player.z - cell.cz;
    for (const p of cell.props || []) if (Math.hypot(lx - p.x, lz - p.z) < p.r) return p;
    return null;
  }
  function insideInteract(cell) {
    const lx = player.x - cell.cx, lz = player.z - cell.cz;
    if (lz > cell.RZ - 1.5 && Math.abs(lx) < 1.35) { exitInterior(); return; }
    const prop = insideProp(cell);
    if (prop) {
      if (prop.kind === 'vending') {
        if (player.money < 15) { notify('现金不足 · 饮料 $15', '#ffd166'); return; }
        if (player.hp >= 100) { notify('体力已满，无需购买饮料', '#ffd166'); return; }
        player.money -= 15; player.hp = Math.min(100, player.hp + 25);
        NC.audio.ok(); notify('自动售货机 · 能量饮料 +25 HP（-$15）', '#7dffb2');
      } else if (prop.kind === 'jukebox') {
        G.radio = (G.radio + 1) % RADIO_NAMES.length;
        if (G.radio === 0) G.radio = 1;
        NC.audio.ok(); notify('点唱机 · 正在播放 ' + RADIO_NAMES[G.radio], '#9fe8ff');
      } else if (prop.kind === 'tv') {
        const news = ['湘江风光带夜景灯光秀今晚 20:00 开场', '五一商圈人流如织，注意行车安全', '梅溪湖艺术中心周末有免费展览', '橘子洲周末烟花预告：今晚 21:00'];
        NC.audio.ui(); notify('店内电视 · ' + NC.pick(news), '#ffe08a');
      }
      return;
    }
    const c = cell.counter;
    if (c && Math.hypot(lx - c.x, lz - c.z) < c.r) {
      if (cell.shop) openShop({ kind: cell.shop.kind, name: cell.shop.name });
    }
  }

  // ============================================================ 商店（枪店 / 理发 / 服装）
  const SHOPS = [];
  let shopOpen = null;
  function initShops() {
    const sp = W().spawn || { x: -250, z: 144 };
    const defs = [
      { kind: 'gun', name: '武装国度', color: 0xff7b4a },
      { kind: 'barber', name: '星城理发', color: 0x4fd8ff },
      { kind: 'clothes', name: '潮流服饰', color: 0xff5fa8 },
    ];
    const nearBlk = (NC.nearBlocks ? NC.nearBlocks(sp.x, sp.z, 6, 95) : []).filter(function (b) { return b.hx > 5 && b.hz > 5 && b.hx < 40 && b.hz < 40; });
    for (const d of defs) {
      let q = null;
      for (let t = 0; t < 400 && !q && nearBlk.length; t++) {
        const blk = NC.pick(nearBlk);
        const per = 4 * (blk.hx + blk.hz + PAD * 2);
        const c = blockPoint(blk, NC.rand(0, per), PAD);
        const dd = Math.hypot(c[0] - sp.x, c[1] - sp.z);
        if (dd < 12 || dd > 64) continue;
        if (NC.inWater(c[0], c[1]) || NC.hitAABB(c[0], c[1], 0.9)) continue;
        let ok = true; for (const o of SHOPS) if (Math.hypot(o.x - c[0], o.z - c[1]) < 26) ok = false;
        if (ok) q = c;
      }
      if (!q) continue;
      const mk = makeMarker(d.color); mk.scale.setScalar(0.55);
      mk.position.set(q[0], NC.groundH(q[0], q[1]), q[1]); scene.add(mk);
      SHOPS.push({ kind: d.kind, name: d.name, x: q[0], z: q[1], mark: mk });
      W().addLabel(q[0], q[1], d.name);
    }
  }
  function nearestShop() {
    if (player.car) return null;
    for (const s of SHOPS) if (Math.hypot(s.x - player.x, s.z - player.z) < 3.6) return s;
    return null;
  }
  function openShop(s) {
    shopOpen = s; G.panelOpen = true;
    if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) {} }
    NC.audio.ui(); renderShop();
    $('shop').classList.remove('hidden');
  }
  function closeShop() {
    shopOpen = null; G.panelOpen = false;
    $('shop').classList.add('hidden');
    if (G.state === 'play') requestLock();
  }
  // ============================================================ 任务中心
  function initJobs() {
    if (!NC.Jobs) return;
    NC.Jobs.init({
      G: G, player: player, NC: NC, scene: scene, notify: notify,
      freeSpot: freeSpot, addVehicle: addVehicle, spawnFleePed: spawnFleePed, audio: NC.audio,
      focus: function () { return { x: G.focusX(), z: G.focusZ() }; },
      setMark: function (which, x, z) {
        const m = which === 1 ? deliveryMark : missionMark;
        if (!m) return;
        m.position.set(x, NC.groundH(x, z), z); m.visible = true;
      },
      hideMarks: function () { missionMark.visible = false; deliveryMark.visible = false; },
      startLegacy: function (type) { pickMissionStart(); G.mission.type = type; G.mission.stage = 0; G.mission.cool = 0; },
      cancelLegacy: function () { G.mission.stage = 0; G.mission.cool = 0.8; deliveryMark.visible = false; },
    });
    const jp = $('jobPanel');
    if (jp) jp.addEventListener('click', function (e) {
      const t = e.target;
      if (t.id === 'jobClose') { closeJobBoard(); return; }
      if (t.id === 'jobCancel') { NC.Jobs.cancel(); renderJobBoard(); return; }
      const id = t.getAttribute && t.getAttribute('data-job');
      if (id) { if (NC.Jobs.accept(id)) closeJobBoard(); else renderJobBoard(); }
    });
  }
  function initEvents() {
    if (!NC.Events) return;
    NC.Events.init({
      G: G, player: player, NC: NC, scene: scene, notify: notify,
      freeSpot: freeSpot, dropCash: dropCash, addWanted: addWanted, spawnFleePed: spawnFleePed, addVehicle: addVehicle, audio: NC.audio,
      focus: function () { return { x: G.focusX(), z: G.focusZ() }; },
      setMark: function (which, x, z) {
        const m = which === 1 ? deliveryMark : missionMark;
        if (!m) return;
        m.position.set(x, NC.groundH(x, z), z); m.visible = true;
      },
      hideMarks: function () { missionMark.visible = false; deliveryMark.visible = false; },
    });
  }
  function openJobBoard() {
    if (G.state !== 'play' || G.dialogOpen || !NC.Jobs) return;
    G.panelOpen = true; G.jobBoardOpen = true;
    if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) {} }
    NC.audio.ui(); renderJobBoard();
    $('jobBoard').classList.remove('hidden');
  }
  function closeJobBoard() {
    G.jobBoardOpen = false; G.panelOpen = false;
    $('jobBoard').classList.add('hidden');
    if (G.state === 'play') requestLock();
  }
  function renderJobBoard() {
    const el = $('jobPanel'); if (!el || !NC.Jobs) return;
    const P = NC.Jobs.P, act = NC.Jobs.active();
    let h = '<h3>任务中心 <span style="font-size:12px;color:#8be9ff">J 关闭</span></h3>';
    h += '<div class="psub">完成差事与地标玩法获得现金、声望与经验，升级解锁新任务与小弟上限</div>';
    h += '<div class="jstats"><span>等级 Lv.' + P.level + '</span><span>经验 ' + P.xp + ' / ' + NC.Jobs.xpNeed(P.level) + '</span><span>声望 ' + P.rep + '</span><span>完成 ' + P.completed + ' / 失败 ' + P.failed + '</span></div>';
    if (NC.Events) {
      const bk = Object.keys(P.best || {});
      h += '<div class="jstats" style="gap:10px"><span>城市收集 ' + NC.Events.collectCount() + ' / ' + NC.Events.collectTotal() + '</span><span>街头事件 ' + NC.Events.P.eventsDone + '</span><span>竞速纪录 ' + bk.length + (bk.length ? '（' + bk.slice(0, 2).join('、') + '）' : '') + '</span></div>';
    }
    if (act) {
      h += '<div class="jitem" style="background:rgba(255,216,74,0.12)"><div><div class="jname">当前任务 · ' + act.def.name + '</div><div class="jmeta">' + (act.text || '') + '</div></div><button id="jobCancel" style="background:#ff8b6b">取消</button></div>';
    }
    for (const d of NC.Jobs.list()) {
      const best = P.best[d.name] ? ' · 最佳 ' + P.best[d.name] + 's' : '';
      h += '<div class="jitem"><div><div class="jname">' + d.name + '</div><div class="jmeta"><span class="jtag">' + d.cat + '</span>' + d.desc + ' · $' + d.pay + ' · 经验 +' + d.xp + (d.dist ? ' · ' + d.dist + 'm' : '') + (d.done ? ' · 已完成 ' + d.done + ' 次' : '') + best + '</div></div><button data-job="' + d.id + '"' + (!d.unlocked || act ? ' disabled' : '') + '>' + (!d.unlocked ? 'Lv.' + d.lv + ' 解锁' : '接单') + '</button></div>';
    }
    h += '<button class="pclose" id="jobClose">关闭</button>';
    el.innerHTML = h;
  }
  // ============================================================ 车库 / 改装 / 房产 / 存档
  let econTab = 'garage', econSel = 0;
  function initEconomy() {
    if (!NC.Economy) return;
    NC.Economy.init({
      G: G, player: player, cam: cam, NC: NC, scene: scene, Env: NC.Env, notify: notify,
      freeSpot: freeSpot, addVehicle: addVehicle, removeVehicle: removeVehicle,
      exitCar: exitCar, clearPolice: clearPolice, snapCamera: snapCamera, selectWeapon: selectWeapon,
      audio: NC.audio,
      focus: function () { return { x: G.focusX(), z: G.focusZ() }; },
    });
    const el = $('econPanel');
    if (el) el.addEventListener('click', function (e) {
      const t = e.target, E = NC.Economy;
      if (!t || !t.getAttribute) return;
      if (t.id === 'econClose') { closeEconBoard(); return; }
      const tab = t.getAttribute('data-etab');
      if (tab) { econTab = tab; renderEconBoard(); NC.audio.ui(); return; }
      const car = t.getAttribute('data-ecar');
      if (car) { econSel = parseInt(car, 10); renderEconBoard(); NC.audio.ui(); return; }
      if (t.id === 'econPark') {
        if (E.addCurrentCar()) { econSel = E.P.cars.length ? E.P.cars[E.P.cars.length - 1].id : 0; renderEconBoard(); }
        return;
      }
      const sum = t.getAttribute('data-summon');
      if (sum) { if (E.summon(parseInt(sum, 10))) closeEconBoard(); return; }
      const sel = t.getAttribute('data-sell');
      if (sel) { E.sell(parseInt(sel, 10)); renderEconBoard(); return; }
      const upg = t.getAttribute('data-upg');
      if (upg) { E.upgrade(econSel, upg); renderEconBoard(); return; }
      if (t.id === 'econRepair') { E.repair(econSel); renderEconBoard(); return; }
      const buy = t.getAttribute('data-buyhouse');
      if (buy) { E.buyHouse(parseInt(buy, 10)); renderEconBoard(); return; }
      if (t.id === 'econHome') { if (E.teleportHome()) closeEconBoard(); return; }
      if (t.id === 'econRest') { if (E.rest()) closeEconBoard(); return; }
      if (t.id === 'econSave') { E.save(); renderEconBoard(); return; }
      if (t.id === 'econLoad') { if (E.load()) closeEconBoard(); return; }
    });
  }
  function openEconBoard(tab) {
    if (G.state !== 'play' || G.dialogOpen || !NC.Economy) return;
    if (tab) econTab = tab;
    NC.Economy.syncCurrent();
    G.panelOpen = true; G.econOpen = true;
    if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) {} }
    NC.audio.ui(); renderEconBoard();
    $('econBoard').classList.remove('hidden');
  }
  function closeEconBoard() {
    G.econOpen = false; G.panelOpen = false;
    $('econBoard').classList.add('hidden');
    if (G.state === 'play') requestLock();
  }
  function renderEconBoard() {
    const el = $('econPanel'); if (!el || !NC.Economy) return;
    const E = NC.Economy, P = E.P;
    if (!P.cars.some(c => c.id === econSel)) econSel = P.cars.length ? P.cars[0].id : 0;
    const tabs = [['garage', '车库'], ['tune', '改装维修'], ['house', '房产'], ['ach', '成就'], ['save', '存档']];
    const tag = (ok, txt) => '<span class="jtag ' + (ok ? 'ok' : 'no') + '">' + txt + '</span>';
    let h = '<h3>资产与车库 <span style="font-size:12px;color:#8be9ff">L 关闭</span></h3>';
    h += '<div class="psub">现金 $' + player.money.toLocaleString('en-US') + ' · 车库 ' + P.cars.length + ' / 5 · ' + (P.house >= 0 ? E.HOUSES[P.house].name : '暂无房产') + '</div>';
    h += '<div class="etabs">';
    for (const t of tabs) h += '<button class="etab' + (econTab === t[0] ? ' on' : '') + '" data-etab="' + t[0] + '">' + t[1] + '</button>';
    h += '</div>';

    if (econTab === 'garage') {
      const canPark = player.car && !player.car.dead && player.car.driver === 'player';
      h += '<div class="jbig"><div><div class="jname">停放当前车辆</div><div class="jmeta">把正在驾驶的车存入车库，可随时召唤与改装</div></div><button id="econPark"' + (!canPark || P.cars.length >= 5 ? ' disabled' : '') + '>' + (P.cars.length >= 5 ? '车库已满' : '存入车库') + '</button></div>';
      if (!P.cars.length) h += '<div class="jmeta">车库为空</div>';
      for (const c of P.cars) {
        const S = NC.CAR_SPECS[c.type] || NC.CAR_SPECS.sedan;
        const hpPct = Math.max(0, Math.round(c.hp / Math.max(1, c.maxHp) * 100));
        const out = G.vehicles.some(v => !v.dead && v.garageId === c.id);
        h += '<div class="jitem"><div><div class="jname">#' + c.id + ' ' + S.name + (out ? ' · 已召唤在城中' : '') + '</div><div class="jmeta">'
          + tag(c.upg.paint, '个性喷漆') + tag(c.upg.rims, '定制轮毂') + tag(c.upg.tires, '高性能胎') + tag(c.upg.nitro, '氮气') + tag(c.upg.engine, '引擎强化') + tag(c.upg.armor, '防弹装甲')
          + '<br>车况 ' + hpPct + '%（' + Math.round(c.hp) + ' / ' + Math.round(c.maxHp) + '）</div></div>'
          + '<div class="ebtns"><button data-summon="' + c.id + '"' + (player.car || out ? ' disabled' : '') + '>召唤</button><button class="warn" data-sell="' + c.id + '"' + (P.cars.length <= 1 || (out && player.car && player.car.garageId === c.id) ? ' disabled' : '') + '>出售</button></div></div>';
      }
    } else if (econTab === 'tune') {
      const c = P.cars.find(x => x.id === econSel);
      if (!c) h += '<div class="jmeta">车库里没有车辆</div>';
      else {
        h += '<div class="jstats" style="gap:6px;flex-wrap:wrap">';
        for (const v of P.cars) h += '<button class="etab' + (v.id === econSel ? ' on' : '') + '" style="flex:none;padding:5px 11px" data-ecar="' + v.id + '">#' + v.id + ' ' + (NC.CAR_SPECS[v.type] || NC.CAR_SPECS.sedan).name + '</button>';
        h += '</div>';
        const rows = [
          ['paint', '个性喷漆', '随机换一款专属霓虹车漆', E.priceUpgrade('paint'), !!c.upg.paint],
          ['rims', '定制轮毂', '金 / 银铬 / 竞速红 / 哑光黑轮毂，可重复更换', E.priceUpgrade('rims'), false],
          ['tires', '高性能轮胎', '抓地力 +28%，过弯更稳', E.priceUpgrade('tires'), !!c.upg.tires],
          ['nitro', '氮气加速', '极速 +16%，加速 +22%', E.priceUpgrade('nitro'), !!c.upg.nitro],
          ['engine', '引擎强化', '极速 +9%，加速 +12%', E.priceUpgrade('engine'), !!c.upg.engine],
          ['armor', '防弹装甲', '耐久 +55%，抗撞抗枪击', E.priceUpgrade('armor'), !!c.upg.armor],
        ];
        for (const r of rows) {
          const lbl = r[4] ? '已安装' : (r[0] === 'rims' && c.upg.rims ? '更换' : '安装');
          h += '<div class="jitem"><div><div class="jname">' + r[1] + '</div><div class="jmeta">' + r[2] + ' · $' + r[3] + '</div></div><button data-upg="' + r[0] + '"' + (r[4] || player.money < r[3] ? ' disabled' : '') + '>' + lbl + '</button></div>';
        }
        const rc = E.priceRepair(c);
        h += '<div class="jitem"><div><div class="jname">全车维修</div><div class="jmeta">当前车况 ' + Math.round(c.hp) + ' / ' + Math.round(c.maxHp) + ' · ' + (rc > 0 ? '$' + rc : '无需维修') + '</div></div><button id="econRepair"' + (rc <= 0 || player.money < rc ? ' disabled' : '') + '>维修</button></div>';
      }
    } else if (econTab === 'house') {
      for (let i = 0; i < E.HOUSES.length; i++) {
        const hs = E.HOUSES[i], own = P.house === i;
        h += '<div class="jitem"><div><div class="jname">' + hs.name + (own ? ' · 已拥有' : '') + '</div><div class="jmeta">' + hs.desc + ' · ' + (own ? '休息回满体力并消除通缉' : '$' + hs.price.toLocaleString('en-US')) + '</div></div>'
          + (own ? '<div class="ebtns"><button id="econHome">传送</button><button id="econRest" class="alt">休息 · 存档</button></div>'
            : '<button data-buyhouse="' + i + '"' + (player.money < hs.price ? ' disabled' : '') + '>购买</button>') + '</div>';
      }
      h += '<div class="jmeta">拥有房产后，随时可在此页传送回家或「休息 · 存档」（体力回满、消除通缉、时间 +6 小时、自动存档），且每 75 秒自动到账房租（$' + (E.RENTS || [90, 190, 300]).join(' / $') + '）。</div>';
    } else if (econTab === 'ach') {
      if (NC.Life) {
        h += '<div class="jstats"><span>已解锁 ' + NC.Life.count() + ' / ' + NC.Life.ACH.length + '</span><span>拍照 ' + NC.Life.P.photoCount + ' 次</span><span>驾驶里程 ' + (NC.Life.P.driveDist / 1000).toFixed(2) + ' km</span></div>';
        for (const a of NC.Life.ACH) {
          const ok = !!NC.Life.P.a[a.id];
          h += '<div class="jitem" style="align-items:center"><div><div class="jname">' + a.name + '</div><div class="jmeta">' + a.desc + ' · 奖励 $' + a.reward + ' / 经验 +' + a.xp + '</div></div><span class="jtag ' + (ok ? 'ok' : 'no') + '" style="padding:5px 11px">' + (ok ? '已达成' : '未达成') + '</span></div>';
        }
      } else h += '<div class="jmeta">成就模块未加载</div>';
    } else {
      const st = NC.Story && NC.Story.info ? NC.Story.info() : null;
      h += '<div class="jmeta" style="line-height:1.7;margin-bottom:10px">本地自动存档：每 45 秒静默保存现金、位置、武器、任务等级、收集进度、车库与房产。'
        + (st ? '<br>主线进度：' + (st.chapter || '未开始') + (st.done ? '（已完结）' : '') : '') + '</div>';
      h += '<div class="jbig"><div><div class="jname">立即保存进度</div><div class="jmeta">之后可从主菜单点击「继续存档」回到此刻</div></div><button id="econSave">保存</button></div>';
      h += '<div class="jbig" style="background:rgba(255,216,74,0.08);border-color:rgba(255,216,74,0.3)"><div><div class="jname">读取上次存档</div><div class="jmeta">将覆盖当前未保存的进度</div></div><button id="econLoad"' + (E.hasSave() ? '' : ' disabled') + '>读档</button></div>';
    }
    h += '<button class="pclose" id="econClose">关闭</button>';
    el.innerHTML = h;
  }
  // ============================================================ 核心地标玩法 / 地标地图
  function initLandmarks() {
    if (!NC.Landmarks) return;
    NC.Landmarks.init({
      G: G, player: player, cam: cam, camera: camera, NC: NC, scene: scene, notify: notify,
      audio: NC.audio, freeSpot: freeSpot, exitCar: exitCar, clearPolice: clearPolice,
      snapCamera: snapCamera,
      setBusy: function () { return !!G.dialogOpen || !!(NC.Story && NC.Story.active()); },
    });
    const el = $('lmPanel');
    if (el) el.addEventListener('click', function (e) {
      const t = e.target; if (!t || !t.getAttribute) return;
      if (t.id === 'lmClose') { closeLandmarkBoard(); return; }
      const go = t.getAttribute('data-lmgo');
      if (go) {
        const fee = t.getAttribute('data-lmfee') ? parseInt(t.getAttribute('data-lmfee'), 10) : 80;
        if (player.money < fee) { notify('现金不足 · 快速前往需要 $' + fee, '#ff8b6b'); return; }
        if (NC.Landmarks.teleportTo(go)) { player.money -= fee; closeLandmarkBoard(); }
      }
    });
  }
  function openLandmarkBoard() {
    if (G.state !== 'play' || G.dialogOpen || !NC.Landmarks) return;
    G.panelOpen = true; G.lmBoardOpen = true;
    if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) {} }
    NC.audio.ui(); renderLandmarkBoard();
    $('lmBoard').classList.remove('hidden');
  }
  function closeLandmarkBoard() {
    G.lmBoardOpen = false; G.panelOpen = false;
    $('lmBoard').classList.add('hidden');
    if (G.state === 'play') requestLock();
  }
  function renderLandmarkBoard() {
    const el = $('lmPanel'); if (!el || !NC.Landmarks) return;
    const L = NC.Landmarks, fx = G.focusX(), fz = G.focusZ();
    let done = 0;
    for (const d of L.DEFS) if (d.kind !== 'service' && L.P.done[d.id]) done++;
    let h = '<h3>长沙地标地图 <span style="font-size:12px;color:#8be9ff">M 关闭</span></h3>';
    h += '<div class="psub">走近地标光柱按 K 参与专属玩法 · 也可付费快速前往</div>';
    h += '<div class="jstats"><span>现金 $' + player.money.toLocaleString('en-US') + '</span><span>地标体验 ' + done + ' / 7</span><span>提示：光柱变暗表示冷却中</span></div>';
    for (const s of L.spots()) {
      const d = s.def, dist = Math.round(Math.hypot(s.x - fx, s.z - fz));
      const cd = Math.ceil(L.cdLeft(d.id)), fee = d.kind === 'service' ? 40 : 80;
      const n = L.P.done[d.id] || 0;
      h += '<div class="jitem"><div><div class="jname"><span class="jtag">' + (d.kind === 'service' ? '城市服务' : '地标玩法') + '</span>' + d.name + (n ? ' · 已体验 ' + n + ' 次' : '') + '</div>'
        + '<div class="jmeta">' + d.desc + (d.pay ? ' · 奖励 $' + d.pay + ' / 经验 +' + d.xp : '') + ' · 距离 ' + dist + ' 米' + (cd > 0 ? ' · 冷却 ' + cd + 's' : '') + '</div></div>'
        + '<button data-lmgo="' + d.id + '" data-lmfee="' + fee + '"' + (player.money < fee || (NC.Story && NC.Story.active()) ? ' disabled' : '') + '>前往 $' + fee + '</button></div>';
    }
    h += '<button class="pclose" id="lmClose">关闭</button>';
    el.innerHTML = h;
  }
  // ============================================================ 世界生态与成就
  function initLife() {
    if (!NC.Life) return;
    NC.Life.init({
      G: G, player: player, NC: NC, scene: scene, notify: notify, audio: NC.audio,
      freeSpot: freeSpot, spawnTraffic: function (init) { return spawnTraffic(init); },
    });
  }
  // ============================================================ 拍照模式（O 键）
  let photoSt = null;
  function togglePhoto() {
    if (G.state !== 'play' || G.dialogOpen) return;
    if (NC.Landmarks && NC.Landmarks.cinematic()) return;
    G.photoMode = !G.photoMode;
    if (G.photoMode) {
      if (G.panelOpen) { if (G.jobBoardOpen) closeJobBoard(); else if (G.econOpen) closeEconBoard(); else if (G.lmBoardOpen) closeLandmarkBoard(); }
      if (G.wheelOpen) toggleWheel(false);
      if (G.phoneOpen) togglePhone();
      if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) {} }
      const f = G.focusX(), fz = G.focusZ();
      photoSt = { yaw: cam.yaw + Math.PI * 0.85, dist: 9.5, height: 2.6, fov: camera.fov, tx: f, tz: fz, ty: (NC.groundH(f, fz) || 0) + 1.5, shot: false };
      $('hud').classList.add('hidden');
      $('photoBar').classList.remove('hidden');
      I.mouse.left = false; I.mouse.dx = 0; I.mouse.dy = 0;
      NC.audio.ui();
    } else {
      $('hud').classList.remove('hidden');
      $('photoBar').classList.add('hidden');
      camera.fov = 62; camera.updateProjectionMatrix();
      snapCamera();
      I.mouse.dx = 0; I.mouse.dy = 0;
      requestLock();
    }
  }
  function updatePhoto(dt) {
    const st = photoSt; if (!st) return;
    const f = G.focusX(), fz = G.focusZ();
    st.tx = st.tx + (f - st.tx) * Math.min(1, dt * 8); st.tz = st.tz + (fz - st.tz) * Math.min(1, dt * 8);
    st.ty = (NC.groundH(st.tx, st.tz) || 0) + 1.5;
    if (I.keys.KeyA || I.keys.ArrowLeft) st.yaw += 1.5 * dt;
    if (I.keys.KeyD || I.keys.ArrowRight) st.yaw -= 1.5 * dt;
    if (I.keys.KeyW || I.keys.ArrowUp) st.dist = Math.max(2.5, st.dist - 10 * dt);
    if (I.keys.KeyS || I.keys.ArrowDown) st.dist = Math.min(160, st.dist + 10 * dt);
    if (I.keys.KeyQ) st.height = Math.max(0.4, st.height - 6 * dt);
    if (I.keys.KeyE) st.height = Math.min(140, st.height + 6 * dt);
    if (I.mouse.left) { st.yaw -= I.mouse.dx * 0.005; st.height = Math.max(0.4, st.height + I.mouse.dy * 0.03); }
    I.mouse.dx = 0; I.mouse.dy = 0;
    const cx = st.tx + Math.sin(st.yaw) * st.dist, cz = st.tz + Math.cos(st.yaw) * st.dist, cy = st.ty + st.height;
    camera.position.set(cx, cy, cz);
    camera.lookAt(st.tx, st.ty, st.tz);
    camera.fov += (st.fov - camera.fov) * Math.min(1, dt * 12);
    camera.updateProjectionMatrix();
    syncSun();
    NC.particles.update(dt);
    if (NC.Fireworks) NC.Fireworks.update(dt);
    if (!G.holdRender) renderFrame(dt);
    if (st.shot) {
      st.shot = false;
      try {
        const c = document.createElement('canvas');
        c.width = renderer.domElement.width; c.height = renderer.domElement.height;
        c.getContext('2d').drawImage(renderer.domElement, 0, 0);
        const url = c.toDataURL('image/png');
        const a = document.createElement('a');
        const d = new Date();
        a.href = url; a.download = 'xingcheng-photo-' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-' + ('0' + d.getHours()).slice(-2) + ('0' + d.getMinutes()).slice(-2) + ('0' + d.getSeconds()).slice(-2) + '.png';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        const fl = $('photoFlash');
        if (fl) { fl.style.opacity = '0.85'; setTimeout(function () { fl.style.opacity = '0'; }, 110); }
        if (NC.Life && NC.Life.photoDone) NC.Life.photoDone();
        NC.audio.cash();
        if ($('photoTip')) $('photoTip').textContent = '已保存照片到下载目录 · 共拍摄 ' + (NC.Life ? NC.Life.P.photoCount : 1) + ' 张';
      } catch (e) { if ($('photoTip')) $('photoTip').textContent = '保存失败：' + e.message; }
    }
  }
  function renderShop() {
    const s = shopOpen; if (!s) return;
    let items = [];
    if (s.kind === 'gun') {
      items = [
        { t: '手枪弹药 ×24', d: '9mm 通用弹药（备用弹）', p: 60, ok: player.ammo.pistol < 120, fn: () => { player.ammo.pistol = Math.min(120, player.ammo.pistol + 24); } },
        { t: '冲锋枪 + 60 发', d: '全自动 · 高射速压制', p: 450, ok: !player.owned.smg, fn: () => { player.owned.smg = true; player.mag.smg = 30; player.ammo.smg = 30; selectWeapon('smg'); } },
        { t: '霰弹枪 + 24 发', d: '近距离一发入魂', p: 700, ok: !player.owned.shotgun, fn: () => { player.owned.shotgun = true; player.mag.shotgun = 6; player.ammo.shotgun = 18; selectWeapon('shotgun'); } },
        { t: '冲锋枪弹药 ×60', d: '', p: 90, ok: player.owned.smg && player.ammo.smg < 180, fn: () => { player.ammo.smg = Math.min(180, player.ammo.smg + 60); } },
        { t: '霰弹 ×12', d: '', p: 80, ok: player.owned.shotgun && player.ammo.shotgun < 60, fn: () => { player.ammo.shotgun = Math.min(60, player.ammo.shotgun + 12); } },
        { t: '火箭筒 + 2 发', d: 'RPG · 范围爆炸 · 一发掀翻车队', p: 1500, ok: !player.owned.rpg, fn: () => { player.owned.rpg = true; player.mag.rpg = 1; player.ammo.rpg = 1; selectWeapon('rpg'); } },
        { t: '火箭弹 ×2', d: '高爆战斗部', p: 140, ok: player.owned.rpg && player.ammo.rpg < 10, fn: () => { player.ammo.rpg = Math.min(10, player.ammo.rpg + 2); } },
        { t: '手榴弹 ×3', d: '延时 2.2 秒 · 范围杀伤', p: 180, ok: player.mag.grenade + player.ammo.grenade === 0, fn: () => { player.owned.grenade = true; player.mag.grenade = 3; } },
        { t: '手榴弹 ×5', d: '', p: 260, ok: player.owned.grenade && player.ammo.grenade < 12, fn: () => { player.ammo.grenade = Math.min(12, player.ammo.grenade + 5); } },
      ];
    } else if (s.kind === 'store' || s.kind === 'noodle' || s.kind === 'bar' || s.kind === 'netcafe' || s.kind === 'lobby') {
      // 可进入店铺：吃喝 / 休息回血
      const heal = (hp) => function () { player.hp = Math.min(100, player.hp + hp); };
      const full = player.hp < 100;
      if (s.kind === 'store') items = [
        { t: '急救包', d: '立即恢复 50 点生命', p: 35, ok: full, fn: heal(50) },
        { t: '能量饮料', d: '恢复 25 点生命 · 提神醒脑', p: 12, ok: full, fn: heal(25) },
        { t: '零食（臭豆腐味）', d: '恢复 15 点生命', p: 8, ok: full, fn: heal(15) },
      ];
      else if (s.kind === 'noodle') items = [
        { t: '老长沙肉丝粉', d: '恢复 40 点生命', p: 15, ok: full, fn: heal(40) },
        { t: '臭豆腐', d: '恢复 20 点生命', p: 10, ok: full, fn: heal(20) },
        { t: '糖油粑粑', d: '恢复 15 点生命', p: 8, ok: full, fn: heal(15) },
        { t: '口味虾（大份）', d: '回满生命', p: 68, ok: full, fn: heal(100) },
      ];
      else if (s.kind === 'bar') items = [
        { t: '冰啤酒', d: '恢复 10 点生命', p: 18, ok: full, fn: heal(10) },
        { t: '特调鸡尾酒', d: '恢复 20 点生命', p: 35, ok: full, fn: heal(20) },
        { t: '威士忌（单杯）', d: '恢复 30 点生命', p: 55, ok: full, fn: heal(30) },
      ];
      else if (s.kind === 'netcafe') items = [
        { t: '上机 2 小时', d: '恢复 30 点生命 · 打两把游戏', p: 10, ok: full, fn: heal(30) },
        { t: '包夜套餐', d: '回满生命', p: 28, ok: full, fn: heal(100) },
        { t: '冰可乐', d: '恢复 15 点生命', p: 6, ok: full, fn: heal(15) },
      ];
      else items = [
        { t: '大堂沙发休息', d: '免费 · 回满生命', p: 0, ok: full, fn: heal(100) },
        { t: '咨询租房', d: '五一商圈精装公寓 · 月租 $2800 起', p: 0, ok: true, fn: function () {} },
      ];
    } else {
      const outs = (NC.Chars && NC.Chars.OUTFITS) || [];
      const male = ['RPM_Male_02', 'RPM_Male_01', 'RPM_Male_03', 'RPM_Male_04', 'RPM_Male_05', 'RPM_Male_06', 'Male_Adult_12', 'Male_Adult_13', 'Business_Male_03', 'Medical_Male_01'];
      const female = ['SF_Urban', 'SF_Nova', 'SF_College', 'SF_Arianna', 'SF_Beach', 'SF_Fit',
        'RPM_Female_01', 'RPM_Female_02', 'Female_Adult_01', 'Female_Adult_13', 'Female_Adult_08'];
      const ids = s.kind === 'barber' ? male : female.concat(['Male_Adult_08', 'Male_Adult_10']);
      // 6 个都市夏日扫描角色免费试穿，进店即可直接切换
      const prices = s.kind === 'barber' ? [0, 80, 90, 100, 180, 200, 40, 90, 150, 160] : [0, 0, 0, 0, 0, 0, 200, 220, 160, 200, 180, 80, 90];
      for (let i = 0; i < ids.length; i++) {
        const o = outs.filter(function (x) { return x.id === ids[i]; })[0];
        if (!o) continue;
        (function (o, p) {
          items.push({ t: o.name, d: o.desc, p: p, ok: player.cfg.model !== o.id, fn: function () { player.cfg.model = o.id; } });
        })(o, prices[i] === undefined ? 100 : prices[i]);
      }
    }
    window.__shopItems = items;
    let html = '<h3>' + s.name + '</h3><div class="psub">现金 $' + player.money.toLocaleString('en-US') + ' · 点击购买即时生效</div>';
    for (let i = 0; i < items.length; i++) {
      const it = items[i], can = it.ok && player.money >= it.p;
      html += '<div class="pitem"><div><div>' + it.t + '</div>' + (it.d ? '<div style="font-size:11px;opacity:.55">' + it.d + '</div>' : '') + '</div><button data-i="' + i + '" ' + (can ? '' : 'disabled') + '>$' + it.p + '</button></div>';
    }
    html += '<button class="pclose" id="shopClose">关闭 (ESC)</button>';
    $('shopPanel').innerHTML = html;
  }

  // ============================================================ 手机 / 电台
  function togglePhone() {
    G.phoneOpen = !G.phoneOpen;
    $('phone').classList.toggle('hidden', !G.phoneOpen);
    if (G.phoneOpen) { updatePhone(); NC.audio.ui(); }
  }
  function updatePhone() {
    const mins = Math.floor(19 * 60 + 30 + G.time);
    const hh = ('0' + (Math.floor(mins / 60) % 24)).slice(-2), mm = ('0' + (mins % 60)).slice(-2);
    $('phoneClock').textContent = hh + ':' + mm;
    $('phoneDist').textContent = districtName(G.focusX(), G.focusZ());
    $('phoneWanted').textContent = G.wanted > 0 ? '★'.repeat(G.wanted) : '无';
    $('phoneCash').textContent = '$' + player.money.toLocaleString('en-US');
    $('phoneWeapon').textContent = WEAPONS[player.weapon].name + (player.weapon === 'fist' ? '' : ' · ' + player.mag[player.weapon] + '/' + player.ammo[player.weapon]);
    if ($('phoneHomies')) { const hn = G.peds.filter(p => p.homie && !p.dead).length; $('phoneHomies').textContent = hn + ' / ' + (NC.Jobs ? NC.Jobs.homieCap() : 4) + (hn ? (G.homieMode === 'hold' ? ' · 驻守' : ' · 跟随') : ''); }
    if (NC.Jobs && $('phoneLevel')) $('phoneLevel').textContent = 'Lv.' + NC.Jobs.level() + ' · ' + NC.Jobs.rep();
    if (NC.Events && $('phoneCollect')) $('phoneCollect').textContent = NC.Events.collectCount() + ' / ' + NC.Events.collectTotal();
    if (NC.Economy && $('phoneAsset')) $('phoneAsset').textContent = '车库 ' + NC.Economy.P.cars.length + ' · ' + (NC.Economy.P.house >= 0 ? NC.Economy.HOUSES[NC.Economy.P.house].name.split(' · ')[0] : '无房产');
    if (NC.Landmarks && $('phoneLm')) {
      let n = 0;
      for (const d of NC.Landmarks.DEFS) if (d.kind !== 'service' && NC.Landmarks.P.done[d.id]) n++;
      $('phoneLm').textContent = n + ' / 7';
    }
    if (NC.Life && $('phoneAch')) $('phoneAch').textContent = NC.Life.count() + ' / ' + NC.Life.ACH.length;
    if (NC.Jobs && $('phoneJob')) {
      const jh = NC.Jobs.hud(), aj = NC.Jobs.active();
      $('phoneJob').textContent = jh ? jh.name + ' · ' + jh.text : (aj ? aj.def.name : '自由模式 · 按 J 接单');
    }
    $('phoneRadio').textContent = G.radio > 0 ? RADIO_NAMES[G.radio] : '关闭';
    if (NC.Story && $('phoneChapter')) {
      const si = NC.Story.info();
      $('phoneChapter').textContent = si.chapter || '—';
      $('phoneObj').textContent = si.objective || '—';
    }
  }
  function cycleRadio(dir) {
    if (!player.car) { notify('上车后才能听电台', '#ffd166'); return; }
    G.radio = (G.radio + dir + RADIO_NAMES.length) % RADIO_NAMES.length;
    notify(G.radio > 0 ? '♪ ' + RADIO_NAMES[G.radio] : '电台已关闭', '#8be9ff');
    NC.audio.ui();
  }

  // ============================================================ 警用直升机（4 星以上）
  function makeHeli() {
    const g = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.42, metalness: 0.5 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.25, 14, 10), dark); body.scale.set(1, 0.85, 1.7); g.add(body);
    const cab = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 8), new THREE.MeshStandardMaterial({ color: 0x0d1c2c, roughness: 0.08, metalness: 0.9, envMapIntensity: 1.3 }));
    cab.scale.set(0.9, 0.8, 1.2); cab.position.set(0, 0.25, 0.85); g.add(cab);
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 4.6, 8), dark); boom.rotation.x = Math.PI / 2; boom.position.set(0, 0.25, -3.2); g.add(boom);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.2, 0.8), dark); fin.position.set(0, 0.8, -5.3); g.add(fin);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.5, 6), dark); mast.position.set(0, 1.15, 0); g.add(mast);
    const rotor = new THREE.Group(); rotor.position.set(0, 1.42, 0);
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 5.6), dark); b.rotation.y = i * Math.PI / 4; rotor.add(b); }
    g.add(rotor);
    const trotor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.3, 0.12), dark); trotor.position.set(0.22, 0.8, -5.3); g.add(trotor);
    for (const sx of [-1, 1]) {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 6), dark); skid.rotation.x = Math.PI / 2; skid.position.set(sx * 0.8, -0.95, 0.1); g.add(skid);
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.06), dark); strut.position.set(sx * 0.7, -0.7, 0.3); g.add(strut);
    }
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 0.3), new THREE.MeshBasicMaterial({ color: 0x2a4696, toneMapped: false })); strip.position.set(0, -0.45, 0.2); g.add(strip);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(5.5, 26, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, toneMapped: false }));
    cone.position.set(0, -13.2, 0); g.add(cone);
    g.userData = { rotor: rotor, trotor: trotor, cone: cone };
    return g;
  }
  function updateHeli(dt) {
    if (G.wanted < 4 || G.state === 'menu') {
      if (G.heli) { scene.remove(G.heli.mesh); G.heli = null; }
      return;
    }
    if (!G.heli) {
      G.heli = { mesh: makeHeli(), ang: Math.random() * 6.28, shootT: 2.5, x: G.focusX(), z: G.focusZ() - 60, y: 30 };
      scene.add(G.heli.mesh);
      notify('警用直升机出动！', '#ff8b6b');
    }
    const h = G.heli, fx = G.focusX(), fz = G.focusZ();
    h.ang += dt * 0.42;
    const tx = fx + Math.sin(h.ang) * 34, tz = fz + Math.cos(h.ang) * 34;
    h.x += (tx - h.x) * Math.min(1, dt * 0.9); h.z += (tz - h.z) * Math.min(1, dt * 0.9);
    h.y = 27 + Math.sin(G.time * 1.3) * 1.5;
    const m = h.mesh; m.position.set(h.x, h.y, h.z);
    m.rotation.y = Math.atan2(fx - h.x, fz - h.z); m.rotation.x = 0.12;
    m.userData.rotor.rotation.y += dt * 26; m.userData.trotor.rotation.x += dt * 30;
    h.shootT -= dt;
    if (h.shootT <= 0 && G.state === 'play') {
      h.shootT = NC.rand(1.5, 2.6);
      copShoot(h.x + NC.rand(-1.5, 1.5), h.y - 1.5, h.z + NC.rand(-1.5, 1.5), 0.16);
    }
    // 5 星以上：直升机索降特种兵
    if (G.wanted >= 5 && G.state === 'play') {
      G.dropT -= dt;
      if (G.dropT <= 0) {
        G.dropT = 14;
        const dropping = G.peds.filter(p => !p.dead && p.drop).length;
        if (dropping < 4) {
          let n = 0;
          for (let i = 0; i < 2; i++) {
            const qx = h.x + NC.rand(-2.5, 2.5), qz = h.z + NC.rand(-2.5, 2.5);
            if (NC.hitAABB(qx, qz, 0.6) || NC.inWater(qx, qz)) continue;
            const p = spawnMil(qx, qz, false);
            if (!p) continue;
            const gh = NC.groundH(qx, qz);
            p.drop = { h: Math.max(0, h.y - 2.4 - gh) };
            p.mesh.position.y = gh + p.drop.h;
            if (p.ch) p.ch.play('jumpAir', { once: true, fade: 0.06, speed: 1.1 });
            n++;
          }
          if (n) notify('直升机索降 · 特种部队空降！', '#ff8b6b');
        }
      }
    }
    // 索降落地（在 updatePeds 之后执行，直接覆盖高度）
    for (const p of G.peds) {
      if (p.dead || !p.drop) continue;
      const gh = NC.groundH(p.x, p.z);
      p.drop.h = Math.max(0, p.drop.h - dt * (11 + (h.y - gh) * 0.4));
      p.mesh.position.y = gh + p.drop.h;
      if (p.drop.h <= 0.02) {
        p.drop = null;
        if (p.ch) p.ch.play('land', { once: true, restart: true, fade: 0.06, speed: 1.7 });
      }
    }
  }

  // ============================================================ 上下车
  function toggleCar() {
    if (player.onFoot) {
      let best = null, bd = 4.8;
      for (const v of G.vehicles) {
        if (v.dead) continue;
        const d = Math.hypot(v.x - player.x, v.z - player.z);
        if (d < bd) { bd = d; best = v; }
      }
      if (!best) { notify('附近没有可上的车', '#ffd166'); return; }
      if (best.driver === 'traffic' || best.driver === 'police' || best.driver === 'army') {
        const wasArmy = best.driver === 'army' || !!best.spec.tank;
        spawnFleePed(best.x + Math.cos(best.angle) * 2.4, best.z - Math.sin(best.angle) * 2.4);
        best.driver = 'player'; best.ai = null;
        addWanted(wasArmy ? 2 : 1);
        notify(best.spec.tank ? '抢下主战坦克！左键开炮 · 通缉 +2' : (wasArmy ? '抢下军用车辆 · 通缉 +2' : '抢车成功 · 通缉 +1'), '#ff8b6b');
        NC.audio.pickup();
      } else {
        notify('上车 · ' + best.spec.name, '#9fe8ff');
        NC.audio.ui();
      }
      if (G.radio > 0) notify('♪ ' + RADIO_NAMES[G.radio] + ' · [ ] 切换电台', '#8be9ff');
      best.driver = 'player'; best.ai = null; best.handbrake = false; best.brake = 0; best.throttle = 0; best.reverse = false; best.copOut = false;
      if (best.type === 'sport' && NC.Assets3D) NC.Assets3D.upgradeSport(best);
      player.car = best; player.onFoot = false; player.aiming = false; player.mesh.visible = false;
      player.swimming = false; player.underwater = false; player.mesh.rotation.set(0, player.angle, 0);
      cam.yaw = best.angle; cam.pitch = 0.2; cam.manualT = 0;
      snapCamera();
    } else {
      exitCar(false);
    }
  }

  function exitCar(force) {
    const c = player.car;
    if (!c) return;
    if (NC.Economy) NC.Economy.syncCurrent();
    c.driver = 'none'; c.ai = null; c.throttle = 0; c.brake = 0; c.handbrake = true; c.steerInput = 0; c.boost = 0;
    const lx = Math.cos(c.angle), lz = -Math.sin(c.angle);
    let px = c.x + lx * 2.15, pz = c.z + lz * 2.15;
    if (NC.hitAABB(px, pz, 0.5)) { px = c.x - lx * 2.15; pz = c.z - lz * 2.15; }
    if (NC.hitAABB(px, pz, 0.5)) { px = c.x - Math.sin(c.angle) * 3.2; pz = c.z - Math.cos(c.angle) * 3.2; }
    const B = NC.BOUNDS;
    player.x = NC.clamp(px, B.x0, B.x1); player.z = NC.clamp(pz, B.z0, B.z1);
    if (NC.inWater(player.x, player.z)) { player.x = NC.clamp(c.x, B.x0, B.x1); player.z = NC.clamp(c.z, B.z0, B.z1); }
    player.y = NC.groundH(player.x, player.z); player.vy = 0;
    player.onFoot = true; player.car = null; player.mesh.visible = true; player.angle = c.angle;
    player.swimming = false; player.underwater = false; player.mesh.rotation.set(0, player.angle, 0);
    player.mesh.position.set(player.x, player.y, player.z);
    c.vx *= 0.25; c.vz *= 0.25;
    if (!force) notify('下车', '#9fe8ff');
  }

  // ============================================================ 通缉
  function addWanted(n) {
    if (G.state !== 'play') return;
    G.wanted = Math.min(WANTED_MAX, G.wanted + n);
    G.peakWanted = Math.max(G.peakWanted || 0, G.wanted);
    G.bribed = false;
    G.heat = Math.max(G.heat, 10 + G.wanted * 3);
  }
  G.addWanted = addWanted;

  function clearPolice() {
    for (const v of G.vehicles) {
      if (!v.dead && (v.driver === 'police' || v.driver === 'army')) { v.ai = { mode: 'leave', t: 0 }; v.copOut = false; }
    }
    for (const p of G.peds) { if (!p.dead && (p.isCop || p.mil)) p.remove = true; }
  }

  // 5 星以上：在玩家前方路口设卡（两辆警车横停 + 防暴警察）
  function spawnRoadblock() {
    const active = G.vehicles.filter(v => !v.dead && v.roadblock && v.driver === 'police').length;
    if (active >= 6) return;
    const near = NC.nearRoutes ? NC.nearRoutes(G.focusX(), G.focusZ(), 95, 170) : [];
    if (!near.length) return;
    const s = NC.pick(near), pt = NC.routePoint(s.r, s.d);
    if (NC.hitAABB(pt.x, pt.z, 3) || NC.inWater(pt.x, pt.z)) return;
    const ang = Math.atan2(G.focusX() - pt.x, G.focusZ() - pt.z);
    const lx = Math.cos(ang), lz = -Math.sin(ang);
    for (const side of [-1, 1]) {
      const px = pt.x + lx * side * 2.7, pz = pt.z + lz * side * 2.7;
      if (NC.hitAABB(px, pz, 1.8)) continue;
      const v = new NC.Vehicle('police', undefined, px, pz, ang + Math.PI * 0.5, { driver: 'police', ai: { mode: 'parked', t: 0, shootT: 0.6 } });
      v.roadblock = true; v.handbrake = true; v.hp = Math.max(v.hp, 180); v.maxHp = v.hp;
      addVehicle(v);
    }
    for (let i = 0; i < 3; i++) {
      const p = spawnFootCop(pt.x - Math.sin(ang) * (3.5 + i * 1.4) + lx * (i - 1) * 2.2, pt.z - Math.cos(ang) * (3.5 + i * 1.4) + lz * (i - 1) * 2.2);
      if (p) p.roadblock = true;
    }
    NC.particles.ring(pt.x, 0.4, pt.z, 1, 0.35, 0.2, 16);
    notify('警方设卡 · 前方路口出现路障与防暴警察！', '#ff8b6b');
  }

  function updateWanted(dt) {
    if (G.wanted <= 0) { G.search = false; G.lostT = 0; G.bustT = 0; G.bustNotified = false; return; }
    let near = false, closest = 1e9;
    for (const v of G.vehicles) {
      if (v.dead || (v.driver !== 'police' && v.driver !== 'army') || !v.ai || v.ai.mode === 'leave') continue;
      const d = Math.hypot(v.x - G.focusX(), v.z - G.focusZ());
      if (d < 75) { near = true; if (d < closest) closest = d; }
    }
    for (const p of G.peds) {
      if (p.dead || !(p.isCop || p.mil)) continue;
      const d = Math.hypot(p.x - player.x, p.z - player.z);
      if (d < 55) { near = true; if (d < closest) closest = d; }
    }
    G.copNear = near;
    G.stealth = false;
    // 警察搜索区域状态：脱离视线 4 秒后警力向最后目击点集结，热度下降更快
    const spotted = near && !insideCell && closest < 34;
    if (spotted) {
      G.lostT = 0;
      if (G.search) { G.search = false; notify('警方重新发现目标 · 恢复追捕！', '#ff8b6b'); }
      G.lastSeen.x = G.focusX(); G.lastSeen.z = G.focusZ();
    } else {
      G.lostT += dt;
      if (G.lostT > 4 && !G.search) { G.search = true; notify('警方失去目标 · 正在搜索最后目击区域', '#ffd166'); }
    }
    if (near) G.heat = Math.max(G.heat, 5);
    else {
      // 藏匿加速：躲在室内或远离警力的隐蔽处时热度下降更快
      const hideK = insideCell ? 4.2 : G.search ? 3.5 : 2.5;
      if (insideCell) G.stealth = true;
      G.heat -= dt * hideK;
      if (G.heat <= 0) {
        G.wanted--;
        G.heat = G.wanted > 0 ? 13 : 0;
        notify(G.wanted > 0 ? '通缉等级下降 · 剩余 ' + G.wanted + ' 星' : '已甩掉警察', '#8be9ff');
        if (G.wanted < 6) clearArmy();
        if (G.wanted === 0) {
          clearPolice();
          const pk = G.peakWanted || 1;
          if (pk >= 2 && !G.bribed && G.state === 'play') {
            const bounty = pk * 120;
            player.money += bounty;
            if (NC.Jobs && NC.Jobs.addXp) { NC.Jobs.addXp(pk * 25); NC.Jobs.P.rep += pk * 20; }
            notify('成功甩警赏金 · ' + pk + ' 星追捕逃脱 +$' + bounty, '#7dffb2');
          }
          G.peakWanted = 0; G.bribed = false;
        }
      }
    }
    const cfg = wantedCfg();
    const active = G.vehicles.filter(v => !v.dead && v.driver === 'police' && v.ai && (v.ai.mode === 'chase' || v.ai.mode === 'parked')).length;
    G.policeTimer -= dt;
    if (active < cfg.cars && G.policeTimer <= 0) G.policeTimer = spawnPolice() ? 2.4 : 0.8;
    if (cfg.army) {
      const tanks = G.vehicles.filter(v => !v.dead && v.driver === 'army' && v.type === 'tank' && v.ai && v.ai.mode !== 'leave').length;
      const apcs = G.vehicles.filter(v => !v.dead && v.driver === 'army' && v.type === 'apc' && v.ai && v.ai.mode !== 'leave').length;
      G.armyTimer -= dt;
      if (G.armyTimer <= 0) {
        if (tanks < 1) { if (spawnArmy('tank')) G.armyTimer = 9; }
        else if (apcs < 2) { if (spawnArmy('apc')) G.armyTimer = 7; }
      }
    }
    if (G.wanted >= 5) {
      G.roadblockT -= dt;
      if (G.roadblockT <= 0) { G.roadblockT = 22; spawnRoadblock(); }
    } else G.roadblockT = 0;
  }

  // 投降 / 被捕：收起武器（1 键空手）在警察附近静止 3 秒即被捕，缴纳保释金并消星
  function updateBust(dt) {
    if (G.state !== 'play' || G.wanted <= 0 || G.dialogOpen || G.panelOpen || player.car || insideCell) {
      G.bustT = 0; G.bustNotified = false; return;
    }
    const still = !I.keys.KeyW && !I.keys.KeyS && !I.keys.KeyA && !I.keys.KeyD && !I.mouse.left && !player.aiming
      && player.weapon === 'fist' && player.speed < 0.2;
    let copD = 1e9;
    for (const p of G.peds) if (!p.dead && (p.isCop || p.mil)) copD = Math.min(copD, Math.hypot(p.x - player.x, p.z - player.z));
    for (const v of G.vehicles) if (!v.dead && (v.driver === 'police' || v.driver === 'army')) copD = Math.min(copD, Math.hypot(v.x - player.x, v.z - player.z));
    if (still && copD < 8) {
      G.bustT += dt;
      if (G.bustT > 0.25 && !G.bustNotified) { G.bustNotified = true; notify('举手投降中 · 保持静止 3 秒（收起武器按 1）', '#ffd166'); }
      if (G.bustT >= 3) { G.bustT = 0; G.bustNotified = false; busted(); }
    } else { G.bustT = 0; G.bustNotified = false; }
  }
  function busted() {
    const fine = Math.min(player.money, Math.round(180 + player.money * 0.15));
    player.money -= fine;
    G.wanted = 0; G.heat = 0; G.search = false; G.lostT = 0;
    clearPolice(); clearArmy();
    player.hp = Math.max(35, player.hp);
    G.shake = Math.max(G.shake, 5);
    NC.audio.wasted();
    notify('你被捕了 · 缴纳保释金 $' + fine + ' · 通缉清零', '#ff8b6b');
  }
  G.busted = busted;

  // ============================================================ 车辆 AI / 更新
  // 前方红绿灯：红灯（或来不及刹车的黄灯）需在停止线前停车；返回距停止线的距离，无需停车返回 -1
  function trafficLightHold(v) {
    if (!NC.crossingsNear || !NC.tlPhase) return -1;
    const fx = Math.sin(v.angle), fz = Math.cos(v.angle);
    const cs = NC.crossingsNear(v.x + fx * 20, v.z + fz * 20, 30);
    for (let i = 0; i < cs.length; i++) {
      const it = cs[i];
      const a1 = Math.abs(fx * it.d1x + fz * it.d1z), a2 = Math.abs(fx * it.d2x + fz * it.d2z);
      const axis = a1 >= a2 ? 0 : 1;
      const along = (v.x - it.x) * fx + (v.z - it.z) * fz;     // 沿行驶方向：接近路口时为负
      const s0 = (axis === 0 ? it.w2 : it.w1) * 0.5 + 5.3;     // 停止线距路口中心
      const dStop = -(along + s0);
      if (dStop < 0.2 || dStop > 42) continue;
      const st = NC.tlPhase(it.ci, axis, G.time);
      if (st === 2) return dStop;
      if (st === 1 && dStop > 7) return dStop;
    }
    return -1;
  }

  // 红绿灯灯色刷新（仅在相位变化时写入实例颜色）
  const _tlC = {
    r: new THREE.Color(2.0, 0.035, 0.02), a: new THREE.Color(2.1, 0.72, 0.04), g: new THREE.Color(0.05, 2.0, 0.25),
    dr: new THREE.Color(0.032, 0.012, 0.012), da: new THREE.Color(0.044, 0.03, 0.012), dg: new THREE.Color(0.012, 0.042, 0.02),
  };
  let tlT = -1;
  function updateSignals() {
    const w = W();
    if (!w.tl || !w.tlHeads || !NC.tlPhase) return;
    const t = G.time;
    if (Math.abs(t - tlT) < 0.07) return;
    tlT = t;
    const heads = w.tlHeads, tl = w.tl;
    let ch = false;
    for (let i = 0; i < heads.length; i++) {
      const h = heads[i], st = NC.tlPhase(h.ci, h.axis, t);
      if (h.st === st) continue;
      h.st = st; ch = true;
      tl.red.setColorAt(i, st === 2 ? _tlC.r : _tlC.dr);
      tl.amber.setColorAt(i, st === 1 ? _tlC.a : _tlC.da);
      tl.green.setColorAt(i, st === 0 ? _tlC.g : _tlC.dg);
    }
    if (ch) { tl.red.instanceColor.needsUpdate = true; tl.amber.instanceColor.needsUpdate = true; tl.green.instanceColor.needsUpdate = true; }
  }

  function updateTraffic(v, dt) {
    const ai = v.ai, pts = ai.route.pts, n = pts.length;
    let tp = pts[ai.idx];
    let dx = tp.x - v.x, dz = tp.z - v.z, d = Math.hypot(dx, dz);
    if (d < 6.5) { ai.idx = (ai.idx + 1) % n; tp = pts[ai.idx]; dx = tp.x - v.x; dz = tp.z - v.z; d = Math.hypot(dx, dz) || 1; }
    const diff = NC.wrap(Math.atan2(dx, dz) - v.angle);
    v.steerInput = NC.clamp(diff * 2.4, -1, 1);
    // 前方车辆 / 玩家：按间距平滑跟车（不再是到 13m 才急刹）
    const fx = Math.sin(v.angle), fz = Math.cos(v.angle);
    let gap = 99;
    for (const o of G.vehicles) {
      if (o === v || o.dead) continue;
      const ox = o.x - v.x, oz = o.z - v.z;
      if (ox > 18 || ox < -18 || oz > 18 || oz < -18) continue;
      const od = Math.hypot(ox, oz);
      if (od < 18 && (ox * fx + oz * fz) / (od || 1) > 0.82) gap = Math.min(gap, od);
    }
    {
      const ox = G.focusX() - v.x, oz = G.focusZ() - v.z, od = Math.hypot(ox, oz);
      if (od < 14 && (ox * fx + oz * fz) / (od || 1) > 0.75) gap = Math.min(gap, od - 1.5);
    }
    const holdD = trafficLightHold(v);
    let want = ai.baseSpeed * (Math.abs(diff) > 0.55 ? 0.55 : 1);
    if (holdD >= 0) want = Math.min(want, NC.clamp((holdD - 1.4) * 1.2, 0, 99));   // 滑行到停止线前停住
    if (gap < 7.5) want = 0;
    else if (gap < 17) want = Math.min(want, (gap - 7.5) * 1.45);
    v.reverse = false; v.handbrake = false;
    if (want <= 0.1) { v.throttle = 0; v.brake = v.speed > 1 ? 0.9 : 0; v.handbrake = v.speed <= 1; }
    else { v.throttle = v.speed < want ? 0.62 : 0; v.brake = v.speed > want + 2.2 ? 0.45 : 0; }
    const rx = v.x - G.focusX(), rz = v.z - G.focusZ();
    if (rx * rx + rz * rz > 450 * 450) v.removeMe = true;
  }

  // 剧情追逐车：沿路点加速逃离，被贴近或打伤后减速，逼停由 StoryAPI.chaseCar 判定
  function updateStoryFlee(v, dt) {
    const ai = v.ai;
    const wps = ai.wps || [];
    if (!wps.length) { v.throttle = 0; v.brake = 1; v.handbrake = true; return; }
    let tp = wps[ai.idx % wps.length];
    let dx = tp.x - v.x, dz = tp.z - v.z, d = Math.hypot(dx, dz);
    if (d < 16) { ai.idx = (ai.idx + 1) % wps.length; tp = wps[ai.idx]; dx = tp.x - v.x; dz = tp.z - v.z; d = Math.hypot(dx, dz) || 1; }
    const diff = NC.wrap(Math.atan2(dx, dz) - v.angle);
    v.steerInput = NC.clamp(diff * 2.2, -1, 1);
    v.reverse = false; v.handbrake = false;
    const want = (ai.baseSpeed || 17) * (Math.abs(diff) > 0.65 ? 0.55 : 1);
    v.throttle = v.speed < want ? 0.85 : 0;
    v.brake = v.speed > want + 3 ? 0.5 : 0;
    if (Math.abs(v.speed) < 1.2) { ai.stuckT = (ai.stuckT || 0) + dt; if (ai.stuckT > 1.5) { ai.reverseT = 1.0; ai.stuckT = 0; } } else ai.stuckT = 0;
    if (ai.reverseT > 0) { ai.reverseT -= dt; v.reverse = true; v.steerInput = -v.steerInput; v.throttle = 0; v.brake = 1; }
  }

  function updatePolice(v, dt) {
    const ai = v.ai;
    if (ai.mode === 'leave') {
      ai.t += dt;
      v.handbrake = false; v.reverse = false; v.throttle = 1; v.brake = 0; v.steerInput = 0;
      if (ai.t > 7) v.removeMe = true;
      return;
    }
    if (ai.mode === 'parked') { v.throttle = 0; v.brake = 0; v.steerInput = 0; v.handbrake = true; return; }
    const tx = G.search && !v.roadblock ? G.lastSeen.x : G.focusX();
    const tz = G.search && !v.roadblock ? G.lastSeen.z : G.focusZ();
    const dx = tx - v.x, dz = tz - v.z, dist = Math.hypot(dx, dz);
    const diff = NC.wrap(Math.atan2(dx, dz) - v.angle);
    v.steerInput = NC.clamp(diff * 2.0, -1, 1);
    v.reverse = false;
    let want = v.spec.vmax * 0.84;
    if (Math.abs(diff) > 1.05) want = 11;
    if (dist < 11) want = player.onFoot ? 0 : 15;
    if (want === 0) { v.throttle = 0; v.brake = 0; v.handbrake = true; }
    else { v.handbrake = false; v.throttle = v.speed < want ? 1 : 0; v.brake = v.speed > want + 4 ? 0.55 : 0; }
    // 卡住时倒车脱困
    if (ai.reverseT > 0) {
      ai.reverseT -= dt; v.reverse = true; v.handbrake = false; v.throttle = 0; v.brake = 1; v.steerInput = -v.steerInput;
    } else if (Math.abs(v.speed) < 1.2 && want > 0) {
      ai.stuckT += dt;
      if (ai.stuckT > 1.4) { ai.stuckT = 0; ai.reverseT = 1.15; }
    } else ai.stuckT = 0;
    // 步行玩家：停车、下车、射击
    if (player.onFoot && dist < 26 && Math.abs(v.speed) < 5) {
      ai.exitT += dt;
      if (ai.exitT > 0.6 && !v.copOut) {
        v.copOut = true; ai.mode = 'parked';
        const lx = Math.cos(v.angle), lz = -Math.sin(v.angle);
        spawnFootCop(v.x + lx * 2.2, v.z + lz * 2.2);
      }
    } else ai.exitT = 0;
    if (player.onFoot && dist < 36 && !v.copOut) {
      ai.shootT -= dt;
      if (ai.shootT <= 0) {
        const cfg = wantedCfg();
        ai.shootT = NC.rand(cfg.fire[0], cfg.fire[1]);
        copShoot(v.x + Math.sin(v.angle) * 1.4, 1.55, v.z + Math.cos(v.angle) * 1.4, cfg.spread, cfg.dmg);
      }
    }
  }

  // 军队载具 AI：坦克推进/炮击、装甲运兵车放兵+机枪
  function updateArmyVehicle(v, dt) {
    const ai = v.ai;
    if (ai.mode === 'leave') {
      ai.t += dt; v.handbrake = false; v.reverse = false; v.throttle = 1; v.brake = 0; v.steerInput = 0;
      if (ai.t > 12) v.removeMe = true;
      return;
    }
    const tx = G.focusX(), tz = G.focusZ();
    const dx = tx - v.x, dz = tz - v.z, dist = Math.hypot(dx, dz) || 1;
    const diff = NC.wrap(Math.atan2(dx, dz) - v.angle);
    v.steerInput = NC.clamp(diff * 2.2, -1, 1);
    v.reverse = false;
    const stopD = v.type === 'tank' ? 52 : 42;
    let want = 0;
    if (dist > stopD) want = Math.abs(diff) > 0.9 ? 4 : v.spec.vmax * 0.9;
    if (want === 0) { v.throttle = 0; v.brake = 0; v.handbrake = true; }
    else { v.handbrake = false; v.throttle = v.speed < want ? 1 : 0; v.brake = v.speed > want + 2 ? 0.6 : 0; }
    if (ai.reverseT > 0) {
      ai.reverseT -= dt; v.reverse = true; v.handbrake = false; v.throttle = 0; v.brake = 1; v.steerInput = -v.steerInput;
    } else if (Math.abs(v.speed) < 0.8 && want > 0) {
      ai.stuckT += dt;
      if (ai.stuckT > 1.6) { ai.stuckT = 0; ai.reverseT = 1.4; }
    } else ai.stuckT = 0;
    const u = v.mesh.userData;
    if (u.turret) {
      const aimYaw = Math.atan2(dx, dz) - v.angle;
      u.turret.rotation.y = NC.angleTo(u.turret.rotation.y, aimYaw, dt * 3.2);
      if (u.barrel) u.barrel.position.z = (v.type === 'tank' ? 1.5 : 0.3) - (ai.recoil || 0);
      ai.recoil = Math.max(0, (ai.recoil || 0) - dt * 6);
    }
    ai.shootT -= dt;
    if (dist < (v.type === 'tank' ? 170 : 90) && ai.shootT <= 0) {
      let sx = v.x, sy = 2.4, sz = v.z;
      if (u.turret && u.muzzle) { const m = new THREE.Vector3().copy(u.muzzle); u.turret.localToWorld(m); sx = m.x; sy = m.y; sz = m.z; }
      if (v.type === 'tank') {
        ai.shootT = NC.rand(3.6, 4.8);
        const ddx = tx - sx, ddy = 1.1 - sy, ddz = tz - sz;
        spawnShell('army', sx, sy, sz, ddx, ddy + Math.hypot(ddx, ddz) * 0.025, ddz, 62);
        ai.recoil = 0.7;
      } else {
        if (!ai.dropped) {
          ai.dropped = true;
          for (let i = 0; i < 3; i++) {
            const a = v.angle + (i - 1) * 0.8, mx = v.x + Math.cos(a) * 3.4, mz = v.z - Math.sin(a) * 3.4;
            if (NC.hitAABB(mx, mz, 0.5) || NC.inWater(mx, mz)) continue;
            spawnMil(mx, mz, i === 0 && Math.random() < 0.6);
          }
          notify('军队下车！装甲运兵车放下士兵', '#ff8b6b');
        }
        ai.shootT = NC.rand(0.9, 1.4);
        copShoot(sx, sy, sz, 0.09, 8);
      }
    }
  }

  function vehicleHitsPeds(v) {
    const sp = Math.abs(v.speed);
    if (sp < 2.5) return;
    const fx = Math.sin(v.angle), fz = Math.cos(v.angle);
    for (const p of G.peds) {
      if (p.dead) continue;
      for (let k = -1; k <= 1; k += 2) {
        const cx = v.x + fx * 1.25 * k, cz = v.z + fz * 1.25 * k;
        const dx = p.x - cx, dz = p.z - cz;
        if (dx * dx + dz * dz < 1.6) {
          p.kill(v.vx * 0.45 + NC.rand(-1.2, 1.2), v.vz * 0.45 + NC.rand(-1.2, 1.2));
          NC.particles.sparks(p.x, 0.8, p.z, 5);
          if (v.driver === 'player') {
            p.byPlayer = true;
            if (G.pedCd <= 0) { addWanted(1); G.pedCd = 0.6; notify('撞倒行人 · 通缉 +1', '#ff8b6b'); }
            G.shake = Math.max(G.shake, 4); NC.audio.crash(0.5); v.vx *= 0.93; v.vz *= 0.93;
          } else if (v.driver === 'police' || v.driver === 'traffic') { v.vx *= 0.9; v.vz *= 0.9; }
          break;
        }
      }
    }
  }

  function carCarCollisions() {
    const vs = G.vehicles;
    for (let i = 0; i < vs.length; i++) {
      const a = vs[i];
      if (a.dead) continue;
      for (let j = i + 1; j < vs.length; j++) {
        const b = vs[j];
        if (b.dead) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 9 || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = (3.0 - d) * 0.5;
        // 坦克碾压普通车辆
        const aT = !!a.spec.tank, bT = !!b.spec.tank;
        if ((aT || bT) && !(aT && bT)) {
          const tank = aT ? a : b, other = aT ? b : a, sgn = aT ? 1 : -1;
          if (d < 6.0) {
            other.vx += nx * sgn * 10; other.vz += nz * sgn * 10;
            if (G.time >= (other._crushCd || 0)) {
              other._crushCd = G.time + 0.4;
              other.damage(Math.abs(tank.speed) * 7 + 22);
              NC.particles.sparks(other.x, 0.8, other.z, 8);
              NC.audio.crash(0.7);
            }
            tank.vx *= 0.97; tank.vz *= 0.97;
            continue;
          }
        }
        a.x -= nx * pen; a.z -= nz * pen; b.x += nx * pen; b.z += nz * pen;
        const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (vn < 0) {
          const imp = -vn * 0.78;
          a.vx -= nx * imp; a.vz -= nz * imp; b.vx += nx * imp; b.vz += nz * imp;
          const hit = -vn;
          if (hit > 4) {
            NC.particles.sparks((a.x + b.x) / 2, 0.7, (a.z + b.z) / 2, Math.min(16, 4 + Math.floor(hit)));
            if (hit > 8) {
              a.damage((hit - 6) * 0.55); b.damage((hit - 6) * 0.55);
              if (a.driver === 'player' || b.driver === 'player') {
                NC.audio.crash(Math.min(1, hit / 28));
                G.shake = Math.max(G.shake, Math.min(9, hit * 0.28));
              }
            }
          }
        }
      }
    }
  }

  function updateVehicles(dt) {
    for (let i = G.vehicles.length - 1; i >= 0; i--) {
      const v = G.vehicles[i];
      if (v.dead) {
        v.deadT += dt; v.smokeT -= dt;
        if (v.smokeT <= 0) {
          v.smokeT = 0.1;
          NC.particles.darkSmoke(v.x, 1.3, v.z);
          if (Math.random() < 0.55) NC.particles.fire(v.x, 1.0, v.z);
        }
        if (v.deadT > 18) removeVehicle(v);
        continue;
      }
      if (v.ai && v.ai.mode === 'storyFlee') updateStoryFlee(v, dt);
      else if (v.driver === 'traffic') updateTraffic(v, dt);
      else if (v.driver === 'police') updatePolice(v, dt);
      else if (v.driver === 'army') updateArmyVehicle(v, dt);
      // 夜间车灯体积光（仅近处行驶车辆，共享几何避免开销）
      if (v.setBeams) v.setBeams(!!(NC.Env && NC.Env.night > 0.45) && v.driver !== 'none' && Math.hypot(v.x - G.focusX(), v.z - G.focusZ()) < 95);
      if (v.removeMe && v.driver !== 'player') { removeVehicle(v); continue; }
      if (v.driver === 'police' && v.ai && v.ai.mode !== 'leave' && v.mesh.userData.lightBar) {
        v.sirenT += dt;
        const ph = Math.floor(v.sirenT * 5) % 2, on = (v.sirenT * 5) % 1 > 0.28;
        const lb = v.mesh.userData.lightBar;
        lb.redM.color.setHex(ph === 0 && on ? 0xff3344 : 0x2e070c);
        lb.blueM.color.setHex(ph === 1 && on ? 0x3377ff : 0x080c2e);
      }
      v.physics(dt);
      if (v.hp < v.spec.hp * 0.4) {
        v.smokeT -= dt;
        if (v.smokeT <= 0) { v.smokeT = 0.12; NC.particles.darkSmoke(v.x + Math.sin(v.angle) * v.spec.l * 0.32, 1.2, v.z + Math.cos(v.angle) * v.spec.l * 0.32); }
      }
      vehicleHitsPeds(v);
    }
    carCarCollisions();
    // 步行玩家被车撞
    if (player.onFoot && G.state === 'play') {
      for (const v of G.vehicles) {
        if (v.dead || Math.abs(v.speed) < 3) continue;
        const dx = player.x - v.x, dz = player.z - v.z;
        if (dx * dx + dz * dz < 4.4) {
          damagePlayer(v.driver === 'police' ? 17 : 9 + Math.abs(v.speed) * 0.28, v.x, v.z, false);
          const d = Math.hypot(dx, dz) || 1;
          const B = NC.BOUNDS;
          const nx2 = NC.clamp(player.x + dx / d * 1.3, B.x0, B.x1), nz2 = NC.clamp(player.z + dz / d * 1.3, B.z0, B.z1);
          if (!NC.inWater(nx2, nz2)) { player.x = nx2; player.z = nz2; }
        }
      }
    }
    // 补充交通
    if (G.state !== 'menu' && !insideCell) {
      const traffic = G.vehicles.filter(v => !v.dead && v.driver === 'traffic').length;
      G.trafficFillT = (G.trafficFillT || 0) - dt;
      if (traffic < 32 && G.trafficFillT <= 0) { spawnTraffic(false); G.trafficFillT = 0.3; }
    }
  }

  G.onVehicleExploded = function (v, wasDriver) {
    if (wasDriver === 'player') damagePlayer(50, v.x, v.z, false);
    if (player.onFoot && G.state === 'play') {
      const d = Math.hypot(player.x - v.x, player.z - v.z);
      if (d < 8.5) damagePlayer(NC.clamp(40 - d * 4, 5, 40), v.x, v.z, false);
    }
    for (const p of G.peds) {
      if (!p.dead) { const d = Math.hypot(p.x - v.x, p.z - v.z); if (d < 9) p.kill((p.x - v.x) * 2.2, (p.z - v.z) * 2.2); }
    }
    for (const o of G.vehicles) {
      if (o === v || o.dead) continue;
      const d = Math.hypot(o.x - v.x, o.z - v.z);
      if (d < 7.5) { o.hp -= (7.5 - d) * 16; o.vx += (o.x - v.x) * 1.8; o.vz += (o.z - v.z) * 1.8; if (o.hp <= 0) o.explode(); }
    }
  };

  // 持续维护玩家附近的新角色：进入室内 / 跨区 / 章节推进后旧路人会被回收，
  // 只有开局一次性替换会让中后期街上重新看不到新造型。
  let sfTickT = 0, sfLastCi = -1;
  function maintainSF(dt) {
    if (!NC.Chars || !NC.Chars.sfReadyCount || !NC.Chars.sfReadyCount()) return;
    if (G.state !== 'play' || insideCell) return;
    const ci = NC.Story && NC.Story.state ? NC.Story.state.ci : -1;
    if (ci !== sfLastCi) { sfLastCi = ci; sfTickT = 0; }
    sfTickT -= dt;
    if (sfTickT > 0) return;
    sfTickT = 1.5;
    const fx = G.focusX(), fz = G.focusZ();
    let nearSF = 0, allSF = 0;
    const civs = [];
    for (const p of G.peds) {
      if (p.dead || p.remove) continue;
      const m = (p.ch && (p.ch.model || (p.ch.cfg && p.ch.cfg.model))) || '';
      if (m.indexOf('SF_') === 0) {
        allSF++;
        if (Math.hypot(p.x - fx, p.z - fz) < 95) nearSF++;
        continue;
      }
      if (p.homie || p.isCop || p.gang || p.mil || p.story) continue;
      if (Math.hypot(p.x - fx, p.z - fz) < 95) civs.push(p);
    }
    const room = Math.min(20 - allSF, 12 - nearSF);
    if (room <= 0) return;
    // 优先替换离玩家最近的旧路人，确保视野里能看到新角色
    civs.sort(function (a, b) { return Math.hypot(a.x - fx, a.z - fz) - Math.hypot(b.x - fx, b.z - fz); });
    const swapN = Math.min(room, civs.length, 6);
    for (let i = 0; i < swapN; i++) civs[i].remove = true;
    // 跨区 / 战斗后附近旧路人可能被清空，直接补生成新角色，避免视野里一个都没有
    const spawnN = Math.min(room, Math.max(swapN, civs.length < 6 ? 5 : swapN));
    for (let k = 0; k < spawnN; k++) {
      const look = NC.Chars.randomSFLook && NC.Chars.randomSFLook();
      if (look) spawnPed(true, look);
    }
  }

  function updatePeds(dt) {
    maintainSF(dt);
    let civCount = 0;
    for (let i = G.peds.length - 1; i >= 0; i--) {
      const p = G.peds[i];
      p.update(dt);
      if (p.dead && p.byPlayer && !p._dropped) {
        p._dropped = true;
        dropCash(p.x, p.z, cashDropValue(p));
        if (p.gang || p.mil || p.isCop) {
          const r = Math.random();
          if (r < 0.32) dropItem(p.x + 0.7, p.z + 0.4, 'ammo');
          else if (r < 0.62) dropItem(p.x + 0.7, p.z + 0.4, 'medkit');
        }
      }
      if (p.dead && p.homie && !p._deadNote) { p._deadNote = true; notify('小弟倒下了！', '#ff8b6b'); }
      if (p.remove) { scene.remove(p.mesh); if (p.ch) p.ch.dispose(); G.peds.splice(i, 1); continue; }
      if (p.dead && p.deadT > 14) { scene.remove(p.mesh); if (p.ch) p.ch.dispose(); G.peds.splice(i, 1); continue; }
      if (!p.dead && !p.isCop && !p.gang && !p.story && !p.homie && !p.mil) {
        civCount++;
        const dx = p.x - G.focusX(), dz = p.z - G.focusZ();
        if (dx * dx + dz * dz > 155 * 155) { scene.remove(p.mesh); if (p.ch) p.ch.dispose(); G.peds.splice(i, 1); continue; }
      }
    }
    if (G.state === 'play' && !insideCell && civCount < 46) {
      G.pedSpawnT -= dt;
      if (G.pedSpawnT <= 0) { for (let k = 0; k < 3 && civCount + k < 46; k++) spawnPed(false); G.pedSpawnT = 0.2; }
    }
  }

  // ============================================================ 子弹
  function updateBullets(dt) {
    for (let i = G.bullets.length - 1; i >= 0; i--) {
      const b = G.bullets[i];
      b.life -= dt;
      let dead = b.life <= 0;
      const px = b.x, py = b.y, pz = b.z;
      const steps = 3, sdt = dt / steps;
      for (let s = 0; s < steps && !dead; s++) {
        b.x += b.vx * sdt; b.y += b.vy * sdt; b.z += b.vz * sdt;
        if (b.y < 0.04) {
          NC.particles.impact(b.x, 0.07, b.z, b.vx * 0.01, 1, b.vz * 0.01, b.owner === 'player' ? [1, 0.82, 0.5] : [1, 0.5, 0.4]);
          dead = true; break;
        }
        // 建筑（带真实轮廓的按多边形判定，旋转 / 异形建筑的外接矩形空角不再挡子弹）
        const A = NC.queryAABBs ? NC.queryAABBs(b.x - 0.3, b.z - 0.3, b.x + 0.3, b.z + 0.3) : W().aabbs;
        for (let k = 0; k < A.length; k++) {
          const a = A[k];
          const inB = a.poly ? NC.polyHit(a, b.x, b.z, 0.04) : (b.x > a.x0 && b.x < a.x1 && b.z > a.z0 && b.z < a.z1);
          if (inB && b.y < a.h) {
            NC.particles.impact(b.x, b.y, b.z, -b.vx * 0.02, 0.3, -b.vz * 0.02, b.owner === 'player' ? [1, 0.85, 0.6] : [1, 0.55, 0.45], true);
            dead = true; break;
          }
        }
        if (dead) break;
        // 行人（头 / 躯干 / 腿 分区判定）
        for (let pi = 0; pi < G.peds.length; pi++) {
          const p = G.peds[pi];
          if (p.dead || p.story) continue;
          const dx = b.x - p.x, dz = b.z - p.z, rr = dx * dx + dz * dz;
          if (rr > 0.36) continue;
          const gy = p.mesh.position.y, ry = b.y - gy;
          if (ry < 0 || ry > 1.95) continue;
          const zone = ry > 1.42 ? 'head' : ry > 0.7 ? 'body' : 'legs';
          if (zone === 'head' && rr > 0.12) continue;
          if (b.owner === 'player') {
            const mult = zone === 'head' ? 2.6 : zone === 'legs' ? 0.72 : 1;
            const hv = Math.hypot(b.vx, b.vz) || 1;
            let killed;
            p.byPlayer = true;
            if (p.hit) killed = p.hit(b.dmg * mult, b.vx / hv, b.vz / hv, zone);
            else { p.kill(b.vx * 0.1, b.vz * 0.1); killed = true; }
            NC.particles.blood(b.x, b.y, b.z, zone === 'head' ? 11 : 5);
            hitMark(zone === 'head', killed);
            NC.audio.hit(zone === 'head');
            if (killed) {
              if (p.gang) notify(zone === 'head' ? '爆头击倒九码头打手' : '击倒九码头打手', '#ffd166');
              else if (!p.isCop && !p.mil) {
                if (G.pedCd <= 0) { addWanted(1); G.pedCd = 0.5; notify(zone === 'head' ? '爆头击杀平民 · 通缉 +1' : '击杀平民 · 通缉 +1', '#ff8b6b'); }
              } else notify(zone === 'head' ? '爆头击倒' + (p.mil ? '士兵' : '警察') : '击倒' + (p.mil ? '士兵' : '警察'), '#ffd166');
            }
          } else if (b.owner === 'homie') {
            if (!(p.isCop || p.gang || p.mil)) continue;
            const hv = Math.hypot(b.vx, b.vz) || 1;
            const killed = p.hit ? p.hit(b.dmg, b.vx / hv, b.vz / hv, zone) : (p.kill(b.vx * 0.1, b.vz * 0.1), true);
            NC.particles.blood(b.x, b.y, b.z, 5);
            if (killed) notify('小弟击倒敌人', '#7dffb2');
          }
          dead = true; break;
        }
        if (dead) break;
        // 车辆
        for (const v of G.vehicles) {
          if (v.dead) continue;
          if (b.owner === 'player' && v.driver === 'player') continue;
          if (b.owner === 'homie' && !(v.driver === 'police' || v.driver === 'army')) continue;
          const dx = b.x - v.x, dz = b.z - v.z;
          if (dx * dx + dz * dz < (v.spec.tank ? 12 : 2.9) && b.y < (v.spec.tank ? 3.2 : 1.9)) {
            NC.particles.impact(b.x, b.y, b.z, -b.vx * 0.02, 0.4, -b.vz * 0.02, [1, 0.8, 0.45]);
            if (b.owner === 'player') hitMark(false, false);
            v.damage(b.dmg * (v.spec.tank ? 0.08 : 0.42));
            if (b.owner === 'player') {
              if (v.driver === 'traffic') { spawnFleePed(v.x + Math.cos(v.angle) * 2.4, v.z - Math.sin(v.angle) * 2.4); v.driver = 'none'; v.ai = null; }
              if (G.pedCd <= 0 && v.driver !== 'police' && v.driver !== 'army') { addWanted(1); G.pedCd = 0.8; notify('枪击车辆 · 通缉 +1', '#ff8b6b'); }
            }
            dead = true; break;
          }
        }
        if (dead) break;
        // 警察 / 军队子弹打玩家与小弟
        if (b.owner === 'cop') {
          if (!player.car) {
            const dx = b.x - player.x, dz = b.z - player.z;
            if (dx * dx + dz * dz < 0.5 && b.y > player.y - 0.1 && b.y < player.y + 2.0) {
              NC.particles.impact(b.x, b.y, b.z, 0, 0.4, 0, [1, 0.45, 0.35]);
              damagePlayer(b.dmg, b.x, b.z, false);
              dead = true;
            }
          }
          if (!dead) for (let k = 0; k < G.peds.length; k++) {
            const p = G.peds[k];
            if (!p.homie || p.dead) continue;
            const dx = b.x - p.x, dz = b.z - p.z;
            if (dx * dx + dz * dz < 0.36 && b.y > p.mesh.position.y && b.y < p.mesh.position.y + 1.95) {
              p.hit(b.dmg, b.vx / 72, b.vz / 72, 'body');
              NC.particles.blood(b.x, b.y, b.z, 4);
              dead = true; break;
            }
          }
          if (!dead && player.car) {
            const c = player.car; const dx = b.x - c.x, dz = b.z - c.z;
            if (dx * dx + dz * dz < (c.spec.tank ? 12 : 2.6) && b.y < (c.spec.tank ? 3.2 : 1.8)) { c.damage(b.dmg * (c.spec.tank ? 0.05 : 0.55)); NC.particles.impact(b.x, b.y, b.z, 0, 0.4, 0, [1, 0.6, 0.4]); dead = true; }
          }
        }
        if (dead) break;
        { const B = NC.BOUNDS; if (b.x < B.x0 - 6 || b.x > B.x1 + 6 || b.z < B.z0 - 6 || b.z > B.z1 + 6) dead = true; }
      }
      if (!dead) {
        NC.particles.streak(px, py, pz, b.x, b.y, b.z, b.owner === 'player' ? [1, 0.86, 0.45] : [1, 0.36, 0.3]);
        NC.particles.tracer(b.x, b.y, b.z, b.owner === 'player' ? [1, 0.85, 0.42] : [1, 0.32, 0.28]);
      }
      if (dead) G.bullets.splice(i, 1);
    }
  }

  // ============================================================ 拾取 / 任务 / 恢复
  function updatePickups(dt) {
    const fx = G.focusX(), fz = G.focusZ();
    const r = player.car ? 3.4 : 2.1;
    for (let i = G.pickups.length - 1; i >= 0; i--) {
      const p = G.pickups[i];
      if (p.taken) {
        p.respawnT -= dt;
        if (p.respawnT <= 0) { p.taken = false; p.mesh.visible = true; }
        continue;
      }
      if (p.temp) { p.life -= dt; if (p.life <= 0) { scene.remove(p.mesh); G.pickups.splice(i, 1); continue; } }
      p.mesh.rotation.y += dt * 2.2;
      p.mesh.position.y = 1.05 + Math.sin(G.time * 3 + p.x * 0.3) * 0.16;
      const dx = fx - p.x, dz = fz - p.z;
      if (dx * dx + dz * dz < r * r) {
        if (p.kind === 'ammo') {
          const k = player.weapon === 'fist' ? 'pistol' : player.weapon;
          const w = WEAPONS[k];
          const add = w.throwable ? 2 : (w.rocket ? 3 : (w.mag || 12) * 2);
          if (k !== 'pistol') player.owned[k] = true;
          player.ammo[k] = Math.min(400, (player.ammo[k] || 0) + add);
          notify('拾取弹药 · ' + w.name + ' +' + add + ' 发', '#ffd84a');
          NC.audio.ok();
        } else if (p.kind === 'medkit') {
          if (player.hp >= 99) continue;
          player.hp = Math.min(100, player.hp + 35); player.regenT = 0;
          notify('拾取医疗包 · 体力 +35', '#ff7d8a');
          NC.audio.ok();
        } else {
          player.money += p.val;
          notify('拾取现金 +$' + p.val, '#7dffb2');
          NC.audio.cash();
        }
        NC.particles.ring(p.x, 1.3, p.z, 0.35, 1, 0.6, 12);
        if (p.temp) { scene.remove(p.mesh); G.pickups.splice(i, 1); continue; }
        p.taken = true; p.mesh.visible = false; p.respawnT = 40;
      }
    }
  }

  function updateMission(dt) {
    const m = G.mission;
    // 主线剧情进行中：暂停随机差事（剧情完结后恢复自由模式差事）
    if (NC.Story && NC.Story.active()) { missionMark.visible = false; deliveryMark.visible = false; return; }
    const fx = G.focusX(), fz = G.focusZ();
    m.hintT = Math.max(0, (m.hintT || 0) - dt);
    if (m.stage === 0) {
      if (m.cool > 0) { m.cool -= dt; missionMark.visible = false; return; }
      missionMark.visible = true;
      if (Math.hypot(fx - m.x, fz - m.z) < 4.2) {
        if (m.type === 'taxi' && !player.car) {
          if (m.hintT <= 0) { notify('出租任务：请先开一辆车来接客', '#ffd166'); m.hintT = 3; }
          return;
        }
        m.stage = 1; pickDelivery();
        if (m.type === 'taxi') { m.timer = 70; m.maxTimer = 70; notify('乘客已上车！限时 70 秒送达 · 基础奖励 $520', '#ffe08a'); }
        else if (m.type === 'courier') { m.timer = 38; m.maxTimer = 38; notify('取到加急文件！限时 38 秒送达 · 基础奖励 $900', '#ffe08a'); }
        else { m.timer = 55; m.maxTimer = 55; notify('取到包裹！限时 55 秒送达 · 基础奖励 $600', '#ffe08a'); }
        missionMark.visible = false; deliveryMark.visible = true;
        NC.audio.ok();
      }
    } else {
      m.timer -= dt;
      if (Math.hypot(fx - m.tx, fz - m.tz) < 4.6) {
        if (m.type === 'taxi' && !player.car) {
          if (m.hintT <= 0) { notify('请把乘客送到标记处（需在车内）', '#ffd166'); m.hintT = 3; }
        } else {
          const base = m.type === 'courier' ? 900 : m.type === 'taxi' ? 520 : 600;
          const mult = m.type === 'courier' ? 10 : 4;
          const bonus = Math.max(0, Math.round(m.timer * mult));
          const gain = base + bonus;
          player.money += gain;
          if (NC.Jobs) NC.Jobs.onLegacyFinish(m.type, gain);
          notify((m.type === 'taxi' ? '乘客已送达' : m.type === 'courier' ? '加急文件送达' : '送达成功') + '！+$' + gain + (bonus > 0 ? ' · 时间奖励 $' + bonus : ''), '#7dffb2');
          NC.audio.cash();
          NC.particles.ring(m.tx, 1.3, m.tz, 0.3, 1, 0.8, 16);
          m.stage = 0; m.cool = 1.2; deliveryMark.visible = false;
          pickMissionStart();
        }
      } else if (m.timer <= 0) {
        notify('任务超时，任务失败', '#ff8b6b');
        NC.audio.hurt();
        m.stage = 0; m.cool = 1.0; deliveryMark.visible = false;
        pickMissionStart();
      }
    }
  }

  function updateRegen(dt) {
    player.hitCd = Math.max(0, player.hitCd - dt);
    G.pedCd = Math.max(0, G.pedCd - dt);
    G.dmgFlash = Math.max(0, G.dmgFlash - dt * 1.9);
    if (G.foodBuff > 0) G.foodBuff = Math.max(0, G.foodBuff - dt);
    if (player.regenT > 0) player.regenT -= dt;
    else if (player.hp > 0 && player.hp < 100) player.hp = Math.min(100, player.hp + (G.foodBuff > 0 ? 11 : 6) * dt);
  }

  // ============================================================ 镜头
  function camRay(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    let tmin = 1;
    const A = NC.queryAABBs ? NC.queryAABBs(Math.min(ax, bx) - 2, Math.min(az, bz) - 2, Math.max(ax, bx) + 2, Math.max(az, bz) + 2) : W().aabbs;
    for (let i = 0; i < A.length; i++) {
      const b = A[i], pad = 0.42;
      const x0 = b.x0 - pad, x1 = b.x1 + pad, z0 = b.z0 - pad, z1 = b.z1 + pad, y1 = b.h + pad;
      let t0 = 0, t1 = 1, a, c, tmp;
      if (Math.abs(dx) < 1e-6) { if (ax < x0 || ax > x1) continue; }
      else { a = (x0 - ax) / dx; c = (x1 - ax) / dx; if (a > c) { tmp = a; a = c; c = tmp; } if (a > t0) t0 = a; if (c < t1) t1 = c; }
      if (t0 > t1) continue;
      if (Math.abs(dz) < 1e-6) { if (az < z0 || az > z1) continue; }
      else { a = (z0 - az) / dz; c = (z1 - az) / dz; if (a > c) { tmp = a; a = c; c = tmp; } if (a > t0) t0 = a; if (c < t1) t1 = c; }
      if (t0 > t1) continue;
      if (Math.abs(dy) < 1e-6) { if (ay > y1) continue; }
      else { a = (-2 - ay) / dy; c = (y1 - ay) / dy; if (a > c) { tmp = a; a = c; c = tmp; } if (a > t0) t0 = a; if (c < t1) t1 = c; }
      if (t0 <= t1 && t0 > 0.001 && t0 < tmin) {
        if (b.poly) {
          // 多边形建筑：在 [t0, min(t1,tmin)] 内采样找第一个真正进入轮廓的位置
          const tEnd = Math.min(t1, tmin), span = tEnd - t0;
          if (span > 0) {
            let hitT = -1, pt = t0;
            if (NC.polyHit(b, ax + dx * t0, az + dz * t0, pad)) hitT = t0;
            else {
              const n = Math.max(2, Math.min(40, Math.ceil(Math.hypot(dx, dz) * span / 0.6)));
              for (let k = 1; k <= n; k++) {
                const tt = t0 + span * k / n;
                if (NC.polyHit(b, ax + dx * tt, az + dz * tt, pad)) { hitT = tt; break; }
                pt = tt;
              }
            }
            if (hitT >= 0) {
              if (hitT > t0) { let lo = pt, hi = hitT; for (let it = 0; it < 5; it++) { const mid = (lo + hi) * 0.5; if (NC.polyHit(b, ax + dx * mid, az + dz * mid, pad)) hi = mid; else lo = mid; } hitT = hi; }
              if (hitT > 0.001 && hitT < tmin) tmin = hitT;
            }
          }
        } else tmin = t0;
      }
    }
    return tmin;
  }

  // 相机子系统已拆至 js/camera.js（此处保留兼容入口）
  function computeCamPos() { return NC.Camera.computeCamPos(); }
  function snapCamera() { return NC.Camera.snapCamera(); }
  function edgeSteer(v) { return NC.Camera.edgeSteer(v); }
  function updateCamera(dt) { if (NC.Cinema && NC.Cinema.applyCam && NC.Cinema.applyCam()) return; NC.Camera.updateCamera(dt); }

  // 阴影按画质档位分档：贴图尺寸与正交范围同步缩放，切档时重建 shadow map
  function applyShadowQuality(q) {
    if (!sun) return;
    const lvl = q === 'low' ? 0 : (q === 'mid' ? 1 : 2);
    const size = [1024, 2048, 3072][lvl], ext = [55, 72, 85][lvl];
    sun.shadow.mapSize.set(size, size);
    const sc = sun.shadow.camera;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext;
    sc.updateProjectionMatrix();
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    sun.shadow.needsUpdate = true;
  }

  function syncSun() {
    const fx = G.focusX(), fz = G.focusZ();
    const sd = (NC.Env && NC.Env.sunDir) || SUN_DIR;
    sun.position.set(fx + sd.x * 220, sd.y * 220, fz + sd.z * 220);
    sun.target.position.set(fx, 0, fz);
    sun.target.updateMatrixWorld();
    if (sky) { sky.position.set(camera.position.x, 0, camera.position.z); sky.material.uniforms.uTime.value = G.time; }
    if (NC.updateChunks) NC.updateChunks(fx, fz);
    // 江景自适应：湘江两岸与橘子洲视野开阔、水面/天空铺满屏幕，进入轻量档避免掉帧
    const nearRiver = !insideCell && !!NC.inWater && (
      NC.inWater(fx + 120, fz) || NC.inWater(fx - 120, fz) ||
      NC.inWater(fx, fz + 120) || NC.inWater(fx, fz - 120));
    if (nearRiver !== G._riverZone) {
      G._riverZone = nearRiver;
      if (NC.Reflection && NC.Reflection.setZone) NC.Reflection.setZone(nearRiver);
      if (NC.CityLife && NC.CityLife.setZone) NC.CityLife.setZone(nearRiver);
    }
  }

  // ============================================================ HUD
  const mm = $('minimap'), mctx = mm.getContext('2d');
  const MAP_COLORS = {
    city: '#2b3a58', plaza: '#6a5444', mall: '#6e5844', huogong: '#7a4a3a', tianxin: '#255c3c', ferris: '#3f5a52',
    stadium: '#7a4a50', southstation: '#4a5a74', ifs: '#3c5a8a', broadcast: '#4a5a80', binjiang: '#5a5a6a',
    meixihu: '#6a6a78', hnu: '#5a3a34', academy: '#6a5240', yuelu: '#255c3c', park: '#255c3c',
  };

  // ---------------- 任务导航（V 开关）：小地图显示前往当前目标的道路路线 ----------------
  let navOn = false, navCache = null;
  // 当前最值得导航的目标：主线 > 差事中心任务 > 街头事件 > 随机差事
  function navTarget() {
    if (insideCell) return null;
    if (NC.Story && NC.Story.active()) {
      const mk = NC.Story.state.mk;
      return mk ? { x: mk.x, z: mk.z, name: '主线目标', color: '#ffc24a' } : null;
    }
    const jh = NC.Jobs && NC.Jobs.hud();
    if (jh) return { x: jh.x, z: jh.z, name: jh.name, color: '#ffd84a' };
    if (NC.Events) { const eh = NC.Events.hud(); if (eh) return { x: eh.x, z: eh.z, name: eh.name, color: '#ff6b6b' }; }
    const m = G.mission;
    if (m.stage === 1) return { x: m.tx, z: m.tz, name: '送达目标', color: '#45f0d8' };
    if (m.stage === 0 && m.cool <= 0) return { x: m.x, z: m.z, name: '差事接取点', color: '#ffd84a' };
    return null;
  }
  function toggleNav() {
    navOn = !navOn;
    navCache = null;
    try { localStorage.setItem('nc3d_nav', navOn ? '1' : '0'); } catch (e) {}
    if (navOn) {
      const t = navTarget();
      if (!t) notify('任务导航已开启 · 当前没有可导航的目标', '#9fe8ff');
      else {
        if (NC.Nav) NC.Nav.build();
        notify('任务导航已开启 · 前往「' + t.name + '」（V 关闭）', '#7ff3ff');
      }
    } else notify('任务导航已关闭', '#9fe8ff');
    NC.audio.ui();
  }
  function updateNav() {
    if (!navOn) { navCache = null; return; }
    const t = navTarget();
    if (!t) { navCache = null; return; }
    const fx = G.focusX(), fz = G.focusZ();
    const now = performance.now();
    const c = navCache;
    const need = !c || c.tx !== t.x || c.tz !== t.z || Math.hypot(fx - c.sx, fz - c.sz) > 24 || now - c.at > 5000;
    if (!need) return;
    if (c && now - c.at < 320) return;   // 目标持续移动时最多约 3 次/秒重算
    if (!NC.Nav || !NC.Nav.build()) return;
    const res = NC.Nav.route(fx, fz, t.x, t.z);
    navCache = { sx: fx, sz: fz, tx: t.x, tz: t.z, at: now, name: t.name, color: t.color, pts: res.pts, dist: res.dist, ok: res.ok, partial: !!res.partial };
  }
  // 地图上的路线：深色描边 + 亮青主线 + 流动虚线
  function drawNavRoute(w2s) {
    const c = navCache;
    if (!navOn || !c || !c.pts || c.pts.length < 2) return;
    const pts = c.pts;
    mctx.save();
    mctx.lineJoin = 'round'; mctx.lineCap = 'round';
    mctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const q = w2s(pts[i].x, pts[i].z);
      if (i === 0) mctx.moveTo(q[0], q[1]); else mctx.lineTo(q[0], q[1]);
    }
    mctx.strokeStyle = 'rgba(4,10,20,0.82)'; mctx.lineWidth = 7; mctx.stroke();
    mctx.strokeStyle = c.ok ? 'rgba(95,245,255,0.95)' : 'rgba(255,209,102,0.9)'; mctx.lineWidth = 3.6; mctx.stroke();
    mctx.setLineDash([5, 13]);
    mctx.lineDashOffset = -((G.time * 28) % 18);
    mctx.strokeStyle = 'rgba(255,255,255,0.95)'; mctx.lineWidth = 2.2; mctx.stroke();
    // 目标不在路网可达范围内（江心洲 / 山上）：最后一段离路直线用橙色虚线表示
    if (c.partial && pts.length >= 2) {
      const a = w2s(pts[pts.length - 2].x, pts[pts.length - 2].z), b = w2s(pts[pts.length - 1].x, pts[pts.length - 1].z);
      mctx.setLineDash([4, 5]); mctx.lineDashOffset = 0;
      mctx.beginPath(); mctx.moveTo(a[0], a[1]); mctx.lineTo(b[0], b[1]);
      mctx.strokeStyle = 'rgba(4,10,20,0.8)'; mctx.lineWidth = 6; mctx.stroke();
      mctx.strokeStyle = 'rgba(255,196,90,0.95)'; mctx.lineWidth = 3; mctx.stroke();
    }
    mctx.restore();
  }
  // 目标标记：在视野内画脉冲圆环，超出小地图范围时贴边显示方向箭头
  function drawNavTarget(w2s, S) {
    if (!navOn || !navCache) return;
    const c = navCache, col = c.color || '#5ff5ff';
    const q0 = w2s(c.tx, c.tz);
    const m = 14;
    if (q0[0] >= m && q0[0] <= S - m && q0[1] >= m && q0[1] <= S - m) {
      const r = 5.5 + Math.sin(G.time * 5.5) * 1.8;
      mctx.beginPath(); mctx.arc(q0[0], q0[1], r, 0, 7);
      mctx.strokeStyle = 'rgba(0,0,0,0.8)'; mctx.lineWidth = 3.4; mctx.stroke();
      mctx.strokeStyle = col; mctx.lineWidth = 2.2; mctx.stroke();
      mctx.fillStyle = col; mctx.beginPath(); mctx.arc(q0[0], q0[1], 2.4, 0, 7); mctx.fill();
    } else {
      const cx = S / 2, cy = S / 2, dx = q0[0] - cx, dy = q0[1] - cy;
      const half = S / 2 - 13, k = half / (Math.max(Math.abs(dx), Math.abs(dy)) || 1);
      const x = cx + dx * k, y = cy + dy * k, a = Math.atan2(dy, dx);
      mctx.save(); mctx.translate(x, y); mctx.rotate(a);
      mctx.fillStyle = col; mctx.strokeStyle = 'rgba(0,0,0,0.85)'; mctx.lineWidth = 2;
      mctx.beginPath(); mctx.moveTo(9, 0); mctx.lineTo(-5, 6.5); mctx.lineTo(-1.5, 0); mctx.lineTo(-5, -6.5); mctx.closePath();
      mctx.fill(); mctx.stroke();
      mctx.restore();
    }
  }
  // 小地图左上角的导航状态徽标
  function drawNavBadge(S) {
    if (!navOn) return;
    const has = !!(navCache && navCache.pts);
    const txt = has ? '导航 ' + Math.round(navCache.dist) + 'm' : '导航 · 暂无目标';
    mctx.save();
    mctx.font = '700 10px "Microsoft YaHei", "PingFang SC", sans-serif';
    mctx.textAlign = 'left'; mctx.textBaseline = 'middle';
    const w = mctx.measureText(txt).width + 14;
    mctx.fillStyle = 'rgba(6,14,24,0.84)';
    mctx.beginPath();
    if (mctx.roundRect) mctx.roundRect(6, 6, w, 18, 7); else mctx.rect(6, 6, w, 18);
    mctx.fill();
    mctx.strokeStyle = has ? 'rgba(95,245,255,0.65)' : 'rgba(255,255,255,0.25)'; mctx.lineWidth = 1; mctx.stroke();
    mctx.fillStyle = has ? '#aef8ff' : 'rgba(255,255,255,0.6)';
    mctx.fillText(txt, 13, 15.5);
    mctx.restore();
  }
  function drawMinimap() {
    const S = 176, Wd = W(), base = Wd.minimap;
    if (insideCell && NC.Interiors) { NC.Interiors.drawPlan(mctx, S, insideCell, player.x, player.z, cam.yaw); return; }
    const fx = G.focusX(), fz = G.focusZ();
    const RANGE = 340, sc = S / (RANGE * 2);
    const w2s = (x, z) => [(x - fx) * sc + S / 2, (z - fz) * sc + S / 2];
    mctx.fillStyle = '#182031'; mctx.fillRect(0, 0, S, S);
    if (base) {
      const bx = (fx - RANGE - base.x0) * base.sc, bz = (fz - RANGE - base.z0) * base.sc, bw = RANGE * 2 * base.sc;
      mctx.imageSmoothingEnabled = true;
      mctx.drawImage(base.canvas, bx, bz, bw, bw, 0, 0, S, S);
    }
    // 地标文字
    mctx.font = '700 9px "Microsoft YaHei", "PingFang SC", sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
    for (const l of Wd.labels) {
      if (!l.t) continue;
      const dx = l.x - fx, dz = l.z - fz;
      if (dx < -RANGE + 12 || dx > RANGE - 12 || dz < -RANGE + 12 || dz > RANGE - 12) continue;
      const q = w2s(l.x, l.z);
      mctx.lineWidth = 2.6; mctx.strokeStyle = 'rgba(6,10,18,0.85)'; mctx.strokeText(l.t, q[0], q[1]);
      mctx.fillStyle = l.kind === 1 ? 'rgba(160,230,255,0.95)' : 'rgba(255,244,220,0.95)'; mctx.fillText(l.t, q[0], q[1]);
    }
    drawNavRoute(w2s);
    // 现金与物资掉落
    for (const pk of G.pickups) {
      if (pk.taken) continue;
      const q = w2s(pk.x, pk.z);
      if (q[0] < -4 || q[0] > S + 4 || q[1] < -4 || q[1] > S + 4) continue;
      mctx.fillStyle = pk.kind === 'ammo' ? '#ffd84a' : pk.kind === 'medkit' ? '#ff5d73' : '#3ddc84';
      mctx.fillRect(q[0] - 1.6, q[1] - 1.6, 3.2, 3.2);
    }
    for (const sp of SHOPS) {
      const q = w2s(sp.x, sp.z);
      if (q[0] < -4 || q[0] > S + 4 || q[1] < -4 || q[1] > S + 4) continue;
      mctx.fillStyle = sp.kind === 'gun' ? '#ff8b4a' : sp.kind === 'barber' ? '#5fd8ff' : '#ff6fb5';
      mctx.beginPath(); mctx.arc(q[0], q[1], 2.8, 0, 7); mctx.fill();
      mctx.strokeStyle = 'rgba(0,0,0,0.6)'; mctx.lineWidth = 1; mctx.stroke();
    }
    // 可进入建筑的入口
    if (NC.Interiors && NC.Interiors.doors) {
      for (const d of NC.Interiors.doors) {
        const q = w2s(d.x, d.z);
        if (q[0] < -4 || q[0] > S + 4 || q[1] < -4 || q[1] > S + 4) continue;
        mctx.fillStyle = d.css || '#ffd166';
        mctx.beginPath(); mctx.arc(q[0], q[1], 3.1, 0, 7); mctx.fill();
        mctx.strokeStyle = 'rgba(0,0,0,0.8)'; mctx.lineWidth = 1.2; mctx.stroke();
      }
    }
    const dot = (x, z, c, r) => {
      const q = w2s(x, z);
      if (q[0] < -10 || q[0] > S + 10 || q[1] < -10 || q[1] > S + 10) return;
      mctx.fillStyle = c; mctx.beginPath(); mctx.arc(q[0], q[1], r, 0, 7); mctx.fill();
      mctx.strokeStyle = 'rgba(0,0,0,0.55)'; mctx.lineWidth = 1.4; mctx.stroke();
    };
    const m = G.mission;
    const pulse = 4 + Math.sin(G.time * 6) * 1.2;
    if (m.stage === 0 && m.cool <= 0) dot(m.x, m.z, '#ffd84a', pulse);
    if (m.stage === 1) dot(m.tx, m.tz, '#45f0d8', pulse);
    const jh = NC.Jobs && NC.Jobs.hud();
    if (jh) dot(jh.x, jh.z, '#ffd84a', pulse + 1);
    if (NC.Events) {
      const eh = NC.Events.hud();
      if (eh) dot(eh.x, eh.z, '#ff6b6b', pulse + 1);
      for (const c of NC.Events.collectibles()) {
        if (c.found) continue;
        const q = w2s(c.x, c.z);
        if (q[0] < -4 || q[0] > S + 4 || q[1] < -4 || q[1] > S + 4) continue;
        mctx.fillStyle = '#8be9ff';
        mctx.beginPath(); mctx.moveTo(q[0], q[1] - 2.8); mctx.lineTo(q[0] + 2.8, q[1]);
        mctx.lineTo(q[0], q[1] + 2.8); mctx.lineTo(q[0] - 2.8, q[1]); mctx.closePath(); mctx.fill();
      }
    }
    for (const v of G.vehicles) {
      if (v.dead || v.driver !== 'police') continue;
      const q = w2s(v.x, v.z);
      if (q[0] < -6 || q[0] > S + 6 || q[1] < -6 || q[1] > S + 6) continue;
      mctx.fillStyle = (Math.floor(G.time * 5) % 2) ? '#ff4455' : '#4488ff';
      mctx.beginPath(); mctx.arc(q[0], q[1], 3, 0, 7); mctx.fill();
    }
    for (const v of G.vehicles) {
      if (v.dead || v.driver !== 'army') continue;
      const q = w2s(v.x, v.z);
      if (q[0] < -6 || q[0] > S + 6 || q[1] < -6 || q[1] > S + 6) continue;
      mctx.fillStyle = '#ff2d4d'; mctx.fillRect(q[0] - 3.5, q[1] - 3.5, 7, 7);
      mctx.strokeStyle = '#ffffff'; mctx.lineWidth = 1; mctx.strokeRect(q[0] - 3.5, q[1] - 3.5, 7, 7);
    }
    // 开局赠送的摩托车（步行时在图上标出来）
    for (const v of G.vehicles) {
      if (!v.gift || v.dead || v === player.car) continue;
      const q = w2s(v.x, v.z);
      if (q[0] < -4 || q[0] > S + 4 || q[1] < -4 || q[1] > S + 4) continue;
      mctx.fillStyle = '#ff8a3c'; mctx.beginPath(); mctx.arc(q[0], q[1], 3.8, 0, 7); mctx.fill();
      mctx.strokeStyle = 'rgba(0,0,0,0.75)'; mctx.lineWidth = 1.2; mctx.stroke();
    }
    if (NC.Economy && NC.Economy.P.house >= 0) {
      const hs = NC.Economy.HOUSES[NC.Economy.P.house];
      if (hs) dot(hs.x, hs.z, '#7dffb2', 4.2);
    }
    if (NC.Life) {
      for (const z of NC.Life.ZONES) {
        const q = w2s(z.x, z.z);
        if (q[0] < -10 || q[0] > S + 10 || q[1] < -10 || q[1] > S + 10) continue;
        mctx.fillStyle = NC.Life.P.territories[z.id] ? 'rgba(125,255,178,0.35)' : 'rgba(255,59,92,0.35)';
        mctx.strokeStyle = NC.Life.P.territories[z.id] ? '#7dffb2' : '#ff3b5c'; mctx.lineWidth = 1;
        mctx.fillRect(q[0] - 7, q[1] - 7, 14, 14); mctx.strokeRect(q[0] - 7, q[1] - 7, 14, 14);
      }
    }
    if (NC.Landmarks) {
      for (const s of NC.Landmarks.spots()) {
        const q = w2s(s.x, s.z);
        if (q[0] < -6 || q[0] > S + 6 || q[1] < -6 || q[1] > S + 6) continue;
        const c = '#' + ('000000' + s.def.color.toString(16)).slice(-6);
        mctx.strokeStyle = c; mctx.lineWidth = 1.6;
        mctx.beginPath(); mctx.arc(q[0], q[1], 4.2, 0, 7); mctx.stroke();
        mctx.fillStyle = c; mctx.beginPath(); mctx.arc(q[0], q[1], 1.7, 0, 7); mctx.fill();
      }
    }
    for (const pd of G.peds) { if (!pd.dead && pd.isCop) { const q = w2s(pd.x, pd.z); if (q[0] > -4 && q[0] < S + 4 && q[1] > -4 && q[1] < S + 4) { mctx.fillStyle = '#ff8844'; mctx.fillRect(q[0] - 2, q[1] - 2, 4, 4); } } }
    for (const pd of G.peds) { if (!pd.dead && pd.gang) { const q = w2s(pd.x, pd.z); if (q[0] > -4 && q[0] < S + 4 && q[1] > -4 && q[1] < S + 4) { mctx.fillStyle = '#ff2d4d'; mctx.fillRect(q[0] - 2.5, q[1] - 2.5, 5, 5); } } }
    for (const pd of G.peds) { if (!pd.dead && pd.mil) { const q = w2s(pd.x, pd.z); if (q[0] > -4 && q[0] < S + 4 && q[1] > -4 && q[1] < S + 4) { mctx.fillStyle = '#e83a2a'; mctx.fillRect(q[0] - 3, q[1] - 3, 6, 6); mctx.strokeStyle = '#fff'; mctx.lineWidth = 0.8; mctx.strokeRect(q[0] - 3, q[1] - 3, 6, 6); } } }
    for (const pd of G.peds) { if (!pd.dead && pd.homie) { const q = w2s(pd.x, pd.z); if (q[0] > -4 && q[0] < S + 4 && q[1] > -4 && q[1] < S + 4) { mctx.fillStyle = '#7dffb2'; mctx.fillRect(q[0] - 2.5, q[1] - 2.5, 5, 5); mctx.strokeStyle = '#0b2018'; mctx.lineWidth = 1; mctx.strokeRect(q[0] - 2.5, q[1] - 2.5, 5, 5); } } }
    drawNavTarget(w2s, S);
    // 玩家箭头
    const q = w2s(fx, fz);
    const a = player.car ? player.car.angle : player.angle;
    const fxx = Math.sin(a), fzz = Math.cos(a), rx = -fzz, rz = fxx;
    mctx.fillStyle = '#ffffff'; mctx.strokeStyle = '#0b1220'; mctx.lineWidth = 1.6;
    mctx.beginPath();
    mctx.moveTo(q[0] + fxx * 8.5, q[1] + fzz * 8.5);
    mctx.lineTo(q[0] - fxx * 5 + rx * 5.2, q[1] - fzz * 5 + rz * 5.2);
    mctx.lineTo(q[0] - fxx * 2.2, q[1] - fzz * 2.2);
    mctx.lineTo(q[0] - fxx * 5 - rx * 5.2, q[1] - fzz * 5 - rz * 5.2);
    mctx.closePath(); mctx.fill(); mctx.stroke();
    // 视野圈
    mctx.strokeStyle = 'rgba(255,255,255,0.16)'; mctx.lineWidth = 1; mctx.beginPath(); mctx.arc(S / 2, S / 2, 24, 0, 7); mctx.stroke();
    drawNavBadge(S);
  }

  function districtName(x, z) {
    if (NC.isIsland && NC.isIsland(x, z) && x > -2600 && x < -1400) return z > 2300 ? '橘子洲头 · 青年毛泽东雕像' : (z < 700 ? '橘子洲 · 湘江之心' : '橘子洲 · 橘洲公园');
    if (NC.inRiver && NC.inRiver(x, z)) return '湘江';
    if (x < -7300 || (x < -6400 && z > -1150 && z < 1700)) {
      if (NC.inWater && NC.inWater(x, z)) return '梅溪湖';
      if (z > 520) return '桃花岭公园';
      if (Math.hypot(x + 8250, z + 280) < 95) return '梅溪湖 · 节庆岛';
      if (z < -560 || x > -7700) return '梅溪湖 · 国际新城';
      return '梅溪湖 · 环湖公园';
    }
    if (x < -3750) {
      if (z > 1000 && z < 1750) return '岳麓山 · 岳麓书院';
      if (z >= 1750) return '岳麓山 · 湖南大学';
      return '岳麓山';
    }
    if (x < -2500) {
      if (z < -2600) return '银盆岭';
      if (z < -200) return '溁湾镇 · 西湖文化园';
      if (z < 850) return '望月湖 · 湖南师大';
      if (z < 1800) return '湖南大学 · 天马山';
      return '后湖 · 中南大学';
    }
    if (x < -1200) {
      if (z < -2200) return '开福寺 · 湘江北路';
      if (z < -500) return '湘江中路 · 开福';
      if (z < 950) return '湘江风光带 · 杜甫江阁';
      return '湘江风光带 · 南门口';
    }
    if (x < 0) {
      if (z < -1400) return '湘雅路 · 开福';
      if (z < -600) return '中山亭 · 芙蓉广场';
      if (z < -150) return '五一广场 · 国金中心';
      if (z < 400) return '解放西 · 黄兴路步行街';
      if (z < 850) return '坡子街 · 火宫殿';
      return '天心阁 · 南门口';
    }
    if (x < 900) {
      if (z < -1500) return '湘雅医院 · 芙蓉路';
      if (z < -300) return '芙蓉广场';
      if (z < 900) return '侯家塘 · 芙蓉路';
      if (z < 1700) return '贺龙体育场';
      if (z < 2300) return '侯家塘 · 田汉大剧院';
      return '南二环';
    }
    if (x < 2400) {
      if (z < -1800) return '烈士公园 · 省博物馆';
      if (z < -400) return '芙蓉路 · 长沙站';
      if (z < 1200) return '韶山路 · 摩天轮';
      return '贺龙体育馆 · 韶山路';
    }
    if (x < 3350 && z > -320 && z < 40) return '长沙火车站';
    if (z < -3000) return '四方坪';
    if (z < -1500) return '浏阳河 · 烈士公园';
    if (z < 800) return '长沙火车站 · 五里牌';
    return '雨花 · 万家丽';
  }

  let envLabelCache = '';
  // 街景生态子系统已拆至 js/streetlife.js（此处保留兼容入口）
  function syncUmbrellas() { return NC.StreetLife.syncUmbrellas(); }
  function updateStreetLife(dt) { return NC.StreetLife.update(dt); }

  function updateHud() {
    $('money').textContent = player.money.toLocaleString('en-US');
    const stEls = $('stars').children;
    for (let i = 0; i < WANTED_MAX; i++) stEls[i].className = i < G.wanted ? 'on' : '';
    const hp = Math.max(0, Math.ceil(player.hp));
    $('hpFill').style.width = hp + '%';
    $('hpNum').textContent = hp;
    $('hpFill').style.background = hp < 30 ? 'linear-gradient(90deg,#ff2d4d,#ff5d5d)' : 'linear-gradient(90deg,#ff4d6d,#ff8f6b)';
    if (player.car) {
      const v = player.car;
      $('modeTag').textContent = '驾驶 · ' + v.spec.name;
      $('speedNum').textContent = Math.round(Math.abs(v.speed) * 3.6);
      $('carName').textContent = v.spec.name + (v.type !== 'tank' && v.type !== 'apc' ? ' · 氮气 ' + Math.round(v.nitro || 0) + '%' : '') + (v.hp < v.spec.hp * 0.4 ? ' · 车损严重' : '');
    } else if (insideCell) {
      const lx = player.x - insideCell.cx, lz = player.z - insideCell.cz, c = insideCell.counter;
      const nearExit = lz > insideCell.RZ - 1.5 && Math.abs(lx) < 1.35;
      const nearC = c && Math.hypot(lx - c.x, lz - c.z) < c.r;
      const prop = nearExit ? null : insideProp(insideCell);
      const propHint = prop ? (prop.kind === 'vending' ? '按 E · 售货机（-$15 回血）' : prop.kind === 'jukebox' ? '按 E · 点唱机换台' : '按 E · 看电视') : null;
      $('modeTag').textContent = nearExit ? '按 E · 离开' : propHint || (nearC ? '按 E · ' + (insideCell.shop ? '交易' : '互动') : '室内 · ' + insideCell.short);
      $('speedNum').textContent = Math.round(player.speed * 3.6);
      $('carName').textContent = insideCell.name;
    } else {
      const nd = G.state === 'play' && !G.panelOpen ? nearestDoor() : null;
      const ns = G.state === 'play' && !G.panelOpen ? nearestShop() : null;
      const homieN = G.peds.filter(p => p.homie && !p.dead).length;
      const canRecruit = G.state === 'play' && !G.panelOpen && homieN < (NC.Jobs ? NC.Jobs.homieCap() : 4) ? recruitablePeds(18).length : 0;
      const lmh = G.state === 'play' && !G.panelOpen && NC.Landmarks ? NC.Landmarks.hint() : null;
      $('modeTag').textContent = player.swimming ? (player.underwater ? '潜水中 · 按 Space 上浮' : '游泳中 · WASD 划水 / Shift 加速 / C 下潜')
        : G.bustT > 0 ? '举手投降中 · ' + Math.max(0, 3 - G.bustT).toFixed(1) + ' 秒'
        : G.search ? '警方搜索区域 · 避开警力加速消星'
        : G.wanted > 0 && G.stealth ? '藏匿中 · 热度 ' + Math.round(Math.max(0, G.heat))
        : canRecruit ? '按 H · 收编小弟（附近 ' + canRecruit + ' 人）' : lmh ? lmh.hint : nd ? '按 E · 进入' + nd.short : ns ? '按 E · ' + ns.name : '步行';
      $('speedNum').textContent = Math.round(player.speed * 3.6);
      $('carName').textContent = player.swimming ? '游泳 · 湘江' : nd ? '入口 · ' + nd.name : ns ? '商店 · ' + ns.name : '步行';
    }
    const wpn = WEAPONS[player.weapon];
    $('weaponName').textContent = wpn.name + (player.reloadT > 0 ? ' · 换弹中' : '');
    const an = $('ammoNum');
    if (player.weapon === 'fist') { an.textContent = '徒手'; an.style.color = '#fff'; }
    else {
      an.textContent = player.mag[player.weapon] + ' / ' + player.ammo[player.weapon];
      an.style.color = player.mag[player.weapon] === 0 ? '#ff6b6b' : (player.mag[player.weapon] <= Math.ceil(wpn.mag * 0.25) ? '#ffd166' : '#fff');
    }
    const rn = $('radioName');
    if (player.car && G.radio > 0) { rn.classList.remove('hidden'); rn.textContent = '♪ ' + RADIO_NAMES[G.radio]; } else rn.classList.add('hidden');
    if (G.phoneOpen) updatePhone();
    const m = G.mission, mb = $('missionBar');
    const jobName = m.type === 'taxi' ? '出租载客' : m.type === 'courier' ? '加急文件' : '快递配送';
    const jh = NC.Jobs && NC.Jobs.hud();
    if (insideCell || (NC.Story && NC.Story.active())) mb.classList.add('hidden');
    else if (jh) {
      mb.classList.remove('hidden'); mb.classList.add('deliver');
      $('missionText').textContent = '[' + jh.name + '] ' + jh.text + ' · ' + jh.dist + ' 米' + (jh.timer ? ' · 剩余 ' + Math.ceil(jh.timer) + ' 秒' : '');
      $('missionFill').style.width = (jh.maxTimer ? NC.clamp(jh.timer / jh.maxTimer * 100, 0, 100) : 100) + '%';
    } else if (m.stage === 1) {
      mb.classList.remove('hidden'); mb.classList.add('deliver');
      const d = Math.round(Math.hypot(G.focusX() - m.tx, G.focusZ() - m.tz));
      const verb = m.type === 'taxi' ? '送达乘客' : m.type === 'courier' ? '加急送达文件' : '送达包裹';
      $('missionText').textContent = verb + ' · 距离 ' + d + ' 米 · 剩余 ' + Math.max(0, Math.ceil(m.timer)) + ' 秒';
      $('missionFill').style.width = NC.clamp(m.timer / m.maxTimer * 100, 0, 100) + '%';
    } else if (m.cool <= 0) {
      mb.classList.remove('hidden', 'deliver');
      const d = Math.round(Math.hypot(G.focusX() - m.x, G.focusZ() - m.z));
      $('missionText').textContent = '前往黄色标记接取「' + jobName + '」· 距离 ' + d + ' 米';
      $('missionFill').style.width = '100%';
    } else mb.classList.add('hidden');
    const eb = $('eventBar');
    if (eb) {
      const eh = NC.Events && NC.Events.hud();
      if (eh) {
        eb.classList.remove('hidden');
        $('eventText').textContent = '[' + eh.name + '] ' + eh.text + ' · ' + eh.dist + ' 米 · 剩余 ' + Math.ceil(eh.timer) + ' 秒';
        $('eventFill').style.width = NC.clamp(eh.timer / eh.maxTimer * 100, 0, 100) + '%';
      } else eb.classList.add('hidden');
    }
    const lb = $('lmBar');
    if (lb) {
      const lh = NC.Landmarks && NC.Landmarks.hud();
      if (lh) {
        lb.classList.remove('hidden');
        $('lmText').textContent = '[' + lh.name + '] ' + lh.text;
        $('lmFill').style.width = '100%';
      } else lb.classList.add('hidden');
    }
    const de = $('district'); if (de) de.textContent = insideCell ? '室内 · ' + insideCell.name : districtName(G.focusX(), G.focusZ());
    const ei = $('envInfo');
    if (ei && NC.Env) { const lb = NC.Env.label(); if (lb !== envLabelCache) { envLabelCache = lb; ei.textContent = lb; } }
    const sh = $('swimHud');
    if (sh) {
      sh.classList.toggle('hidden', !player.swimming || G.state !== 'play');
      if (player.swimming) {
        const sf = $('swimFill'); if (sf) sf.style.width = NC.clamp(player.stamina, 0, 100).toFixed(0) + '%';
        const ss = $('swimState'); if (ss) ss.textContent = player.underwater ? '潜水中' : player.sprinting ? '加速划水' : '水面划行';
        const uw = $('underwater'); if (uw) uw.classList.toggle('on', player.underwater);
      } else {
        const uw = $('underwater'); if (uw) uw.classList.remove('on');
      }
    }
    const cr = $('cross');
    cr.classList.toggle('on', player.onFoot && G.state === 'play' && !insideCell && !player.swimming);
    cr.classList.toggle('reloading', player.reloadT > 0);
    cr.style.setProperty('--gap', (5 + player.bloom * 9 + (player.speed > 5 ? 6 : player.speed > 0.5 ? 2.5 : 0) + (player.aiming ? -1.5 : 0)).toFixed(1) + 'px');
    const hm = $('hitmark');
    if (hm) { const on = G.hitT > 0; hm.classList.toggle('on', on); hm.classList.toggle('head', on && G.hitHead); hm.classList.toggle('kill', on && G.hitKill); }
    $('dmg').classList.toggle('on', G.dmgFlash > 0.3);
    drawMinimap();
  }

  // ============================================================ 剧情系统接口（供 js/story.js 调用）
  const storyNpcs = new Map();
  const storyCars = new Map();
  let storyGang = [];
  // 在 (x,z) 附近找一个不在建筑/水里的落脚点
  function freeSpot(x, z, r0, r1) {
    const lo = r0 === undefined ? 2 : r0, hi = r1 === undefined ? 14 : r1;
    for (let t = 0; t < 180; t++) {
      const a = Math.random() * Math.PI * 2, d = NC.rand(lo, hi);
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (NC.inWater(px, pz) || NC.hitAABB(px, pz, 0.7)) continue;
      return { x: px, z: pz };
    }
    // 随机取点全被挡住（比如目标坐标本身就在大楼里）：向外螺旋找最近的可站立点
    for (let d = Math.max(1.5, Math.min(lo, hi)); d <= 180; d += 1.5) {
      const n = Math.max(10, Math.round(d * 1.8));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        if (NC.inWater(px, pz) || NC.hitAABB(px, pz, 0.9)) continue;
        return { x: px, z: pz };
      }
    }
    return { x: x, z: z };
  }
  // 剧情关键女性角色优先使用新接入的 SF_* 造型；新角色包迟到时不阻塞剧情
  const SF_CAST = { man: 'SF_College', shen: 'SF_Urban' };
  const SF_UPGRADE = {
    'RPM_Female_01': 'SF_College', 'RPM_Female_02': 'SF_College',
    'RPM_Female_03': 'SF_Nova', 'Female_Adult_13': 'SF_Arianna',
  };
  function storyCastModel(id, model) {
    if (!NC.Chars || !NC.Chars.sfReadyCount || !NC.Chars.sfReadyCount()) return model;
    const want = SF_CAST[id] || SF_UPGRADE[model];
    if (!want) return model;
    if (NC.Chars._glb[want]) return want;
    const alt = NC.Chars.randomSFLook && NC.Chars.randomSFLook();
    return alt ? alt.model : model;
  }
  function refreshStoryCast() {
    if (!NC.Chars || !NC.Chars.sfReadyCount || !NC.Chars.sfReadyCount()) return;
    for (const id of Array.from(storyNpcs.keys())) {
      const r = storyNpcs.get(id);
      if (!r || !r.p || r.p.remove || !r.p.story) continue;
      const m = r.p.ch && r.p.ch.model;
      const want = storyCastModel(id, m);
      if (want && want !== m) {
        const p = r.p;
        storySpawnNpc(id, { x: p.x, z: p.z, angle: p.angle, model: want, clip: p.storyClip, cell: r.cell });
      }
    }
  }
  function storySpawnNpc(id, o) {
    o = o || {};
    storyRemoveNpc(id);
    const look = NC.Chars && NC.Chars.ready ? { model: storyCastModel(id, o.model || NC.Chars.PLAYER_DEFAULT) } : null;
    const p = new NC.Ped(scene, null, look);
    p.story = true; p.state = 'story'; p.isCop = false; p.gang = false;
    p.storyClip = o.clip || 'idle'; p.hp = 99999; p.maxHp = 99999;
    p.x = o.x; p.z = o.z; p.angle = o.angle || 0;
    p.mesh.visible = !o.cell;
    p.mesh.position.set(p.x, NC.groundH(p.x, p.z), p.z); p.mesh.rotation.set(0, p.angle, 0);
    if (p.ch) { p.ch.play(p.storyClip, { fade: 0 }); p.ch.setWeapon(o.weapon || null); }
    G.peds.push(p);
    storyNpcs.set(id, { p: p, cell: o.cell || null });
    return p;
  }
  function storyRemoveNpc(id) {
    const r = storyNpcs.get(id); if (!r) return;
    r.p.remove = true;
    storyNpcs.delete(id);
  }
  function storyClearNpcs() { for (const id of Array.from(storyNpcs.keys())) storyRemoveNpc(id); }
  function storySpawnGang(x, z, n, o) {
    o = o || {};
    const models = ['Male_Adult_04', 'Male_Adult_06', 'Male_Adult_07', 'Male_Adult_17', 'Male_Adult_05'];
    for (let i = 0; i < n; i++) {
      const q = freeSpot(x, z, 7, 17);
      const boss = !!o.boss && i === 0;
      const look = NC.Chars && NC.Chars.ready ? { model: boss ? 'Male_Adult_13' : NC.pick(models) } : null;
      const p = new NC.Ped(scene, null, look);
      p.gang = true; p.isCop = false; p.state = 'cop'; p.hp = boss ? 240 : 60; p.maxHp = p.hp;
      p.x = q.x; p.z = q.z; p.angle = Math.atan2(player.x - q.x, player.z - q.z);
      p.mesh.visible = true;
      p.mesh.position.set(p.x, NC.groundH(p.x, p.z), p.z); p.mesh.rotation.set(0, p.angle, 0);
      if (p.ch) { p.ch.setWeapon('pistol'); p.ch.play('aim1', { fade: 0 }); } else NC.poseHuman(p.mesh, 0, 0, { aim: true });
      p.shootT = NC.rand(0.9, 1.7);
      G.peds.push(p);
      storyGang.push(p);
    }
    return n;
  }
  function storyGangAlive() {
    let n = 0;
    for (const p of storyGang) if (!p.dead && G.peds.indexOf(p) >= 0) n++;
    return n;
  }
  function storyClearGang(removeAll) {
    if (removeAll) for (const p of storyGang) if (!p.dead) p.remove = true;
    storyGang = [];
  }
  function storySpawnCar(id, type, x, z, ang, o) {
    o = o || {};
    storyRemoveCar(id);
    const v = new NC.Vehicle(type || 'suv', o.color || 0x252832, x, z, ang || 0, { driver: o.flee ? 'traffic' : 'none' });
    if (o.flee) v.ai = { mode: 'storyFlee', wps: o.wps || [], idx: 0, baseSpeed: o.speed || 17, stuckT: 0, reverseT: 0 };
    addVehicle(v);
    storyCars.set(id, { v: v, closeT: 0 });
    return v;
  }
  function storyRemoveCar(id) {
    const r = storyCars.get(id); if (!r) return;
    removeVehicle(r.v);
    storyCars.delete(id);
  }
  function storyChaseCar(id, dt) {
    const r = storyCars.get(id);
    if (!r) return { active: false, stopped: true };
    const v = r.v;
    if (!v || v.dead) return { active: false, dead: true };
    if (v.driver === 'none' || !v.ai || v.ai.mode !== 'storyFlee') return { active: false, stopped: true };
    const d = Math.hypot(v.x - G.focusX(), v.z - G.focusZ());
    if (d < 15 || v.hp < v.spec.hp * 0.6) r.closeT = (r.closeT || 0) + (dt || 0.016);
    else r.closeT = Math.max(0, (r.closeT || 0) - (dt || 0.016) * 0.4);
    if (r.closeT >= 2.5 || v.hp < v.spec.hp * 0.3) {
      v.driver = 'none'; v.ai = null; v.handbrake = true; v.throttle = 0; v.brake = 1;
      return { active: false, stopped: true };
    }
    return { active: true, dist: Math.round(d), hp: Math.round(v.hp), closeT: r.closeT };
  }
  const storyApi = {
    notify: notify,
    marker(x, z, color) {
      storyMark.position.set(x, NC.groundH(x, z), z);
      const u = storyMark.userData, c = color === undefined ? 0xffc24a : color;
      u.ring.material.color.setHex(c); u.beam.material.color.setHex(c); u.cone.material.color.setHex(c);
      u.beam.visible = true;
      storyMark.visible = true;
    },
    hideMarker() { if (storyMark) storyMark.visible = false; },
    spawnNpc: storySpawnNpc, removeNpc: storyRemoveNpc,
    npcPos(id) { const r = storyNpcs.get(id); return r && r.p && !r.p.remove ? { x: r.p.x, z: r.p.z, cell: !!r.cell } : null; },
    spawnGang: storySpawnGang, gangAlive: storyGangAlive, clearGang: storyClearGang,
    giveMoney(n) { player.money += n; },
    heal(n) { player.hp = Math.min(100, player.hp + n); },
    giveWeapon(kind, mag, ammo) {
      if (kind === 'shotgun' || kind === 'smg') {
        player.owned[kind] = true;
        player.mag[kind] = mag || WEAPONS[kind].mag;
        player.ammo[kind] = ammo || mag || WEAPONS[kind].mag;
      } else player.ammo[kind] = Math.min(120, (player.ammo[kind] || 0) + (ammo || 24));
      selectWeapon(kind);
    },
    addWanted(n) { addWanted(n); },
    wanted() { return G.wanted; },
    insideCell() { return !!insideCell; },
    insideKind() { return insideCell ? insideCell.kind : null; },
    playerPos() { return { x: G.focusX(), z: G.focusZ(), car: !!player.car, hp: player.hp, inside: !!insideCell }; },
    freeSpot: freeSpot,
    setDialog(open) {
      G.dialogOpen = !!open;
      if (open) {
        I.mouse.left = false; I.mouse.right = false;
        if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) {} }
      } else if (G.state === 'play' && !G.panelOpen && !shopOpen) requestLock();
    },
    // 结局：把镜头转向橘子洲上空，把时间拨到夜里十点（与剧情“今晚十点”呼应）
    faceTo(x, z) {
      const yaw = Math.atan2(x - player.x, z - player.z);
      player.angle = yaw; cam.yaw = yaw; cam.pitch = -0.06; cam.manualT = 0; snapCamera();
    },
    fireworks() {
      // 结局：把时间拨到夜里十点（与剧情“今晚十点”呼应），夜空下烟花才看得清
      if (NC.Env && NC.Env.setTime) NC.Env.setTime(22.0);
      if (NC.Fireworks) NC.Fireworks.trigger(40, false);
    },
    // 剧情 NPC 可见性：室内 NPC 只在玩家进入对应室内单元时显示
    syncNpcs() { for (const r of storyNpcs.values()) { if (r.p && !r.p.remove) r.p.mesh.visible = r.cell ? (r.cell === insideCell) : true; } },
    // 扩展：剧情载具 / 护送 / 潜行 / 结局控制
    spawnStoryCar: storySpawnCar,
    removeStoryCar: storyRemoveCar,
    storyCarPos(id) {
      const r = storyCars.get(id); if (!r || !r.v) return null;
      const v = r.v;
      return { x: v.x, z: v.z, ang: v.angle, hp: v.hp, speed: v.speed, dead: !!v.dead, driver: v.driver };
    },
    chaseCar: storyChaseCar,
    npcSetPos(id, x, z) {
      const r = storyNpcs.get(id); if (!r || !r.p || r.p.remove) return;
      r.p.x = x; r.p.z = z; r.p.mesh.position.x = x; r.p.mesh.position.z = z; r.p.mesh.position.y = NC.groundH(x, z);
    },
    npcHp(id) { const r = storyNpcs.get(id); return r && r.p ? (r.p.hp <= 0 ? 0 : r.p.hp / (r.p.maxHp || 1)) : 0; },
    shots() { return G.storyShots || 0; },
    money() { return player.money; },
    setTime(h) { if (NC.Env && NC.Env.setTime) NC.Env.setTime(h); },
    clearWanted() { G.wanted = 0; G.heat = 0; clearPolice(); },
    // 电影化过场传送：安全退出载具/室内后落到指定坐标，不打断当前镜头
    teleport(x, z) {
      if (player.car) { try { exitCar(true); } catch (e) {} }
      if (insideCell) { try { exitInterior(true); } catch (e) {} }
      player.x = x; player.z = z; player.y = NC.groundH(x, z);
      if (player.mesh) player.mesh.position.set(x, player.y, z);
      snapCamera();
      return { x: x, z: z };
    },
    playerY() { return player.y; },
  };

  // ============================================================ 流程控制
  function requestLock() {
    const c = $('game');
    if (document.pointerLockElement === c) return;
    try {
      const p = c.requestPointerLock();
      if (p && p.catch) p.catch(function () { I.mouse.lockFail = true; if (NC.onLockChange) NC.onLockChange(false); });
    } catch (e) { I.mouse.lockFail = true; if (NC.onLockChange) NC.onLockChange(false); }
  }

  function startGame(loadSave) {
    $('menu').classList.add('hidden');
    $('hud').classList.remove('hidden');
    resetGame();
    G.state = 'play';
    const sp = W().spawn || { x: -250, z: 144, angle: -Math.PI / 2 };
    cam.yaw = sp.angle - 0.6; cam.pitch = 0.22;
    snapCamera();
    requestLock();
    $('lockHint').classList.toggle('hidden', I.mouse.locked);
    if (loadSave && NC.Economy && NC.Economy.load()) {
      notify('欢迎回到星城 · 按 L 打开车库与资产', '#9fe8ff');
    } else {
      if (NC.Story) NC.Story.start();
      else notify('欢迎来到长沙 · 五一广场 · 按 F 上车，跟着黄色标记走', '#9fe8ff');
      notify('开局礼包 · 霓虹摩托已停在旁边（F 上车）', '#ffd166');
      notify('按 L 打开车库 / 改装 / 房产 / 存档', '#9fe8ff');
    }
  }

  // 鼠标 / 转向灵敏度（0.4× ~ 2.5×，- / = 调整并记住）
  function setSens(v) {
    G.sens = Math.round(NC.clamp(v, 0.4, 2.5) * 10) / 10;
    try { localStorage.setItem('nc3d_sens', String(G.sens)); } catch (e) {}
    notify('鼠标灵敏度 ' + G.sens.toFixed(1) + '×（- / = 调整）', '#9fe8ff');
  }

  function onKey(code) {
    if (G.state === 'menu') {
      if (code === 'Enter' || code === 'Space') { NC.audio.init(); NC.audio.resume(); startGame(); }
      return;
    }
    if (G.state !== 'play') return;
    if (G.photoMode) {
      if (code === 'KeyO' || code === 'Escape') togglePhoto();
      else if (code === 'Space') { if (photoSt) photoSt.shot = true; }
      return;
    }
    if (G.dialogOpen) {
      // 剧情对话中：E / 回车 / 空格 / F 推进对话，其余按键屏蔽
      if (code === 'KeyE' || code === 'Enter' || code === 'Space' || code === 'KeyF') { if (NC.Story) NC.Story.advance(); }
      return;
    }
    if (G.panelOpen) { if (code === 'Escape') { if (G.jobBoardOpen) closeJobBoard(); else if (G.econOpen) closeEconBoard(); else if (G.lmBoardOpen) closeLandmarkBoard(); else closeShop(); } return; }
    if (code === 'Escape' && NC.Landmarks && NC.Landmarks.cinematic()) { NC.Landmarks.cancelCine(); return; }
    if (code === 'KeyF') toggleCar();
    else if (code === 'KeyR') { if (player.onFoot) startReload(); }
    else if (code === 'Backspace') { resetGame(); snapCamera(); if (NC.Story) NC.Story.start(); notify('已重新开始', '#9fe8ff'); requestLock(); }
    else if (code === 'Space') { if (player.onFoot) player.jump = true; }
    else if (code === 'Digit1') selectWeapon('fist');
    else if (code === 'Digit2') selectWeapon('pistol');
    else if (code === 'Digit3') selectWeapon('smg');
    else if (code === 'Digit4') selectWeapon('shotgun');
    else if (code === 'Digit5') selectWeapon('rpg');
    else if (code === 'Digit6') selectWeapon('grenade');
    else if (code === 'KeyH') recruitHomie();
    else if (code === 'KeyJ') openJobBoard();
    else if (code === 'KeyK') { if (!(NC.Events && NC.Events.interact()) && NC.Landmarks) NC.Landmarks.interact(); }
    else if (code === 'KeyL') openEconBoard();
    else if (code === 'KeyM') openLandmarkBoard();
    else if (code === 'KeyU') cycleHomieMode();
    else if (code === 'KeyV') toggleNav();
    else if (code === 'KeyB') bribePolice();
    else if (code === 'KeyC') doRoll();
    else if (code === 'KeyX') {
      if (player.car) { G.camMode = G.camMode ? 0 : 1; notify(G.camMode ? '视角 → 引擎盖 / 第一人称（X 切回）' : '视角 → 追尾镜头', '#9fe8ff'); NC.audio.ui(); }
      else notify('驾驶时按 X 可切换 追尾 / 引擎盖视角', '#ffd166');
    }
    else if (code === 'KeyO') togglePhoto();
    else if (code === 'KeyQ') cycleWeapon(-1);
    else if (code === 'KeyE') {
      if (insideCell) insideInteract(insideCell);
      else { const d = nearestDoor(); if (d) enterInterior(d); else { const s = nearestShop(); if (s) openShop(s); } }
    }
    else if (code === 'KeyN') togglePhone();
    else if (code === 'KeyT') { if (NC.Env) { NC.Env.addTime(2); notify('时间 → ' + NC.Env.label(), '#ffe08a'); } }
    else if (code === 'KeyY') { if (NC.Env) { const nm = NC.Env.cycleWeather(); syncUmbrellas(); notify('天气 → ' + nm, '#9fe8ff'); } }
    else if (code === 'KeyG') { if (NC.Fireworks && NC.Fireworks.trigger(38, false)) NC.audio.ok(); }
    else if (code === 'KeyP') {
      const order = ['high', 'mid', 'low'], names = { high: '高（清晰）', mid: '中', low: '低（流畅）' };
      G.quality = G.quality || 'high';
      G.quality = order[(order.indexOf(G.quality) + 1) % order.length];
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, G.quality === 'low' ? 1 : 2));
      if (NC.PostFX && NC.PostFX.setQuality) NC.PostFX.setQuality(G.quality);
      if (NC.Reflection && NC.Reflection.setQuality) NC.Reflection.setQuality(G.quality);
      applyShadowQuality(G.quality);
      notify('画质 → ' + names[G.quality], '#9fe8ff');
    }
    else if (code === 'Minus' || code === 'NumpadSubtract') setSens((G.sens || 1) - 0.1);
    else if (code === 'Equal' || code === 'NumpadAdd') setSens((G.sens || 1) + 0.1);
    else if (code === 'Tab') toggleWheel(!G.wheelOpen);
    else if (code === 'BracketLeft') cycleRadio(-1);
    else if (code === 'BracketRight') cycleRadio(1);
    else if (code === 'Escape') { if (shopOpen) closeShop(); else if (G.wheelOpen) toggleWheel(false); else if (G.phoneOpen) togglePhone(); }
  }

  // ============================================================ 主循环
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000; last = now;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    // 电影化慢动作：只缩放主循环时间步长
    if (NC.Cinema && NC.Cinema.timeScale && NC.Cinema.timeScale !== 1) dt *= NC.Cinema.timeScale;
    G.time += dt;
    if (NC.Env) NC.Env.update(dt);
    if (NC.syncWindowRoom) NC.syncWindowRoom(NC.Env ? NC.Env.night : 0.8);
    if (NC.Fireworks) NC.Fireworks.update(dt);
    updateSignals();
    { const sp = W().spinners; for (let i = 0; i < sp.length; i++) sp[i].obj.rotation[sp[i].axis] += sp[i].speed * dt; }

    if (NC.Detail) NC.Detail.update(dt, player.x, player.z);
    if (NC.Interiors && NC.Interiors.tick) NC.Interiors.tick(G.time);
    if (NC.Facade) NC.Facade.update(dt, player.x, player.z, camera);
    if (NC.CityLife) NC.CityLife.update(dt, player.x, player.z, camera);
    if (G.photoMode) { updatePhoto(dt); return; }
    if (G.state === 'menu') {
      updateVehicles(dt);
      updatePeds(dt);
      NC.particles.update(dt);
      animateMarkers(dt);
      syncSun(); updateCamera(dt);
      if (!G.holdRender) renderFrame(dt);
      return;
    }
    if (G.state === 'wasted') {
      G.wastedT -= dt;
      if (player.ch) player.ch.update(dt);
      updateVehicles(dt);
      updatePeds(dt);
      NC.particles.update(dt);
      animateMarkers(dt);
      syncSun(); updateCamera(dt);
      if (G.wastedT <= 0) respawn();
      if (!G.holdRender) renderFrame(dt);
      updateHud();
      return;
    }
    if (NC.Landmarks && NC.Landmarks.cinematic()) {
      NC.Landmarks.update(dt);
      NC.particles.update(dt);
      animateMarkers(dt);
      syncSun(); updateHud();
      if (!G.holdRender) renderFrame(dt);
      return;
    }

    if (!G.dialogOpen) { if (player.onFoot) updatePlayerFoot(dt); else updatePlayerCar(dt); }
    updateVehicles(dt);
    // 摩托：updateVehicles 推进车辆后再同步一次骑手，避免高速时骑手落后车身一帧
    if (player.car && player.car.type === 'moto' && !player.car.dead) {
      const c = player.car;
      player.x = c.x; player.z = c.z;
      player.mesh.position.set(c.x - Math.sin(c.angle) * 0.34, 0.16, c.z - Math.cos(c.angle) * 0.34);
      player.mesh.rotation.set(c.pitch || 0, c.angle, (c.leanZ || 0) * 0.92);
    }
    updatePeds(dt);
    if (!insideCell) updateHomieFollow(dt);
    updateBullets(dt);
    updateProjectiles(dt);
    updatePickups(dt);
    if (NC.Events) NC.Events.update(dt);
    if (NC.Economy) NC.Economy.update(dt);
    if (NC.Landmarks) NC.Landmarks.update(dt);
    if (NC.Life) NC.Life.update(dt);
    updateStreetLife(dt);
    if (!insideCell) {
      const aj = NC.Jobs && NC.Jobs.active();
      if (aj && !aj.legacy) { missionMark.visible = false; deliveryMark.visible = false; NC.Jobs.update(dt); }
      else updateMission(dt);
    }
    if (NC.Story) NC.Story.update(dt);
    updateWanted(dt);
    updateBust(dt);
    updateHeli(dt);
    updateRegen(dt);
    if (!G.dialogOpen) updateWeaponState(dt);
    if (player.ch) player.ch.update(dt);
    animateMarkers(dt);
    NC.particles.update(dt);
    if (NC.Skid) NC.Skid.update(dt);

    // 音频
    if (player.car) { const c = player.car; NC.audio.engine(Math.abs(c.speed) / c.spec.vmax, c.throttle, true); }
    else NC.audio.engine(0, 0, false);
    let siren = 0;
    if (G.wanted > 0) {
      for (const v of G.vehicles) {
        if (v.dead || v.driver !== 'police') continue;
        const d = Math.hypot(v.x - G.focusX(), v.z - G.focusZ());
        siren = Math.max(siren, NC.clamp(1 - d / 110, 0, 1));
      }
    }
    NC.audio.siren(siren);
    NC.audio.radio(dt, G.radio, !!player.car || !!insideCell);
    // 分区环境音：室内 / 江边 / 商业街 / 夜色
    if (NC.audio.ambient) {
      const fz = G.focusZ(), fx = G.focusX();
      const nearRiver = !insideCell && (NC.inWater(fx + 55, fz) || NC.inWater(fx - 55, fz));
      NC.audio.ambient(insideCell ? 'indoor' : nearRiver ? 'river' : (NC.Env && NC.Env.night > 0.5 ? 'night' : 'street'));
    }

    updateCamera(dt);
    syncSun();
    updateNav();
    updateHud();
    if (!G.holdRender) renderFrame(dt);
  }

  // ============================================================ 启动
  function boot() {
    try {
      init();
    } catch (e) {
      console.error(e);
      const l = $('loading'); if (l) { l.classList.remove('hidden'); l.textContent = '初始化失败：' + (e && e.message ? e.message : e); }
      throw e;
    }
    if (NC.Cinema) NC.Cinema.init(player, cam, camera);
    window.__NC = { G, player, cam, NC, rebuildPlayerMesh, jobs: NC.Jobs, events: NC.Events, economy: NC.Economy, landmarks: NC.Landmarks, openJobBoard, closeJobBoard, openEconBoard, closeEconBoard, openLandmarkBoard, closeLandmarkBoard, story: NC.Story, storyApi: storyApi, firework: function (s) { if (NC.Fireworks) NC.Fireworks.trigger(s || 38, false); }, start: startGame, addWanted, recruitHomie, spawnMil, spawnArmy, explodeAt, dropCash, damagePlayer, spawnPolice, spawnTraffic, spawnPed, spawnFootCop, spawnFleePed, toggleCar, triggerWasted, snapCamera, selectWeapon, cycleWeapon, togglePhone, toggleWheel, openShop, closeShop, cycleRadio, SHOPS, WEAPONS, initShops, updateHeli, startReload, aimPoint, hitMark, doRoll, cycleHomieMode, bribePolice, dropItem, exitCar, togglePhoto, findVault, busted, spawnRoadblock, syncUmbrellas, toggleNav, navTarget, navCache: function () { return navCache; }, life: NC.Life, detail: NC.Detail, facade: NC.Facade, cityLife: NC.CityLife, assets3d: NC.Assets3D, photoState: function () { return photoSt; }, nearestDoor, enterInterior, exitInterior, insideInteract, get interior() { return insideCell; }, renderNow() { if (NC.Env) NC.Env.update(0); updateSignals(); syncSun(); updateCamera(0.016); updateHud(); renderFrame(0.016); }, get renderer() { return renderer; }, get scene() { return scene; }, get camera() { return camera; }, get sun() { return sun; }, get applyShadowQuality() { return applyShadowQuality; } };
    // 着色器预编译：叶卡材质在树块里共享，只需临时打开一个分块即可覆盖全部材质类型，
    // 避免进入湘江/橘子洲等新视野时首次编译阻塞主线程 1~2 秒
    try {
      const ct0 = performance.now();
      const treeChunks = (NC.CityLife && NC.CityLife.treeChunks) || [];
      const probeChunk = treeChunks.length ? treeChunks[0].group : null;
      if (probeChunk) probeChunk.visible = true;
      renderer.compile(scene, camera);
      if (probeChunk) probeChunk.visible = false;
      if (window.__NC_LOAD_T) window.__NC_LOAD_T.compile = Math.round(performance.now() - ct0);
    } catch (e) { console.warn('shader precompile failed', e); }
    $('loading').classList.add('hidden');
    $('menu').classList.remove('hidden');
    // 新角色包就绪后立即替换周边路人，并由 maintainSF 在后续全程持续维护
    if (NC.Chars) {
      const swapToSF = function () {
        sfTickT = 0;
        maintainSF(0);
        refreshStoryCast();
      };
      NC.Chars.onSFReady = swapToSF;
      NC.Chars.onReady = swapToSF;
    }
    // 第二阶段资源（其余人物模型）进游戏后后台下载，下载后由 Chars.preload 自动预取
    // 新角色包（sfGirls）已与首屏并行下载：到达时通知角色系统立刻优先解析
    if (NC.Loader) {
      NC.Loader.onSF = function () {
        if (NC.Chars && NC.Chars.ready) NC.Chars.preload();
      };
      if (NC.Loader.loadRest) NC.Loader.loadRest();
    }
    requestAnimationFrame(frame);
  }
  let dlP = 0, cp = 0, pp = 0, ctyP = 0, drcP = 0;
  const _lt = { t0: performance.now() }; window.__NC_LOAD_T = _lt;
  function loadStep(p) { const l = $('loading'); if (l) l.textContent = '正在加载长沙城市数据 / 人物 / 街景模型… ' + Math.round(p * 100) + '%'; }
  function refreshStep() { loadStep(dlP * 0.24 + ctyP * 0.08 + drcP * 0.03 + (cp * 0.7 + pp * 0.3) * 0.65); }
  const loaderJob = NC.Loader ? NC.Loader.load(function (v) { dlP = v; refreshStep(); }).catch(function (e) { console.warn('binary loader failed, fallback to inline packages', e); dlP = 0.05; return NC.Loader.loadFallback(function (v) { dlP = v; refreshStep(); }); }) : Promise.resolve();
  // 城市数据与 Draco 解码器改为异步并行加载（原先作为同步 script 阻塞 HTML 解析）
  const cityJob = NC.Loader && NC.Loader.loadCity ? NC.Loader.loadCity(function (v) { ctyP = v; refreshStep(); }).catch(function (e) { console.warn('citydata load failed', e); ctyP = 1; refreshStep(); }) : Promise.resolve();
  const dracoJob = NC.Loader && NC.Loader.loadDraco ? NC.Loader.loadDraco(function (v) { drcP = v; refreshStep(); }).catch(function (e) { console.warn('draco load failed', e); drcP = 1; refreshStep(); }) : Promise.resolve();
  Promise.all([loaderJob, cityJob, dracoJob]).then(function () {
    _lt.dl = Math.round(performance.now() - _lt.t0);
    // 城市数据就绪后再把梅溪湖片区并入（meixihu.js 已包成延迟初始化）
    if (NC.MeixihuInit) { try { NC.MeixihuInit(); } catch (e) { console.warn('meixihu init failed', e); } }
    const cc0Job = NC.CC0 ? NC.CC0.load().catch(function (e) { console.warn('cc0 load failed', e); }) : Promise.resolve();
    if (!NC.Chars) return cc0Job;
    const jobs = [cc0Job, NC.Chars.init(function (v) { cp = v; refreshStep(); }).catch(function (e) { console.warn('chars init failed', e); cp = 1; })];
    if (NC.Props) jobs.push(NC.Props.init(function (v) { pp = v; refreshStep(); }).catch(function (e) { console.warn('props init failed', e); pp = 1; }));
    if (NC.Assets3D) jobs.push(NC.Assets3D.load().catch(function (e) { console.warn('assets3d init failed', e); }));
    return Promise.all(jobs);
  }).then(function () { loadStep(1); _lt.parse = Math.round(performance.now() - _lt.t0); boot(); _lt.boot = Math.round(performance.now() - _lt.t0); });
})(window.NC);

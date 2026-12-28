/* 星城 3D — 橘子洲周末烟花秀
 * 粒子池化，多种花型（菊花 / 柳条 / 牡丹 / 环形 / 闪星），夜间全城可见，
 * 每晚 20:00 自动燃放（雨天暂停），按 G 可随时手动燃放。 */
(function (NC) {
  'use strict';
  const FW = NC.Fireworks = {};
  const MAX = 2600;             // 粒子池
  const CX = -1830, CZ = 1600;  // 橘子洲上空燃放点

  let points = null, geo = null, pos = null, col = null, psize = null;
  let parts = [], rockets = [];
  let active = false, showT = 0, nextLaunch = 0, autoFired = false;
  let scene = null, notified = false;

  const PALETTE = [
    [1.0, 0.82, 0.36],  // 金
    [1.0, 0.34, 0.28],  // 绯红
    [0.40, 0.95, 0.55], // 翠绿
    [0.38, 0.68, 1.0],  // 宝蓝
    [0.85, 0.45, 1.0],  // 紫
    [1.0, 0.96, 0.88],  // 银白
    [1.0, 0.55, 0.18],  // 橙
  ];

  function glowTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.28, 'rgba(255,255,255,0.9)');
    grd.addColorStop(0.6, 'rgba(255,255,255,0.28)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  FW.init = function (sc) {
    scene = sc;
    if (points) return;
    pos = new Float32Array(MAX * 3);
    col = new Float32Array(MAX * 3);
    psize = new Float32Array(MAX);
    geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(psize, 1));
    geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTex: { value: glowTexture() }, uPx: { value: Math.min(window.devicePixelRatio || 1, 2) } },
      vertexShader: 'attribute float size; varying vec3 vCol; uniform float uPx; void main(){ vCol=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=clamp(size*uPx*(2400.0/max(1.0,-mv.z)),1.5,110.0); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D uTex; varying vec3 vCol; void main(){ vec4 t=texture2D(uTex,gl_PointCoord); gl_FragColor=vec4(vCol*t.rgb, t.a); }',
      vertexColors: true, fog: false,
    });
    points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 8;
    points.visible = false;
    points.layers.set(2);
    scene.add(points);
  };

  function spawnParticle(x, y, z, vx, vy, vz, life, rgb, size, drag, grav, twinkle) {
    if (parts.length >= MAX) return;
    parts.push({ x, y, z, vx, vy, vz, life, max: life, r: rgb[0], g: rgb[1], b: rgb[2], size, drag, grav, twinkle: !!twinkle });
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function burst(x, y, z, c1, c2, kind) {
    const N = kind === 'willow' ? 190 : kind === 'ring' ? 150 : 220;
    for (let i = 0; i < N; i++) {
      let vx, vy, vz, sp, life, size, drag = 0.986, grav = 9.5, twinkle = false;
      const rgb = Math.random() < 0.72 ? c1 : c2;
      if (kind === 'ring') {
        const a = (i / N) * Math.PI * 2 + rnd(-0.04, 0.04);
        sp = rnd(24, 30);
        vx = Math.cos(a) * sp; vz = Math.sin(a) * sp; vy = rnd(-2.5, 2.5);
        life = rnd(1.7, 2.4); size = rnd(3.2, 5.2); grav = 6.5; twinkle = true;
      } else if (kind === 'willow') {
        const th = Math.acos(rnd(-1, 1)), ph = Math.random() * Math.PI * 2;
        sp = rnd(15, 26);
        vx = Math.sin(th) * Math.cos(ph) * sp; vz = Math.sin(th) * Math.sin(ph) * sp; vy = Math.cos(th) * sp * 0.9 + 3;
        life = rnd(2.5, 3.8); size = rnd(2.6, 4.4); drag = 0.975; grav = 11.5;
      } else if (kind === 'peony') {
        const th = Math.acos(rnd(-1, 1)), ph = Math.random() * Math.PI * 2;
        sp = rnd(14, 24);
        vx = Math.sin(th) * Math.cos(ph) * sp; vz = Math.sin(th) * Math.sin(ph) * sp; vy = Math.cos(th) * sp;
        life = rnd(1.3, 2.0); size = rnd(4.2, 7.2); grav = 8.0; twinkle = true;
      } else { // 菊花：均匀球壳 + 芯
        const th = Math.acos(rnd(-1, 1)), ph = Math.random() * Math.PI * 2;
        sp = rnd(28, 42) * (i < 40 ? 0.45 : 1);
        vx = Math.sin(th) * Math.cos(ph) * sp; vz = Math.sin(th) * Math.sin(ph) * sp; vy = Math.cos(th) * sp;
        life = rnd(1.8, 2.8); size = rnd(3.0, 5.4); twinkle = Math.random() < 0.5;
      }
      spawnParticle(x, y, z, vx, vy, vz, life, rgb, size, drag, grav, twinkle);
    }
    // 爆裂闪光核心
    spawnParticle(x, y, z, 0, 0, 0, 0.24, [1, 1, 1], 26, 1, 0, false);
    if (NC.audio && NC.audio.firework) NC.audio.firework(x, z, 0.8);
  }

  function launch() {
    const x = CX + rnd(-850, 850), z = CZ + rnd(-1400, 1400);
    const apex = rnd(95, 185);
    const c1 = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    let c2 = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    if (c2 === c1) c2 = PALETTE[(PALETTE.indexOf(c1) + 3) % PALETTE.length];
    const kinds = ['chrysanthemum', 'willow', 'peony', 'ring'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const dur = rnd(1.0, 1.55);
    rockets.push({ x, y: 2, z, vy: 2 * (apex - 2) / dur, apex, c1, c2, kind, trail: 0, life: 0, dur: dur });
    if (NC.audio && NC.audio.firework) NC.audio.firework(x, z, 0.22);
  }

  function updateParts(dt) {
    let n = 0;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.vy -= p.grav * dt;
      const d = Math.pow(p.drag, dt * 60);
      p.vx *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = p.life / p.max;
      const tw = p.twinkle ? (0.65 + 0.35 * Math.sin(p.life * 34 + i)) : 1;
      const fade = Math.pow(k, 0.7) * tw;
      pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z;
      col[n * 3] = Math.min(1.4, p.r * fade * 1.2);
      col[n * 3 + 1] = Math.min(1.4, p.g * fade * 1.2);
      col[n * 3 + 2] = Math.min(1.4, p.b * fade * 1.2);
      psize[n] = p.size * (0.55 + 0.45 * k);
      n++;
    }
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.life += dt;
      const u = Math.min(1, r.life / r.dur);
      r.y = 2 + (r.apex - 2) * (1 - (1 - u) * (1 - u)); // 减速上升到 apex
      r.trail += dt;
      if (r.trail > 0.018 && n < MAX) {
        r.trail = 0;
        spawnParticle(r.x + rnd(-0.4, 0.4), r.y, r.z + rnd(-0.4, 0.4), rnd(-1, 1), rnd(-2, 0), rnd(-1, 1), 0.22, [1, 0.72, 0.32], 2.6, 0.94, 2, false);
      }
      if (u >= 1) {
        burst(r.x, r.apex, r.z, r.c1, r.c2, r.kind);
        rockets.splice(i, 1);
      }
    }
    geo.setDrawRange(0, Math.min(n, MAX));
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    geo.attributes.size.needsUpdate = true;
    points.visible = n > 0;
  }

  FW.trigger = function (sec, quiet) {
    FW.init(scene || (NC.game && NC.game.scene));
    if (!points) return false;
    active = true;
    showT = Math.max(showT, sec || 34);
    nextLaunch = Math.min(nextLaunch, 0.1);
    if (!quiet && NC.game && NC.game.notify) NC.game.notify('🎆 橘子洲烟花秀开始 · 湘江两岸可观赏', '#ffd166');
    return true;
  };
  FW.stop = function () { active = false; showT = 0; nextLaunch = 0; };
  FW.update = function (dt) {
    if (!points || !scene) return;
    const g = NC.game;
    const tod = NC.Env ? NC.Env.tod : 0;
    const weather = NC.Env ? NC.Env.weather : 'clear';
    const isNight = tod >= 19.5 || tod < 4.5;
    // 每晚 20:00 自动燃放（雨天暂停），周末（周六/周日）更持久
    if (g && g.state === 'play') {
      const day = new Date().getDay();
      const weekend = day === 0 || day === 6;
      if (!autoFired && tod >= 20 && tod < 20.5 && isNight && weather !== 'rain') {
        autoFired = true;
        FW.trigger(weekend ? 55 : 34, false);
      } else if (tod < 19 || tod >= 21) autoFired = false;
    }
    if (active && showT > 0) {
      showT -= dt;
      nextLaunch -= dt;
      if (nextLaunch <= 0) {
        launch();
        if (Math.random() < 0.45) launch(); // 有时连发
        nextLaunch = rnd(0.55, 1.15);
      }
      if (showT <= 0) active = false;
    }
    if (parts.length || rockets.length) updateParts(Math.min(dt, 0.05));
    else points.visible = false;
  };
  FW.count = function () { return parts.length; };
  FW.active = function () { return active; };
})(window.NC = window.NC || {});

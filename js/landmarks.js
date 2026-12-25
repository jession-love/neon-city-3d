/* ============================================================
   landmarks.js — 核心地标玩法化与可进入体验
   by main.js 通过 NC.Landmarks.init(api) 注入宿主能力
   ============================================================ */
(function (NC) {
  'use strict';
  const DEFS = [
    { id: 'mao', name: '橘子洲 · 烟花台', x: -2078, z: 2855, r: 42, color: 0xffd166, kind: 'fireworks', pay: 180, xp: 60, cd: 30, desc: '在青年毛泽东雕像下燃放一场专属烟花', hint: '按 K · 燃放定制烟花' },
    { id: 'academy', name: '岳麓书院 · 寻诗碑', x: -4005, z: 1335, r: 46, color: 0x8be9ff, kind: 'steles', pay: 420, xp: 100, cd: 0, desc: '在千年庭院寻访三块题诗古碑', hint: '按 K · 书院寻诗' },
    { id: 'fountain', name: '梅溪湖 · 音乐喷泉', x: -8250, z: -280, r: 52, color: 0x5ac8ff, kind: 'fountain', pay: 260, xp: 70, cd: 35, desc: '节庆岛水幕灯光音乐秀', hint: '按 K · 开启音乐喷泉' },
    { id: 'taiping', name: '太平街 · 夜市', x: -1035, z: -140, r: 28, color: 0xff6fb5, kind: 'nightmarket', pay: 0, xp: 30, cd: 15, desc: '臭豆腐、糖油粑粑与小龙虾，回血并获得活力', hint: '按 K · 逛夜市吃小吃（$60）' },
    { id: 'dufu', name: '杜甫江阁 · 湘江游船', x: -1269, z: 834, r: 40, color: 0x7dffb2, kind: 'cruise', pay: 360, xp: 90, cd: 40, desc: '登上游船沿湘江夜游，饱览两岸灯火', hint: '按 K · 登上湘江游船' },
    { id: 'ifs', name: '国金中心 · 云端观景', x: -243, z: 71, r: 58, color: 0xffb36b, kind: 'view', pay: 220, xp: 75, cd: 25, desc: '452 米高空俯瞰整座星城', hint: '按 K · 登顶云端观景' },
    { id: 'tianxin', name: '天心阁 · 古城击鼓', x: -24, z: 975, r: 36, color: 0xff8b6b, kind: 'drum', pay: 200, xp: 65, cd: 25, desc: '登阁击鼓，点亮古城夜色与烟花', hint: '按 K · 击鼓亮灯' },
    { id: 'garage', name: '星城修车厂', x: -560, z: 420, r: 22, color: 0x9fe8ff, kind: 'service', pay: 0, xp: 0, cd: 0, desc: '快速修复当前车辆或车库内所有车辆', hint: '按 K · 修车厂服务', fee: 80 },
    { id: 'hospital', name: '湘雅医院', x: -320, z: 560, r: 22, color: 0xff7d8a, kind: 'service', pay: 0, xp: 0, cd: 0, desc: '紧急救治，体力回满', hint: '按 K · 医院救治（$120）', fee: 120 },
    { id: 'police', name: '五一派出所', x: -180, z: 320, r: 22, color: 0x6ea8ff, kind: 'service', pay: 0, xp: 0, cd: 0, desc: '自首缴纳保释金，消除通缉', hint: '按 K · 派出所自首', fee: 0 },
  ];
  const P = { done: {}, cd: {}, visits: {} };
  let api = null, spots = [], active = null, cine = null;

  function notify(t, c) { api.notify(t, c); }
  function reward(d) {
    const pay = d.pay || 0, xp = d.xp || 0;
    api.player.money += pay;
    if (NC.Jobs && xp) { NC.Jobs.addXp(xp); NC.Jobs.P.rep += Math.round(xp / 2); }
    P.done[d.id] = (P.done[d.id] || 0) + 1;
    const pe = document.getElementById('phoneLm');
    if (pe) { let n = 0; for (const x of DEFS) if (x.kind !== 'service' && P.done[x.id]) n++; pe.textContent = n + ' / 7'; }
    notify('完成「' + d.name + '」' + (pay ? ' · +$' + pay : '') + (xp ? ' · 经验 +' + xp : ''), '#7dffb2');
    if (api.audio && api.audio.ok) api.audio.ok();
  }
  function mat(color, em) {
    return new THREE.MeshStandardMaterial({ color: color, roughness: 0.35, metalness: 0.45, emissive: em || 0x000000, emissiveIntensity: em ? 0.8 : 0 });
  }
  function addBox(g, w, h, d, x, y, z, color, em) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, em));
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  }
  function addGlow(g, x, y, z, color, r) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r || 0.32, 10, 8), new THREE.MeshBasicMaterial({ color: color, toneMapped: false }));
    m.position.set(x, y, z); g.add(m); return m;
  }
  function makeBeacon(d, spot) {
    const g = new THREE.Group(); g.position.set(spot.x, 0, spot.z);
    const col = d.color;
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.8, 3.4, 36),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.75, toneMapped: false, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.14; g.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.3, 20, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    beam.position.y = 10; g.add(beam);
    const dia = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    dia.position.y = 4.2; g.add(dia);
    // 每个地标的小型主题装置
    const k = d.kind;
    if (k === 'fireworks') {
      for (let i = 0; i < 3; i++) addBox(g, 0.7, 1.1, 0.7, -3 + i * 3, 0.55, -5, 0x2a2f3d, 0xffae42);
      addBox(g, 2.6, 1.2, 0.6, 0, 0.6, -6.6, 0x1a2030, 0xffd166);
    } else if (k === 'steles') {
      for (let i = 0; i < 3; i++) addBox(g, 1.0, 2.2, 0.35, -3 + i * 3, 1.1, -5.5, 0xc8c2b4, 0x8be9ff);
    } else if (k === 'nightmarket') {
      for (let i = 0; i < 4; i++) {
        const x = -5.4 + i * 3.6, z = -6.2;
        addBox(g, 2.8, 1.0, 1.6, x, 0.5, z, 0x6b3b2a);
        addBox(g, 3.0, 0.18, 1.8, x, 2.35, z, 0xd94248, 0xff6b5a);
        addBox(g, 0.12, 2.2, 0.12, x - 1.35, 1.2, z - 0.7, 0x4b2d20);
        addBox(g, 0.12, 2.2, 0.12, x + 1.35, 1.2, z - 0.7, 0x4b2d20);
        addGlow(g, x, 2.7, z - 0.8, 0xffb057, 0.26);
      }
    } else if (k === 'drum') {
      addBox(g, 3.2, 1.0, 3.2, 0, 0.5, -6, 0x6a3226);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.4, 18), mat(0x9c3a2c, 0xff7b4a));
      drum.position.set(0, 1.7, -6); g.add(drum);
    } else if (k === 'cruise') {
      addBox(g, 8, 0.45, 3.2, 0, 0.25, -9, 0x5a3a28);
      addBox(g, 2.4, 0.7, 2.4, 0, 0.7, -9, 0xe8d9b8, 0xffd166);
    } else if (k === 'view') {
      addBox(g, 5, 0.2, 5, 0, 0.1, -7, 0x2a3448, 0xffb36b);
      addBox(g, 0.5, 3.2, 0.5, 0, 1.7, -7, 0x8ea4bd);
    } else if (k === 'service') {
      addBox(g, 4.2, 0.25, 3.2, 0, 0.13, -6, 0x2b3646, col);
      addBox(g, 4.2, 2.6, 0.3, 0, 1.4, -7.5, 0x202a3a, col);
      addGlow(g, 0, 2.9, -7.4, col, 0.34);
    }
    api.scene.add(g);
    return { group: g, ring: ring, beam: beam, dia: dia };
  }

  function init(a) {
    api = a;
    spots = [];
    for (const d of DEFS) {
      const q = api.freeSpot(d.x, d.z, 2, 14);
      const spot = { x: q.x, z: q.z };
      spots.push({ def: d, x: spot.x, z: spot.z, vis: makeBeacon(d, spot) });
    }
  }
  function nearest() {
    const fx = api.G.focusX(), fz = api.G.focusZ();
    let best = null, bd = 1e9;
    for (const s of spots) {
      const d = Math.hypot(fx - s.x, fz - s.z);
      if (d < s.def.r && d < bd) { bd = d; best = s; }
    }
    return best;
  }
  function cdLeft(id) { return Math.max(0, (P.cd[id] || 0) - api.G.time); }
  function setCd(d) { if (d.cd) P.cd[d.id] = api.G.time + d.cd; }

  // ---------------- 书院寻诗：三块古碑
  function startSteles(s) {
    clearActive();
    const steles = [];
    for (let i = 0; i < 3; i++) {
      const q = api.freeSpot(s.x, s.z, 8, 40);
      const g = new THREE.Group(); g.position.set(q.x, 0, q.z);
      addBox(g, 1.1, 2.5, 0.45, 0, 1.25, 0, 0xd6cdb8, 0x8be9ff);
      const orb = addGlow(g, 0, 3.2, 0, 0x8be9ff, 0.42);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.6, 24), new THREE.MeshBasicMaterial({ color: 0x8be9ff, side: THREE.DoubleSide, transparent: true, opacity: 0.8, toneMapped: false, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12; g.add(ring);
      api.scene.add(g);
      steles.push({ x: q.x, z: q.z, g: g, orb: orb, got: false });
    }
    active = { kind: 'steles', def: s.def, steles: steles, got: 0 };
    notify('岳麓书院寻诗 · 寻访庭院中的三块题诗古碑', '#8be9ff');
  }
  function updateSteles(dt) {
    if (!active) return;
    for (const st of active.steles) {
      if (st.got) continue;
      st.orb.position.y = 3.2 + Math.sin(api.G.time * 3) * 0.25;
      if (Math.hypot(api.player.x - st.x, api.player.z - st.z) < 3.8) {
        st.got = true; active.got++;
        api.scene.remove(st.g);
        if (api.audio && api.audio.ok) api.audio.ok();
        notify('寻得古碑 ' + active.got + ' / 3', '#8be9ff');
      }
    }
    if (active.got >= 3) { reward(active.def); active = null; }
  }

  // ---------------- 音乐喷泉
  function startFountain(s) {
    clearActive();
    const jets = [];
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2, rr = 44 + (i % 3) * 12;
      const x = s.x + Math.cos(a) * rr, z = s.z + Math.sin(a) * rr;
      if (!NC.inWater(x, z)) continue;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.2, 1, 10),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0x5ac8ff : 0xff79c6, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      m.position.set(x, 0.4, z); api.scene.add(m);
      jets.push({ m: m, ph: i * 0.7 });
    }
    const lights = [];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight([0x5ac8ff, 0xff79c6, 0xffd166][i], 2.2, 120, 1.5);
      l.position.set(s.x + (i - 1) * 28, 14, s.z); api.scene.add(l); lights.push(l);
    }
    active = { kind: 'fountain', def: s.def, t: 0, max: 16, jets: jets, lights: lights };
    setCd(s.def); reward(s.def);
    notify('梅溪湖音乐喷泉开启 · 持续 16 秒', '#5ac8ff');
  }
  function updateFountain(dt) {
    active.t += dt;
    for (const j of active.jets) {
      const h = 6 + Math.abs(Math.sin(api.G.time * 2.6 + j.ph)) * 14;
      j.m.scale.y = h; j.m.position.y = h * 0.5;
    }
    for (let i = 0; i < active.lights.length; i++) active.lights[i].color.setHSL((api.G.time * 0.3 + i / 3) % 1, 0.85, 0.6);
    if (active.t >= active.max) { clearActive(); }
  }

  // ---------------- 湘江游船（电影镜头）
  function findWaterPath(ax, az) {
    for (let d = 20; d <= 480; d += 12) {
      for (let i = 0; i < 32; i++) {
        const a = i / 32 * Math.PI * 2;
        const wx = ax + Math.cos(a) * d, wz = az + Math.sin(a) * d;
        if (!NC.inWater(wx, wz)) continue;
        for (let k = 0; k < 24; k++) {
          const dir = k / 24 * Math.PI * 2;
          const pts = [];
          for (let s = 0; s <= 420; s += 35) {
            const px = wx + Math.cos(dir) * s, pz = wz + Math.sin(dir) * s;
            if (!NC.inWater(px, pz)) break;
            pts.push({ x: px, z: pz });
          }
          if (pts.length >= 9) return pts;
        }
      }
    }
    return null;
  }
  function makeBoat() {
    const g = new THREE.Group();
    addBox(g, 5, 1.2, 15, 0, 0.6, 0, 0x3c2c22);
    addBox(g, 4.4, 0.2, 15.6, 0, 1.25, 0, 0xd9c6a5, 0xffd166);
    addBox(g, 3.6, 2.2, 10, 0, 2.4, -0.8, 0xf0e6d2, 0xffe2b4);
    addBox(g, 4.0, 0.25, 10.6, 0, 3.6, -0.8, 0x2a3a4a, 0x5ac8ff);
    addBox(g, 2.2, 1.4, 2.8, 0, 4.35, -2.2, 0xd9d2c4, 0xffb36b);
    for (let i = -2; i <= 2; i++) addGlow(g, 2.1, 2.9, i * 2.6, 0xff6b5a, 0.22), addGlow(g, -2.1, 2.9, i * 2.6, 0xff6b5a, 0.22);
    const l = new THREE.PointLight(0xffd2a0, 2.0, 34, 1.6); l.position.set(0, 4.6, 0); g.add(l);
    return g;
  }
  function startCruise(s) {
    const path = findWaterPath(s.x, s.z);
    if (!path) { notify('附近江面暂时无法通航', '#ffd166'); return false; }
    const boat = makeBoat(); api.scene.add(boat);
    cine = { kind: 'cruise', def: s.def, t: 0, max: 20, path: path, boat: boat, done: false };
    setCd(s.def);
    notify('已登上湘江游船 · 按 ESC 可提前结束', '#7dffb2');
    return true;
  }
  function updateCruise(dt) {
    cine.t += dt;
    const u = Math.min(1, cine.t / cine.max), f = u * (cine.path.length - 1);
    const i = Math.min(cine.path.length - 2, Math.floor(f)), t = f - i;
    const a = cine.path[i], b = cine.path[i + 1];
    const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    cine.boat.position.set(x, 0.05, z); cine.boat.rotation.set(0, yaw, 0);
    const cam = api.cam, camera = api.camera;
    const bx = x - Math.sin(yaw) * 22, bz = z - Math.cos(yaw) * 22;
    camera.position.set(bx, 11.5 + Math.sin(cine.t * 0.5) * 1.2, bz);
    camera.lookAt(x + Math.sin(yaw) * 26, 2.2, z + Math.cos(yaw) * 26);
    cam.x = bx; cam.y = 11.5; cam.z = bz; cam.manualT = 99;
    if (cine.t >= cine.max) { finishCruise(); }
  }
  function finishCruise() {
    if (!cine || cine.done) return;
    cine.done = true;
    if (cine.boat) api.scene.remove(cine.boat);
    reward(cine.def);
    cine = null;
    if (api.snapCamera) api.snapCamera();
  }

  // ---------------- IFS 云端观景（电影镜头）
  function startView(s) {
    cine = { kind: 'view', def: s.def, t: 0, max: 12, x: s.def.x, z: s.def.z, done: false };
    setCd(s.def);
    notify('国金中心 452 米云端观景 · 按 ESC 结束', '#ffb36b');
  }
  function updateView(dt) {
    cine.t += dt;
    const a = cine.t * 0.22, cam = api.cam, camera = api.camera;
    const x = cine.x + Math.cos(a) * 46, z = cine.z + Math.sin(a) * 46;
    camera.position.set(x, 466, z);
    camera.lookAt(cine.x + Math.cos(a + 0.9) * 220, 20, cine.z + Math.sin(a + 0.9) * 220);
    cam.x = x; cam.y = 466; cam.z = z; cam.manualT = 99;
    if (cine.t >= cine.max) { finishView(); }
  }
  function finishView() {
    if (!cine || cine.done) return;
    cine.done = true;
    reward(cine.def);
    cine = null;
    if (api.snapCamera) api.snapCamera();
  }

  // ---------------- 服务点
  function service(s) {
    const d = s.def, p = api.player, E = NC.Economy;
    if (d.id === 'garage') {
      if (p.car && !p.car.dead) {
        const miss = Math.max(0, p.car.spec.hp - p.car.hp);
        const cost = miss <= 0 ? 0 : Math.max(30, Math.round(miss / Math.max(1, p.car.spec.hp) * 220));
        if (cost === 0) { notify('车况完好，无需维修', '#ffd166'); return; }
        if (p.money < cost) { notify('现金不足 · 需要 $' + cost, '#ff8b6b'); return; }
        p.money -= cost; p.car.hp = p.car.spec.hp;
        if (E) E.syncCurrent();
        notify('修车厂 · 车辆已修复（-$' + cost + '）', '#7dffb2');
      } else {
        if (!E || !E.P.cars.length) { notify('车库里没有需要养护的车辆', '#ffd166'); return; }
        const need = E.P.cars.some(c => c.hp < c.maxHp);
        if (!need) { notify('车库所有车辆车况完好', '#ffd166'); return; }
        if (p.money < 150) { notify('现金不足 · 全车养护需要 $150', '#ff8b6b'); return; }
        p.money -= 150;
        for (const c of E.P.cars) c.hp = c.maxHp;
        notify('修车厂 · 车库全部车辆已修复（-$150）', '#7dffb2');
      }
      if (api.audio && api.audio.cash) api.audio.cash();
    } else if (d.id === 'hospital') {
      if (p.hp >= 100) { notify('体力充沛，无需救治', '#ffd166'); return; }
      if (p.money < 120) { notify('现金不足 · 救治需要 $120', '#ff8b6b'); return; }
      p.money -= 120; p.hp = 100;
      notify('湘雅医院 · 体力已回满（-$120）', '#7dffb2');
      if (api.audio && api.audio.cash) api.audio.cash();
    } else if (d.id === 'police') {
      if (api.G.wanted <= 0) { notify('没有通缉记录', '#ffd166'); return; }
      const bail = api.G.wanted * 180;
      if (p.money < bail) { notify('保释金不足 · 需要 $' + bail, '#ff8b6b'); return; }
      p.money -= bail; api.G.wanted = 0; api.G.heat = 0; api.clearPolice();
      notify('已自首并缴纳保释金 $' + bail + ' · 通缉消除', '#7dffb2');
      if (api.audio && api.audio.cash) api.audio.cash();
    }
    P.visits[d.id] = (P.visits[d.id] || 0) + 1;
  }

  function clearActive() {
    if (active) {
      if (active.steles) for (const st of active.steles) if (!st.got) api.scene.remove(st.g);
      if (active.jets) for (const j of active.jets) api.scene.remove(j.m);
      if (active.lights) for (const l of active.lights) api.scene.remove(l);
      active = null;
    }
  }
  function busy() { return !!cine || !!(active && active.kind === 'steles'); }
  function interact() {
    if (busy()) return false;
    if (Gbusy && Gbusy()) return false;
    const s = nearest();
    if (!s) return false;
    const d = s.def, left = cdLeft(d.id);
    if (left > 0) { notify('「' + d.name + '」冷却中 · 还需 ' + Math.ceil(left) + ' 秒', '#ffd166'); return true; }
    if (d.kind === 'service') { service(s); return true; }
    if (d.kind === 'steles') { startSteles(s); return true; }
    if (d.kind === 'fountain') { startFountain(s); return true; }
    if (d.kind === 'nightmarket') {
      if (api.player.money < 60) { notify('现金不足 · 小吃需要 $60', '#ff8b6b'); return true; }
      api.player.money -= 60;
      api.player.hp = Math.min(100, api.player.hp + 45);
      api.G.foodBuff = 60;
      setCd(d); reward(d);
      notify('太平街夜市 · 吃得畅快！体力 +45，60 秒内持续恢复', '#ff6fb5');
      return true;
    }
    if (d.kind === 'fireworks') {
      if (NC.Fireworks && NC.Fireworks.trigger) NC.Fireworks.trigger(38, false);
      setCd(d); reward(d);
      return true;
    }
    if (d.kind === 'drum') {
      if (api.audio && api.audio.ok) api.audio.ok();
      if (NC.Fireworks && NC.Fireworks.trigger) NC.Fireworks.trigger(16, true);
      setCd(d); reward(d);
      notify('天心阁鼓声回荡湘江 · 古城灯火点亮', '#ff8b6b');
      return true;
    }
    if (d.kind === 'cruise') { startCruise(s); return true; }
    if (d.kind === 'view') { startView(s); return true; }
    return false;
  }
  let Gbusy = null;
  function update(dt) {
    if (cine) {
      if (cine.kind === 'cruise') updateCruise(dt);
      else updateView(dt);
      return;
    }
    if (active) {
      if (active.kind === 'steles') updateSteles(dt);
      else if (active.kind === 'fountain') updateFountain(dt);
    }
    for (const s of spots) {
      const u = s.vis;
      const on = cdLeft(s.def.id) <= 0 && !busy();
      u.dia.rotation.y += dt * 1.8;
      u.dia.position.y = 4.2 + Math.sin(api.G.time * 2.2 + s.x * 0.01) * 0.35;
      u.dia.visible = on;
      u.beam.material.opacity = on ? 0.08 + Math.sin(api.G.time * 2.5) * 0.03 : 0.02;
      u.ring.material.opacity = on ? 0.7 : 0.25;
    }
  }
  function hud() {
    if (cine) return { name: cine.def.name, text: cine.kind === 'cruise' ? '湘江游船夜游中 · 按 ESC 提前结束' : '云端观景中 · 按 ESC 提前结束', dist: 0 };
    if (active && active.kind === 'steles') return { name: '岳麓书院寻诗', text: '寻访题诗古碑 ' + active.got + ' / 3', dist: 0 };
    if (active && active.kind === 'fountain') return { name: '梅溪湖音乐喷泉', text: '水幕灯光秀进行中 · 剩余 ' + Math.ceil(active.max - active.t) + ' 秒', dist: 0 };
    return null;
  }
  function hint() {
    if (busy() || (Gbusy && Gbusy())) return null;
    const s = nearest(); if (!s) return null;
    const left = cdLeft(s.def.id);
    return left > 0 ? null : { name: s.def.name, hint: s.def.hint, x: s.x, z: s.z };
  }
  function cancelCine() {
    if (!cine) return false;
    if (cine.kind === 'cruise') finishCruise(); else finishView();
    return true;
  }
  function teleportTo(id) {
    const s = spots.find(x => x.def.id === id);
    if (!s) return false;
    const q = api.freeSpot(s.x, s.z, 2, 10);
    if (api.player.car) api.exitCar(true);
    api.player.x = q.x; api.player.z = q.z; api.player.y = NC.groundH(q.x, q.z);
    api.player.mesh.position.set(q.x, api.player.y, q.z);
    api.snapCamera();
    notify('已抵达 ' + s.def.name, '#9fe8ff');
    return true;
  }

  NC.Landmarks = {
    DEFS: DEFS, P: P,
    init: init, update: update, interact: interact, hud: hud, hint: hint,
    spots: function () { return spots; },
    cdLeft: cdLeft, cancelCine: cancelCine, cinematic: function () { return !!cine; },
    teleportTo: teleportTo, active: function () { return active ? active.kind : null; },
    setBusy: function (fn) { Gbusy = fn; },
    resetActive: function () { clearActive(); if (cine) cancelCine(); },
  };
})(window.NC = window.NC || {});

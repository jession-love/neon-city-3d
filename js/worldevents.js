/* ============================================================
   worldevents.js — 城市收集品（旧船票 / 老照片 / 霓虹涂鸦）与街头随机事件
   由 main.js 在 init() 中通过 NC.Events.init(api) 注入宿主能力
   ============================================================ */
(function (NC) {
  const P = { found: {}, eventsDone: 0, rescues: 0, raceWins: 0, loots: 0 };
  let api = null, ev = null, nextT = 38, collectibles = [], built = false;
  const KIND = ['旧船票', '老照片', '霓虹涂鸦'];

  function focus() { return api.focus(); }
  function notify(t, c) { api.notify(t, c); }
  function landmarks() {
    const C = NC.CITY || window.NC_CITY, out = [];
    if (C && C.p) for (const p of C.p) if (p[2] && typeof p[0] === 'number') out.push({ n: p[2], x: p[0], z: p[1] });
    return out;
  }
  function walkSpot(x, z, min, max) {
    const q = api.freeSpot(x, z, min, max);
    return q && typeof q.x === 'number' ? q : { x: x, z: z };
  }
  function roadSpot(fx, fz, min, max) {
    const near = NC.nearRoutes ? NC.nearRoutes(fx, fz, min, max) : [];
    if (near.length) { const s = NC.pick(near); return { x: s.x, z: s.z, r: s.r, d: s.d }; }
    return walkSpot(fx, fz, min, max);
  }
  function buildCollectibles() {
    if (built || !api) return;
    built = true;
    const L = landmarks();
    // 从地名中均匀挑 24 处，按距离排序后隔段取样，覆盖五一商圈 / 湘江两岸 / 岳麓 / 梅溪湖
    const picked = [], used = {};
    for (let i = 0; i < L.length && picked.length < 24; i++) {
      const l = L[Math.floor(i * L.length / 24)];
      if (used[l.n]) continue;
      used[l.n] = 1; picked.push(l);
    }
    const geo = new THREE.OctahedronGeometry(0.42, 0);
    const mats = [
      new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffa62b, emissiveIntensity: 1.4, roughness: 0.3, metalness: 0.6 }),
      new THREE.MeshStandardMaterial({ color: 0x8be9ff, emissive: 0x2ea8e0, emissiveIntensity: 1.4, roughness: 0.3, metalness: 0.5 }),
      new THREE.MeshStandardMaterial({ color: 0xff6fb5, emissive: 0xd0287e, emissiveIntensity: 1.4, roughness: 0.3, metalness: 0.5 }),
    ];
    for (let i = 0; i < picked.length; i++) {
      const l = picked[i], q = walkSpot(l.x, l.z, 7, 18);
      const kind = i % 3;
      const mesh = new THREE.Mesh(geo, mats[kind]);
      mesh.position.set(q.x, 1.25, q.z);
      mesh.visible = !P.found[i];
      api.scene.add(mesh);
      collectibles.push({ id: i, x: q.x, z: q.z, place: l.n, kind: KIND[kind], mesh: mesh, phase: i * 0.7 });
    }
  }
  function updateCollectibles(dt) {
    if (!built) buildCollectibles();
    const f = focus();
    for (const c of collectibles) {
      if (P.found[c.id]) { c.mesh.visible = false; continue; }
      c.mesh.visible = true;
      c.mesh.rotation.y += dt * 1.8;
      c.mesh.position.y = 1.25 + Math.sin(api.G.time * 2.6 + c.phase) * 0.22;
      if (Math.hypot(f.x - c.x, f.z - c.z) < 3.4) {
        P.found[c.id] = true; c.mesh.visible = false;
        const n = Object.keys(P.found).length;
        api.player.money += 80;
        NC.Jobs && NC.Jobs.addXp(25);
        notify('发现' + c.kind + '（' + c.place + '）+$80 · 收集 ' + n + ' / ' + collectibles.length, '#ffe08a');
        if (api.audio && api.audio.pickup) api.audio.pickup();
        if (n % 6 === 0) {
          api.player.money += 600;
          NC.Jobs && NC.Jobs.addXp(80);
          notify('收集里程碑 ' + n + ' / ' + collectibles.length + ' · 奖励 $600 + 经验 80', '#7dffb2');
        }
        if (n === collectibles.length) {
          api.player.money += 3000;
          NC.Jobs && NC.Jobs.addXp(300);
          notify('全城收集完成！解锁「星城旧影」纪念奖励 +$3000 · 经验 +300', '#7dffb2');
        }
      }
    }
  }
  function collectCount() { return Object.keys(P.found).length; }
  function collectTotal() { return collectibles.length || 24; }

  function spawnEventGang(x, z, n) {
    const list = [];
    const models = ['Male_Adult_04', 'Male_Adult_06', 'Male_Adult_07', 'Male_Adult_17'];
    for (let i = 0; i < n; i++) {
      const q = walkSpot(x, z, 2, 10);
      const look = NC.Chars && NC.Chars.ready ? { model: NC.pick(models) } : null;
      const p = new NC.Ped(api.scene, null, look);
      p.gang = true; p.isCop = false; p.eventGang = true; p.state = 'cop';
      p.hp = 58; p.maxHp = 58;
      p.x = q.x; p.z = q.z; p.angle = Math.atan2(focus().x - q.x, focus().z - q.z);
      p.mesh.visible = true; p.mesh.position.set(p.x, NC.groundH(p.x, p.z), p.z);
      if (p.ch) { p.ch.setWeapon('pistol'); p.ch.play('aim1', { fade: 0 }); }
      p.shootT = NC.rand(1.2, 2.0);
      api.G.peds.push(p); list.push(p);
    }
    return list;
  }
  function gangAlive(list) {
    let n = 0;
    for (const p of list) if (!p.dead && api.G.peds.indexOf(p) >= 0) n++;
    return n;
  }
  function driveAlongRoute(v, route, routeD, dir, dt, speed) {
    if (!route) return routeD;
    routeD += dir * speed * dt;
    const pt = NC.routePoint(route, routeD);
    v.steerInput = NC.clamp(NC.wrap(Math.atan2(pt.x - v.x, pt.z - v.z) - v.angle) * 2.2, -1, 1);
    v.throttle = 1; v.brake = 0; v.reverse = false; v.handbrake = false;
    return routeD;
  }
  function endEvent(title, gain, xp, wanted) {
    if (!ev) return;
    if (ev.gang) for (const p of ev.gang) if (!p.dead) p.remove = true;
    if (ev.car && !ev.car.dead && ev.car !== ev.suspect) ev.car.removeMe = true;
    if (ev.suspect && !ev.suspect.dead) ev.suspect.removeMe = true;
    if (ev.police && !ev.police.dead && ev.police.driver === 'police') ev.police.ai = { mode: 'leave', t: 0 };
    api.hideMarks();
    if (gain) api.player.money += gain;
    if (xp) NC.Jobs && NC.Jobs.addXp(xp);
    if (wanted) api.addWanted(wanted);
    P.eventsDone++;
    notify(title + (gain ? ' · +$' + gain : '') + (xp ? ' · 经验 +' + xp : ''), '#7dffb2');
    if (api.audio && api.audio.ok) api.audio.ok();
    ev = null;
    nextT = NC.rand(65, 105);
  }

  function startEvent(kindArg) {
    const f = focus(), L = landmarks();
    const kind = kindArg || NC.pick(['robbery', 'robbery', 'crash', 'police_chase', 'street_race']);
    if (kind === 'robbery') {
      const q = walkSpot(f.x, f.z, 38, 110);
      const gang = spawnEventGang(q.x, q.z, 2);
      const victim = api.spawnFleePed(q.x + 2, q.z + 2);
      api.setMark(0, q.x, q.z, 0xff4455);
      ev = { kind: 'robbery', x: q.x, z: q.z, gang: gang, victim: victim, timer: 70, maxTimer: 70 };
      notify('街头事件 · 有人当街抢劫！击退劫匪（按小地图红点）', '#ff8b6b');
      return;
    }
    if (kind === 'crash') {
      const s = roadSpot(f.x, f.z, 45, 120);
      const a = new NC.Vehicle('sedan', 0x8899aa, s.x, s.z, s.r ? NC.routePoint(s.r, s.d).ang : 0, { driver: 'none', ai: null });
      const b = new NC.Vehicle('suv', 0xbb7744, s.x + 3.2, s.z + 2.4, (s.r ? NC.routePoint(s.r, s.d).ang : 0) + 0.5, { driver: 'none', ai: null });
      a.hp = 28; b.hp = 34;
      api.addVehicle(a); api.addVehicle(b);
      api.dropCash(s.x + 4, s.z - 2, 160);
      api.setMark(0, s.x, s.z, 0xffd84a);
      ev = { kind: 'crash', x: s.x, z: s.z, car: a, car2: b, timer: 45, maxTimer: 45, rescued: false };
      notify('街头事件 · 发生车祸！靠近现场按 K 救援伤者，或捡走散落现金', '#ffe08a');
      return;
    }
    if (kind === 'police_chase') {
      const s = roadSpot(f.x, f.z, 55, 130);
      const ang = s.r ? NC.routePoint(s.r, s.d).ang : 0;
      const suspect = new NC.Vehicle('sport', 0xd02a3a, s.x, s.z, ang, { driver: 'none', ai: null });
      suspect.hp = 130; suspect.maxHp = 130;
      api.addVehicle(suspect);
      api.setMark(0, s.x, s.z, 0xff4455);
      ev = { kind: 'police_chase', x: s.x, z: s.z, suspect: suspect, route: s.r, routeD: s.d || 0, dir: 1, timer: 80, maxTimer: 80 };
      notify('街头事件 · 红色嫌疑车正在逃逸，撞停或击毁它！', '#ff8b6b');
      return;
    }
    if (kind === 'street_race') {
      const s = roadSpot(f.x, f.z, 22, 55);
      const cands = L.filter(l => { const d = Math.hypot(l.x - f.x, l.z - f.z); return d > 600 && d < 1800; });
      const l = cands.length ? NC.pick(cands) : (L.length ? NC.pick(L) : { n: '橘子洲头', x: -2078, z: 2700 });
      const d = Math.hypot(l.x - f.x, l.z - f.z);
      const rival = new NC.Vehicle('sport', 0x36d6ff, s.x, s.z, Math.atan2(l.x - s.x, l.z - s.z), { driver: 'none', ai: null });
      rival.hp = 200;
      api.addVehicle(rival);
      api.setMark(0, l.x, l.z, 0x45f0d8);
      const rt = Math.max(60, Math.round(d / 20 + 18));
      ev = { kind: 'street_race', x: l.x, z: l.z, place: l.n, rival: rival, timer: rt, maxTimer: rt, tx: l.x, tz: l.z };
      notify('街头飙车邀约 · 抢先抵达 ' + l.n + '（蓝色跑车已出发）！', '#8be9ff');
      return;
    }
  }

  function update(dt) {
    if (!api || api.G.state !== 'play' || api.G.dialogOpen) return;
    updateCollectibles(dt);
    if (NC.Story && NC.Story.active()) return;
    if (!ev) {
      nextT -= dt;
      if (nextT <= 0 && api.G.wanted === 0) startEvent();
      return;
    }
    const f = focus();
    ev.timer -= dt;
    api.setMark(0, ev.x, ev.z, 0xffd84a);
    if (ev.kind === 'robbery') {
      if (gangAlive(ev.gang) === 0) { endEvent('劫匪已被击退', 320, 70, 0); return; }
      if (ev.timer <= 0) { endEvent('劫匪趁乱逃走', 0, 0, 0); return; }
    } else if (ev.kind === 'crash') {
      if (ev.timer <= 0) { endEvent('事故现场已散去', 0, 0, 0); return; }
    } else if (ev.kind === 'police_chase') {
      if (ev.route) ev.routeD = driveAlongRoute(ev.suspect, ev.route, ev.routeD, ev.dir, dt, 22);
      ev.x = ev.suspect.x; ev.z = ev.suspect.z;
      if (ev.suspect.dead) { endEvent('嫌疑车被截停 · 协助警方破案', 380, 90, 0); P.rescues++; return; }
      if (ev.timer <= 0) { endEvent('嫌疑车逃脱', 0, 0, 0); return; }
    } else if (ev.kind === 'street_race') {
      const dx = ev.tx - ev.rival.x, dz = ev.tz - ev.rival.z, dd = Math.hypot(dx, dz) || 1;
      ev.rival.steerInput = NC.clamp(NC.wrap(Math.atan2(dx, dz) - ev.rival.angle) * 2.0, -1, 1);
      ev.rival.throttle = 1; ev.rival.brake = 0; ev.rival.reverse = false; ev.rival.handbrake = false;
      if (Math.hypot(f.x - ev.tx, f.z - ev.tz) < 18) { endEvent('街头飙车获胜 · ' + ev.place, 620, 110, 0); P.raceWins++; return; }
      if (dd < 18) { endEvent('蓝色跑车抢先抵达 ' + ev.place, 0, 0, 0); return; }
      if (ev.timer <= 0) { endEvent('街头飙车超时', 0, 0, 0); return; }
    }
  }
  function interact() {
    if (!ev || api.G.state !== 'play') return;
    const f = focus();
    if (ev.kind === 'crash' && !ev.rescued && Math.hypot(f.x - ev.x, f.z - ev.z) < 14) {
      ev.rescued = true; P.rescues++;
      endEvent('成功救助车祸伤者', 150, 60, 0);
    }
  }
  function hud() {
    if (!ev) return null;
    const f = focus();
    const name = { robbery: '街头抢劫', crash: '交通事故', police_chase: '警匪追击', street_race: '街头飙车' }[ev.kind];
    const tip = { robbery: '击退劫匪', crash: '按 K 救援 / 捡现金', police_chase: '协助警方或趁乱谋利', street_race: '抢先抵达终点' }[ev.kind];
    return { name: name, text: tip, timer: Math.max(0, ev.timer), maxTimer: ev.maxTimer || 80, dist: Math.round(Math.hypot(f.x - ev.x, f.z - ev.z)), x: ev.x, z: ev.z };
  }

  NC.Events = {
    P: P,
    init: function (a) { api = a; buildCollectibles(); },
    update: update, interact: interact, hud: hud, active: function () { return ev; },
    collectCount: collectCount, collectTotal: collectTotal,
    collectibles: function () { return collectibles.map(c => ({ id: c.id, x: c.x, z: c.z, place: c.place, kind: c.kind, found: !!P.found[c.id] })); },
    trigger: function (kind) { if (!ev) startEvent(kind); },
    resetAll: function () {
      P.found = {}; P.eventsDone = 0; P.rescues = 0; P.raceWins = 0; P.loots = 0;
      for (const c of collectibles) c.mesh.visible = true;
    },
  };
})(window.NC);

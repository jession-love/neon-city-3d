/* ============================================================
   life.js — 世界生态（早晚高峰 / 帮派地盘）与成就系统
   由 main.js 通过 NC.Life.init(api) 注入宿主能力
   ============================================================ */
(function (NC) {
  'use strict';
  const LIFE_KEY = 'nc3d_life_v1';
  const ZONES = [
    { id: 'nanmen', name: '南门口 · 码头帮', x: -30, z: 1060 },
    { id: 'sifang', name: '四方坪 · 夜市帮', x: -420, z: -3050 },
    { id: 'helong', name: '贺龙体育场 · 九码头分舵', x: 160, z: 2010 },
  ];
  const ACH = [
    { id: 'homie1', name: '第一个兄弟', desc: '收编 1 名小弟', reward: 200, xp: 40 },
    { id: 'homie4', name: '街头班底', desc: '同时拥有 4 名小弟', reward: 600, xp: 120 },
    { id: 'cash10k', name: '小有积蓄', desc: '现金达到 $10,000', reward: 300, xp: 60 },
    { id: 'rich50k', name: '星城富豪', desc: '现金达到 $50,000', reward: 1000, xp: 200 },
    { id: 'garage3', name: '车队初成', desc: '车库拥有 3 辆车', reward: 800, xp: 150 },
    { id: 'house1', name: '安家落户', desc: '购买任意一套房产', reward: 500, xp: 120 },
    { id: 'tuned', name: '改装玩家', desc: '为任意车辆完成 3 项改装', reward: 450, xp: 100 },
    { id: 'lv5', name: '声名鹊起', desc: '任务等级达到 Lv.5', reward: 1000, xp: 200 },
    { id: 'collect24', name: '城市猎人', desc: '集齐 24 件城市收集品', reward: 2000, xp: 300 },
    { id: 'lm7', name: '星城通', desc: '体验全部 7 个地标玩法', reward: 1500, xp: 250 },
    { id: 'gang2', name: '地盘话事人', desc: '占领 2 块帮派地盘', reward: 1200, xp: 220 },
    { id: 'drive5k', name: '风驰星城', desc: '累计驾驶 5 公里', reward: 500, xp: 100 },
    { id: 'wanted5', name: '全城通缉', desc: '触发 5 星及以上通缉', reward: 800, xp: 160 },
    { id: 'photo1', name: '城市摄影师', desc: '在拍照模式保存一张照片', reward: 150, xp: 30 },
  ];
  const P = { a: {}, territories: {}, photoCount: 0, driveDist: 0, rushCars: 0 };
  let api = null, tSpawn = 0, hudTick = 0, storageTick = 0;
  const spawned = {}; // zoneId -> bool

  function notify(t, c) { api.notify(t, c); }
  function zoneState() {
    return ZONES.map(z => {
      const list = Gpeds().filter(p => p.territory === z.id && !p.dead);
      return { id: z.id, name: z.name, x: z.x, z: z.z, owned: !!P.territories[z.id], alive: list.length, spawned: !!spawned[z.id] };
    });
  }
  function Gpeds() { return api ? api.G.peds : []; }

  function loadStore() {
    try {
      const raw = localStorage.getItem(LIFE_KEY); if (!raw) return;
      const d = JSON.parse(raw);
      if (d) { P.a = d.a || {}; P.territories = d.territories || {}; P.photoCount = d.photoCount || 0; }
    } catch (e) {}
  }
  function saveStore() {
    try { localStorage.setItem(LIFE_KEY, JSON.stringify({ a: P.a, territories: P.territories, photoCount: P.photoCount })); } catch (e) {}
  }
  function resetSession() {
    for (const id of Object.keys(spawned)) delete spawned[id];
    if (api && api.G.zoneFlags) {
      for (const k of Object.keys(api.G.zoneFlags)) api.scene.remove(api.G.zoneFlags[k].group);
      api.G.zoneFlags = {};
    }
    loadStore();
  }

  function spawnZoneGang(z) {
    const models = ['Male_Adult_04', 'Male_Adult_06', 'Male_Adult_07', 'Male_Adult_17', 'Male_Adult_05'];
    for (let i = 0; i < 4; i++) {
      const q = api.freeSpot(z.x, z.z, 4, 18);
      const look = NC.Chars && NC.Chars.ready ? { model: i === 0 ? 'Male_Adult_13' : NC.pick(models) } : null;
      const p = new NC.Ped(api.scene, null, look);
      p.gang = true; p.isCop = false; p.lifeGang = true; p.territory = z.id;
      p.hp = i === 0 ? 150 : 80; p.maxHp = p.hp;
      p.x = q.x; p.z = q.z; p.angle = i * 1.6;
      p.mesh.visible = true; p.mesh.position.set(q.x, NC.groundH(q.x, q.z), q.z); p.mesh.rotation.set(0, p.angle, 0);
      if (p.ch) { p.ch.setWeapon('pistol'); p.ch.play('idle', { fade: 0 }); }
      p.shootT = NC.rand(0.8, 1.6); p.walkT = NC.rand(1, 4); p.wdir = Math.random() * 6.28;
      api.G.peds.push(p);
    }
    spawned[z.id] = true;
    // 插上地盘标识旗杆
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 5, 6), new THREE.MeshBasicMaterial({ color: 0xcccccc }));
    pole.position.y = 2.5; g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1), new THREE.MeshBasicMaterial({ color: 0xff3b5c, side: THREE.DoubleSide, toneMapped: false }));
    flag.position.set(0.9, 4.4, 0); g.add(flag);
    g.position.set(z.x, 0, z.z);
    api.scene.add(g);
    api.G.zoneFlags = api.G.zoneFlags || {};
    api.G.zoneFlags[z.id] = { group: g, flag: flag };
  }

  function updateZones(dt) {
    const fx = api.G.focusX(), fz = api.G.focusZ();
    for (const z of ZONES) {
      if (P.territories[z.id]) continue;
      const d = Math.hypot(fx - z.x, fz - z.z);
      if (!spawned[z.id] && d < 170) {
        spawnZoneGang(z);
        notify('进入帮派地盘 · ' + z.name + '（消灭 4 名成员可占领）', '#ff8b6b');
      }
      const peds = Gpeds().filter(p => p.territory === z.id && !p.dead);
      for (const p of peds) {
        // 玩家靠近或已受伤才开火，平时在领地附近徘徊
        const aggro = Math.hypot(p.x - api.player.x, p.z - api.player.z) < 62 || p.hp < p.maxHp;
        p.state = aggro ? 'cop' : 'story';
        if (!aggro) {
          p.storyClip = 'idle';
          p.walkT = (p.walkT || 0) - dt;
          if (p.walkT <= 0) { p.walkT = NC.rand(2, 5); p.wdir = Math.random() * 6.283; }
          const nx = p.x + Math.sin(p.wdir) * 1.3 * dt, nz = p.z + Math.cos(p.wdir) * 1.3 * dt;
          if (!NC.hitAABB(nx, nz, 0.5) && Math.hypot(nx - z.x, nz - z.z) < 26) { p.x = nx; p.z = nz; }
          p.mesh.position.set(p.x, NC.groundH(p.x, p.z), p.z);
        }
      }
      if (spawned[z.id] && peds.length === 0) {
        P.territories[z.id] = true;
        api.player.money += 550;
        if (NC.Jobs && NC.Jobs.addXp) { NC.Jobs.addXp(120); NC.Jobs.P.rep += 80; }
        const f = api.G.zoneFlags && api.G.zoneFlags[z.id];
        if (f) f.flag.material.color.setHex(0x7dffb2);
        notify('占领地盘 · ' + z.name + '！+$550 · 经验 +120', '#7dffb2');
        if (api.audio && api.audio.cash) api.audio.cash();
        saveStore();
      }
    }
  }

  // ---------------- 成就判定
  function cond(id) {
    const G = api.G, pl = api.player;
    const homies = G.peds.filter(p => p.homie && !p.dead).length;
    switch (id) {
      case 'homie1': return homies >= 1;
      case 'homie4': return homies >= 4;
      case 'cash10k': return pl.money >= 10000;
      case 'rich50k': return pl.money >= 50000;
      case 'garage3': return !!(NC.Economy && NC.Economy.P.cars.length >= 3);
      case 'house1': return !!(NC.Economy && NC.Economy.P.house >= 0);
      case 'tuned':
        if (!NC.Economy) return false;
        return NC.Economy.P.cars.some(c => { const u = c.upg || {}; return (u.paint ? 1 : 0) + (u.tires ? 1 : 0) + (u.nitro ? 1 : 0) + (u.armor ? 1 : 0) >= 3; });
      case 'lv5': return !!(NC.Jobs && NC.Jobs.level() >= 5);
      case 'collect24': return !!(NC.Events && NC.Events.collectCount() >= NC.Events.collectTotal());
      case 'lm7': {
        if (!NC.Landmarks) return false;
        let n = 0; for (const d of NC.Landmarks.DEFS) if (d.kind !== 'service' && NC.Landmarks.P.done[d.id]) n++;
        return n >= 7;
      }
      case 'gang2': return Object.keys(P.territories).filter(k => k.indexOf('_flag_') !== 0).length >= 2;
      case 'drive5k': return P.driveDist >= 5000;
      case 'wanted5': return G.wanted >= 5 || (P.maxWanted || 0) >= 5;
      case 'photo1': return P.photoCount >= 1;
    }
    return false;
  }
  function checkAchievements() {
    for (const a of ACH) {
      if (P.a[a.id] || !cond(a.id)) continue;
      P.a[a.id] = true;
      api.player.money += a.reward;
      if (NC.Jobs && NC.Jobs.addXp) { NC.Jobs.addXp(a.xp); NC.Jobs.P.rep += Math.round(a.xp / 2); }
      notify('解锁成就「' + a.name + '」 · +$' + a.reward + ' · 经验 +' + a.xp, '#ffd84a');
      if (api.audio && api.audio.cash) api.audio.cash();
      const pe = document.getElementById('phoneAch');
      if (pe) pe.textContent = Object.keys(P.a).length + ' / ' + ACH.length;
      saveStore();
    }
  }

  function isRushHour() {
    const tod = NC.Env && typeof NC.Env.tod === 'number' ? NC.Env.tod : 18.4;
    return (tod >= 7 && tod <= 9.5) || (tod >= 17 && tod <= 20);
  }
  function update(dt) {
    if (!api || api.G.state !== 'play') return;
    P.maxWanted = Math.max(P.maxWanted || 0, api.G.wanted);
    if (api.player.car && !api.player.car.dead) P.driveDist += Math.abs(api.player.car.speed) * dt;
    // 早晚高峰额外车流
    if (isRushHour()) {
      tSpawn -= dt;
      if (tSpawn <= 0) {
        tSpawn = 3.0;
        const cars = api.G.vehicles.filter(v => !v.dead && v.driver === 'traffic').length;
        if (cars < 26 && api.spawnTraffic) { api.spawnTraffic(false); P.rushCars++; }
      }
    }
    updateZones(dt);
    hudTick -= dt;
    if (hudTick <= 0) { hudTick = 0.8; checkAchievements(); }
    storageTick += dt;
    if (storageTick >= 30) { storageTick = 0; saveStore(); }
  }

  NC.Life = {
    ACH: ACH, ZONES: ZONES, P: P,
    init: function (a) { api = a; loadStore(); },
    update: update, resetSession: resetSession,
    zoneState: zoneState, isRushHour: isRushHour,
    photoDone: function () { P.photoCount++; checkAchievements(); },
    count: function () { return Object.keys(P.a).length; },
    check: checkAchievements,
    serialize: function () { return { a: P.a, territories: P.territories, photoCount: P.photoCount }; },
    restore: function (d) { if (!d) return; P.a = Object.assign(P.a, d.a || {}); P.territories = Object.assign(P.territories, d.territories || {}); P.photoCount = d.photoCount || P.photoCount; saveStore(); },
  };
})(window.NC = window.NC || {});

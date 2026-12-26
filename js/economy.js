/* ============================================================
   economy.js — 车库 / 车辆改装 / 修车 / 房产 / 本地存档
   由 main.js 在 init() 中通过 NC.Economy.init(api) 注入宿主能力
   ============================================================ */
(function (NC) {
  const SAVE_KEY = 'nc3d_save_v1';
  const HOUSES = [
    { name: '五一广场 · 霓虹公寓', x: -420, z: 220, price: 2500, desc: '步行街旁，出门就是夜市' },
    { name: '湘江风光带 · 江景复式', x: -1450, z: 120, price: 5500, desc: '推窗见橘子洲与烟花' },
    { name: '梅溪湖 · 湖畔公馆', x: -8700, z: -560, price: 9000, desc: '环湖路与艺术中心之间的安静住处' },
  ];
  const PAINTS = [0xff5a2d, 0x2ec4d6, 0xffd166, 0xe85d75, 0x8be9ff, 0x394222, 0x1b1d24, 0xf2f4f8];
  const RIM_COLORS = [0xd9b24a, 0xd0d6df, 0xd23b3b, 0x181a20];   // 定制轮毂：金 / 银铬 / 竞速红 / 哑光黑
  const RENTS = [90, 190, 300];                                  // 各房产每 75 秒的房租收入
  const P = { cars: [], house: -1, nextId: 1 };
  let api = null, autoT = 0, rentT = 0;

  function notify(t, c) { api.notify(t, c); }
  function focus() { return api.focus(); }
  function priceUpgrade(k) { return { paint: 150, rims: 320, tires: 380, nitro: 620, engine: 880, armor: 950 }[k] || 0; }
  function priceRepair(c) { return Math.max(40, Math.round((1 - c.hp / c.maxHp) * 260)); }

  function ensureModParts(v, S) {
    let m = v.mesh.userData.modParts;
    if (m) return m;
    const root = new THREE.Group(); v.mesh.add(root);
    // 尾翼（碳纤维）
    const spoiler = new THREE.Group();
    const sMat = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.32, metalness: 0.7 });
    const wing = new THREE.Mesh(new THREE.BoxGeometry(S.w * 0.92, 0.09, 0.42), sMat);
    wing.position.set(0, 0.98, -S.l * 0.42); spoiler.add(wing);
    for (const sx of [-S.w * 0.28, S.w * 0.28]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.22), sMat);
      st.position.set(sx, 0.8, -S.l * 0.42); spoiler.add(st);
    }
    root.add(spoiler);
    // 防撞杠
    const bull = new THREE.Group();
    const bMat = new THREE.MeshStandardMaterial({ color: 0x2b2f38, roughness: 0.45, metalness: 0.85 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(S.w * 0.95, 0.24, 0.22), bMat);
    bar.position.set(0, 0.48, S.l * 0.5); bull.add(bar);
    const bar2 = bar.clone(); bar2.position.y = 0.74; bull.add(bar2);
    root.add(bull);
    // 底盘霓虹灯
    const under = new THREE.Mesh(new THREE.PlaneGeometry(S.w * 1.25, S.l * 1.1),
      new THREE.MeshBasicMaterial({ color: 0x8be9ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    under.rotation.x = -Math.PI / 2; under.position.y = 0.08; root.add(under);
    // 氮气尾焰（驾驶时由 main.js 控制）
    const flames = new THREE.Group();
    for (const fx of [-S.w * 0.22, S.w * 0.22]) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.2, 10),
        new THREE.MeshBasicMaterial({ color: 0x5ac8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      f.rotation.x = -Math.PI / 2; f.position.set(fx, 0.34, -S.l * 0.56); flames.add(f);
    }
    flames.visible = false; root.add(flames);
    v.mesh.userData.modParts = { root: root, spoiler: spoiler, bull: bull, under: under, flames: flames };
    return v.mesh.userData.modParts;
  }
  function applyUpgrade(v, upg) {
    if (!v || v.dead) return;
    const S = NC.CAR_SPECS[v.type];
    if (!S) return;
    // 每次都从原始参数重建，避免重复调用时改装属性叠乘
    v.spec = Object.assign({}, S); v.mesh.userData.spec = v.spec;
    v.upg = Object.assign({}, upg);
    v.maxHp = S.hp;
    if (v.upg.tires) v.spec.grip = Math.round(S.grip * 1.28 * 10) / 10;
    if (v.upg.engine) { v.spec.vmax = Math.round(v.spec.vmax * 1.09); v.spec.acc = Math.round(v.spec.acc * 1.12); }
    if (v.upg.nitro) { v.spec.vmax = Math.round(v.spec.vmax * 1.16); v.spec.acc = Math.round(v.spec.acc * 1.22); }
    if (v.upg.armor) { v.spec.hp = Math.round(S.hp * 1.55); v.maxHp = v.spec.hp; }
    if (typeof v.upg.color === 'number' && v.mesh.userData.paint) v.mesh.userData.paint.color.setHex(v.upg.color);
    // 定制轮毂：替换轮毂材质颜色（可重复更换）
    if (v.upg.rims && v.mesh.userData.wheels && v.mesh.userData.wheels.length) {
      const rc = typeof v.upg.rimColor === 'number' ? v.upg.rimColor : RIM_COLORS[0];
      for (const wg of v.mesh.userData.wheels) {
        const rim = wg.children[1];
        if (rim && rim.isMesh) rim.material = new THREE.MeshStandardMaterial({ color: rc, metalness: 0.92, roughness: 0.24, envMapIntensity: 1.2 });
      }
    }
    const mp = ensureModParts(v, S), moto = v.type === 'moto' || v.type === 'tank' || v.type === 'apc';
    mp.spoiler.visible = !!v.upg.nitro && !moto;
    mp.bull.visible = !!v.upg.armor && !moto;
    mp.under.visible = !!v.upg.paint;
    if (mp.under.visible) mp.under.material.color.setHex(v.upg.color || 0x8be9ff);
    v.hp = Math.min(v.spec.hp, Math.max(v.hp, v.upg.armor ? v.spec.hp : v.hp));
  }
  function makeCarEntry(type, color, upg) {
    const S = NC.CAR_SPECS[type] || NC.CAR_SPECS.sedan;
    const u = Object.assign({ paint: 0, rims: false, tires: false, nitro: false, engine: false, armor: false }, upg || {});
    if (!u.color) u.color = color || 0x8899aa;
    return { id: P.nextId++, type: type, color: u.color, hp: Math.round(S.hp * (u.armor ? 1.55 : 1)), maxHp: Math.round(S.hp * (u.armor ? 1.55 : 1)), upg: u, x: 0, z: 0 };
  }
  function starter() {
    if (P.cars.length) return;
    P.cars.push(makeCarEntry('moto', 0xff5a2d, { color: 0xff5a2d }));
  }

  function addCurrentCar() {
    const c = api.player.car;
    if (!c || c.dead) { notify('请先坐进一辆车再停放', '#ffd166'); return false; }
    if (c.driver !== 'player') { notify('这不是你的车', '#ffd166'); return false; }
    const existing = c.garageId ? P.cars.find(x => x.id === c.garageId) : null;
    if (!existing && P.cars.length >= 5) { notify('车库已满（5 / 5），先出售一辆', '#ffd166'); return false; }
    const upg = Object.assign({}, c.upg || {});
    upg.color = c.mesh.userData.paint ? c.mesh.userData.paint.color.getHex() : (upg.color || 0x8899aa);
    const ent = existing || makeCarEntry(c.type, upg.color, upg);
    if (existing) {
      existing.upg = Object.assign({}, existing.upg, upg);
      existing.maxHp = c.maxHp || existing.maxHp;
      existing.x = c.x; existing.z = c.z;
    } else P.cars.push(ent);
    ent.hp = Math.max(10, Math.round(c.hp));
    api.exitCar(true);
    api.removeVehicle(c);
    notify('已停放至车库 · ' + (NC.CAR_SPECS[c.type] ? NC.CAR_SPECS[c.type].name : c.type) + '（' + P.cars.length + ' / 5）', '#7dffb2');
    if (api.audio && api.audio.ok) api.audio.ok();
    return true;
  }
  function summon(id) {
    const ent = P.cars.find(c => c.id === id);
    if (!ent) return false;
    if (api.player.car) { notify('请先下车再召唤车辆', '#ffd166'); return false; }
    if (api.G.vehicles.some(v => !v.dead && v.garageId === ent.id)) { notify('这辆车已在城中', '#ffd166'); return false; }
    const f = focus();
    const q = api.freeSpot(f.x, f.z, 4, 10);
    const v = new NC.Vehicle(ent.type, ent.color, q.x, q.z, api.cam ? api.cam.yaw : api.player.angle, { driver: 'none', ai: null, ferrari: ent.type === 'sport' });
    applyUpgrade(v, ent.upg);
    v.garageId = ent.id;
    v.hp = Math.max(12, Math.min(ent.hp, ent.maxHp));
    api.addVehicle(v);
    ent.x = q.x; ent.z = q.z;
    notify('已召唤 · ' + v.spec.name, '#9fe8ff');
    if (api.audio && api.audio.ok) api.audio.ok();
    return v;
  }
  function syncCurrent() {
    const c = api.player.car;
    if (!c || c.dead || c.driver !== 'player') return;
    const ent = P.cars.find(x => x.id === c.garageId);
    if (ent) {
      ent.hp = Math.max(10, Math.round(c.hp));
      ent.maxHp = c.maxHp || ent.maxHp;
      ent.x = c.x; ent.z = c.z;
      if (c.upg) ent.upg = Object.assign({}, c.upg);
    }
  }
  function sell(id) {
    const i = P.cars.findIndex(c => c.id === id);
    if (i < 0) return false;
    if (P.cars.length <= 1) { notify('至少保留一辆代步车', '#ffd166'); return false; }
    const ent = P.cars[i], S = NC.CAR_SPECS[ent.type] || NC.CAR_SPECS.sedan;
    const base = { moto: 600, sedan: 1200, sport: 2600, suv: 1800, taxi: 1400, police: 2400, tank: 8000, apc: 5000 }[ent.type] || 1200;
    const gain = Math.round(base * 0.6);
    api.player.money += gain; P.cars.splice(i, 1);
    if (api.player.car && api.player.car.garageId === ent.id) api.player.car.garageId = 0;
    for (const v of api.G.vehicles.slice()) if (!v.dead && v.garageId === ent.id && v !== api.player.car) api.removeVehicle(v);
    notify('已出售车库车辆 · +$' + gain, '#7dffb2');
    if (api.audio && api.audio.cash) api.audio.cash();
    return true;
  }
  function upgrade(id, key) {
    const ent = P.cars.find(c => c.id === id);
    if (!ent) return false;
    const cost = priceUpgrade(key);
    if (!cost) return false;
    if (key === 'paint' && ent.upg.paint) { notify('这辆车已经做过个性喷漆', '#ffd166'); return false; }
    if (key !== 'paint' && key !== 'rims' && ent.upg[key]) { notify('该项改装已安装', '#ffd166'); return false; }
    if (api.player.money < cost) { notify('现金不足 · 需要 $' + cost, '#ff8b6b'); return false; }
    api.player.money -= cost;
    if (key === 'paint') {
      // 换一个不同于当前颜色的喷漆
      const cur = ent.upg.color;
      const opts = PAINTS.filter(c => c !== cur);
      ent.upg.color = NC.pick(opts); ent.upg.paint = true;
    } else if (key === 'rims') {
      const cur = ent.upg.rimColor;
      ent.upg.rimColor = NC.pick(RIM_COLORS.filter(c => c !== cur)); ent.upg.rims = true;
    } else ent.upg[key] = true;
    const S = NC.CAR_SPECS[ent.type] || NC.CAR_SPECS.sedan;
    ent.maxHp = Math.round(S.hp * (ent.upg.armor ? 1.55 : 1));
    ent.hp = ent.maxHp;
    // 若车正停在世界中（已召唤），同步生效
    for (const v of api.G.vehicles) {
      if (!v.dead && v.driver === 'player' && v.garageId === id) { applyUpgrade(v, ent.upg); v.hp = ent.hp; }
    }
    const names = { paint: '个性喷漆', rims: '定制轮毂', tires: '高性能轮胎', nitro: '氮气加速', engine: '引擎强化', armor: '防弹装甲' };
    notify('改装完成 · ' + names[key] + '（-$' + cost + '）', '#7dffb2');
    if (api.audio && api.audio.cash) api.audio.cash();
    return true;
  }
  function repair(id) {
    const ent = P.cars.find(c => c.id === id);
    if (!ent) return false;
    const cost = priceRepair(ent);
    if (ent.hp >= ent.maxHp) { notify('车况完好，无需维修', '#ffd166'); return false; }
    if (api.player.money < cost) { notify('现金不足 · 维修需要 $' + cost, '#ff8b6b'); return false; }
    api.player.money -= cost; ent.hp = ent.maxHp;
    for (const v of api.G.vehicles) if (!v.dead && v.driver === 'player' && v.garageId === id) v.hp = ent.hp;
    notify('车辆已修复至最佳车况（-$' + cost + '）', '#7dffb2');
    return true;
  }
  function buyHouse(id) {
    const h = HOUSES[id];
    if (!h) return false;
    if (P.house === id) { notify('这里已经是你的住所', '#ffd166'); return false; }
    if (api.player.money < h.price) { notify('现金不足 · 需要 $' + h.price, '#ff8b6b'); return false; }
    api.player.money -= h.price; P.house = id;
    notify('购得房产 · ' + h.name + '！可在房产页休息 / 传送，每月还有房租到账', '#7dffb2');
    if (api.audio && api.audio.ok) api.audio.ok();
    saveSilent();   // 购房即存盘点
    return true;
  }
  function rest() {
    if (P.house < 0) { notify('还没有房产，先买一套公寓', '#ffd166'); return false; }
    if (api.G.dialogOpen || NC.Story && NC.Story.active()) { notify('剧情进行中，暂时不能休息', '#ffd166'); return false; }
    api.player.hp = 100;
    if (api.G.wanted > 0) { api.G.wanted = 0; api.G.heat = 0; api.clearPolice(); }
    if (api.Env && api.Env.addTime) api.Env.addTime(6);
    saveSilent();   // 在家休息 = 存盘点：自动存档
    notify('在「' + HOUSES[P.house].name + '」休息 6 小时 · 体力回满，通缉消除 · 进度已存档', '#7dffb2');
    return true;
  }
  function teleportHome() {
    if (P.house < 0) { notify('还没有房产', '#ffd166'); return false; }
    const h = HOUSES[P.house], q = api.freeSpot(h.x, h.z, 2, 12);
    if (api.player.car) api.exitCar(true);
    api.player.x = q.x; api.player.z = q.z; api.player.y = NC.groundH(q.x, q.z);
    api.player.mesh.position.set(q.x, api.player.y, q.z);
    api.snapCamera();
    notify('已传送至 ' + h.name, '#9fe8ff');
    return true;
  }

  function snapshot() {
    syncCurrent();
    return {
      v: 1, t: Date.now(),
      money: api.player.money, x: api.player.x, z: api.player.z,
      hp: api.player.hp, weapon: api.player.weapon,
      owned: api.player.owned, ammo: api.player.ammo, mag: api.player.mag,
      story: NC.Story && NC.Story.state ? { started: NC.Story.state.started, done: NC.Story.state.done, ci: NC.Story.state.ci } : null,
      jobs: NC.Jobs ? { level: NC.Jobs.P.level, xp: NC.Jobs.P.xp, rep: NC.Jobs.P.rep, completed: NC.Jobs.P.completed, failed: NC.Jobs.P.failed, best: NC.Jobs.P.best, jobsDone: NC.Jobs.P.jobsDone } : null,
      events: NC.Events ? { found: NC.Events.P.found, eventsDone: NC.Events.P.eventsDone, rescues: NC.Events.P.rescues, raceWins: NC.Events.P.raceWins } : null,
      econ: { cars: P.cars, house: P.house, nextId: P.nextId },
      life: NC.Life && NC.Life.serialize ? NC.Life.serialize() : null,
    };
  }
  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot()));
      notify('进度已保存', '#7dffb2');
      return true;
    } catch (e) { notify('存档失败：' + e.message, '#ff8b6b'); return false; }
  }
  function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY); if (!raw) { notify('没有找到存档', '#ffd166'); return false; }
      const d = JSON.parse(raw); if (!d || d.v !== 1) return false;
      api.player.money = d.money || 250;
      api.player.x = d.x || -250; api.player.z = d.z || 144; api.player.hp = d.hp || 100;
      api.player.owned = Object.assign({ smg: false, shotgun: false, rpg: false, grenade: false }, d.owned || {});
      api.player.ammo = Object.assign({ pistol: 48, smg: 0, shotgun: 0, rpg: 0, grenade: 0 }, d.ammo || {});
      api.player.mag = Object.assign({ pistol: 12, smg: 0, shotgun: 0, rpg: 0, grenade: 0 }, d.mag || {});
      if (d.weapon && api.selectWeapon) api.selectWeapon(d.weapon);
      if (NC.Jobs && d.jobs) Object.assign(NC.Jobs.P, d.jobs);
      if (NC.Events && d.events) {
        NC.Events.P.found = d.events.found || {};
        NC.Events.P.eventsDone = d.events.eventsDone || 0;
        NC.Events.P.rescues = d.events.rescues || 0;
        NC.Events.P.raceWins = d.events.raceWins || 0;
      }
      if (d.econ) { P.cars = d.econ.cars || []; P.house = d.econ.house || -1; P.nextId = d.econ.nextId || P.cars.length + 1; }
      if (NC.Life && d.life) NC.Life.restore(d.life);
      starter();
      if (NC.Story && NC.Story.resume) NC.Story.resume(d.story);
      if (api.G.wanted) { api.G.wanted = 0; api.G.heat = 0; api.clearPolice(); }
      if (NC.Jobs) NC.Jobs.resetActive();
      api.player.mesh.position.set(api.player.x, NC.groundH(api.player.x, api.player.z), api.player.z);
      api.snapCamera();
      autoT = 0;
      notify('存档已读取 · 等级 Lv.' + (NC.Jobs ? NC.Jobs.level() : 1), '#7dffb2');
      return true;
    } catch (e) { notify('读档失败：' + e.message, '#ff8b6b'); return false; }
  }
  function update(dt) {
    autoT += dt;
    if (autoT >= 45) { autoT = 0; saveSilent(); }
    // 房产租金：持有房产期间持续产生被动收入
    if (P.house >= 0 && api && api.G.state === 'play') {
      rentT += dt;
      if (rentT >= 75) {
        rentT = 0;
        const rent = RENTS[P.house] || RENTS[0];
        api.player.money += rent;
        notify('房租到账 · ' + HOUSES[P.house].name + ' +$' + rent, '#7dffb2');
        if (api.audio && api.audio.cash) api.audio.cash();
      }
    }
  }
  function saveSilent() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); } catch (e) {}
  }
  function resetActive() { P.cars = []; P.house = -1; P.nextId = 1; autoT = 0; rentT = 0; starter(); }

  NC.Economy = {
    P: P, HOUSES: HOUSES, RIM_COLORS: RIM_COLORS, RENTS: RENTS,
    init: function (a) { api = a; starter(); },
    update: update, save: save, load: load, hasSave: hasSave,
    addCurrentCar: addCurrentCar, summon: summon, sell: sell, upgrade: upgrade, repair: repair,
    buyHouse: buyHouse, rest: rest, teleportHome: teleportHome,
    applyUpgrade: applyUpgrade, ensureModParts: ensureModParts, syncCurrent: syncCurrent, resetActive: resetActive,
    priceUpgrade: priceUpgrade, priceRepair: priceRepair,
  };
})(window.NC);

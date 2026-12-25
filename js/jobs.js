/* ============================================================
   jobs.js — 任务中心 / 声望等级 / 地标玩法任务
   由 main.js 在 init() 中通过 NC.Jobs.init(api) 注入宿主能力
   ============================================================ */
(function (NC) {
  const P = {
    level: 1, xp: 0, rep: 0, completed: 0, failed: 0,
    best: {}, jobsDone: {},
  };
  let api = null, active = null, lmCache = null;

  const DEFS = [
    { id: 'taxi', name: '出租载客', cat: '运输', lv: 1, pay: 520, xp: 55, desc: '接上乘客，限时送到目的地' },
    { id: 'deliver', name: '快递配送', cat: '运输', lv: 1, pay: 600, xp: 60, desc: '取件后限时送达，越准时奖励越高' },
    { id: 'courier', name: '加急文件', cat: '运输', lv: 1, pay: 900, xp: 85, desc: '时间紧、报酬高，适合快车' },
    { id: 'sightsee', name: '地标打卡', cat: '观光', lv: 1, pay: 280, xp: 40, desc: '前往指定长沙地标并停留片刻' },
    { id: 'collect', name: '街头拾遗', cat: '搜集', lv: 1, pay: 460, xp: 65, desc: '在限时内找回散落街头的 3 件包裹' },
    { id: 'race', name: '地标竞速', cat: '竞速', lv: 1, pay: 780, xp: 95, desc: '限时飙到远方地标，刷新最佳成绩' },
    { id: 'clearout', name: '帮派清场', cat: '战斗', lv: 2, pay: 1100, xp: 140, desc: '清掉盘踞在地标附近的打手' },
    { id: 'patrol', name: '全城巡逻', cat: '挑战', lv: 3, pay: 1350, xp: 170, desc: '限时依次经过 3 个地标打卡点' },
    { id: 'intercept', name: '拦截目标车', cat: '战斗', lv: 4, pay: 1500, xp: 190, desc: '追上并撞停或打爆逃窜的目标车辆' },
    { id: 'robbery', name: '制止抢劫', cat: '战斗', lv: 5, pay: 1750, xp: 220, desc: '赶赴现场击退劫匪，救下路人' },
  ];
  const DEF_MAP = {};
  for (const d of DEFS) DEF_MAP[d.id] = d;

  function xpNeed(lv) { return Math.round(120 * Math.pow(lv, 1.35)); }
  function addXp(n) {
    P.xp += n;
    let up = false;
    while (P.xp >= xpNeed(P.level)) {
      P.xp -= xpNeed(P.level);
      P.level++;
      up = true;
      if (P.level === 2) api.notify('升级 Lv.2 · 解锁「帮派清场」', '#7dffb2');
      else if (P.level === 3) api.notify('升级 Lv.3 · 解锁「全城巡逻」', '#7dffb2');
      else if (P.level === 4) api.notify('升级 Lv.4 · 解锁「拦截目标车」· 小弟上限 5', '#7dffb2');
      else if (P.level === 5) api.notify('升级 Lv.5 · 解锁「制止抢劫」', '#7dffb2');
      else if (P.level === 7) api.notify('升级 Lv.7 · 小弟上限 6', '#7dffb2');
      else api.notify('升级 Lv.' + P.level + ' · 声望提升', '#7dffb2');
    }
    if (up && api.audio && api.audio.ok) api.audio.ok();
    return up;
  }
  function homieCap() { return P.level >= 7 ? 6 : P.level >= 4 ? 5 : 4; }

  function landmarks() {
    if (lmCache) return lmCache;
    const C = NC.CITY || window.NC_CITY;
    const out = [];
    if (C && C.p) for (const p of C.p) {
      if (!p[2] || typeof p[0] !== 'number') continue;
      out.push({ n: p[2], x: p[0], z: p[1] });
    }
    lmCache = out.length ? out : [{ n: '五一广场', x: -498, z: -287 }];
    return lmCache;
  }
  function focus() { return api.focus(); }
  function walkSpot(x, z, min, max) {
    const q = api.freeSpot(x, z, min, max);
    if (q && typeof q.x === 'number') return q;
    return { x: x, z: z };
  }
  function roadSpot(fx, fz, min, max) {
    const near = NC.nearRoutes ? NC.nearRoutes(fx, fz, min, max) : [];
    if (near.length) { const s = NC.pick(near); return { x: s.x, z: s.z, r: s.r, d: s.d }; }
    return walkSpot(fx, fz, min, max);
  }
  function pickLandmark(minD, maxD, from) {
    const o = from || focus(), L = landmarks(), c = [];
    for (const l of L) {
      const d = Math.hypot(l.x - o.x, l.z - o.z);
      if (d >= minD && d <= maxD) c.push(l);
    }
    return c.length ? NC.pick(c) : NC.pick(L);
  }

  function setMark(which, x, z, color) {
    api.setMark(which, x, z, color);
  }
  function clearMarks() { api.hideMarks(); }
  function cleanup() {
    if (!active) return;
    if (active.gang) for (const p of active.gang) if (!p.dead) p.remove = true;
    if (active.car && !active.car.dead) active.car.removeMe = true;
    if (active.legacy) { api.cancelLegacy(); }
    active = null;
    clearMarks();
  }
  function finish(title, extra) {
    if (!active) return;
    const d = active.def;
    const bonus = extra || 0;
    const gain = d.pay + bonus;
    api.player.money += gain;
    P.rep += d.xp;
    P.completed++;
    P.jobsDone[d.id] = (P.jobsDone[d.id] || 0) + 1;
    addXp(d.xp);
    api.notify((title || d.name + '完成') + '！+$' + gain + ' · 声望 +' + d.xp + ' · 经验 +' + d.xp, '#7dffb2');
    if (api.audio && api.audio.cash) api.audio.cash();
    cleanup();
  }
  function fail(reason) {
    if (!active) return;
    P.failed++;
    api.notify(active.def.name + '失败 · ' + (reason || '任务未完成'), '#ff8b6b');
    if (api.audio && api.audio.hurt) api.audio.hurt();
    cleanup();
  }

  function spawnJobGang(x, z, n, boss) {
    const list = [];
    const models = ['Male_Adult_04', 'Male_Adult_06', 'Male_Adult_07', 'Male_Adult_17', 'Male_Adult_05'];
    for (let i = 0; i < n; i++) {
      const q = walkSpot(x, z, 3, 12);
      const look = NC.Chars && NC.Chars.ready ? { model: boss && i === 0 ? 'Male_Adult_13' : NC.pick(models) } : null;
      const p = new NC.Ped(api.scene, null, look);
      p.gang = true; p.isCop = false; p.jobGang = true; p.state = 'cop';
      p.hp = boss && i === 0 ? 180 : 64 + P.level * 5;
      p.maxHp = p.hp;
      p.x = q.x; p.z = q.z; p.angle = Math.atan2(focus().x - q.x, focus().z - q.z);
      p.mesh.visible = true;
      p.mesh.position.set(p.x, NC.groundH(p.x, p.z), p.z); p.mesh.rotation.set(0, p.angle, 0);
      if (p.ch) { p.ch.setWeapon('pistol'); p.ch.play('aim1', { fade: 0 }); }
      else NC.poseHuman(p.mesh, 0, 0, { aim: true });
      p.shootT = NC.rand(1.0, 1.8);
      api.G.peds.push(p);
      list.push(p);
    }
    return list;
  }
  function gangAlive(list) {
    let n = 0;
    for (const p of list) if (!p.dead && api.G.peds.indexOf(p) >= 0) n++;
    return n;
  }

  function start(def, target) {
    const f = focus();
    const j = {
      def: def, stage: 0, timer: 0, maxTimer: 0, startT: api.G.time,
      x: 0, z: 0, tx: 0, tz: 0, text: '', targets: [], idx: 0,
      gang: [], car: null, legacy: false, hold: 0,
    };
    active = j;

    if (def.id === 'taxi' || def.id === 'deliver' || def.id === 'courier') {
      j.legacy = true;
      api.startLegacy(def.id);
      api.notify('已接单 · ' + def.name + '（按黄色标记接取）', '#9fe8ff');
      return true;
    }
    if (def.id === 'sightsee') {
      const l = target || pickLandmark(180, 2200, f);
      j.tx = l.x; j.tz = l.z; j.place = l.n; j.text = '前往 ' + l.n + ' 并停留 4 秒';
      j.timer = Math.max(75, Math.round(Math.hypot(l.x - f.x, l.z - f.z) / 16 + 45));
      j.maxTimer = j.timer; j.hold = 0;
      setMark(0, l.x, l.z, 0x45f0d8);
      api.notify('地标打卡 · ' + l.n + '（' + Math.round(Math.hypot(l.x - f.x, l.z - f.z)) + ' 米）', '#9fe8ff');
      return true;
    }
    if (def.id === 'race') {
      const l = target || pickLandmark(550, 2100, f);
      const d = Math.hypot(l.x - f.x, l.z - f.z);
      j.tx = l.x; j.tz = l.z; j.place = l.n; j.text = '竞速冲向 ' + l.n;
      j.timer = Math.round(d / 18 + 22); j.maxTimer = j.timer;
      setMark(0, l.x, l.z, 0xffd84a);
      api.notify('地标竞速开始 · 目标 ' + l.n + ' · 限时 ' + j.timer + ' 秒', '#ffe08a');
      return true;
    }
    if (def.id === 'collect') {
      for (let i = 0; i < 3; i++) {
        const q = walkSpot(f.x, f.z, 70 + i * 40, 220 + i * 60);
        j.targets.push({ x: q.x, z: q.z, got: false });
      }
      j.timer = 130; j.maxTimer = 130;
      j.tx = j.targets[0].x; j.tz = j.targets[0].z;
      j.text = '找回散落街头的包裹（0 / 3）';
      setMark(0, j.tx, j.tz, 0x3ddc84);
      api.notify('街头拾遗 · 共 3 处包裹，小地图黄点追踪', '#9fe8ff');
      return true;
    }
    if (def.id === 'clearout' || def.id === 'robbery') {
      const l = target || pickLandmark(160, 1100, f);
      const q = walkSpot(l.x, l.z, 6, 20);
      j.tx = q.x; j.tz = q.z; j.place = l.n;
      j.text = '前往 ' + l.n + ' 附近处理案情';
      j.timer = Math.round(Math.hypot(q.x - f.x, q.z - f.z) / 15 + 65);
      j.maxTimer = j.timer;
      setMark(0, q.x, q.z, 0xff8b6b);
      api.notify((def.id === 'robbery' ? '制止抢劫 · ' : '帮派清场 · ') + l.n, '#ff8b6b');
      return true;
    }
    if (def.id === 'patrol') {
      const L = [], used = [];
      for (let i = 0; i < 3; i++) {
        let l = null;
        for (let t = 0; t < 40; t++) {
          const c = pickLandmark(120, 1800, f);
          if (!used.includes(c.n)) { l = c; break; }
        }
        if (!l) l = pickLandmark(120, 1800, f);
        used.push(l.n); L.push(l);
      }
      j.targets = L; j.tx = L[0].x; j.tz = L[0].z;
      j.text = '打卡 1 / 3 · ' + L[0].n;
      j.timer = 180; j.maxTimer = 180;
      setMark(0, j.tx, j.tz, 0x45f0d8);
      api.notify('全城巡逻 · 依次前往 ' + L.map(x => x.n).join(' → '), '#9fe8ff');
      return true;
    }
    if (def.id === 'intercept') {
      const s = roadSpot(f.x, f.z, 45, 110);
      const ang = Math.atan2(s.x - f.x, s.z - f.z);
      const v = new NC.Vehicle('sport', 0xc92b3b, s.x, s.z, ang, { driver: 'none', ai: null });
      v.jobTarget = true; v.hp = Math.max(v.hp, 150); v.maxHp = v.hp;
      api.addVehicle(v);
      j.car = v; j.route = s.r; j.routeD = s.d || 0; j.routeDir = Math.random() < 0.5 ? 1 : -1;
      j.text = '撞停或打爆逃窜的红色跑车';
      j.timer = 95; j.maxTimer = 95;
      setMark(0, v.x, v.z, 0xff4455);
      api.notify('拦截目标车 · 红色跑车正在逃逸，撞停或击毁它！', '#ff8b6b');
      return true;
    }
    return false;
  }

  function accept(id) {
    const def = DEF_MAP[id];
    if (!def || !api) return false;
    if (active) api.notify('已有进行中的任务，按 J 可取消', '#ffd166');
    else if (P.level < def.lv) api.notify('需要 Lv.' + def.lv + ' 才能接取「' + def.name + '」', '#ffd166');
    else if (api.G.dialogOpen || (NC.Story && NC.Story.active())) api.notify('主线剧情进行中，暂时无法接单', '#ffd166');
    else return start(def);
    return false;
  }
  function cancel() {
    if (!active) return;
    fail('已主动取消');
  }

  function update(dt) {
    if (!active || !api || api.G.state !== 'play' || api.G.dialogOpen) return;
    const j = active, f = focus(), t = api.G.time;
    if (j.legacy) {
      // 由 main.js 的 updateMission 驱动，完成时调用 onLegacyFinish
      return;
    }
    j.timer -= dt;
    setMark(0, j.tx, j.tz, 0xffd84a);
    if (j.timer <= 0) { fail('超时'); return; }

    if (j.def.id === 'sightsee') {
      const d = Math.hypot(f.x - j.tx, f.z - j.tz);
      if (d < 12) {
        j.hold += dt;
        j.text = '打卡中… ' + Math.min(4, j.hold).toFixed(1) + ' / 4 秒';
        if (j.hold >= 4) finish('地标打卡成功');
      } else { j.hold = 0; j.text = '前往 ' + j.place + ' 并停留 4 秒'; }
      return;
    }
    if (j.def.id === 'race') {
      const d = Math.hypot(f.x - j.tx, f.z - j.tz);
      j.text = '竞速冲向 ' + j.place;
      if (d < 14) {
        const used = Math.max(1, t - j.startT), key = j.place;
        const prev = P.best[key];
        const bonus = prev ? Math.max(0, Math.round((prev - used) * 12)) : 200;
        if (!prev || used < prev) { P.best[key] = +used.toFixed(1); api.notify('新纪录！' + key + ' · ' + used.toFixed(1) + ' 秒', '#ffe08a'); }
        finish('地标竞速 · ' + used.toFixed(1) + ' 秒', bonus);
      }
      return;
    }
    if (j.def.id === 'collect') {
      let all = true;
      for (const q of j.targets) {
        if (q.got) continue;
        all = false;
        if (Math.hypot(f.x - q.x, f.z - q.z) < 4.5) {
          q.got = true;
          api.notify('找到包裹！', '#7dffb2');
          if (api.audio && api.audio.pickup) api.audio.pickup();
          const next = j.targets.find(x => !x.got);
          if (next) { j.tx = next.x; j.tz = next.z; setMark(0, j.tx, j.tz, 0x3ddc84); }
        }
      }
      const got = j.targets.filter(x => x.got).length;
      j.text = '找回散落街头的包裹（' + got + ' / 3）';
      if (all) finish('街头拾遗');
      return;
    }
    if (j.def.id === 'patrol') {
      const l = j.targets[j.idx];
      const d = Math.hypot(f.x - l.x, f.z - l.z);
      j.text = '打卡 ' + (j.idx + 1) + ' / 3 · ' + l.n;
      if (d < 18) {
        api.notify('打卡完成 · ' + l.n, '#9fe8ff');
        j.idx++;
        if (j.idx >= j.targets.length) finish('全城巡逻');
        else {
          const n = j.targets[j.idx];
          j.tx = n.x; j.tz = n.z; setMark(0, j.tx, j.tz, 0x45f0d8);
          if (api.audio && api.audio.ok) api.audio.ok();
        }
      }
      return;
    }
    if (j.def.id === 'clearout' || j.def.id === 'robbery') {
      if (j.stage === 0) {
        const d = Math.hypot(f.x - j.tx, f.z - j.tz);
        j.text = '前往 ' + j.place;
        if (d < 16) {
          j.stage = 1;
          const n = j.def.id === 'robbery' ? 2 : Math.min(6, 3 + Math.floor(P.level / 2));
          j.gang = spawnJobGang(j.tx, j.tz, n, j.def.id === 'clearout' && P.level >= 3);
          if (j.def.id === 'robbery') {
            const victim = api.spawnFleePed(j.tx + 3, j.tz + 2);
            if (victim) j.victim = victim;
          }
          setMark(0, j.tx, j.tz, 0xff4455);
          api.notify(j.def.id === 'robbery' ? '劫匪正在挟持路人，快击退他们！' : '九码头的打手冲出来了！', '#ff8b6b');
        }
      } else {
        const left = gangAlive(j.gang);
        j.text = '击退所有打手 · 剩余 ' + left + ' 人';
        if (left <= 0) {
          if (j.def.id === 'robbery' && api.dropCash && j.victim) api.dropCash(j.victim.x, j.victim.z, 120);
          finish(j.def.id === 'robbery' ? '制止抢劫成功' : '帮派清场完成');
        }
      }
      return;
    }
    if (j.def.id === 'intercept') {
      const v = j.car;
      if (!v || v.dead) { finish('目标车已拦截'); return; }
      if (j.route) {
        j.routeD += j.routeDir * Math.min(24, v.spec.vmax * 0.72) * dt;
        const pt = NC.routePoint(j.route, j.routeD);
        const dx = pt.x - v.x, dz = pt.z - v.z;
        v.steerInput = NC.clamp(NC.wrap(Math.atan2(dx, dz) - v.angle) * 2.2, -1, 1);
        v.throttle = 1; v.brake = 0; v.reverse = false; v.handbrake = false;
      }
      j.tx = v.x; j.tz = v.z;
      j.text = '追击红色跑车 · 车况 ' + Math.max(0, Math.round(v.hp)) + '%';
      return;
    }
  }

  function hud() {
    if (!active || active.legacy) return null;
    const j = active;
    return {
      name: j.def.name, text: j.text, timer: j.maxTimer ? Math.max(0, j.timer) : 0,
      maxTimer: j.maxTimer, dist: Math.round(Math.hypot(focus().x - j.tx, focus().z - j.tz)),
      reward: j.def.pay, x: j.tx, z: j.tz,
    };
  }
  function list() {
    const f = focus();
    return DEFS.map(d => {
      let dist = 0;
      if (d.id === 'sightsee' || d.id === 'race' || d.id === 'clearout' || d.id === 'robbery') {
        const l = pickLandmark(d.id === 'race' ? 550 : 180, d.id === 'race' ? 2100 : 1800, f);
        dist = Math.round(Math.hypot(l.x - f.x, l.z - f.z));
      }
      return {
        id: d.id, name: d.name, cat: d.cat, lv: d.lv, pay: d.pay, xp: d.xp, desc: d.desc,
        unlocked: P.level >= d.lv, dist: dist, done: P.jobsDone[d.id] || 0,
      };
    });
  }

  NC.Jobs = {
    DEFS: DEFS, P: P,
    init: function (a) { api = a; },
    accept: accept, cancel: cancel, update: update,
    active: function () { return active; }, hud: hud, list: list,
    level: function () { return P.level; }, xp: function () { return P.xp; },
    xpNeed: xpNeed, rep: function () { return P.rep; },
    homieCap: homieCap, best: function () { return P.best; },
    addXp: addXp,
    onLegacyFinish: function (type, gain) {
      if (active && active.legacy && active.def.id === type) {
        const d = active.def, bonus = Math.max(0, gain - d.pay);
        api.player.money += bonus; // 原生差事已发 base，只补额外奖励
        P.rep += d.xp; P.completed++;
        P.jobsDone[d.id] = (P.jobsDone[d.id] || 0) + 1;
        addXp(d.xp);
        cleanup();
      }
    },
    resetActive: cleanup,
    resetAll: function () {
      cleanup();
      P.level = 1; P.xp = 0; P.rep = 0; P.completed = 0; P.failed = 0;
      P.best = {}; P.jobsDone = {};
    },
  };
})(window.NC);

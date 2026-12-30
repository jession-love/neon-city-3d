/* 星城 3D — 主线剧情「湘江旧渡」（三幕 · 十五章 · 多机制任务）
 * 第一幕 旧船票（序章~第五章）：回长沙、送第一单、三张旧船票、潜入九码头会所、护送陈叔、橘子洲头。
 * 第二幕 白鹭（第六~十章）：网咖暗账、多点取证与坚守解码、摩天轮绑票、货柜车追逐逼停、夜潜白鹭公馆、九爷的救赎。
 * 第三幕 白鹭之夜（第十一~十三章）：大桥护送与反埋伏、白鹭号劫案、结局判定（储蓄 / 羁绊 / 良知）。
 * 通过 NC.StoryAPI（main.js 注册）与游戏世界交互，不直接依赖 main.js 内部变量。 */
(function (NC) {
  'use strict';
  const $ = function (id) { return document.getElementById(id); };
  const api = function () { return NC.StoryAPI; };

  const S = {
    started: false, done: false, ci: 0, si: 0, stepT: 0,
    dlg: null, dlgDone: false, mk: null, pos: {}, objText: '', objSub: '', lastObj: '', chapterTag: '', distTxt: '',
    flags: {}, stats: { money: 250, bond: 0, conscience: 0 },
  };
  let cardTimer = 0;
  function stat(key, n, msg) {
    S.stats[key] = (S.stats[key] || 0) + n;
    if (msg && api()) api().notify(msg, key === 'conscience' && n < 0 ? '#ff8b6b' : '#7dffb2');
  }

  // ============================================================ 对话系统
  const SPEAKERS = {
    chen: { name: '陈叔', role: '老长沙粉面馆', color: '#ffc24a' },
    man: { name: '小满', role: '星城网咖', color: '#b18cff' },
    k: { name: '老K', role: '星城网咖 · 黑客', color: '#4fe8ff' },
    jiu: { name: '九爷', role: '九码头', color: '#ff6b7a' },
    lei: { name: '雷子', role: '九码头 · 打手', color: '#ff8b4a' },
    she: { name: '蛇皮', role: '九码头 · 二五仔', color: '#c9e265' },
    zhou: { name: '周队', role: '市局刑侦', color: '#9fe8ff' },
    shen: { name: '沈白鹭', role: '白鹭集团', color: '#e0e6ff' },
    you: { name: '你', role: '', color: '#7dffb2' },
    phone: { name: '电话', role: '', color: '#8be9ff' },
    nar: { name: '', role: '', color: '#cfe3ff' },
  };
  function d(who, text) { return { who: who, text: text }; }

  function openDialog(lines, onDone, choices, prompt) {
    if (typeof lines === 'function') lines = lines();
    if (!lines) lines = [];
    if (!lines.length && !(choices && choices.length)) { S.dlgDone = true; if (onDone) onDone(); return; }
    S.dlg = { lines: lines, i: lines.length ? 0 : -1, onDone: onDone, choices: choices || null, choosing: false, prompt: prompt || '' };
    if (api()) api().setDialog(true);
    const el = $('dlg'); if (el) el.classList.remove('hidden');
    if (!lines.length) { S.dlg.choosing = true; renderChoice(); }
    else renderLine();
    if (NC.audio && NC.audio.ui) NC.audio.ui();
  }
  function hideChoices() {
    const w = $('dlgChoices'); if (w) { w.style.display = 'none'; w.innerHTML = ''; }
    const nb = $('dlgNext'); if (nb) nb.style.display = '';
  }
  function renderLine() {
    const dl = S.dlg; if (!dl) return;
    hideChoices();
    const ln = dl.lines[dl.i], sp = SPEAKERS[ln.who] || SPEAKERS.nar;
    const box = $('dlgBox'); if (!box) return;
    box.style.setProperty('--sp', sp.color);
    box.classList.toggle('nar', ln.who === 'nar');
    const av = $('dlgAv'), nm = $('dlgName'), rl = $('dlgRole'), tx = $('dlgText');
    av.textContent = sp.name ? sp.name.charAt(0) : '·';
    av.style.display = sp.name ? 'flex' : 'none';
    nm.textContent = sp.name; nm.style.color = sp.color;
    rl.textContent = sp.role || ''; rl.style.display = sp.role ? 'inline-block' : 'none';
    tx.textContent = ln.text;
    const hint = $('dlgHint');
    if (hint) hint.textContent = (dl.i >= dl.lines.length - 1 ? '按 E / 点击 · 结束对话' : '按 E / 回车 / 点击 · 继续 ' + (dl.i + 1) + ' / ' + dl.lines.length);
    tx.style.animation = 'none'; void tx.offsetWidth; tx.style.animation = '';
  }
  function renderChoice() {
    const dl = S.dlg; if (!dl) return;
    const box = $('dlgBox'); if (!box) return;
    box.style.setProperty('--sp', '#7dffb2');
    box.classList.remove('nar');
    const av = $('dlgAv'), nm = $('dlgName'), rl = $('dlgRole'), tx = $('dlgText');
    if (av) { av.textContent = '择'; av.style.display = 'flex'; }
    if (nm) { nm.textContent = '你的选择'; nm.style.color = '#7dffb2'; }
    if (rl) rl.style.display = 'none';
    if (tx) tx.textContent = dl.prompt || '你怎么做？';
    const hint = $('dlgHint'); if (hint) hint.textContent = '点击选项 · 做出你的决定';
    const nextBtn = $('dlgNext'); if (nextBtn) nextBtn.style.display = 'none';
    let wrap = $('dlgChoices');
    if (!wrap) { wrap = document.createElement('div'); wrap.id = 'dlgChoices'; wrap.className = 'dlg-choices'; box.appendChild(wrap); }
    wrap.innerHTML = ''; wrap.style.display = 'flex';
    dl.choices.forEach(function (op, k) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = (k + 1) + ' · ' + op.label;
      b.addEventListener('mousedown', function (e) { e.preventDefault(); e.stopPropagation(); });
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); pickChoice(k); });
      wrap.appendChild(b);
    });
  }
  function finishDialog() {
    const dl = S.dlg; if (!dl) return;
    const cb = dl.onDone;
    S.dlg = null; S.dlgDone = true;
    const el = $('dlg'); if (el) el.classList.add('hidden');
    hideChoices();
    if (api()) api().setDialog(false);
    if (cb) { try { cb(); } catch (e) { console.error(e); } }
  }
  function pickChoice(k) {
    const dl = S.dlg; if (!dl || !dl.choosing) return;
    const op = dl.choices && dl.choices[k]; if (!op) return;
    dl.choosing = false; hideChoices();
    const after = function () { if (op.after) { try { op.after(); } catch (e) { console.error(e); } } };
    if (op.lines && op.lines.length) {
      dl.lines = op.lines; dl.i = 0; dl.choices = null;
      const prev = dl.onDone;
      dl.onDone = function () { after(); if (prev) prev(); };
      renderLine();
    } else {
      const cb = dl.onDone;
      S.dlg = null; S.dlgDone = true;
      const el = $('dlg'); if (el) el.classList.add('hidden');
      if (api()) api().setDialog(false);
      after();
      if (cb) { try { cb(); } catch (e) { console.error(e); } }
    }
  }
  function advance() {
    const dl = S.dlg; if (!dl) return;
    if (dl.choosing) return;
    dl.i++;
    if (dl.i >= dl.lines.length) {
      if (dl.choices && dl.choices.length) { dl.choosing = true; renderChoice(); return; }
      finishDialog();
    } else { renderLine(); if (NC.audio && NC.audio.ui) NC.audio.ui(); }
  }
  function closeDlgNow() {
    S.dlg = null;
    const el = $('dlg'); if (el) el.classList.add('hidden');
    hideChoices();
    if (api()) api().setDialog(false);
  }

  // ============================================================ HUD
  function showCard(kicker, title, sub) {
    const el = $('chapterCard'); if (!el) return;
    const a = $('ccKicker'), b = $('ccTitle'), c = $('ccSub');
    if (a) a.textContent = kicker || '';
    if (b) b.textContent = title || '';
    if (c) c.textContent = sub || '';
    el.classList.remove('hidden');
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(cardTimer);
    cardTimer = setTimeout(function () { el.classList.add('hidden'); }, 3500);
  }
  function setObjective(text, sub) {
    S.objText = text || ''; S.objSub = sub || '';
    if (S.objText) S.lastObj = S.objText;
    const bar = $('storyBar'); if (!bar) return;
    if (!text) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    const o = $('storyObj'), s = $('storySub');
    if (o) o.textContent = text;
    if (s) s.textContent = sub || '';
  }
  function setSub(sub) { S.objSub = sub || ''; const s = $('storySub'); if (s) s.textContent = sub || ''; }
  function setTag(tag) { S.chapterTag = tag || ''; const t = $('storyCh'); if (t) t.textContent = tag || ''; }

  // ============================================================ 步骤工厂
  // 对话 / 到达判定
  function sTalk(text, lines, o) {
    o = o || {}; let cur = null;
    return {
      k: 'talk', t: text, sub: o.sub,
      enter: function () {
        S.mk = o.mark ? o.mark() : null;
        if (S.mk) api().marker(S.mk.x, S.mk.z, o.color === undefined ? 0xffc24a : o.color);
        if (o.enter) o.enter(S.mk);
        cur = typeof lines === 'function' ? lines() : lines;
        if (cur && cur.length) openDialog(cur, function () { S.dlgDone = true; if (o.after) o.after(); });
        else S.dlgDone = true;
      },
      tick: function () {
        if (cur && cur.length && !S.dlgDone) return false;
        if (o.arrive && S.mk) {
          const P = api().playerPos();
          if (Math.hypot(P.x - S.mk.x, P.z - S.mk.z) > (o.r || 5.5)) return false;
        }
        if (o.done && !o.done()) return false;
        return true;
      },
      leave: function () { api().hideMarker(); if (o.leave) o.leave(); },
    };
  }
  // 走到目标点
  function sGoto(text, pos, r, o) {
    o = o || {};
    return {
      k: 'goto', t: text, sub: o.sub,
      enter: function () {
        S.mk = pos(); api().marker(S.mk.x, S.mk.z, o.color === undefined ? 0xffc24a : o.color);
        if (o.enter) o.enter(S.mk);
      },
      tick: function () {
        if (o.cond && !o.cond()) return false;
        const P = api().playerPos();
        if (Math.hypot(P.x - S.mk.x, P.z - S.mk.z) < (r || 5)) { if (o.arrive) o.arrive(S.mk); return true; }
        return false;
      },
      leave: function () { api().hideMarker(); if (o.leave) o.leave(); },
    };
  }
  // 限时到达（超时重置，不卡关）
  function sTimed(text, pos, r, limit, o) {
    o = o || {}; let t0 = 0;
    return {
      k: 'timed', t: text, sub: o.sub || '',
      enter: function () { t0 = 0; S.mk = pos(); api().marker(S.mk.x, S.mk.z, o.color === undefined ? 0xffc24a : o.color); if (o.enter) o.enter(S.mk); },
      tick: function (dt) {
        t0 += (dt || 0.016);
        const P = api().playerPos();
        setSub((o.live || '') + ' · 剩余 ' + Math.ceil(Math.max(0, limit - t0)) + ' 秒');
        if (Math.hypot(P.x - S.mk.x, P.z - S.mk.z) < (r || 5)) { if (o.arrive) o.arrive(S.mk); return true; }
        if (t0 >= limit) {
          t0 = 0; api().notify(o.timeout || '超时了！重新计时，快！', '#ff8b6b');
          if (o.onTimeout) o.onTimeout();
          S.mk = pos(); api().marker(S.mk.x, S.mk.z, o.color === undefined ? 0xffc24a : o.color);
        }
        return false;
      },
      leave: function () { api().hideMarker(); if (o.leave) o.leave(); },
    };
  }
  // 潜入：避开守卫警戒范围与枪声；暴露则触发增援并转为战斗
  function sStealth(text, pos, r, o) {
    o = o || {}; let startShots = 0, failed = false, gList = null;
    function guards() {
      if (!gList) gList = typeof o.guards === 'function' ? (o.guards() || []) : (o.guards || []);
      return gList;
    }
    return {
      k: 'stealth', t: text, sub: o.sub || '避开守卫潜入目标点',
      enter: function () {
        gList = null;
        S.mk = pos(); api().marker(S.mk.x, S.mk.z, 0xffc24a);
        startShots = api().shots() || 0; failed = false; S.flags.stealthFailed = false;
        if (o.setTime !== undefined && api().setTime) api().setTime(o.setTime);
        guards().forEach(function (g, i) {
          api().spawnNpc('guard' + i, { x: g.x, z: g.z, angle: g.ang || 0, model: 'RPM_Male_06_G', clip: 'idle-foldarms' });
        });
        if (o.enter) o.enter(S.mk);
      },
      tick: function () {
        const P = api().playerPos();
        const d = Math.hypot(P.x - S.mk.x, P.z - S.mk.z);
        if (!failed) {
          let seen = false;
          for (let i = 0; i < guards().length; i++) {
            const g = guards()[i];
            if (Math.hypot(P.x - g.x, P.z - g.z) < (o.detect || 11)) { seen = true; break; }
          }
          if (seen || (api().shots() || 0) > startShots) {
            failed = true; S.flags.stealthFailed = true;
            api().notify(o.alarm || '警报！守卫发现了你，增援正在围过来！', '#ff8b6b');
            api().spawnGang(P.x, P.z, o.reinforce || 3, {});
            if (o.onAlarm) o.onAlarm();
          }
        }
        setSub((failed ? '已暴露 · 击退增援并冲到目标点' : (o.live || '避开守卫视线 · 不要开枪')) + ' · ' + Math.round(d) + ' 米');
        return d < (r || 5);
      },
      leave: function () {
        api().hideMarker(); api().clearGang(false);
        guards().forEach(function (g, i) { api().removeNpc('guard' + i); });
        if (o.leave) o.leave();
      },
    };
  }
  // 终端解码 / 守点操作：停留在标记内推进进度，到阈值刷出敌人
  function sHold(text, pos, r, secs, o) {
    o = o || {}; let prog = 0, wAt = [], wi = 0;
    return {
      k: 'hold', t: text, sub: o.sub || '守在终端前完成操作',
      enter: function () {
        S.mk = pos(); api().marker(S.mk.x, S.mk.z, 0x4fe8ff); prog = 0;
        wAt = (o.waves || []).slice().sort(function (a, b) { return a - b; }); wi = 0;
        if (o.enter) o.enter(S.mk);
      },
      tick: function (dt) {
        const P = api().playerPos();
        const d = Math.hypot(P.x - S.mk.x, P.z - S.mk.z);
        if (d < (r || 4)) prog += (dt || 0.016);
        else prog = Math.max(0, prog - (dt || 0.016) * 0.35);
        while (wi < wAt.length && prog >= wAt[wi]) {
          api().spawnGang(P.x, P.z, 2, {});
          api().notify(o.waveNotify || '有人冲过来打断操作！', '#ff8b6b');
          wi++;
        }
        setSub((o.live || '解码进度') + ' ' + Math.min(100, Math.round(prog / secs * 100)) + '%' + (d >= (r || 4) ? ' · 请留在标记内' : ''));
        return prog >= secs;
      },
      leave: function () { api().hideMarker(); api().clearGang(false); if (o.leave) o.leave(); },
    };
  }
  // 护送：目标沿路点移动，玩家必须保持在附近；路上定时刷伏兵
  function sEscort(text, npcId, waypoints, o) {
    o = o || {}; let wi = 0, ambushT = 0, wps = [];
    function cur() { return wps[Math.min(wi, wps.length - 1)]; }
    return {
      k: 'escort', npcId: npcId, t: text, sub: o.sub || '护送目标',
      enter: function () {
        wi = 0; ambushT = 0;
        wps = typeof waypoints === 'function' ? waypoints() : waypoints;
        const p = wps[0];
        api().spawnNpc(npcId, { x: p.x, z: p.z, angle: 0, model: o.model || 'Male_Adult_18', clip: o.clip || 'idle-foldarms' });
        S.mk = wps[wps.length - 1];
        api().marker(S.mk.x, S.mk.z, 0x7dffb2);
        if (o.enter) o.enter(p);
      },
      tick: function (dt) {
        const n = api().npcPos(npcId); if (!n) return false;
        const tp = cur(), dx = tp.x - n.x, dz = tp.z - n.z, dist = Math.hypot(dx, dz);
        const P = api().playerPos(), pd = Math.hypot(P.x - n.x, P.z - n.z);
        if (pd < (o.maxDist || 30)) {
          const step = (o.speed || 6) * (dt || 0.016);
          if (dist <= step) {
            api().npcSetPos(npcId, tp.x, tp.z);
            if (o.onWay) o.onWay(wi, tp);
            wi++;
            if (wi >= wps.length) return true;
          } else api().npcSetPos(npcId, n.x + dx / dist * step, n.z + dz / dist * step);
        }
        ambushT += (dt || 0.016);
        if (o.ambushEvery && ambushT >= o.ambushEvery && wi < wps.length - 1) {
          ambushT = 0;
          api().spawnGang(n.x, n.z, 2, {});
          api().notify(o.ambushNotify || '路上有人埋伏！保护目标！', '#ff8b6b');
        }
        const nt = cur(); S.mk = nt; api().marker(nt.x, nt.z, 0x7dffb2);
        setSub((o.live || '护送目标') + ' ' + (wi + 1) + '/' + wps.length + ' · 距离 ' + Math.round(pd) + ' 米' + (pd >= (o.maxDist || 30) ? '（太远，目标停下了）' : ''));
        return false;
      },
      leave: function () { api().hideMarker(); api().clearGang(false); if (o.leave) o.leave(); },
    };
  }
  // 追车逼停：目标车沿真实道路逃离，玩家贴近或开火打伤即可逼停
  function sChase(text, carId, o) {
    o = o || {};
    return {
      k: 'chase', carId: carId, t: text, sub: o.sub || '追上并逼停目标车',
      enter: function () {
        const r = o.route();
        api().spawnStoryCar(carId, o.type || 'suv', r.from.x, r.from.z, r.from.ang || 0, {
          flee: true, wps: r.wps, speed: o.speed || 17, color: o.color || 0x22242c,
        });
        if (o.enter) o.enter(r.from);
      },
      tick: function (dt) {
        const st = api().chaseCar(carId, dt);
        if (!st.active) {
          api().notify(st.dead ? '目标车被击毁，货单散落一地' : '目标车已被逼停！', '#7dffb2');
          return true;
        }
        const car = api().storyCarPos(carId);
        if (car) { S.mk = { x: car.x, z: car.z }; api().marker(car.x, car.z, 0xff6b7a); }
        setSub((o.live || '贴近或开火逼停目标车') + ' · 距离 ' + st.dist + ' 米 · 逼停进度 ' + Math.min(100, Math.round(st.closeT / 2.5 * 100)) + '%');
        return false;
      },
      leave: function () { api().hideMarker(); api().removeStoryCar(carId); if (o.leave) o.leave(); },
    };
  }
  // 多点目标：逐个安放 / 拆除 / 取证
  function sMulti(text, targets, o) {
    o = o || {}; let idx = 0, pts = null;
    return {
      k: 'multi', t: text, sub: o.sub || '',
      enter: function () {
        pts = typeof targets === 'function' ? targets() : targets; idx = 0;
        if (pts && pts.length) { S.mk = pts[0]; api().marker(S.mk.x, S.mk.z, o.color === undefined ? 0xffc24a : o.color); }
        if (o.enter) o.enter();
      },
      tick: function () {
        if (!pts || !pts.length) return true;
        const P = api().playerPos();
        if (Math.hypot(P.x - S.mk.x, P.z - S.mk.z) < (o.r || 4.5)) {
          if (o.onEach) o.onEach(idx, S.mk);
          idx++;
          if (idx >= pts.length) return true;
          S.mk = pts[idx]; api().marker(S.mk.x, S.mk.z, o.color === undefined ? 0xffc24a : o.color);
          setSub((o.live || '目标') + ' ' + idx + '/' + pts.length);
        }
        return false;
      },
      leave: function () { api().hideMarker(); if (o.leave) o.leave(); },
    };
  }
  // 室内 / 室外
  function sInside(text, kind, o) {
    o = o || {};
    return {
      k: 'inside', kind: kind, t: text, sub: o.sub,
      enter: function () { if (o.mark) { S.mk = o.mark(); api().marker(S.mk.x, S.mk.z, 0xffc24a); } if (o.enter) o.enter(); },
      tick: function () { return api().insideKind() === kind; },
      leave: function () { api().hideMarker(); if (o.leave) o.leave(); },
    };
  }
  function sOutside(text, o) {
    o = o || {};
    return {
      k: 'outside', t: text, sub: o.sub,
      enter: function () { if (o.enter) o.enter(); },
      tick: function () { return !api().insideCell(); },
      leave: function () { if (o.leave) o.leave(); },
    };
  }
  // 走近 NPC 对话
  function sNpc(text, npcId, lines, o) {
    o = o || {};
    return {
      k: 'npc', npcId: npcId, t: text, sub: o.sub,
      enter: function () {
        S.dlgDone = false;
        const n = api().npcPos(npcId);
        if (n && !n.cell) { S.mk = { x: n.x, z: n.z }; api().marker(n.x, n.z, 0xffc24a); }
        if (o.enter) o.enter();
      },
      tick: function () {
        if (S.dlg) return false;
        if (S.dlgDone) { if (o.done && !o.done()) return false; return true; }
        const n = api().npcPos(npcId); if (!n) return false;
        const P = api().playerPos();
        if (Math.hypot(P.x - n.x, P.z - n.z) < (o.r || 3.8)) {
          openDialog(typeof lines === 'function' ? lines() : lines, function () { S.dlgDone = true; if (o.after) o.after(); });
        }
        return false;
      },
      leave: function () { api().hideMarker(); if (o.leave) o.leave(); },
    };
  }
  // 战斗 / 多波 / 坚守 / 通缉 / 选择
  function sFight(text, o) {
    o = o || {};
    return {
      k: 'fight', t: text, sub: o.sub || '击倒所有打手',
      enter: function () {
        if (!o.already) {
          const p = o.at ? o.at() : api().playerPos();
          api().spawnGang(p.x, p.z, o.n || 2, { boss: !!o.boss });
          api().notify(o.notify || '打手围了上来！', '#ff8b6b');
        }
        if (o.enter) o.enter();
      },
      tick: function () { return S.stepT >= (o.minT || 0.7) && api().gangAlive() === 0; },
      leave: function () { api().clearGang(false); if (o.leave) o.leave(); },
    };
  }
  function sWaves(text, waves, o) {
    o = o || {}; let wi = 0, gapT = 0;
    function spawnWave() {
      const w = waves[wi] || {};
      const p = o.at ? o.at() : api().playerPos();
      api().spawnGang(p.x, p.z, w.n || 2, { boss: !!w.boss });
      api().notify(w.notify || (wi === 0 ? (o.notify || '打手围了上来！') : '又有人冲了上来！'), '#ff8b6b');
    }
    return {
      k: 'waves', t: text, sub: o.sub || '击倒所有敌人',
      enter: function () { wi = 0; gapT = 0; spawnWave(); if (o.enter) o.enter(); },
      tick: function (dt) {
        if (S.stepT < (o.minT || 0.7)) return false;
        if (api().gangAlive() > 0) return false;
        if (wi >= waves.length - 1) return true;
        gapT += (dt || 0.016);
        if (gapT < (o.gap || 1.1)) return false;
        wi++; gapT = 0; spawnWave();
        return false;
      },
      leave: function () { api().clearGang(false); if (o.leave) o.leave(); },
    };
  }
  function sSurvive(text, secs, o) {
    o = o || {}; let spawnT = 0, spawned = 0;
    const maxSpawn = o.max || 4;
    return {
      k: 'survive', t: text, sub: o.sub || ('撑住 ' + secs + ' 秒'),
      enter: function () {
        spawned = 0; spawnT = 0;
        const p = o.at ? o.at() : api().playerPos();
        api().spawnGang(p.x, p.z, o.n || 3, {}); spawned++;
        api().notify(o.notify || '顶住！撑到支援赶来！', '#ff8b6b');
        if (o.enter) o.enter();
      },
      tick: function (dt) {
        setSub((o.live || '') + ' · 剩余 ' + Math.ceil(Math.max(0, secs - S.stepT)) + ' 秒');
        if (S.stepT >= secs) { if (o.done) o.done(); return true; }
        if (api().gangAlive() === 0 && spawned < maxSpawn) {
          spawnT += (dt || 0.016);
          if (spawnT >= 1.4) { spawnT = 0; const p = api().playerPos(); api().spawnGang(p.x, p.z, 2, {}); spawned++; api().notify(o.wave || '又有人围了上来！', '#ff8b6b'); }
        }
        return false;
      },
      leave: function () { api().clearGang(true); if (o.leave) o.leave(); },
    };
  }
  function sWanted(text, o) {
    o = o || {};
    return {
      k: 'wanted', t: text, sub: o.sub,
      enter: function () { if (o.enter) o.enter(); api().addWanted(o.n || 2); api().notify(o.notify || '有人报警了！甩掉警察！', '#ff8b6b'); },
      tick: function () { return api().wanted() === 0; },
      leave: function () { if (o.leave) o.leave(); },
    };
  }
  function sChoice(text, lines, options, o) {
    o = o || {};
    return {
      k: 'choice', t: text, sub: o.sub,
      enter: function () {
        S.dlgDone = false;
        if (o.enter) o.enter();
        openDialog(lines, function () { S.dlgDone = true; if (o.after) o.after(); }, options, o.prompt);
      },
      tick: function () { return !S.dlg && S.dlgDone; },
      leave: function () { if (o.leave) o.leave(); },
    };
  }

  // ============================================================ 地点与道路工具
  function lm(name, dx, dz, r0, r1) {
    const C = window.NC_CITY, P = (C && C.p) || [];
    let x = null, z = null;
    for (let i = 0; i < P.length; i++) if (P[i][2] === name) { x = P[i][0]; z = P[i][1]; break; }
    if (x === null) { const L = (NC.WORLD && NC.WORLD.labels) || []; for (let i = 0; i < L.length; i++) if (L[i].t === name) { x = L[i].x; z = L[i].z; break; } }
    if (x === null) { x = -250; z = 144; }
    return api().freeSpot(x + (dx || 0), z + (dz || 0), r0 === undefined ? 4 : r0, r1 === undefined ? 20 : r1);
  }
  function fixedSpot(name, dx, dz) {
    const C = window.NC_CITY, P = (C && C.p) || [];
    let x = null, z = null;
    for (let i = 0; i < P.length; i++) if (P[i][2] === name) { x = P[i][0]; z = P[i][1]; break; }
    if (x === null) { x = -250; z = 40; }
    return api().freeSpot(x + (dx || 0), z + (dz || 0), 0.3, 1.4);
  }
  function spot(key) {
    if (!S.pos[key]) {
      if (key === 'guojin') S.pos[key] = fixedSpot('国金中心', 0, 64);
      else if (key === 'huangxing') S.pos[key] = lm('黄兴广场', 0, 0, 4, 18);
      else if (key === 'tianxin') S.pos[key] = lm('天心阁', 0, 0, 4, 18);
      else if (key === 'dufu') S.pos[key] = lm('杜甫江阁', 0, 0, 4, 18);
      else if (key === 'taiping') S.pos[key] = lm('太平街', 0, 0, 4, 16);
      else if (key === 'juzi') S.pos[key] = lm('橘子洲头', 0, 0, 4, 16);
      else if (key === 'juzizhou') S.pos[key] = lm('橘子洲', 0, 0, 4, 18);
      else if (key === 'aiwan') S.pos[key] = lm('爱晚亭', 0, 0, 4, 16);
      else if (key === 'yuelushuyuan') S.pos[key] = lm('岳麓书院', 0, 0, 4, 16);
      else if (key === 'hunanuni') S.pos[key] = lm('湖南大学', 0, 0, 4, 16);
      else if (key === 'helong') S.pos[key] = lm('贺龙体育场', 0, 0, 4, 16);
      else if (key === 'motianlun') S.pos[key] = lm('长沙摩天轮', 0, 0, 4, 16);
      else if (key === 'huochezhan') S.pos[key] = lm('长沙火车站', 0, 0, 4, 18);
      else if (key === 'huochezhan2') S.pos[key] = lm('长沙火车站', 55, 40, 4, 14);
      else if (key === 'xiangjiang') S.pos[key] = lm('湘江风光带', 0, 0, 4, 18);
      else if (key === 'pozi') S.pos[key] = lm('坡子街', 0, 0, 4, 16);
      else if (key === 'jiefangxi') S.pos[key] = lm('解放西', 0, 0, 4, 16);
      else if (key === 'huogongdian') S.pos[key] = lm('火宫殿', 0, 0, 4, 16);
      else S.pos[key] = lm('五一广场', 0, 0, 4, 18);
    }
    return S.pos[key];
  }
  function near(base, dx, dz) { return api().freeSpot(base.x + dx, base.z + dz, 0.5, 2.0); }
  // 从城市路网里挑一条离目标最近的路，给追逐车当逃跑路线
  function roadRoute(nearSpot, count) {
    const R = (NC.WORLD && NC.WORLD.routes) || [];
    let best = null, bd = 1e12;
    for (let i = 0; i < R.length; i++) {
      const p = R[i].pts && R[i].pts[0]; if (!p) continue;
      const dd = Math.hypot(p.x - nearSpot.x, p.z - nearSpot.z);
      if (dd < bd) { bd = dd; best = R[i]; }
    }
    if (!best || !best.pts || best.pts.length < 2) {
      return { from: nearSpot, wps: [near(nearSpot, 80, 40), near(nearSpot, 160, 80), near(nearSpot, 240, 120)] };
    }
    const pts = best.pts, wps = [];
    for (let i = 0; i < Math.min(count || 10, pts.length); i++) wps.push({ x: pts[i].x, z: pts[i].z });
    return { from: { x: pts[0].x, z: pts[0].z, ang: pts[1].ang || 0 }, wps: wps };
  }
  function doorPos(kind) {
    const D = (NC.Interiors && NC.Interiors.doors) || [];
    for (let i = 0; i < D.length; i++) if (D[i].kind === kind) return { x: D[i].x, z: D[i].z };
    return { x: -250, z: 144 };
  }
  function cellOf(kind) {
    const D = (NC.Interiors && NC.Interiors.doors) || [];
    for (let i = 0; i < D.length; i++) if (D[i].kind === kind) return NC.Interiors.cells[D[i].cell];
    return null;
  }
  function npcInCell(id, kind, ox, oz, model, clip) {
    const cell = cellOf(kind); if (!cell) return null;
    const x = cell.cx + ox, z = cell.cz + oz;
    const ex = cell.cx, ez = cell.cz + cell.RZ - 2.4;
    api().spawnNpc(id, { x: x, z: z, angle: Math.atan2(ex - x, ez - z), model: model, clip: clip || 'idle', cell: cell });
    return { x: x, z: z };
  }
  function npcAt(id, p, model, clip, ox, oz) {
    ox = ox === undefined ? 1.8 : ox; oz = oz === undefined ? 1.2 : oz;
    let x = p.x + ox, z = p.z + oz;
    if (NC.hitAABB && (NC.hitAABB(x, z, 0.5) || NC.inWater(x, z))) {
      const q = api().freeSpot(p.x, p.z, 1.3, 2.6); x = q.x; z = q.z;
    }
    api().spawnNpc(id, { x: x, z: z, angle: Math.atan2(p.x - x, p.z - z), model: model, clip: clip || 'idle' });
    return { x: x, z: z };
  }
  function sfCast(id) {
    const ready = NC.Chars && NC.Chars.sfReadyCount ? NC.Chars.sfReadyCount() : 0;
    if (!ready) return null;
    const want = NC.Chars._glb[id] ? id : (NC.Chars.randomSFLook && NC.Chars.randomSFLook().model);
    return want || null;
  }
  function netcafeCast() {
    npcInCell('man', 'netcafe', 2.6, 0.2, sfCast('SF_College') || 'RPM_Female_02', 'idle-foldarms');
    npcInCell('k', 'netcafe', -2.8, -1.4, 'RPM_Male_05', 'idle-talkingphone');
    // 网咖里的新角色顾客，让室内剧情场景也能看见新造型
    const g1 = sfCast('SF_Nova'), g2 = sfCast('SF_Arianna');
    if (g1) npcInCell('cafeGuest1', 'netcafe', 3.2, -3.0, g1, 'idle-phone');
    if (g2) npcInCell('cafeGuest2', 'netcafe', -5.4, -5.0, g2, 'idle-foldarms');
  }
  function noodleCast() {
    const g = sfCast('SF_Urban');
    if (g) npcInCell('noodleGuest', 'noodle', 5.6, 2.2, g, 'idle');
  }

  // ============================================================ 电影化步骤工厂
  // 电影化过场：黑边 + 可选标题卡 / 字幕 / 镜头 / 慢动作 / 记忆滤镜 / 对话
  function sCine(lines, o) {
    o = o || {};
    let cur = null, opened = false, t0 = 0, afterRan = false;
    return {
      k: 'cine', t: o.t || '', sub: o.sub,
      enter: function () {
        opened = false; afterRan = false; t0 = 0; S.dlgDone = false; S.mk = null;
        if (NC.Cinema) {
          if (o.bars !== false) NC.Cinema.bars(true);
          if (o.blackout) NC.Cinema.fade(true, o.blackout);
          if (o.fadeIn) { NC.Cinema.fade(true, 20); setTimeout(function () { if (NC.Cinema) NC.Cinema.fade(false, o.fadeMs || 900); }, 120); }
          if (o.card) NC.Cinema.card(o.card[0], o.card[1], o.card[2], o.cardMs || 3200);
          if (o.caption) NC.Cinema.caption(o.caption, o.capMs || 3200);
          if (o.shot) NC.Cinema.shot(o.shot, o.shotMs || 0);
          if (o.slow) NC.Cinema.slow(o.slow[0], o.slow[1]);
          if (o.memory !== undefined) NC.Cinema.memory(o.memory);
          if (o.flash) setTimeout(function () { if (NC.Cinema) NC.Cinema.flash(o.flashColor || '#fff', 600); }, o.flash);
          if (o.news) NC.Cinema.news(o.news);
        }
        if (o.time !== undefined && api().setTime) api().setTime(o.time);
        if (o.teleport) { const p = o.teleport(); if (p && api().teleport) api().teleport(p.x, p.z); }
        if (o.face) api().faceTo(o.face[0], o.face[1]);
        if (o.fireworks && api().fireworks) api().fireworks();
        if (o.enter) o.enter();
      },
      tick: function (dt) {
        t0 += (dt || 0.016);
        if (!opened) {
          if (t0 < (o.delay || 0)) return false;
          opened = true;
          cur = typeof lines === 'function' ? lines() : lines;
          if (cur && cur.length) openDialog(cur, function () { S.dlgDone = true; if (o.after && !afterRan) { afterRan = true; o.after(); } });
          else { S.dlgDone = true; if (o.after && !afterRan) { afterRan = true; o.after(); } }
        }
        if (cur && cur.length && !S.dlgDone) return false;
        if (o.hold && t0 < (o.delay || 0) + o.hold) return false;
        return true;
      },
      leave: function () {
        if (NC.Cinema) {
          if (o.bars !== false) NC.Cinema.bars(false);
          if (o.shot) NC.Cinema.shot(null);
          if (o.memory !== undefined) NC.Cinema.memory(false);
        }
        if (o.leave) o.leave();
      },
    };
  }
  // 电影式 QTE：按提示按键 / 点击，命中闪白 + 慢动作；超时自动推进，不卡关
  function sQTE(text, prompts, o) {
    o = o || {};
    let i = 0, t0 = 0, done = false, keyFn = null, clickFn = null;
    function show() {
      const pr = prompts[i]; if (!pr) return;
      if (NC.Cinema) {
        if (pr.caption) NC.Cinema.caption(pr.caption, pr.capMs || 2800);
        if (pr.shot) NC.Cinema.shot(pr.shot);
        if (pr.flash) NC.Cinema.flash(pr.flash, 360);
      }
    }
    function finish() { if (done) return; done = true; if (o.after) o.after(); }
    function next() { i++; t0 = 0; if (i >= prompts.length) { finish(); return; } show(); }
    function hit(code) {
      if (done) return;
      const pr = prompts[i]; if (!pr) return;
      if ((pr.key || 'KeyE') !== code) return;
      if (NC.Cinema) { NC.Cinema.flash(pr.hitFlash || '#ffe9b0', 420); if (pr.hitSlow) NC.Cinema.slow(pr.hitSlow, 0.85); }
      if (pr.onHit) pr.onHit();
      next();
    }
    return {
      k: 'qte', t: text, sub: o.sub,
      enter: function () {
        i = 0; t0 = 0; done = false; S.mk = null;
        if (NC.Cinema) {
          if (o.bars !== false) NC.Cinema.bars(true);
          if (o.shot) NC.Cinema.shot(o.shot);
          if (o.slow) NC.Cinema.slow(o.slow[0], o.slow[1]);
          if (o.memory !== undefined) NC.Cinema.memory(o.memory);
          if (o.caption) NC.Cinema.caption(o.caption, 3200);
        }
        if (o.time !== undefined && api().setTime) api().setTime(o.time);
        if (o.teleport) { const p = o.teleport(); if (p && api().teleport) api().teleport(p.x, p.z); }
        if (o.face) api().faceTo(o.face[0], o.face[1]);
        if (o.fireworks && api().fireworks) api().fireworks();
        keyFn = function (e) { hit(e.code); };
        clickFn = function (e) { if (e.button === 0) hit('Mouse0'); };
        window.addEventListener('keydown', keyFn, true);
        window.addEventListener('mousedown', clickFn, true);
        if (o.enter) o.enter();
        show();
      },
      tick: function (dt) {
        if (done) return true;
        t0 += (dt || 0.016);
        const pr = prompts[i]; if (!pr) return true;
        const win = pr.win || 2.2;
        const left = Math.max(0, win - t0);
        const kl = pr.keyLabel || 'E';
        if (NC.Cinema && NC.Cinema.prompt) {
          const parts = kl.split(' · ');
          NC.Cinema.prompt(parts[0], parts[1] || o.sub || '', left);
        } else setSub((o.sub || '按提示操作') + ' · ' + kl + ' · ' + left.toFixed(1) + 's');
        if (t0 >= win) { if (pr.onMiss) pr.onMiss(); next(); }
        return done;
      },
      leave: function () {
        if (keyFn) window.removeEventListener('keydown', keyFn, true);
        if (clickFn) window.removeEventListener('mousedown', clickFn, true);
        if (NC.Cinema) {
          if (NC.Cinema.hidePrompt) NC.Cinema.hidePrompt();
          if (o.bars !== false) NC.Cinema.bars(false);
          if (o.shot) NC.Cinema.shot(null);
          if (o.memory !== undefined) NC.Cinema.memory(false);
        }
        if (o.leave) o.leave();
      },
    };
  }
  // 可玩闪回：记忆滤镜 + 黑边下走到各处光点，触发回忆对话
  function sMemory(text, points, o) {
    o = o || {};
    let i = 0, pts = null, done = false;
    return {
      k: 'memory', t: text, sub: o.sub,
      enter: function () {
        i = 0; done = false; S.dlgDone = false;
        pts = typeof points === 'function' ? points() : points;
        if (NC.Cinema) { NC.Cinema.memory(true); NC.Cinema.bars(true); if (o.caption) NC.Cinema.caption(o.caption, 4200); }
        if (o.time !== undefined && api().setTime) api().setTime(o.time);
        if (o.teleport) { const p = o.teleport(); if (p && api().teleport) api().teleport(p.x, p.z); }
        if (pts && pts.length) { S.mk = pts[0]; api().marker(S.mk.x, S.mk.z, 0x9fe8ff); }
        if (o.enter) o.enter();
      },
      tick: function () {
        if (done) return true;
        if (S.dlg) return false;
        if (S.dlgDone) {
          S.dlgDone = false; i++;
          if (i >= pts.length) { done = true; return true; }
          S.mk = pts[i]; api().marker(S.mk.x, S.mk.z, 0x9fe8ff);
          if (o.onPoint) o.onPoint(i);
          return false;
        }
        if (!pts || !pts.length) return true;
        const P = api().playerPos();
        if (Math.hypot(P.x - S.mk.x, P.z - S.mk.z) < (o.r || 4.5)) {
          S.dlgDone = false;
          const lines = pts[i].lines || [];
          if (o.onPoint) o.onPoint(i);
          openDialog(typeof lines === 'function' ? lines() : lines, function () { S.dlgDone = true; });
        }
        return false;
      },
      leave: function () {
        api().hideMarker();
        if (NC.Cinema) { NC.Cinema.memory(false); NC.Cinema.bars(false); }
        if (o.leave) o.leave();
      },
    };
  }
  // 片尾字幕：滚动演职员表 / 你的选择回顾，点击或按 E 跳过
  function sCredits(html, dur, o) {
    o = o || {};
    let done = false, keyFn = null;
    return {
      k: 'credits', t: o.t || '', sub: o.sub,
      enter: function () {
        done = false;
        const content = typeof html === 'function' ? html() : html;
        if (NC.Cinema && NC.Cinema.credits) NC.Cinema.credits(content, dur, function () { done = true; });
        else done = true;
        keyFn = function (e) {
          if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
            if (NC.Cinema && NC.Cinema.endCredits) NC.Cinema.endCredits(); else done = true;
          }
        };
        window.addEventListener('keydown', keyFn, true);
        if (o.enter) o.enter();
      },
      tick: function () { return done; },
      leave: function () {
        if (keyFn) window.removeEventListener('keydown', keyFn, true);
        if (NC.Cinema && NC.Cinema.hideCredits) NC.Cinema.hideCredits();
        if (o.leave) o.leave();
      },
    };
  }
  function spawnSpot() { return api().freeSpot(-250, 144, 3, 8); }

  // ============================================================ 章节数据（《湘江旧渡 · 夜渡人》电影化重制）
  const CH = [];

  // ═══════════════ 序幕 · 白鹭号之夜（冷开场 · 闪前） ═══════════════
  CH.push({
    kicker: 'PROLOGUE · 72 HOURS EARLIER', tag: '序幕', title: '序幕 · 白鹭号之夜', sub: '烟花、枪口，与七十二小时前的倒计时',
    onEnter: function () { S.stats = { money: 250, bond: 0, conscience: 0 }; },
    steps: [
      sCine([
        d('nar', '烟花在湘江上空炸开。你站在白鹭号的顶层甲板，手里攥着一张被血浸透的旧船票。'),
        d('nar', '对面那个男人还在笑。二十年前，他也是这样笑的。'),
        d('shen', '你开枪，这座城明天就没有白鹭了。'),
        d('nar', '枪口对准他的眉心。身后，整条湘江都在看着你。'),
      ], {
        bars: true, fadeIn: true, shot: 'orbit', time: 22.0, fireworks: true,
        teleport: function () { return spot('juzi'); },
        caption: '长沙 · 橘子洲头 · 深夜', capMs: 3600, sub: '按 E / 回车 继续',
      }),
      sQTE('扣下扳机', [
        { key: 'Mouse0', keyLabel: '鼠标左键 · 扣下扳机', caption: '扣下扳机', win: 2.6, hitFlash: '#ffffff', hitSlow: 0.22 },
      ], { bars: true, shot: 'front', caption: '扳机很轻。二十年，只差这一下。' }),
      sCine([], {
        bars: true, blackout: 260, card: ['', '72 小时前', '长沙 · 湘江'], cardMs: 3200, hold: 3.1,
        teleport: function () { return spawnSpot(); }, time: 9.0, shot: 'sky',
      }),
    ],
  });

  // ═══════════════ 第一幕 · 旧船票 ═══════════════

  // ───────── 第一章 · 回到长沙（粉面馆 + 第一单 + 小满登场） ─────────
  CH.push({
    kicker: 'ACT I · CHAPTER 1', tag: '第一章', title: '第一章 · 回到长沙', sub: '一张旧船票，一碗热粉',
    steps: [
      sCine([
        d('nar', '长沙，冬。湘江上的雾还没散。'),
        d('nar', '你带着一只旧背包、250 块钱，和一张泛黄的船票，回到了这座城。'),
        d('nar', '船票背面用圆珠笔写着一个地址：黄兴路，老长沙粉面馆。'),
        d('nar', '二十年前，你父亲就是从这条江上消失的。警方给的结论只有四个字：失足落水。'),
      ], { bars: true, fadeIn: true, shot: 'front', time: 9.0, caption: '三天前 · 长沙 · 黄兴路' }),
      sTalk('去黄兴路的「老长沙粉面馆」找陈叔', [], { mark: function () { return doorPos('noodle'); }, arrive: true, r: 6.4, sub: '跟着黄色光柱走，到门口按 E 进入' }),
      sInside('走进「老长沙粉面馆」', 'noodle', {
        mark: function () { return doorPos('noodle'); }, sub: '走到门口按 E 进入',
        enter: function () { npcInCell('chen', 'noodle', -1.8, -3.2, 'Male_Adult_18', 'idle-foldarms'); noodleCast(); },
      }),
      sNpc('走近陈叔，和他聊聊', 'chen', [
        d('chen', '……你跟你爸年轻时一个样，站在门口我就认出来了。'),
        d('chen', '路上冷吧？先坐，叔给你下碗粉。'),
        d('nar', '陈叔端来一碗热气腾腾的肉丝粉。你吃得很慢，他就在旁边看着，也不催。'),
        d('chen', '吃饱了，替叔跑一趟腿。把这箱干货送到国金中心楼下，有个叫小满的姑娘在等。'),
        d('chen', '别打开，也别多问。……有些事，等你回来叔再跟你说。'),
      ], {
        after: function () { api().heal(100); stat('bond', 1); api().notify('一碗老长沙肉丝粉 · 体力回满', '#7dffb2'); },
        leave: function () { api().removeNpc('chen'); api().removeNpc('noodleGuest'); },
      }),
      sOutside('带着货箱离开粉面馆', { sub: '走到门口按 E 离开' }),
      sTimed('限时把货箱送到国金中心南门广场', function () { return spot('guojin'); }, 6.5, 150, {
        live: '限时送达（路远可路边按 F 上车）',
        timeout: '超时了！货箱再晚就要被退回，重新计时！',
        arrive: function (p) { npcAt('man', p, sfCast('SF_College') || 'RPM_Female_02', 'idle-phone', 1.8, 1.4); },
      }),
      sNpc('和小满说话', 'man', [
        d('man', '陈叔让你来的？我是小满。'),
        d('man', '这箱子里装的是啥，你不好奇？'),
        d('you', '陈叔说别打开，也别多问。'),
        d('man', '……行，那你也别问为什么这广场上多了两个黑夹克。'),
        d('nar', '街角晃过来两个男人，手一直揣在怀里。'),
        d('man', '说曹操曹操到！你先顶一下，我把东西收好！'),
      ], { after: function () { api().removeNpc('man'); } }),
      sFight('击退九码头的打手', { n: 2, sub: '鼠标左键开火 · 右键举枪 · 打不过就边退边打', notify: '九码头打手扑了上来！' }),
      sCine([
        d('man', '身手不错嘛。陈叔说你会来，我还不信。'),
        d('man', '这地方不能待了。去我网咖坐坐吧——星城网咖，有些事得在没人的地方说。'),
      ], { bars: true, shot: 'side', caption: '国金中心 · 南门广场', after: function () { api().giveMoney(300); stat('money', 300); stat('bond', 1); api().notify('小满给了你 $300', '#7dffb2'); } }),
      sGoto('去「星城网咖」找小满', function () { return doorPos('netcafe'); }, 5.5, { sub: '走到门口按 E 进入' }),
      sInside('走进星城网咖', 'netcafe', {
        mark: function () { return doorPos('netcafe'); }, enter: function () { netcafeCast(); },
      }),
      sNpc('听小满说陈叔的事', 'man', [
        d('man', '二十年前，你爸和陈叔在湘江上摆渡。'),
        d('man', '那年冬天，九码头在船上卸走私货，被你爸撞见了。没过几天，你爸就“失足”掉进了湘江。'),
        d('man', '陈叔不敢报案。他手里留着一本九码头的旧账本，一藏就是二十年。'),
        d('you', '账本在哪？'),
        d('man', '陈叔把账本拆成了三份，藏在城里三个地方。三张旧船票，拼在一起才是答案。'),
        d('man', '黄兴广场的老樟树、天心阁的城墙根、杜甫江阁的渡口——去把三张票找回来。九码头的人也在找，小心点。'),
        d('nar', '角落里，穿粉色西装的年轻人摘下耳机朝你点了点头。'),
        d('man', '那是老K，我这儿的技术担当。以后用得上他。'),
      ], { after: function () { api().removeNpc('man'); api().notify('新目标：找回三张旧船票', '#ffe08a'); } }),
    ],
  });

  // ───────── 第二章 · 三张旧船票（城市寻宝 + 蛇皮登场） ─────────
  CH.push({
    kicker: 'ACT I · CHAPTER 2', tag: '第二章', title: '第二章 · 三张旧船票', sub: '黄兴广场 · 天心阁 · 杜甫江阁',
    steps: [
      sOutside('离开星城网咖', { sub: '走到门口按 E 离开' }),
      sGoto('去黄兴广场找第一张旧船票', function () { return spot('huangxing'); }, 6.5, {
        sub: '九码头的人可能已经先到了',
        arrive: function (p) { api().spawnGang(p.x, p.z, 2, {}); api().notify('九码头的打手守在老樟树下！', '#ff8b6b'); },
      }),
      sFight('击倒黄兴广场的打手', { already: true }),
      sTalk('', [
        d('nar', '你在老樟树的树洞里摸到一张被油纸包着的旧船票。'),
        d('nar', '票面上印着：湘江渡，1998 年 11 月 7 日，夜班。'),
      ], { after: function () { api().giveMoney(200); stat('money', 200); api().notify('旧船票 1/3 · +$200', '#7dffb2'); } }),
      sGoto('去天心阁找第二张旧船票', function () { return spot('tianxin'); }, 6.5, {
        sub: '在城墙根下找',
        arrive: function (p) { api().spawnGang(p.x, p.z, 2, {}); api().notify('天心阁下也有人埋伏！', '#ff8b6b'); },
      }),
      sFight('击倒天心阁的打手', { already: true }),
      sTalk('', [
        d('nar', '城墙根的砖缝里塞着第二张船票，边角被雨水泡得发白。'),
        d('nar', '背面有一行小字：“雾大，莫走远。”'),
      ], { after: function () { api().giveMoney(200); stat('money', 200); api().notify('旧船票 2/3 · +$200', '#7dffb2'); } }),
      sTalk('', [ d('nar', '你刚把船票塞进兜里，巷口传来一阵口哨声。一个瘦高个带着人堵住了去路。') ], {
        enter: function () { npcAt('she', api().playerPos(), 'RPM_Male_03_B', 'idle-foldarms', 2.0, 1.4); },
      }),
      sNpc('和蛇皮对峙', 'she', [
        d('she', '九爷让我来取船票。识相的，自己交出来。'),
        d('you', '票是我爸留下的。你算老几？'),
        d('she', '嘴硬。给我上！'),
      ], { after: function () { api().removeNpc('she'); } }),
      sWaves('击退蛇皮和九码头的打手', [
        { n: 2, notify: '蛇皮的人扑了上来！' },
        { n: 3, notify: '巷子另一头又冲出来三个！' },
      ], { sub: '打不过就边退边打 · 留意小地图红点' }),
      sTalk('', [
        d('nar', '蛇皮翻过围栏跑了，只丢下一句话：“下次见面，就没这么客气了。”'),
        d('phone', '小满：你没事吧？我黑进九码头的群了，他们都在往杜甫江阁赶！第三张票在渡口，快！'),
      ], { after: function () { api().giveMoney(150); stat('money', 150); api().notify('+$150 · 新目标：去杜甫江阁', '#7dffb2'); } }),
      sGoto('去杜甫江阁找第三张旧船票', function () { return spot('dufu'); }, 6.5, {
        sub: '江边的老渡口，风很大',
        enter: function () { api().setTime(19.5); if (NC.Cinema) NC.Cinema.caption('杜甫江阁 · 江边渡口', 3000); },
        arrive: function (p) { api().spawnGang(p.x, p.z, 3, {}); api().notify('渡口边冲出三个打手！', '#ff8b6b'); },
      }),
      sFight('击倒杜甫江阁的打手', { already: true }),
      sCine([
        d('nar', '渡口的缆绳上系着第三张船票，被江风吹得猎猎作响。'),
        d('nar', '三张票拼在一起，背面露出一行字：“太平街，旧码头，第三根缆桩。”'),
        d('phone', '小满：拼出来了？太平街旧码头……陈叔把账本藏在九爷的老巢底下，他是不是疯了？'),
        d('phone', '小满：你在渡口等我，我把陈叔留的东西给你送过来。'),
      ], {
        bars: true, shot: 'wide', time: 19.6, caption: '三票合一 · 太平街旧码头',
        after: function () { api().giveMoney(300); stat('money', 300); api().notify('旧船票 3/3 · +$300', '#7dffb2'); },
      }),
    ],
  });

  // ───────── 第三章 · 太平街的旧码头（潜入机制 + 雷子 Boss） ─────────
  CH.push({
    kicker: 'ACT I · CHAPTER 3', tag: '第三章', title: '第三章 · 太平街的旧码头', sub: '潜入九码头会所 · 不惊动守卫',
    steps: [
      sCine([
        d('man', '三张拼起来是暗号——“太平街，旧码头，第三根缆桩”。'),
        d('nar', '小满骑着电动车赶来，把油布包和一把备用钥匙塞到你手里。'),
        d('man', '陈叔说：“别逞强，活着回来吃粉。”'),
        d('nar', '油布包里是一把保养得很好的老式霰弹枪，和 24 发霰弹。'),
        d('man', '九爷会所后院有四个岗哨。老K把后门位置发我手机了——能不开枪就别开枪，惊动了他们就不好收场。'),
      ], {
        bars: true, shot: 'side', time: 21.5, caption: '太平街 · 深夜',
        after: function () { api().giveWeapon('shotgun', 6, 24); api().notify('获得：老式霰弹枪 + 24 发霰弹（按 4 切换）', '#ffd166'); },
      }),
      sGoto('摸到太平街旧码头会所外围', function () { return spot('taiping'); }, 7, {
        sub: '别贸然开火 · 看清守卫位置再绕过去',
      }),
      sStealth('潜入会所后院，避开巡逻岗哨', function () {
        const b = spot('taiping'); return near(b, -30, -24);
      }, 6, {
        detect: 12, setTime: 21.5, reinforce: 3,
        live: '潜入中（避开守卫与枪声）',
        alarm: '岗哨拉响了警报！九码头的人全围过来了！',
        guards: function () {
          const b = spot('taiping');
          return [[-8, -30], [-42, -2], [-36, -44], [-2, -40]].map(function (o) {
            return { x: b.x + o[0], z: b.z + o[1] };
          });
        },
        enter: function () { api().notify('绕开守卫，靠近后院标记点', '#9fe8ff'); },
      }),
      sNpc('和九爷对质', 'jiu', [
        d('jiu', '陈年旧事，也值得你们翻出来？'),
        d('jiu', '能摸进我的后院，倒不像陈叔说的毛头小子。'),
        d('you', '二十年前，我爸在湘江上看见了什么？'),
        d('jiu', '账本交出来，我给你们父子留个全尸。'),
        d('lei', '九爷，跟一个毛头小子废什么话——上！'),
      ], {
        enter: function () { const p = api().playerPos(); npcAt('jiu', p, 'RPM_Male_06', 'idle-foldarms', 6, 2); npcAt('lei', p, 'RPM_Male_03', 'idle', -6, 3); },
        after: function () { api().removeNpc('jiu'); api().removeNpc('lei'); },
      }),
      sWaves('击倒雷子和九码头的打手', [
        { n: 3, boss: true, notify: '雷子带着打手冲了上来！' },
        { n: 3, notify: '会所里又冲出几个人！' },
      ], { sub: '霰弹枪近距离威力最大（按 4 切换）' }),
      sCine([
        d('nar', '雷子倒在青石板上，喘着粗气。'),
        d('lei', '……缆桩……第三根缆桩下面的铁盒……九爷他……跑不远……'),
        d('nar', '你顺着他指的方向，在江边第三根缆桩下摸到一个生锈的铁盒。'),
        d('nar', '铁盒里是一本牛皮封面的账本，夹着一张 1998 年的渡船合影。'),
        d('nar', '照片上是年轻的陈叔和你父亲，背面是陈叔的字迹：“阿海，对不住。”'),
        d('chen', '（电话）拿到了？……来杜甫江阁，我在江边等你。有些话，我该当面跟你说了。'),
      ], {
        bars: true, shot: 'orbit', time: 21.8, caption: '太平街 · 第三根缆桩',
        after: function () {
          api().giveMoney(1500); stat('money', 1500);
          if (!S.flags.stealthFailed) { stat('conscience', 1); stat('bond', 1); api().notify('无声潜入成功 · +$1500', '#7dffb2'); }
          else api().notify('+$1500 · 新目标：杜甫江阁', '#7dffb2');
        },
      }),
    ],
  });

  // ───────── 第四章 · 湘江夜渡 · 慈善晚宴（第一幕转折 · 沈白鹭登场） ─────────
  CH.push({
    kicker: 'ACT I · CHAPTER 4', tag: '第四章', title: '第四章 · 湘江夜渡', sub: '护送陈叔 · 混进白鹭慈善晚宴',
    steps: [
      sGoto('去杜甫江阁找陈叔', function () { return spot('dufu'); }, 6.5, {
        sub: '江边的老渡口', enter: function () { api().setTime(19.8); if (NC.Cinema) NC.Cinema.caption('杜甫江阁 · 老渡口', 3000); },
        arrive: function (p) { npcAt('chen', p, 'Male_Adult_18', 'idle-foldarms', 2.0, 1.2); },
      }),
      sNpc('听陈叔讲二十年前的事', 'chen', [
        d('chen', '二十年前，我和你爸在江上摆渡。'),
        d('chen', '那天夜里雾很大，九码头的船靠了岸，一箱一箱往下卸，全是走私的洋烟洋酒。'),
        d('chen', '你爸认出了船上的人——那时候还叫九哥。九哥笑着请我们喝酒，转头就把你爸推下了江。'),
        d('chen', '我没敢报案。我拿了他们的账本，躲在这座城里二十年。开粉面馆，就是等你长大回来。'),
        d('chen', '账本最后一页被撕掉了一半。剩下半页上，只写着两个字——白鹭。'),
        d('you', '白鹭？'),
        d('chen', '我不知道。但这本账，九码头只是看门的。真正的账在别人手里。'),
        d('nar', '话音未落，街对面两辆黑色面包车急刹，十来个人抄着家伙冲了过来。'),
        d('chen', '……他们追来了！先别问，走！'),
      ], { after: function () { api().removeNpc('chen'); } }),
      sEscort('护送陈叔穿过老街，甩开追兵', 'chen', function () {
        const b = spot('dufu');
        return [b, near(b, 42, -18), near(b, 86, -30), near(b, 128, -8)];
      }, {
        model: 'Male_Adult_18', clip: 'idle-hurt', speed: 9, maxDist: 36,
        ambushEvery: 8, ambushNotify: '又有人从巷子里堵上来了！护住陈叔！',
        live: '护送陈叔', label: '陈叔',
      }),
      sWanted('有人报警了！甩掉警察', { n: 2, sub: '远离警车与警察，热度降下来通缉就会消除', notify: '有人报警了！甩掉警察，别让账本落到别人手里' }),
      sCine([
        d('chen', '……好，脱身了。'),
        d('phone', '小满：陈叔都跟我说了。账本最后一页有夹层，老K说那是加密的，快带回网咖！'),
        d('phone', '小满：还有——白鹭集团今晚在湘江风光带办慈善晚宴。老K弄到了两张服务生工牌。'),
        d('phone', '小满：想不想亲眼看看，沈白鹭到底长什么样？'),
        d('you', '……去。'),
      ], {
        bars: true, shot: 'front', time: 20.0, caption: '湘江风光带 · 白鹭公馆 · 夜',
        news: '白鹭集团慈善晚宴今晚举行，董事长沈白鹭出席',
        after: function () { stat('bond', 1); api().notify('新目标：混进白鹭慈善晚宴', '#ffe08a'); },
      }),
      sStealth('换上服务生制服，混进慈善晚宴靠近主桌', function () { return spot('xiangjiang'); }, 6, {
        detect: 10, setTime: 20.2, reinforce: 2,
        live: '混在宾客与侍者之间（避开保镖视线）',
        alarm: '保镖注意到你了！先甩开他们！',
        guards: function () {
          const b = spot('xiangjiang');
          return [[-8, -30], [-42, -2], [-36, -44], [-2, -40]].map(function (o) {
            return { x: b.x + o[0], z: b.z + o[1] };
          });
        },
        enter: function () { api().notify('端着托盘混进宴会厅，别和保镖对视', '#9fe8ff'); },
      }),
      sCine([
        d('nar', '宴会厅的水晶灯下，沈白鹭正在给宾客倒茶。他抬起头，像早就知道你会来。'),
        d('shen', '你跟你父亲长得真像。尤其是眼睛，都不肯低头。'),
        d('you', '你知道我是谁。'),
        d('shen', '长沙就这么大。谁来了，谁走了，我都记得。'),
        d('shen', '你爸当年也坐过这张桌子。那时候，他喝的是我亲手泡的茶。'),
        d('nar', '他把一杯茶推到你面前。茶面上映着窗外的烟花。'),
        d('shen', '年轻人，查案是要讲证据的。你有吗？'),
        d('nar', '你攥紧了拳头。身后的保镖已经围了上来。'),
      ], {
        bars: true, shot: 'side', time: 20.3, caption: '白鹭公馆 · 宴会厅',
        enter: function () { npcAt('shen', api().playerPos(), sfCast('SF_Urban') || 'RPM_Male_06_G', 'idle-foldarms', 3.2, 1.6); },
        after: function () { api().removeNpc('shen'); },
      }),
      sQTE('把火气压回去', [
        { key: 'KeyE', keyLabel: 'E · 松开拳头', caption: '攥紧的拳头，慢慢松开', win: 2.8, hitFlash: '#ffe9b0' },
      ], { bars: true, shot: 'front', caption: '现在还不是时候。' }),
      sCine([
        d('nar', '保镖“客气”地把你架出了宴会厅。身后，全场掌声雷动——沈白鹭正在台上宣布给博物馆捐一栋新楼。'),
        d('man', '（电话）怎么样？见到人了？'),
        d('you', '见到了。他比我想的……更难动。'),
        d('man', '那就别从正面撞。他再体面，账总是要人记的。'),
        d('nar', '你回头看了一眼灯火通明的宴会厅，把船票重新折成四折。'),
        d('you', '把白鹭拉下马。不是为了钱。'),
      ], {
        bars: true, shot: 'back', time: 20.5, caption: '湘江风光带 · 夜',
        news: '沈白鹭宣布向省博物馆捐赠新馆',
        after: function () { api().notify('第一幕转折 · 新目标：赴九爷的约', '#ffe08a'); },
      }),
    ],
  });

  // ═══════════════ 第二幕 · 白鹭 ═══════════════

  // ───────── 第五章 · 橘子洲头（雨夜雕像下 · 雷子反水） ─────────
  CH.push({
    kicker: 'ACT II · CHAPTER 5', tag: '第五章', title: '第五章 · 橘子洲头', sub: '第一幕高潮 · 雷子的真话',
    steps: [
      sGoto('开车去橘子洲头（青年毛泽东雕像下）', function () { return spot('juzi'); }, 9, {
        sub: '找到橘子洲大桥，一路开到洲头',
        enter: function () { api().setTime(22.0); if (NC.Cinema) { NC.Cinema.caption('橘子洲头 · 雨夜', 3400); NC.Cinema.bars(true); } },
        leave: function () { if (NC.Cinema) NC.Cinema.bars(false); },
        arrive: function (p) { npcAt('jiu', p, 'RPM_Male_06', 'idle-foldarms', 2.4, 1.2); },
      }),
      sNpc('听九爷把话说完', 'jiu', [
        d('jiu', '你爸当年，不是我叫人推下去的。'),
        d('jiu', '那天夜里江上雾大，是他自己脚滑。我想拉他，没拉住。'),
        d('jiu', '这二十年，我每年清明都去江边烧纸。账本你留着，九码头早就不做那些生意了。'),
        d('you', '……'),
        d('lei', '九爷，跟一个毛头小子废什么话。'),
        d('jiu', '雷子？谁让你来的？'),
        d('lei', '当年最后碰过阿海的人，是我。今晚，谁也别想活着离开洲头。'),
        d('nar', '雷子扯掉外套，身后涌出四个手持钢管和手枪的男人。'),
      ], { after: function () { api().removeNpc('jiu'); } }),
      sWaves('击倒雷子和他的打手', [
        { n: 4, boss: true, notify: '雷子一伙扑了上来！' },
        { n: 3, notify: '雕像后面又冲出三个人！' },
      ], { sub: '绕着雕像和台阶打，逐个击破' }),
      sCine([
        d('nar', '雷子倒在雕像的台阶下。九爷站在一旁，很久没有说话。'),
        d('jiu', '……原来是他。当年最后碰过你爸的人，是雷子。'),
        d('jiu', '但雷子只是枪。握枪的人，从来都不是我。'),
        d('you', '白鹭是谁？'),
        d('jiu', '二十年前那批货，不是烟酒。是白鹭从省博物馆里运出去的文物。我只是替他看码头的人。'),
        d('jiu', '白鹭的老板叫沈白鹭，现在是白鹭集团的董事长。上半本账记的是九码头，下半本记的是白鹭。'),
        d('phone', '小满：老K把账本解开了！里面有三处地点，还有一张底片！快回网咖！'),
        d('chen', '（电话）回来吧。粉还热着。'),
      ], {
        bars: true, shot: 'orbit', time: 22.2, caption: '橘子洲头 · 雕像下',
        news: '橘子洲头发生枪战，警方称系帮派斗殴',
        after: function () {
          api().removeNpc('jiu'); api().giveMoney(3000); stat('money', 3000); stat('bond', 1);
          api().notify('第一幕完结 · +$3000 · 新目标：回星城网咖', '#7dffb2');
        },
      }),
    ],
  });

  // ───────── 第六章 · 网咖暗账（多点取证 + 坚守解码） ─────────
  CH.push({
    kicker: 'ACT II · CHAPTER 6', tag: '第六章', title: '第六章 · 网咖暗账', sub: '岳麓山 · 三点取证 · 坚守解码',
    steps: [
      sGoto('回星城网咖找小满和老K', function () { return doorPos('netcafe'); }, 5.5, { sub: '走到门口按 E 进入' }),
      sInside('走进星城网咖', 'netcafe', {
        mark: function () { return doorPos('netcafe'); }, enter: function () { netcafeCast(); },
      }),
      sNpc('听老K拆解账本', 'k', [
        d('k', '上半本账我拆开了：九码头的走私流水，1997 到 1998。夹层里那半张残页，是白鹭的暗账。'),
        d('you', '白鹭到底是谁？'),
        d('k', '白鹭集团，明面上做地产和物流。老板沈白鹭，去年还给博物馆捐过一栋楼。'),
        d('man', '老K查到，当年交接货在岳麓山一带：爱晚亭、岳麓书院、湖南大学老楼，各留了一处记号。'),
        d('k', '三处凑齐，才能定位铁盒。沈白鹭的人也在找，先到先得。'),
      ], { after: function () { api().notify('新目标：去岳麓山三处取证', '#ffe08a'); } }),
      sGoto('过江去岳麓山爱晚亭', function () { return spot('aiwan'); }, 7, {
        sub: '路远，按 F 上车 · 沿橘子洲大桥过江',
        enter: function () { api().setTime(16.5); if (NC.Cinema) { NC.Cinema.caption('岳麓山 · 爱晚亭', 3200); NC.Cinema.bars(true); } },
        leave: function () { if (NC.Cinema) NC.Cinema.bars(false); },
      }),
      sMulti('按暗号在岳麓山三处取回线索', function () { return [spot('aiwan'), spot('yuelushuyuan'), spot('hunanuni')]; }, {
        r: 5, live: '取证进度',
        onEach: function (i, p) { api().notify('找到线索 ' + (i + 1) + '/3', '#7dffb2'); if (i === 1) api().spawnGang(p.x, p.z, 2, {}); },
      }),
      sWaves('击退半路截杀的蛇皮', [
        { n: 3, notify: '蛇皮带人从林子里冲了出来！' },
        { n: 3, notify: '石阶下面又围上来几个人！' },
      ], { sub: '石阶和亭柱可以做掩体' }),
      sCine([
        d('nar', '蛇皮捂着肩膀退进林子。你顺着三处暗号，在爱晚亭后的老树下挖出铁盒：一卷磁带、半张底片。'),
        d('nar', '纸条上只有一行字：“阿海，留着它。”'),
      ], {
        bars: true, shot: 'orbit', time: 17.0, caption: '岳麓山 · 爱晚亭后',
        after: function () { api().giveMoney(400); stat('money', 400); api().notify('获得：磁带 + 半张底片 · +$400', '#7dffb2'); },
      }),
      sGoto('带磁带回星城网咖', function () { return doorPos('netcafe'); }, 5.5, { sub: '路远按 F 上车 · 走到门口按 E 进入' }),
      sInside('走进星城网咖', 'netcafe', {
        mark: function () { return doorPos('netcafe'); }, enter: function () { netcafeCast(); },
      }),
      sHold('守在机房解码磁带与底片', function () { return near(doorPos('netcafe'), -2.5, -1.4); }, 5, 24, {
        live: '磁带解码进度', waves: [7, 16], waveNotify: '有人闯进网咖想抢磁带！守住终端！',
      }),
      sCine([
        d('k', '解出来了。磁带里是沈白鹭的声音：“白鹭号底舱，下周三凌晨，老地方。”'),
        d('k', '底片上是白鹭号游船，顶层甲板。'),
        d('man', '我去楼下买碗宵夜，你们慢慢看。'),
        d('nar', '小满推门出去。门上的风铃响了两声，又安静下来。'),
        d('nar', '窗外的霓虹映在玻璃上。你忽然觉得，今晚安静得有些过分。'),
      ], {
        bars: true, shot: 'side', time: 22.0, caption: '星城网咖 · 深夜',
        after: function () { api().removeNpc('man'); api().removeNpc('k'); api().removeNpc('cafeGuest1'); api().removeNpc('cafeGuest2'); },
      }),
      sCine([
        d('phone', '老K：……等等。小满出去快半小时了，电话也打不通。'),
        d('nar', '窗外，一辆黑色面包车正拐出解放西路口，尾灯一闪，没了踪影。'),
        d('you', '……小满。'),
      ], { bars: true, shot: 'front', time: 23.0, caption: '解放西 · 深夜', news: '解放西路口一名女子失联，目击者称其上了一辆黑色面包车' }),
    ],
  });

  // ───────── 第七章 · 摩天轮下的绑票（限时营救 + 摩天轮名场面 + 选择） ─────────
  CH.push({
    kicker: 'ACT II · CHAPTER 7', tag: '第七章', title: '第七章 · 摩天轮下的绑票', sub: '限时营救 · 蛇皮的去留',
    steps: [
      sCine([
        d('phone', '老K：小满被蛇皮的人带走了！他让你今晚十二点去贺龙体育场后门，拿账本和磁带换人。'),
        d('phone', '蛇皮：一个人来。多带一个人，就等着给她收尸。'),
        d('you', '……等着。'),
      ], { bars: true, shot: 'front', time: 23.2, caption: '贺龙体育场 · 深夜' }),
      sGoto('去贺龙体育场后门赴约', function () { return spot('helong'); }, 7, {
        sub: '路远，按 F 上车 · 小心有埋伏',
        arrive: function (p) {
          npcAt('she', p, 'RPM_Male_03_B', 'idle-foldarms', 2.2, 1.2);
          api().spawnGang(p.x, p.z, 2, {});
        },
      }),
      sNpc('和蛇皮对峙', 'she', [
        d('she', '东西带了吗？'), d('you', '人呢？'),
        d('she', '先把东西给我。……算了，沈先生说了，你今天走不出这条街。上！'),
      ], { after: function () { api().removeNpc('she'); } }),
      sFight('击退埋伏的打手', { already: true, sub: '击倒所有打手' }),
      sTalk('', [
        d('nar', '打手倒了一地，蛇皮却不见了。'),
        d('phone', '老K：他往摩天轮那边跑了！小满就在摩天轮下面的控制室里！'),
      ], {}),
      sTimed('限时冲去长沙摩天轮救小满', function () { return spot('motianlun'); }, 6.5, 100, {
        live: '限时营救', timeout: '超时了！蛇皮要撕票，快！',
        enter: function () { api().setTime(23.4); },
        arrive: function (p) {
          npcAt('man', p, sfCast('SF_College') || 'RPM_Female_02', 'idle-foldarms', 2.0, 1.4);
          npcAt('she', p, 'RPM_Male_03_B', 'idle', -2.0, 1.2);
        },
      }),
      sQTE('摩天轮 · 最高点', [
        { key: 'Space', keyLabel: '空格 · 跃出轿厢', caption: '从一座轿厢跃向另一座', win: 2.2, hitFlash: '#ffe9b0', hitSlow: 0.35 },
        { key: 'KeyE', keyLabel: 'E · 抓住钢架', caption: '抓住钢架，翻进对面轿厢', win: 2.2, hitFlash: '#ffe9b0', hitSlow: 0.3 },
      ], { bars: true, shot: 'hero', caption: '长沙摩天轮 · 最高点', after: function () { if (NC.Cinema) NC.Cinema.caption('落地。湘江的灯在脚下晃了一下。', 2800); } }),
      sNpc('和蛇皮做个了断', 'she', [
        d('she', '别过来！……我手里有人质！'),
        d('man', '别听他放屁，绳子是松的。'),
        d('she', '沈白鹭把我当狗使了八年！那批货出了事，他第一个要灭口的就是我！'),
        d('she', '放我一马，我把火车站那批货的底细全告诉你。'),
      ], {}),
      sChoice('怎么处置蛇皮？', [
        d('nar', '蛇皮瘫坐在控制台前，手里的刀当啷一声掉在地上。'),
      ], [
        {
          label: '放他走，让他当污点证人',
          lines: [
            d('you', '滚。别让我再看见你。'),
            d('she', '……火车站货运场，站长室里有货单。沈白鹭下周三走货。我说到做到。'),
            d('nar', '蛇皮钻进人群，很快消失在解放西的霓虹里。'),
          ],
          after: function () { S.flags.sheFree = true; stat('conscience', -1); api().giveMoney(500); stat('money', 500); api().notify('蛇皮逃走了 · 他承诺提供证词 · +$500', '#9fe8ff'); },
        },
        {
          label: '把他交给警察',
          lines: [
            d('you', '周队，人我替你留住了。'),
            d('nar', '警笛声由远及近。蛇皮被带上警车时，回头看了你一眼。'),
          ],
          after: function () { S.flags.sheCaught = true; stat('conscience', 1); stat('bond', 1); api().giveMoney(1000); stat('money', 1000); api().notify('蛇皮被警方带走 · 获得 $1000 赏金', '#7dffb2'); },
        },
      ], { prompt: '放他走，还是交给警察？', after: function () { api().removeNpc('she'); } }),
      sCine([
        d('man', '……吓死我了。'),
        d('man', '其实……我是故意让他绑的。他车上有我放的定位器，我就是想看看他把我带去哪。'),
        d('you', '你疯了。'),
        d('man', '彼此彼此。'),
        d('man', '不过我真听见他打电话——沈白鹭下周三要在火车站货运场走一批货，货单锁在站长室。'),
        d('man', '你救了我一命，这事我跟你干到底。'),
      ], {
        bars: true, shot: 'side', time: 23.5, caption: '长沙摩天轮 · 控制室',
        after: function () { stat('bond', 2); api().removeNpc('man'); api().notify('新目标：去长沙火车站货运场', '#ffe08a'); },
      }),
      sWanted('摩天轮保安报了警！甩掉警察', { n: 2, sub: '远离警车与警察，热度降下来通缉就会消除' }),
    ],
  });

  // ───────── 第八章 · 火车站货运场（追车逼停 + 坚守解码） ─────────
  CH.push({
    kicker: 'ACT II · CHAPTER 8', tag: '第八章', title: '第八章 · 火车站货运场', sub: '追车逼停 · 截获白鹭货运单',
    steps: [
      sGoto('去长沙火车站货运场', function () { return spot('huochezhan'); }, 7, {
        sub: '路远，按 F 上车 · 火车站人多眼杂',
        enter: function () { api().setTime(17.5); if (NC.Cinema) { NC.Cinema.caption('长沙火车站 · 货运场', 3400); NC.Cinema.bars(true); } },
        leave: function () { if (NC.Cinema) NC.Cinema.bars(false); },
        arrive: function (p) { npcAt('zhou', p, 'RPM_Male_04', 'idle-foldarms', 2.2, 1.2); },
      }),
      sNpc('和刑警周平搭话', 'zhou', [
        d('zhou', '市局刑侦，周平。你就是陈叔说的那个孩子？'),
        d('zhou', '白鹭集团我盯了三年，每次都在证据到手前一步被掐断。'),
        d('zhou', '刚才有辆白鹭集团的黑色货柜车从月台开走了，车上八成就是今晚的货单。'),
        d('zhou', '截住它。我在这里替你盯着货运场。'),
      ], { after: function () { api().notify('按 F 上车 · 追上并逼停黑色货柜车', '#ffe08a'); } }),
      sChase('追上并逼停白鹭集团的货柜车', 'EG_TRUCK', {
        type: 'suv', color: 0x1d2028, speed: 18,
        route: function () { return roadRoute(spot('huochezhan'), 10); },
        live: '贴近或开火逼停货柜车',
      }),
      sCine([
        d('nar', '货柜车歪在路边，司机弃车而逃。后厢里是几只贴着「工艺品」封条的木箱，还有一张货运单。'),
        d('nar', '单子上写着：白鹭集团 · 收货方境外 · 发货人沈白鹭。'),
      ], {
        bars: true, shot: 'orbit', time: 18.2, caption: '货运场外 · 黄昏',
        news: '火车站货运场发生车辆碰撞，警方介入调查',
        after: function () { api().giveMoney(500); stat('money', 500); api().notify('截获货运单 · +$500', '#7dffb2'); },
      }),
      sGoto('去站长室破解货运清单', function () { return spot('huochezhan2'); }, 6.5, {
        sub: '电子锁需要一点时间 · 守住终端',
      }),
      sHold('守住站长室终端，破解货柜清单', function () { return spot('huochezhan2'); }, 5, 20, {
        live: '清单破解进度', waves: [8, 15], waveNotify: '白鹭的人赶来抢终端了！顶住！',
      }),
      sCine([
        d('phone', '老K：货单我看到了——什么工艺品，箱子里装的是当年从省博物馆流出去的那批东西！'),
        d('phone', '老K：还有，陈叔的粉面馆今天没开门。门上贴了张字条：“白鹭请我喝茶，勿念。”'),
        d('phone', '小满：陈叔被他们带走了！沈白鹭名下的车最后出现在湘江风光带的白鹭公馆！'),
        d('you', '……陈叔。'),
      ], { bars: true, shot: 'front', time: 19.0, caption: '星城网咖 · 电话', news: '黄兴路老长沙粉面馆今日未营业，店主失联' }),
      sWanted('车站警报响了！甩掉警察', { n: 2, sub: '从货运场后门撤，周队会替你拖住一部分警察' }),
    ],
  });

  // ───────── 第九章 · 白鹭公馆（中点反转 · 陈叔的秘密） ─────────
  CH.push({
    kicker: 'ACT II · CHAPTER 9', tag: '第九章', title: '第九章 · 白鹭公馆', sub: '中点反转 · 二十年前的那张货单',
    steps: [
      sCine([
        d('k', '（电话）白鹭公馆夜里换岗，守卫比白天少一半。'),
        d('k', '（电话）我把地址发你手机了。记住：先潜进去，别把整条街的枪手都招来。'),
        d('you', '……知道了。'),
      ], { bars: true, shot: 'front', time: 22.5, caption: '湘江风光带 · 白鹭公馆 · 夜' }),
      sGoto('夜里摸到湘江风光带白鹭公馆外', function () { return spot('xiangjiang'); }, 7, { sub: '路远，按 F 上车 · 夜里动手' }),
      sStealth('潜入白鹭公馆后院救陈叔', function () {
        const b = spot('xiangjiang'); return near(b, -28, -20);
      }, 6, {
        detect: 12, setTime: 22.5, reinforce: 4,
        live: '夜潜中（避开守卫与枪声）',
        alarm: '公馆警报响起！沈白鹭的保镖全围了过来！',
        guards: function () {
          const b = spot('xiangjiang');
          return [[-6, -32], [-42, -2], [-38, -40], [-2, -38]].map(function (o) {
            return { x: b.x + o[0], z: b.z + o[1] };
          });
        },
      }),
      sCine([
        d('nar', '你在后院茶室里找到陈叔。他坐在藤椅上，面前的茶还冒着热气。'),
        d('chen', '来了？坐。他们没为难我，就是让我给你带句话。'),
        d('chen', '明晚十点，橘子洲头，白鹭号游船。沈白鹭要你带着账本和磁带上船。'),
        d('chen', '他说，一个人来。'),
        d('you', '那就不去。'),
        d('chen', '……账本下半本在他手里。你不去，你爸的名字就永远只是一行“失足落水”。'),
      ], {
        bars: true, shot: 'side', time: 22.6, caption: '白鹭公馆 · 后院茶室',
        enter: function () { npcAt('chen', api().playerPos(), 'Male_Adult_18', 'idle-foldarms', 2.0, 1.2); },
      }),
      sCine([
        d('chen', '有件事，我瞒了你二十年。'),
        d('chen', '那天夜里，把货单交给白鹭的人，是我。'),
        d('nar', '茶碗里的热气一点点散尽。'),
        d('chen', '你爸不是自己走上那条船的。是我跟他说，最后一趟，送完就不干了。'),
        d('chen', '我没敢报案。我开了二十年粉面馆，就是在等你回来。'),
        d('nar', '他把下半本账和一张白鹭号的船票推到你面前。'),
        d('chen', '你要恨我，等这事了了再恨。'),
      ], {
        bars: true, shot: 'front', time: 22.7, caption: '二十年前 · 真相',
        flash: 60, flashColor: '#ffe9b0',
        after: function () { S.flags.chenTruth = true; api().notify('陈叔交出了下半本账和白鹭号船票', '#ffd166'); },
      }),
      sChoice('你怎么面对陈叔？', [
        d('nar', '茶凉了。陈叔低着头，没有看你。'),
      ], [
        {
          label: '把粉吃完，说「先办正事」',
          lines: [
            d('you', '……粉凉了。'),
            d('nar', '你低头把最后一口粉吃完，放下筷子。'),
            d('you', '先办正事。这笔账，完了再跟你算。'),
            d('chen', '……好。'),
          ],
          after: function () { S.flags.chenForgiven = true; stat('bond', 2); api().notify('你选择了先办正事 · 羁绊 +2', '#7dffb2'); },
        },
        {
          label: '“我现在没法原谅你。”',
          lines: [
            d('you', '二十年。你每天看着我吃粉的时候，就没想过今天？'),
            d('chen', '想过。每天都想。'),
            d('nar', '你把账本收进怀里，没有再看那碗粉一眼。'),
          ],
          after: function () { S.flags.chenCold = true; stat('conscience', 1); stat('bond', -1); api().notify('你选择了暂时不原谅 · 良知 +1', '#7dffb2'); },
        },
      ], { prompt: '原谅他，还是暂时不原谅？' }),
      sCine([
        d('chen', '去准备吧。老K在网咖等你。'),
        d('chen', '还有——九爷托人送来一句话：太平街旧码头，他有些东西要当面交给你。'),
      ], {
        bars: true, shot: 'back', time: 22.8, caption: '湘江风光带 · 夜',
        after: function () { api().removeNpc('chen'); api().notify('新目标：去星城网咖找老K拿装备', '#ffe08a'); },
      }),
      sGoto('去星城网咖找老K拿装备', function () { return doorPos('netcafe'); }, 5.5, { sub: '走到门口按 E 进入' }),
      sInside('走进星城网咖', 'netcafe', {
        mark: function () { return doorPos('netcafe'); }, enter: function () { netcafeCast(); },
      }),
      sNpc('从老K手里接过装备', 'k', [
        d('k', '来了。冲锋枪，满弹匣；账本和磁带我复制了三份，一份发给了周队。'),
        d('k', '要是明晚你没回来，我就把三份一起公开。'),
        d('man', '我哥当年在白鹭集团做会计。三年前，他们说他出了车祸。'),
        d('man', '所以我查的不只是你的账。'),
        d('man', '九爷在太平街旧码头等你。他说……这回换他送你一程。'),
      ], {
        after: function () {
          api().removeNpc('man'); api().removeNpc('k');
          api().giveWeapon('smg', 3, 120); api().heal(100);
          api().notify('获得：冲锋枪 + 120 发子弹 · 体力回满', '#ffd166');
        },
      }),
    ],
  });

  // ───────── 第十章 · 九爷的债（救赎 + 多波防守） ─────────
  CH.push({
    kicker: 'ACT II · CHAPTER 10', tag: '第十章', title: '第十章 · 九爷的债', sub: '太平街 · 欠了二十年的账',
    steps: [
      sCine([
        d('phone', '九爷：太平街旧码头，我等你。把枪带上——沈白鹭已经知道我手里有下半本账。'),
        d('nar', '电话那头传来一阵咳嗽，和湘江边熟悉的风声。'),
      ], { bars: true, shot: 'front', time: 22.0, caption: '太平街 · 旧码头 · 夜' }),
      sGoto('去太平街旧码头见九爷', function () { return spot('taiping'); }, 6.5, {
        sub: '第三根缆桩旁边',
        arrive: function (p) { npcAt('jiu', p, 'RPM_Male_06', 'idle-foldarms', 2.2, 1.2); },
      }),
      sNpc('听九爷交代下半本账', 'jiu', [
        d('jiu', '这二十年，我每年清明都去江边给你爸烧纸。陈叔的粉面馆，也是我托人替他盘下来的。'),
        d('jiu', '我不是什么好人。可阿海死的那晚，我确实伸手去拉过他。'),
        d('jiu', '下半本账记的是白鹭的买家名单，我藏在缆桩下面，一直没敢动。'),
        d('nar', '九爷把一个牛皮纸包递过来。远处，几条黑色轿车同时停在了街口。'),
        d('jiu', '……他们来了。今晚，我替你挡一次。'),
      ], { after: function () { api().removeNpc('jiu'); api().giveMoney(1000); stat('money', 1000); } }),
      sWaves('和九爷一起挡住白鹭的清场队', [
        { n: 3, notify: '白鹭的清场队冲了上来！' },
        { n: 4, boss: true, notify: '带头的枪手扑向缆桩！' },
        { n: 3, notify: '街口又来了一车人！' },
      ], { sub: '守住旧码头 · 别让账本被抢走' }),
      sCine([
        d('nar', '枪声停了。九爷靠在缆桩上，衣襟被血浸透，手里还攥着那张 1998 年的渡船合影。'),
        d('jiu', '……告诉陈叔，粉面馆的租子，我替他交到今年年底了。'),
        d('jiu', '也告诉你爸……我没拉住他，但我记了二十年。'),
        d('nar', '他闭上眼。江风把那本黑色封皮的账册吹到你脚边。'),
        d('phone', '小满：我全听见了……别愣着，回去，把这事了了。'),
      ], {
        bars: true, shot: 'orbit', time: 22.2, caption: '太平街 · 旧码头',
        news: '太平街旧码头发生大规模斗殴，一名男子当场死亡',
        after: function () { S.flags.jiuDead = true; stat('conscience', 1); stat('bond', 1); api().notify('获得：账本下半册 · 九爷的托付', '#ffd166'); },
      }),
      sCine([
        d('k', '（电话）上下两本都齐了。明晚白鹭号，沈白鹭跑不掉。'),
        d('phone', '周队：明晚十点，我在橘子洲大桥下等你们。记住，别擅自行动。'),
        d('nar', '江对岸，烟花照常升起。你低头看了一眼手里的账本——封皮上，还留着九爷的血。'),
      ], { bars: true, shot: 'wide', time: 22.3, caption: '橘子洲 · 对岸', news: '警方通报：太平街斗殴案正在调查，一名年轻男子被列为嫌疑人' }),
    ],
  });

  // ───────── 第十一章 · 大桥下的交易（护送 + 反埋伏 + 选择 + 至暗时刻） ─────────
  CH.push({
    kicker: 'ACT III · CHAPTER 11', tag: '第十一章', title: '第十一章 · 大桥下的交易', sub: '护送小满 · 周队的算盘',
    steps: [
      sCine([
        d('phone', '周队：证据交接不能在电话里说。今晚八点，带小满和账本到橘子洲大桥南端，我一个人来。'),
        d('man', '（电话）我带着备份U盘。你护着我，别让白鹭的人半路截了。'),
      ], { bars: true, shot: 'wide', time: 18.6, caption: '橘子洲大桥 · 黄昏' }),
      sEscort('护送小满携证据前往橘子洲大桥', 'man', function () {
        const b = api().playerPos();
        return [{ x: b.x, z: b.z }, near(b, 40, -24), near(b, 84, -38), near(b, 126, -16)];
      }, {
        model: sfCast('SF_College') || 'RPM_Female_02', clip: 'idle-foldarms', speed: 9.2, maxDist: 36,
        ambushEvery: 8.5, ambushNotify: '白鹭的人堵上来了！护住小满和U盘！',
        live: '护送小满', label: '小满',
      }),
      sNpc('和周队在桥下见面', 'zhou', [
        d('zhou', '东西带来了？'), d('man', '账本、磁带、货运单，一份不少。'),
        d('zhou', '很好。有了这些，白鹭集团够判一辈子，我也能……升一升。'),
        d('you', '“升一升”？'),
        d('zhou', '放心，我不会亏待你们。但今晚白鹭号上的货，我打算先自己压下来当筹码。'),
        d('nar', '周队的手伸向了你怀里的账本。桥墩阴影里，几个便装同时站了起来。'),
      ], { enter: function () { npcAt('zhou', api().playerPos(), 'RPM_Male_04', 'idle-foldarms', 2.0, 1.4); } }),
      sChoice('周队要独吞证据，怎么办？', [
        d('nar', '小满攥紧了U盘，盯着你。'),
      ], [
        {
          label: '当场揭穿，把证据发给出勤警车',
          lines: [
            d('you', '老K，把两份备份同时发给市局值班台和督察组。'),
            d('zhou', '……你疯了？'),
            d('man', '我早传了。警车已经从桥北过来了。'),
            d('nar', '周队脸色发白，便装们悄悄退回了阴影。他没再碰账本。'),
          ],
          after: function () { S.flags.zhouExposed = true; stat('conscience', 1); stat('bond', 1); api().clearWanted(); api().notify('周队被督察组带走调查', '#7dffb2'); },
        },
        {
          label: '暂时妥协，先借他的警力上船',
          lines: [
            d('you', '今晚先扳倒沈白鹭，其他事以后再说。'),
            d('zhou', '聪明。上船的人我给你安排，但证据得先放我车上。'),
            d('man', '……你别后悔。'),
          ],
          after: function () { S.flags.zhouDeal = true; stat('conscience', -1); api().clearWanted(); api().notify('与周队达成临时交易', '#ffe08a'); },
        },
      ], { prompt: '揭穿周队，还是先借他之力？', after: function () { api().removeNpc('zhou'); } }),
      sCine([
        d('nar', '桥下突然响起警笛。不是周队的人——是沈白鹭的人。他们一直在等你们把证据凑齐。'),
        d('nar', '混乱中，小满把你推向桥墩后面，自己挡在了前面。'),
        d('man', '……带着U盘走！我哥的账，不能就这么算了！'),
        d('nar', '警笛越来越近，沈白鹭的人撤了。你把小满扶上赶来的救护车，她攥着你的手。'),
        d('man', '……U盘还在。去船上。替我哥，也替陈叔。'),
        d('nar', '雨越下越大。橘子洲大桥上，只剩你一个人。'),
      ], {
        bars: true, shot: 'wide', time: 19.5, caption: '橘子洲大桥 · 雨夜',
        news: '橘子洲大桥发生警匪交火，一名女子受伤送医',
        slow: [0.75, 1.6],
        after: function () { S.flags.xiaomanHurt = true; stat('bond', 1); api().notify('至暗时刻 · 新目标：去橘子洲头', '#ffe08a'); },
      }),
    ],
  });

  // ═══════════════ 第三幕 · 白鹭之夜 ═══════════════

  // ───────── 第十二章 · 父亲的渡船（1998 可玩闪回） ─────────
  CH.push({
    kicker: 'ACT III · CHAPTER 12', tag: '第十二章', title: '第十二章 · 父亲的渡船', sub: '1998 年 · 湘江 · 雾夜',
    steps: [
      sCine([
        d('nar', '你靠着桥墩坐下。雨停了。江面上起了雾。'),
        d('nar', '雾里有一盏煤油灯。那是 1998 年的湘江。'),
        d('nar', '你成了年轻时的父亲。你知道接下来会发生什么——但你什么都改变不了。'),
      ], {
        bars: true, memory: true, shot: 'wide', time: 23.0, blackout: 500, caption: '1998 年 · 湘江 · 雾夜',
        teleport: function () { return spot('dufu'); },
        after: function () { if (NC.Cinema) NC.Cinema.fade(false, 1200); },
      }),
      sMemory('在雾里藏好账本与船票', function () {
        const b = spot('dufu');
        const p1 = near(b, 10, -8), p2 = near(b, -12, -10), p3 = near(b, 2, 8);
        return [
          { x: p1.x, z: p1.z, lines: [
            d('nar', '年轻的父亲蹲在渡船的舱板下，把账本拆成三份，用油纸一层层包好。'),
            d('hai', '“三处地方，等他长大了自己去找。”'),
          ] },
          { x: p2.x, z: p2.z, lines: [
            d('nar', '雾里，一个孩子趴在长凳上睡着了。'),
            d('hai', '“……别醒。等你长大了，再醒。”'),
            d('nar', '他把三张船票塞进孩子的口袋，转身走向码头。'),
          ] },
          { x: p3.x, z: p3.z, lines: [
            d('nar', '码头上，雷子已经等在那里。陈叔站在更远的雾里，低着头。'),
            d('hai', '“老陈？……你……”'),
            d('nar', '雾太浓了。你只听见一声闷响，和一串很快被江水吞掉的脚步声。'),
            d('nar', '（二十年后，你终于知道那一夜真正发生了什么。）'),
          ] },
        ];
      }, {
        caption: '1998 年 · 湘江 · 雾夜', time: 23.0, sub: '走进雾里的光点',
        onPoint: function (i) { if (NC.Cinema) NC.Cinema.caption(['藏账本', '藏船票', '走上渡船'][i] || '', 2400); },
      }),
      sCine([
        d('nar', '你睁开眼。天快亮了。胸口那张船票，被体温焐得发烫。'),
        d('nar', '你站起来，把船票折成四折，放回口袋。'),
        d('you', '该上船了。'),
      ], {
        bars: true, memory: false, shot: 'front', time: 5.6, caption: '现在 · 橘子洲大桥 · 天亮',
        after: function () { api().notify('新目标：夜里登白鹭号', '#ffe08a'); },
      }),
    ],
  });

  // ───────── 第十三章 · 白鹭号（多点安放 + 对质 + boss + 限时撤离） ─────────
  CH.push({
    kicker: 'ACT III · CHAPTER 13', tag: '第十三章', title: '第十三章 · 白鹭号', sub: '劫案 · 三层甲板 · 限时撤离',
    steps: [
      sCine([
        d('k', '（电话）船上有三层。我在三个位置标了点，把追踪器装上，警方才能锁定整条走私链。'),
        d('man', '（短信）我没事，缝了几针。装完就撤，别恋战——我在岸上等你。'),
        d('nar', '白鹭号停在洲头南岸，三层甲板亮着灯。烟花在它身后炸开。'),
      ], {
        bars: true, shot: 'orbit', time: 22.3, caption: '橘子洲头 · 白鹭号 · 深夜',
        teleport: function () { return spot('juzi'); }, fireworks: true,
      }),
      sMulti('在白鹭号三处关键位置安放追踪器', function () {
        const b = spot('juzi');
        return [near(b, -10, 6), near(b, 8, -6), near(b, -4, -16)];
      }, {
        r: 4.5, live: '追踪器安放', color: 0x4fe8ff,
        onEach: function (i, p) { api().notify('追踪器 ' + (i + 1) + '/3 已安放', '#7dffb2'); api().spawnGang(p.x, p.z, 2, {}); },
      }),
      sCine([
        d('nar', '舷梯尽头，顶层甲板亮着一盏灯。沈白鹭坐在桌后，面前摆着两只茶杯。'),
        d('shen', '你跟你父亲长得真像。尤其是眼睛，都不肯低头。'),
        d('you', '二十年前那批货，是你运的。'),
        d('shen', '是我。那年头，一船文物能换半座城的地皮。你父亲看见的，是白鹭号底舱里的东西。'),
        d('shen', '我本来只想给他一笔钱。是雷子动的手，年轻人，做事不知道轻重。'),
        d('you', '账本下半本呢？'),
        d('shen', '它从来不在纸上，在船上，在今晚的货柜里。'),
        d('shen', '把追踪器拆了，你可以带着陈叔的粉面馆好好活着。或者……今晚谁也别想离开洲头。'),
        d('shen', '你开枪，这座城明天就没有白鹭了。'),
        d('nar', '他端起茶杯，像在等你落座。烟花在他身后炸开，照亮了整条湘江。'),
      ], {
        bars: true, shot: 'side', time: 22.4, caption: '白鹭号 · 顶层甲板',
        enter: function () { npcAt('shen', api().playerPos(), sfCast('SF_Urban') || 'RPM_Male_06_G', 'idle-foldarms', 3.6, 1.8); },
        after: function () { api().removeNpc('shen'); },
      }),
      sWaves('击退白鹭号的保镖队', [
        { n: 3, notify: '白鹭的保镖冲了上来！' },
        { n: 4, boss: true, notify: '贴身保镖拔了枪！' },
        { n: 3, notify: '甲板下又冲上来一队人！' },
      ], { sub: '多阶段战斗 · 利用船舷和台阶做掩体' }),
      sTimed('带着账本在 90 秒内撤离到洲头台阶', function () { return near(spot('juzi'), 18, -10); }, 6, 90, {
        live: '限时撤离 · 船要起锚了', timeout: '船身开始移动！重新计时，快撤！',
      }),
      sCine(function () {
        const lines = [
          d('nar', '你踉跄冲上洲头台阶，身后白鹭号的灯一盏一盏熄灭。'),
          d('phone', '老K：全城的霓虹灯牌我都黑了！现在上面只写着两个字——白鹭。'),
        ];
        if (S.flags.zhouExposed) lines.push(d('zhou', '（电话）督察组已控制了码头。账本交给我，剩下的我按程序办。'));
        else lines.push(d('zhou', '（电话）干得漂亮。货柜我收下了，账本也先放我这儿吧。'));
        lines.push(d('man', '……你终于回来了。'));
        return lines;
      }, {
        bars: true, shot: 'wide', time: 22.6, caption: '橘子洲头 · 台阶',
        news: '白鹭号游船深夜起火，警方封锁橘子洲码头',
        after: function () { stat('bond', 1); },
      }),
    ],
  });

  // ───────── 第十四章 · 世界之巅（终局 · 最后一步 · 四结局） ─────────
  CH.push({
    kicker: 'ACT III · CHAPTER 14', tag: '第十四章', title: '第十四章 · 世界之巅', sub: '二十年的账 · 你的结局',
    steps: [
      sCine([
        d('nar', '橘子洲头，江风很大。警方把最后一只货柜封存，沈白鹭被押上警车。'),
        d('nar', '你翻开那本牛皮账本，把二十年前那一页撕下来，放在台阶上，划着了火柴。'),
        d('nar', '纸灰被风卷起来的时候，第一朵烟花在湘江上空炸开。'),
      ], { bars: true, shot: 'orbit', time: 22.0, fireworks: true, caption: '橘子洲头 · 夜' }),
      sChoice('最后一步怎么走？', [
        d('nar', '账本只剩最后一页。上面是二十年前那晚所有人的名字。'),
        d('nar', '交给法庭，还是让这一页随你一起消失？'),
      ], [
        {
          label: '把证据交给督察组，留在长沙',
          lines: [
            d('you', '账清了。该谁还的，谁还。'),
            d('nar', '你把最后一页放进证物袋，看着警车驶过橘子洲大桥。'),
          ],
          after: function () { S.flags.alone = false; stat('conscience', 1); api().notify('你选择留下来，把一切交给法庭', '#7dffb2'); },
        },
        {
          label: '独自扛下一切，让所有人脱身',
          lines: [
            d('you', '这一页，我带走。'),
            d('nar', '你把最后一页折好，放进口袋，和那张旧船票放在一起。'),
          ],
          after: function () { S.flags.alone = true; stat('bond', 1); api().notify('你选择一个人扛下所有', '#ffe08a'); },
        },
      ], { prompt: '交给法庭，还是一个人带走？' }),
      sCine(function () {
        const kind = endingKind();
        S.flags.ending = kind;
        const lines = [];
        if (kind === 'true') {
          lines.push(d('chen', '（电话）账清了。回来吧，粉还热着。小满把儿子也接来了。'));
          lines.push(d('man', '（电话）钱攒够了，监护权的材料我递上去了。……我们赢了吗？'));
          lines.push(d('you', '赢了。今晚谁也不用再躲。'));
          lines.push(d('nar', '【真结局 · 湘江旧渡】你和小满回到粉面馆，陈叔把三副碗筷摆得整整齐齐。'));
          lines.push(d('nar', '江对岸，烟花一直放到天亮。'));
        } else if (kind === 'ferryman') {
          lines.push(d('nar', '【结局 · 夜渡人】你把最后一页带上了离开长沙的夜班车。车窗外，烟花照常升起。'));
          lines.push(d('man', '（电话）……你去哪了？粉给你留着。'));
          lines.push(d('you', '别等我了。替我看着这座城。'));
          lines.push(d('nar', '后来，湘江边多了一个传说：有个叫“夜渡人”的年轻人，一个人把半座城掀了个底朝天，然后消失在雾里。'));
        } else if (kind === 'dark') {
          lines.push(d('zhou', '（电话）证据我收到了。至于你……今晚的事，就当没发生过吧。'));
          lines.push(d('nar', '账本烧尽了，可白鹭留下的东西还留在你手上。'));
          lines.push(d('man', '（电话）……你连我也一起算进去了，对不对？'));
          lines.push(d('nar', '【结局 · 一身烟火】你保住了自己，却把最该守住的人留在了江那边。'));
        } else {
          lines.push(d('chen', '（电话）回来吧。粉还热着。'));
          lines.push(d('man', '（电话）烟花开得真好。……前面还长，我们不急。'));
          lines.push(d('nar', '【结局 · 余烬】白鹭倒了，账也清了，可有些路要慢慢走完。'));
          lines.push(d('nar', '提示：攒够 $7,000 家庭储蓄（别乱花钱）、与重要的人羁绊够深（≥12）、多做留有余地的选择（良知 ≥4），可解锁真结局；也可以选择独自扛下一切，成为“夜渡人”。'));
        }
        return lines;
      }, {
        bars: true, shot: 'sky', time: 22.0, fireworks: true, caption: '橘子洲头 · 烟花',
        after: function () {
          api().giveMoney(8000); stat('money', 8000);
          if (api().faceTo) api().faceTo(-1830, 1600);
          api().fireworks();
          const e = S.flags.ending;
          api().notify('主线完结 · 结局：「' + (e === 'true' ? '湘江旧渡' : e === 'ferryman' ? '夜渡人' : e === 'dark' ? '一身烟火' : '余烬') + '」', '#7dffb2');
        },
      }),
      sCine(function () {
        const lines = [ d('phone', '老K：喂，别发呆了，回来吃粉。我请客。') ];
        if (S.flags.chenForgiven) lines.push(d('chen', '（电话）今天粉里多给你卧了个蛋。'));
        else lines.push(d('chen', '（电话）……店里给你留了张桌子。'));
        if (S.flags.sheFree) lines.push(d('nar', '听说蛇皮在码头露过一面，把一沓货单塞进了派出所的信箱。'));
        else if (S.flags.sheCaught) lines.push(d('nar', '蛇皮在拘留所里把该说的都说了，一句没落。'));
        if (S.flags.zhouExposed) lines.push(d('nar', '周队被督察组带走那天，橘子洲大桥上堵了半小时车。'));
        else if (S.flags.zhouDeal) lines.push(d('nar', '周队升了。你偶尔在新闻里看见他，西装比以前更挺。'));
        lines.push(d('nar', '九爷的骨灰埋在了湘江边。陈叔说，以后每年清明，多摆一副碗筷。'));
        lines.push(d('nar', '湘江旧渡的故事结束了——但另一张船票，才刚刚开始。'));
        return lines;
      }, {
        bars: true, shot: 'orbit', time: 22.0, fireworks: true, caption: '烟花落尽之后',
        after: function () { api().notify('第二季「新船票」筹备中 · 自由模式已解锁', '#ffd166'); },
      }),
      sCredits(function () { return creditsHtml(); }, 14, { t: '片尾字幕', sub: '点击 / 按 E 跳过' }),
    ],
  });

  // ───────── 尾声 · 自由模式 ─────────
  CH.push({
    kicker: 'EPILOGUE', tag: '尾声', title: '尾声 · 烟花落尽之后', sub: '湘江旧渡，到此为止',
    free: true,
    freeText: '主线完结 · 自由模式：跑差事、攒家庭储蓄、看烟花、逛长沙',
    freeSub: '按 G 可随时放橘子洲烟花 · 随机差事已恢复 · 第二季「新船票」筹备中',
    onEnter: function () { api().notify('主线完结！随机差事已恢复，按 G 可放橘子洲烟花', '#ffd166'); },
  });

  // ============================================================ 结局与片尾
  function endingKind() {
    const cash = api() ? api().money() : 0;
    const bond = S.stats.bond || 0, cons = S.stats.conscience || 0;
    if (cons <= 0 || S.flags.zhouDeal) return 'dark';
    if (S.flags.alone) return 'ferryman';
    if (cash >= 7000 && bond >= 12 && cons >= 4) return 'true';
    return 'bitter';
  }
  function creditsHtml() {
    const kind = S.flags.ending || endingKind();
    const name = kind === 'true' ? '湘江旧渡' : kind === 'ferryman' ? '夜渡人' : kind === 'dark' ? '一身烟火' : '余烬';
    const bond = S.stats.bond || 0, cons = S.stats.conscience || 0, cash = api() ? api().money() : 0;
    const row = function (k, v) { return '<div class="cr-l">' + k + ' · <b>' + v + '</b></div>'; };
    return '' +
      '<div class="cr-k">XINGCHENG · CHANGSHA</div>' +
      '<div class="cr-t">湘江旧渡</div>' +
      '<div class="cr-s">结局 · ' + name + '</div>' +
      '<div class="cr-h">你 的 选 择</div>' +
      row('蛇皮', S.flags.sheCaught ? '交给了警察' : (S.flags.sheFree ? '放他走了' : '——')) +
      row('陈叔', S.flags.chenForgiven ? '把粉吃完，先办正事' : '我现在没法原谅你') +
      row('周队', S.flags.zhouExposed ? '当场揭穿' : '暂时妥协') +
      row('最后一页', S.flags.alone ? '一个人带走' : '交给法庭') +
      '<div class="cr-h">你 的 长 沙</div>' +
      row('家庭储蓄', '$' + Math.round(cash)) +
      row('羁绊', String(bond)) +
      row('良知', String(cons)) +
      '<div class="cr-h">主 演</div>' +
      '<div class="cr-l">你 · 陈叔 · 小满 · 老K · 九爷 · 雷子 · 蛇皮 · 周队 · 沈白鹭 · 阿海</div>' +
      '<div class="cr-h">特 别 出 演</div>' +
      '<div class="cr-l">黄兴路粉面馆 · 星城网咖 · 国金中心 · 天心阁 · 杜甫江阁 · 太平街旧码头 · 橘子洲头 · 岳麓山 · 贺龙体育场 · 长沙摩天轮 · 长沙火车站 · 白鹭公馆 · 橘子洲大桥 · 白鹭号</div>' +
      '<div class="cr-h">制 作</div>' +
      '<div class="cr-l">星城长沙 3D · 第二季「新船票」筹备中</div>' +
      '<div class="cr-l" style="margin-top:26px;color:rgba(255,255,255,.5)">江风很大。粉还热着。</div>';
  }

  // ============================================================ 状态机
  function enterStep() {
    const ch = CH[S.ci]; if (!ch || !ch.steps) return;
    const st = ch.steps[S.si]; if (!st) { enterChapter(S.ci + 1); return; }
    S.stepT = 0; S.dlgDone = false; S.mk = null;
    setObjective(st.t, st.sub);
    try { if (st.enter) st.enter(); } catch (e) { console.error('story step enter', e); }
  }
  function leaveStep() {
    const ch = CH[S.ci], st = ch && ch.steps && ch.steps[S.si];
    if (st && st.leave) { try { st.leave(); } catch (e) { console.error('story step leave', e); } }
  }
  function advanceStep() {
    leaveStep();
    S.si++;
    const ch = CH[S.ci];
    if (ch && ch.steps && S.si < ch.steps.length) enterStep();
    else enterChapter(S.ci + 1);
  }
  function enterChapter(ci) {
    S.ci = ci; S.si = 0; S.pos = {}; S.mk = null;
    const ch = CH[ci];
    if (!ch) { S.done = true; setObjective('', ''); return; }
    setTag(ch.tag || ch.title);
    showCard(ch.kicker, ch.title, ch.sub);
    if (ch.free) {
      S.done = true; api().hideMarker();
      S.distTxt = ''; const de = $('storyDist'); if (de) de.textContent = '';
      setObjective(ch.freeText, ch.freeSub);
      if (ch.onEnter) { try { ch.onEnter(); } catch (e) { console.error(e); } }
      return;
    }
    if (ch.onEnter) { try { ch.onEnter(); } catch (e) { console.error(e); } }
    enterStep();
  }

  NC.Story = {
    state: S,
    chapters: CH,
    active: function () { return S.started && !S.done; },
    info: function () { return { chapter: S.chapterTag || '', objective: S.objText || S.lastObj || '', done: S.done }; },
    start: function () {
      closeDlgNow(); clearTimeout(cardTimer);
      S.started = true; S.done = false; S.ci = -1; S.si = 0; S.pos = {}; S.dlg = null; S.dlgDone = false; S.mk = null; S.lastObj = '';
      S.flags = {}; S.stats = { money: 250, bond: 0, conscience: 0 };
      enterChapter(0);
    },
    resume: function (st) {
      closeDlgNow(); clearTimeout(cardTimer);
      S.started = true; S.pos = {}; S.dlg = null; S.dlgDone = false; S.mk = null; S.lastObj = '';
      if (st && st.done) {
        const ch = CH[CH.length - 1];
        S.ci = CH.length - 1; S.si = 0; S.done = true;
        setTag(ch.tag || ch.title);
        if (api()) api().hideMarker();
        S.distTxt = ''; const de = $('storyDist'); if (de) de.textContent = '';
        setObjective(ch.freeText, ch.freeSub);
        if (ch.onEnter) { try { ch.onEnter(); } catch (e) { console.error(e); } }
      } else {
        S.done = false;
        enterChapter(Math.max(0, Math.min(CH.length - 1, (st && st.ci) || 0)));
      }
    },
    reset: function () {
      closeDlgNow();
      S.started = false; S.done = false; S.ci = 0; S.si = 0; S.pos = {}; S.mk = null; S.objText = ''; S.objSub = ''; S.chapterTag = ''; S.distTxt = ''; S.lastObj = '';
      S.flags = {}; S.stats = { money: 250, bond: 0, conscience: 0 };
      clearTimeout(cardTimer);
      const cc = $('chapterCard'); if (cc) cc.classList.add('hidden');
      const bar = $('storyBar'); if (bar) bar.classList.add('hidden');
      const de = $('storyDist'); if (de) de.textContent = '';
      if (api()) api().hideMarker();
    },
    update: function (dt) {
      if (!S.started) return;
      if (api() && api().syncNpcs) api().syncNpcs();
      if (S.dlg || S.done) return;
      const ch = CH[S.ci], st = ch && ch.steps && ch.steps[S.si];
      if (!st) return;
      S.stepT += dt;
      if (st.tick && st.tick(dt)) {
        if (S.dlg) return;
        advanceStep();
        return;
      }
      const de = $('storyDist');
      if (de) {
        let txt = '';
        if (S.mk) {
          const P = api().playerPos(), dd = Math.hypot(P.x - S.mk.x, P.z - S.mk.z);
          if (dd > 9) txt = '· ' + Math.round(dd) + ' 米';
        }
        if (txt !== S.distTxt) { S.distTxt = txt; de.textContent = txt; }
      }
    },
    advance: function () { if (S.dlg) advance(); },
    _jump: function (ci) { closeDlgNow(); if (ci >= 0 && ci < CH.length) enterChapter(ci); },
  };

  function bindDlg() {
    const el = $('dlg'); if (!el) return;
    el.addEventListener('mousedown', function (e) { e.preventDefault(); advance(); });
    el.addEventListener('touchstart', function (e) { e.preventDefault(); advance(); }, { passive: false });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindDlg); else bindDlg();
})(window.NC = window.NC || {});

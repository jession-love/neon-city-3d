/* 星城 3D — 主线剧情「湘江旧渡」（三幕 · 十二章）
 * 第一幕（序章~第五章）：旧船票 —— 回到长沙、三张旧船票、太平街旧码头、湘江夜渡、橘子洲头。
 * 第二幕（第六章~第九章）：白鹭 —— 网咖黑客老K、岳麓山铁盒、摩天轮绑票、火车站货运场、白鹭公馆。
 * 第三幕（第十章 + 尾声）：白鹭之夜 —— 橘子洲头游船决战、账本付之一炬、烟花与第二季伏笔。
 * 通过 NC.StoryAPI（main.js 注册）与游戏世界交互，不直接依赖 main.js 内部变量。 */
(function (NC) {
  'use strict';
  const $ = function (id) { return document.getElementById(id); };
  const api = function () { return NC.StoryAPI; };

  const S = {
    started: false, done: false, ci: 0, si: 0, stepT: 0,
    dlg: null, dlgDone: false, mk: null, pos: {}, objText: '', objSub: '', lastObj: '', chapterTag: '', distTxt: '',
    flags: {},
  };
  let cardTimer = 0;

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
    // 重新触发文字淡入
    tx.style.animation = 'none'; void tx.offsetWidth; tx.style.animation = '';
  }
  // 剧情选择：在对话框内渲染可点击选项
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
      b.type = 'button';
      b.textContent = (k + 1) + ' · ' + op.label;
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
    dl.choosing = false;
    hideChoices();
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

  // ============================================================ HUD：章节卡 / 目标条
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
  // 只刷新目标条副标题（限时 / 倒计时 / 收集进度），不动主目标文字
  function setSub(sub) {
    S.objSub = sub || '';
    const s = $('storySub'); if (s) s.textContent = sub || '';
  }
  function setTag(tag) {
    S.chapterTag = tag || '';
    const t = $('storyCh'); if (t) t.textContent = tag || '';
  }

  // ============================================================ 步骤工厂
  // ① 对话（可同时带目标标记与到达判定；lines 可传函数，用于按选择/进度动态生成台词）
  function sTalk(text, lines, o) {
    o = o || {};
    let cur = null;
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
  // ② 走到某处（可带到达回调，用来放 NPC / 打手）
  function sGoto(text, pos, r, o) {
    o = o || {};
    return {
      k: 'goto', t: text, sub: o.sub,
      enter: function () {
        S.mk = pos();
        api().marker(S.mk.x, S.mk.z, o.color === undefined ? 0xffc24a : o.color);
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
  // ②b 限时到达：超时不失败，重新计时并刷新目标点（GTA 式紧张感，但不会卡关）
  function sTimed(text, pos, r, limit, o) {
    o = o || {};
    let t0 = 0;
    return {
      k: 'timed', t: text, sub: o.sub || '',
      enter: function () {
        t0 = 0; S.mk = pos(); api().marker(S.mk.x, S.mk.z, o.color === undefined ? 0xffc24a : o.color);
        if (o.enter) o.enter(S.mk);
      },
      tick: function (dt) {
        t0 += (dt || 0.016);
        const left = Math.max(0, limit - t0);
        setSub((o.live || '') + ' · 剩余 ' + Math.ceil(left) + ' 秒');
        const P = api().playerPos();
        if (Math.hypot(P.x - S.mk.x, P.z - S.mk.z) < (r || 5)) { if (o.arrive) o.arrive(S.mk); return true; }
        if (t0 >= limit) {
          t0 = 0;
          api().notify(o.timeout || '超时了！重新计时，快！', '#ff8b6b');
          if (o.onTimeout) o.onTimeout();
          S.mk = pos(); api().marker(S.mk.x, S.mk.z, o.color === undefined ? 0xffc24a : o.color);
        }
        return false;
      },
      leave: function () { api().hideMarker(); if (o.leave) o.leave(); },
    };
  }
  // ③ 进入某类店铺（室内）
  function sInside(text, kind, o) {
    o = o || {};
    return {
      k: 'inside', kind: kind, t: text, sub: o.sub,
      enter: function () { if (o.mark) { S.mk = o.mark(); api().marker(S.mk.x, S.mk.z, 0xffc24a); } if (o.enter) o.enter(); },
      tick: function () { return api().insideKind() === kind; },
      leave: function () { api().hideMarker(); if (o.leave) o.leave(); },
    };
  }
  // ④ 离开室内
  function sOutside(text, o) {
    o = o || {};
    return {
      k: 'outside', t: text, sub: o.sub,
      enter: function () { if (o.enter) o.enter(); },
      tick: function () { return !api().insideCell(); },
      leave: function () { if (o.leave) o.leave(); },
    };
  }
  // ⑤ 走近 NPC 触发对话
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
          const L = typeof lines === 'function' ? lines() : lines;
          openDialog(L, function () { S.dlgDone = true; if (o.after) o.after(); });
        }
        return false;
      },
      leave: function () { api().hideMarker(); if (o.leave) o.leave(); },
    };
  }
  // ⑥ 战斗：击倒所有打手（already=true 表示打手已由上一步放好）
  function sFight(text, o) {
    o = o || {};
    return {
      k: 'fight', t: text, sub: o.sub || '击倒所有打手',
      enter: function () {
        if (!o.already) {
          const p = o.at ? o.at() : api().playerPos();
          api().spawnGang(p.x, p.z, o.n || 2, { boss: !!o.boss });
          api().notify(o.notify || '九码头的打手围了上来！', '#ff8b6b');
        }
        if (o.enter) o.enter();
      },
      tick: function () {
        if (S.stepT < (o.minT || 0.7)) return false;
        return api().gangAlive() === 0;
      },
      leave: function () { api().clearGang(false); if (o.leave) o.leave(); },
    };
  }
  // ⑥b 多波次战斗：逐波清完才推进（可带 boss 波）
  function sWaves(text, waves, o) {
    o = o || {};
    let wi = 0, gapT = 0;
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
  // ⑥c 坚守：撑过指定秒数，期间敌人不断增援
  function sSurvive(text, secs, o) {
    o = o || {};
    let spawnT = 0, spawned = 0;
    const maxSpawn = o.max || 4;
    return {
      k: 'survive', t: text, sub: o.sub || ('撑住 ' + secs + ' 秒'),
      enter: function () {
        spawned = 0; spawnT = 0;
        const p = o.at ? o.at() : api().playerPos();
        api().spawnGang(p.x, p.z, o.n || 3, {});
        spawned++;
        api().notify(o.notify || '顶住！撑到支援赶来！', '#ff8b6b');
        if (o.enter) o.enter();
      },
      tick: function (dt) {
        const left = Math.max(0, secs - S.stepT);
        setSub((o.live || '') + ' · 剩余 ' + Math.ceil(left) + ' 秒');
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
  // ⑦ 被通缉 → 甩掉警察
  function sWanted(text, o) {
    o = o || {};
    return {
      k: 'wanted', t: text, sub: o.sub,
      enter: function () { if (o.enter) o.enter(); api().addWanted(o.n || 2); api().notify(o.notify || '有人报警了！甩掉警察！', '#ff8b6b'); },
      tick: function () { return api().wanted() === 0; },
      leave: function () { if (o.leave) o.leave(); },
    };
  }
  // ⑧ 剧情选择：对话结束后弹出选项，不同选择走不同台词并写入 S.flags
  function sChoice(text, lines, options, o) {
    o = o || {};
    return {
      k: 'choice', t: text, sub: o.sub,
      enter: function () {
        S.dlgDone = false;
        if (o.enter) o.enter();
        openDialog(lines, function () { S.dlgDone = true; if (o.after) o.after(); }, options, o.prompt);
      },
      tick: function () { if (S.dlg) return false; return S.dlgDone; },
      leave: function () { if (o.leave) o.leave(); },
    };
  }

  // ============================================================ 地点工具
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
      // 国金中心坐标在裙楼正中（进不去），固定取南门大屏下的广场，别用随机半径
      if (key === 'guojin') S.pos[key] = fixedSpot('国金中心', 0, 64);
      else if (key === 'huangxing') S.pos[key] = lm('黄兴广场', 0, 0, 4, 18);
      else if (key === 'tianxin') S.pos[key] = lm('天心阁', 0, 0, 4, 18);
      else if (key === 'dufu') S.pos[key] = lm('杜甫江阁', 0, 0, 4, 18);
      else if (key === 'taiping') S.pos[key] = lm('太平街', 0, 0, 4, 16);
      else if (key === 'juzi') S.pos[key] = lm('橘子洲头', 0, 0, 4, 16);
      else if (key === 'aiwan') S.pos[key] = lm('爱晚亭', 0, 0, 4, 16);
      else if (key === 'helong') S.pos[key] = lm('贺龙体育场', 0, 0, 4, 16);
      else if (key === 'motianlun') S.pos[key] = lm('长沙摩天轮', 0, 0, 4, 16);
      else if (key === 'huochezhan') S.pos[key] = lm('长沙火车站', 0, 0, 4, 18);
      else if (key === 'huochezhan2') S.pos[key] = lm('长沙火车站', 55, 40, 4, 14);
      else if (key === 'xiangjiang') S.pos[key] = lm('湘江风光带', 0, 0, 4, 18);
      else if (key === 'pozi') S.pos[key] = lm('坡子街', 0, 0, 4, 16);
      else S.pos[key] = lm('五一广场', 0, 0, 4, 18);
    }
    return S.pos[key];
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
  // 室内 NPC（相对室内单元中心偏移 ox, oz），只在玩家进入该室内时显示
  function npcInCell(id, kind, ox, oz, model, clip) {
    const cell = cellOf(kind); if (!cell) return null;
    const x = cell.cx + ox, z = cell.cz + oz;
    const ex = cell.cx, ez = cell.cz + cell.RZ - 2.4;
    api().spawnNpc(id, { x: x, z: z, angle: Math.atan2(ex - x, ez - z), model: model, clip: clip || 'idle', cell: cell });
    return { x: x, z: z };
  }
  // 室外 NPC：站在标记点旁边，面向标记点
  function npcAt(id, p, model, clip, ox, oz) {
    ox = ox === undefined ? 1.8 : ox; oz = oz === undefined ? 1.2 : oz;
    let x = p.x + ox, z = p.z + oz;
    // 偏移点若落在墙里/水里，改到标记点附近最近的可站立位置
    if (NC.hitAABB && (NC.hitAABB(x, z, 0.5) || NC.inWater(x, z))) {
      const q = api().freeSpot(p.x, p.z, 1.3, 2.6); x = q.x; z = q.z;
    }
    api().spawnNpc(id, { x: x, z: z, angle: Math.atan2(p.x - x, p.z - z), model: model, clip: clip || 'idle' });
    return { x: x, z: z };
  }
  // 网咖常驻二人组（小满 + 老K）
  function netcafeCast() {
    npcInCell('man', 'netcafe', 2.6, 0.2, 'RPM_Female_02', 'idle-foldarms');
    npcInCell('k', 'netcafe', -2.8, -1.4, 'RPM_Male_05', 'idle-talkingphone');
  }

  // ============================================================ 章节数据
  const CH = [];

  // ═══════════════════ 第一幕 · 旧船票 ═══════════════════

  // ───────── 序章 · 回到长沙 ─────────
  CH.push({
    kicker: 'ACT I · CHAPTER 0', tag: '序章', title: '序章 · 回到长沙', sub: '一张旧船票，一碗热粉',
    steps: [
      sTalk('去黄兴路的「老长沙粉面馆」找陈叔', [
        d('nar', '长沙，冬。湘江上的雾还没散。'),
        d('nar', '你带着一只旧背包、250 块钱，和一张泛黄的船票，回到了这座城。'),
        d('nar', '船票背面用圆珠笔写着一个地址：黄兴路，老长沙粉面馆。'),
      ], { mark: function () { return doorPos('noodle'); }, arrive: true, r: 6.4, sub: '跟着黄色光柱走，到门口按 E 进入' }),
      sInside('走进「老长沙粉面馆」', 'noodle', {
        mark: function () { return doorPos('noodle'); },
        sub: '走到门口按 E 进入',
        enter: function () { npcInCell('chen', 'noodle', -1.8, -3.2, 'Male_Adult_18', 'idle-foldarms'); },
      }),
      sNpc('走近陈叔，和他聊聊', 'chen', [
        d('chen', '……你跟你爸年轻时一个样，站在门口我就认出来了。'),
        d('chen', '路上冷吧？先坐，叔给你下碗粉。'),
        d('nar', '陈叔端来一碗热气腾腾的肉丝粉。你吃得很慢，他就在旁边看着，也不催。'),
        d('chen', '吃饱了，替叔跑一趟腿。把这箱干货送到国金中心楼下，有个叫小满的姑娘在等。'),
        d('chen', '别打开，也别多问。……有些事，等你回来叔再跟你说。'),
      ], {
        after: function () { api().heal(100); api().notify('一碗老长沙肉丝粉 · 体力回满', '#7dffb2'); },
        leave: function () { api().removeNpc('chen'); },
      }),
    ],
  });

  // ───────── 第一章 · 第一单 ─────────
  CH.push({
    kicker: 'ACT I · CHAPTER 1', tag: '第一章', title: '第一章 · 第一单', sub: '国金中心，小满',
    steps: [
      sOutside('带着货箱离开粉面馆', { sub: '走到门口按 E 离开' }),
      sGoto('把货箱送到国金中心南门广场（小满在等）', function () { return spot('guojin'); }, 6.5, {
        sub: '国金中心进不去，小满在「长沙国金中心」大屏下的广场 · 路远可路边按 F 上车',
        arrive: function (p) { npcAt('man', p, 'RPM_Female_02', 'idle-phone', 1.8, 1.4); },
      }),
      sNpc('和小满说话', 'man', [
        d('man', '陈叔让你来的？我是小满。'),
        d('man', '这箱子里装的是啥，你不好奇？'),
        d('man', '……算了，不该问的别问。'),
        d('man', '陈叔最近被人盯上了。九码头的人这几天在解放西到处打听他。'),
        d('nar', '话音未落，街角晃过来两个穿黑夹克的男人，手一直揣在怀里。'),
        d('man', '说曹操曹操到！你先顶一下，我把东西收好！'),
      ], { after: function () { api().removeNpc('man'); } }),
      sFight('击退九码头的打手', { n: 2, sub: '鼠标左键开火 · 右键举枪 · 打不过就边退边打', notify: '九码头打手扑了上来！' }),
      sTalk('', [
        d('man', '身手不错嘛。陈叔说你会来，我还不信。'),
        d('man', '这地方不能待了。去我网咖坐坐吧——星城网咖，有些事得在没人的地方说。'),
      ], { after: function () { api().giveMoney(300); api().notify('小满给了你 $300', '#7dffb2'); } }),
      sGoto('去「星城网咖」找小满', function () { return doorPos('netcafe'); }, 5.5, { sub: '走到门口按 E 进入' }),
      sInside('走进星城网咖', 'netcafe', {
        mark: function () { return doorPos('netcafe'); },
        enter: function () { netcafeCast(); },
      }),
      sNpc('听小满说陈叔的事', 'man', [
        d('man', '二十年前，你爸和陈叔在湘江上摆渡。'),
        d('man', '那年冬天，九码头在船上卸走私货，被你爸撞见了。没过几天，你爸就“失足”掉进了湘江。'),
        d('man', '陈叔不敢报案。他手里留着一本九码头的旧账本，一藏就是二十年。'),
        d('you', '账本在哪？'),
        d('man', '陈叔把账本拆成了三份，藏在城里三个地方。三张旧船票，拼在一起才是答案。'),
        d('man', '黄兴广场的老樟树、天心阁的城墙根、杜甫江阁的渡口——去把三张票找回来。九码头的人也在找，小心点。'),
        d('nar', '网咖角落里，一个穿粉色西装的年轻人摘下耳机，朝你点了点头，又继续敲键盘。'),
        d('man', '那是老K，我这儿的技术担当。以后用得上他。'),
      ], {
        after: function () { api().removeNpc('man'); api().notify('新目标：找回三张旧船票', '#ffe08a'); },
      }),
    ],
  });

  // ───────── 第二章 · 三张旧船票 ─────────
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
      ], { after: function () { api().giveMoney(200); api().notify('旧船票 1/3 · +$200', '#7dffb2'); } }),
      sGoto('去天心阁找第二张旧船票', function () { return spot('tianxin'); }, 6.5, {
        sub: '在城墙根下找',
        arrive: function (p) { api().spawnGang(p.x, p.z, 2, {}); api().notify('天心阁下也有人埋伏！', '#ff8b6b'); },
      }),
      sFight('击倒天心阁的打手', { already: true }),
      sTalk('', [
        d('nar', '城墙根的砖缝里塞着第二张船票，边角被雨水泡得发白。'),
        d('nar', '背面有一行小字：“雾大，莫走远。”'),
      ], { after: function () { api().giveMoney(200); api().notify('旧船票 2/3 · +$200', '#7dffb2'); } }),
      // 新角色蛇皮登场：九码头的新打手头目，后续章节反复出现
      sTalk('', [
        d('nar', '你刚把船票塞进兜里，巷口传来一阵口哨声。一个瘦高个带着人堵住了去路。'),
      ], {
        enter: function () { const p = api().playerPos(); npcAt('she', p, 'RPM_Male_03_B', 'idle-foldarms', 2.0, 1.4); },
      }),
      sNpc('和蛇皮对峙', 'she', [
        d('she', '九爷让我来取船票。识相的，自己交出来。'),
        d('you', '票是我爸留下的。你算老几？'),
        d('she', '嘴硬。给我上！'),
      ], { after: function () { api().removeNpc('she'); } }),
      sWaves('击退蛇皮和九码头的打手', [
        { n: 2, notify: '蛇皮的人扑了上来！' },
        { n: 3, notify: '巷子另一头又冲出来三个！' },
      ], { sub: '打不过就边退边打 · 留意小地图上的红点' }),
      sTalk('', [
        d('nar', '蛇皮翻过围栏跑了，只丢下一句话：“下次见面，就没这么客气了。”'),
        d('phone', '小满：你没事吧？我黑进了九码头的群，他们都在往杜甫江阁赶！第三张票在渡口，快！'),
      ], { after: function () { api().giveMoney(150); api().notify('+$150 · 新目标：去杜甫江阁', '#7dffb2'); } }),
      sGoto('去杜甫江阁找第三张旧船票', function () { return spot('dufu'); }, 6.5, {
        sub: '江边的老渡口，风很大',
        arrive: function (p) { api().spawnGang(p.x, p.z, 3, {}); api().notify('渡口边冲出三个打手！', '#ff8b6b'); },
      }),
      sFight('击倒杜甫江阁的打手', { already: true }),
      sTalk('', [
        d('nar', '渡口的缆绳上系着第三张船票，被江风吹得猎猎作响。'),
        d('nar', '三张票拼在一起，背面露出一行字：“太平街，旧码头，第三根缆桩。”'),
        d('phone', '小满：拼出来了？太平街旧码头……陈叔把账本藏在九爷的老巢底下，他是不是疯了？'),
        d('phone', '小满：你在渡口等我，我把陈叔留的东西给你送过来。'),
      ], { after: function () { api().giveMoney(300); api().notify('旧船票 3/3 · +$300', '#7dffb2'); } }),
    ],
  });

  // ───────── 第三章 · 太平街的旧码头 ─────────
  CH.push({
    kicker: 'ACT I · CHAPTER 3', tag: '第三章', title: '第三章 · 太平街的旧码头', sub: '九码头会所',
    steps: [
      sTalk('', [
        d('man', '三张拼起来是暗号——“太平街，旧码头，第三根缆桩”。'),
        d('nar', '小满骑着电动车赶来，把一个沉甸甸的油布包塞到你手里。'),
        d('man', '陈叔说：“别逞强，活着回来吃粉。”'),
        d('nar', '油布包里是一把保养得很好的老式霰弹枪，和 24 发霰弹。'),
        d('man', '九码头会所今晚在卸货，后巷有个暗门。我让老K盯着监控，你从正门进就行——反正他们也不会跟你讲道理。'),
      ], {
        after: function () {
          api().giveWeapon('shotgun', 6, 24);
          api().notify('获得：老式霰弹枪 + 24 发霰弹（按 4 切换）', '#ffd166');
        },
      }),
      sGoto('去太平街的旧码头（九码头会所）', function () { return spot('taiping'); }, 6.5, {
        sub: '九爷就在那里 · 路远按 F 上车',
        arrive: function (p) {
          npcAt('jiu', p, 'RPM_Male_06', 'idle-foldarms', 2.2, 1.0);
          npcAt('lei', p, 'RPM_Male_03', 'idle', -2.4, 1.8);
        },
      }),
      sNpc('和九爷对质', 'jiu', [
        d('jiu', '陈年旧事，也值得你们翻出来？'),
        d('jiu', '你爸当年要是识相，也不至于掉进湘江。'),
        d('you', '是你把他推下去的。'),
        d('jiu', '账本交出来，我给你们父子留个全尸。'),
        d('lei', '九爷，跟一个毛头小子废什么话——上！'),
      ], { after: function () { api().removeNpc('jiu'); api().removeNpc('lei'); } }),
      sWaves('击倒雷子和九码头的打手', [
        { n: 3, boss: true, notify: '雷子带着打手冲了上来！' },
        { n: 3, notify: '会所里又冲出几个人！' },
      ], { sub: '霰弹枪近距离威力最大（按 4 切换）· 留意小地图上的红点' }),
      sTalk('', [
        d('nar', '雷子倒在青石板上，喘着粗气。'),
        d('lei', '……缆桩……第三根缆桩下面的铁盒……九爷他……跑不远……'),
        d('nar', '你顺着他指的方向，在江边的第三根缆桩下摸到一个生锈的铁盒。'),
        d('nar', '铁盒里是一本牛皮封面的账本，夹着一张 1998 年的渡船合影。'),
        d('nar', '照片上是年轻的陈叔和你父亲，背面是陈叔的字迹：“阿海，对不住。”'),
        d('nar', '手机响了，是陈叔。'),
        d('chen', '拿到了？……来杜甫江阁，我在江边等你。有些话，我该当面跟你说了。'),
      ], { after: function () { api().giveMoney(1500); api().notify('+$1500 · 新目标：去杜甫江阁找陈叔', '#7dffb2'); } }),
    ],
  });

  // ───────── 第四章 · 湘江夜渡 ─────────
  CH.push({
    kicker: 'ACT I · CHAPTER 4', tag: '第四章', title: '第四章 · 湘江夜渡', sub: '二十年前的那个雾夜',
    steps: [
      sGoto('去杜甫江阁找陈叔', function () { return spot('dufu'); }, 6.5, {
        sub: '江边的老渡口',
        arrive: function (p) { npcAt('chen', p, 'Male_Adult_18', 'idle-foldarms', 2.0, 1.2); },
      }),
      sNpc('听陈叔讲二十年前的事', 'chen', [
        d('chen', '二十年前，我和你爸在江上摆渡。'),
        d('chen', '那天夜里雾很大，九码头的船靠了岸，一箱一箱往下卸，全是走私的洋烟洋酒。'),
        d('chen', '你爸认出了船上的人——那时候还叫九哥。九哥笑着请我们喝酒，转头就把你爸推下了江。'),
        d('chen', '我没敢报案。我拿了他们的账本，躲在这座城里二十年。开粉面馆，就是等你长大回来。'),
        d('chen', '账本最后一页被撕掉了一半。剩下那半页上，只写着两个字——白鹭。'),
        d('you', '白鹭？'),
        d('chen', '我不知道。但这本账，九码头只是看门的。真正的账，在别人手里。'),
      ], { after: function () { api().removeNpc('chen'); api().notify('账本夹层里写着两个字：白鹭', '#ffe08a'); } }),
      sWanted('有人报警了！甩掉警察', { n: 2, sub: '远离警车与警察，热度降下来通缉就会消除', notify: '有人报警了！甩掉警察，别让账本落到别人手里' }),
      sTalk('', [
        d('phone', '小满：甩掉了？陈叔都跟我说了。账本最后一页有夹层，老K说那是加密的。'),
        d('phone', '小满：快带回网咖！还有——九爷刚才托人带话，约你今晚十点橘子洲头见面。'),
      ], { after: function () { api().notify('新目标：回星城网咖找老K', '#ffe08a'); } }),
      sGoto('回星城网咖找小满和老K', function () { return doorPos('netcafe'); }, 5.5, { sub: '走到门口按 E 进入' }),
      sInside('走进星城网咖', 'netcafe', {
        mark: function () { return doorPos('netcafe'); },
        enter: function () { netcafeCast(); },
      }),
      sNpc('把账本交给老K', 'k', [
        d('k', '别说话，放桌上。……嗯，牛皮封面，九十年代的记账法。'),
        d('k', '最后一页是夹层，里面糊了半张残页。上面是另一套暗账：文物、买家、船期。'),
        d('k', '最后一笔停在 1998 年 11 月 7 日——你父亲落水的那天。'),
        d('man', '老K，能解开吗？'),
        d('k', '给我一晚上。你们先去赴九爷的约，别让他等急了。'),
        d('chen', '（电话）去吧。但记住，九爷的话，听一半就好。'),
      ], { after: function () { api().removeNpc('man'); api().removeNpc('k'); api().notify('新目标：开车去橘子洲头', '#ffe08a'); } }),
    ],
  });

  // ───────── 第五章 · 橘子洲头（第一幕高潮） ─────────
  CH.push({
    kicker: 'ACT I · CHAPTER 5', tag: '第五章', title: '第五章 · 橘子洲头', sub: '第一幕高潮 · 今晚把旧账算清',
    steps: [
      sGoto('开车去橘子洲头（青年毛泽东雕像下）', function () { return spot('juzi'); }, 9, {
        sub: '找到橘子洲大桥，一路开到洲头',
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
      ], { sub: '打不过就绕着雕像和台阶跑，逐个击破' }),
      sTalk('', [
        d('nar', '雷子倒在雕像的台阶下。九爷站在一旁，很久没有说话。'),
        d('jiu', '……原来是他。当年最后碰过你爸的人，是雷子。'),
        d('jiu', '但雷子只是枪。握枪的人，从来都不是我。'),
        d('you', '白鹭是谁？'),
        d('jiu', '二十年前那批货，不是烟酒。是白鹭从省博物馆里运出去的文物。我只是替他看码头的人。'),
        d('jiu', '白鹭的老板叫沈白鹭，现在是白鹭集团的董事长。上半本账记的是九码头，下半本记的是白鹭。'),
        d('phone', '小满：老K把账本解开了！里面有三处地点，还有一张底片！快回网咖！'),
        d('chen', '（电话）回来吧。粉还热着。'),
      ], {
        after: function () {
          api().removeNpc('jiu');
          api().giveMoney(3000);
          api().notify('第一幕完结 · +$3000 · 新目标：回星城网咖', '#7dffb2');
        },
      }),
    ],
  });

  // ═══════════════════ 第二幕 · 白鹭 ═══════════════════

  // ───────── 第六章 · 网咖里的黑客 ─────────
  CH.push({
    kicker: 'ACT II · CHAPTER 6', tag: '第六章', title: '第六章 · 网咖里的黑客', sub: '岳麓山 · 爱晚亭的铁盒',
    steps: [
      sGoto('回星城网咖找小满和老K', function () { return doorPos('netcafe'); }, 5.5, { sub: '走到门口按 E 进入' }),
      sInside('走进星城网咖', 'netcafe', {
        mark: function () { return doorPos('netcafe'); },
        enter: function () { netcafeCast(); },
      }),
      sNpc('听老K拆解账本', 'k', [
        d('k', '上半本账我拆开了：九码头的走私流水，1997 到 1998。夹层里那半张残页，是白鹭的暗账。'),
        d('k', '文物、买家、船期，最后一笔停在 1998 年 11 月 7 日。'),
        d('you', '白鹭是谁？'),
        d('k', '白鹭集团，明面上做地产和物流。老板沈白鹭，去年还给博物馆捐过一栋楼。'),
        d('man', '老K查到，当年交接货的地方在岳麓山爱晚亭。树下埋着一个铁盒，里面有一卷磁带和半张底片。'),
        d('k', '沈白鹭的人也在找那个铁盒。你先到，就是你的。'),
      ], { after: function () { api().notify('新目标：去岳麓山爱晚亭找铁盒', '#ffe08a'); } }),
      sGoto('去岳麓山爱晚亭找当年的铁盒', function () { return spot('aiwan'); }, 6.5, {
        sub: '路远，按 F 上车 · 沿橘子洲大桥过江',
        arrive: function (p) {
          npcAt('she', p, 'RPM_Male_03_B', 'idle-foldarms', 2.0, 1.4);
          api().notify('亭子后面有人影晃了一下……', '#ff8b6b');
        },
      }),
      sNpc('和蛇皮对峙', 'she', [
        d('she', '九爷倒了，九码头现在我说了算。'),
        d('she', '铁盒交出来。我数三下。'),
        d('you', '你给沈白鹭跑腿，他知道你这么卖命吗？'),
        d('she', '……你懂什么。上！'),
      ], { after: function () { api().removeNpc('she'); } }),
      sWaves('击退蛇皮和九码头的打手', [
        { n: 3, notify: '蛇皮的人冲了上来！' },
        { n: 3, notify: '石阶下面又围上来几个人！' },
      ], { sub: '石阶和亭柱可以做掩体' }),
      sTalk('', [
        d('nar', '蛇皮捂着肩膀退进林子，转眼没了影。'),
        d('nar', '你在爱晚亭后的老树下挖出铁盒：一卷磁带，半张底片，还有一张纸条——“阿海，留着它。”'),
      ], { after: function () { api().giveMoney(400); api().notify('获得：磁带 + 半张底片 · +$400', '#7dffb2'); } }),
      sGoto('带磁带回星城网咖找老K', function () { return doorPos('netcafe'); }, 5.5, { sub: '路远按 F 上车 · 走到门口按 E 进入' }),
      sInside('走进星城网咖', 'netcafe', {
        mark: function () { return doorPos('netcafe'); },
        enter: function () { netcafeCast(); },
      }),
      sNpc('让老K播放磁带', 'k', [
        d('nar', '磁带转动，沙沙的底噪里，传出一个陌生的男声：“……白鹭号的底舱，下周三凌晨，老地方。”'),
        d('k', '这声音是沈白鹭。底片我洗出来了——白鹭号游船，顶层甲板。'),
        d('k', '下周三凌晨两点，沈白鹭在火车站货运场有一批货要出境。'),
        d('man', '我去楼下买碗宵夜，你们慢慢看。'),
        d('nar', '小满推门出去。门上的风铃响了两声，又安静下来。'),
      ], { after: function () { api().removeNpc('man'); api().removeNpc('k'); } }),
      sTalk('', [
        d('phone', '老K：……等等。小满出去快半小时了，电话也打不通。'),
        d('nar', '窗外，一辆黑色面包车正拐出解放西路口，尾灯一闪，没了踪影。'),
      ], {}),
    ],
  });

  // ───────── 第七章 · 摩天轮下的绑票 ─────────
  CH.push({
    kicker: 'ACT II · CHAPTER 7', tag: '第七章', title: '第七章 · 摩天轮下的绑票', sub: '贺龙体育场 · 长沙摩天轮',
    steps: [
      sTalk('', [
        d('phone', '老K：小满被蛇皮的人带走了！他让你今晚十二点去贺龙体育场后门，拿账本和磁带换人。'),
        d('phone', '蛇皮：一个人来。多带一个人，就等着给她收尸。'),
        d('you', '……'),
      ], {}),
      sGoto('去贺龙体育场后门赴约', function () { return spot('helong'); }, 7, {
        sub: '路远，按 F 上车 · 小心有埋伏',
        arrive: function (p) {
          npcAt('she', p, 'RPM_Male_03_B', 'idle-foldarms', 2.2, 1.2);
          api().spawnGang(p.x, p.z, 2, {});
          api().notify('后门阴影里有人影在动……', '#ff8b6b');
        },
      }),
      sNpc('和蛇皮对峙', 'she', [
        d('she', '东西带了吗？'),
        d('you', '人呢？'),
        d('she', '先把东西给我。……算了，沈先生说了，你今天走不出这条街。上！'),
      ], { after: function () { api().removeNpc('she'); } }),
      sFight('击退埋伏的打手', { already: true, sub: '击倒所有打手' }),
      sTalk('', [
        d('nar', '打手倒了一地，蛇皮却不见了。'),
        d('phone', '老K：他往摩天轮那边跑了！小满就在摩天轮下面的控制室里！'),
      ], {}),
      sTimed('冲去长沙摩天轮救小满', function () { return spot('motianlun'); }, 6.5, 100, {
        live: '限时冲到摩天轮下',
        timeout: '超时了！蛇皮要撕票，快！',
        arrive: function (p) {
          npcAt('man', p, 'RPM_Female_02', 'idle-foldarms', 2.0, 1.4);
          npcAt('she', p, 'RPM_Male_03_B', 'idle', -2.0, 1.2);
        },
      }),
      sNpc('和蛇皮做个了断', 'she', [
        d('she', '别过来！……我手里有人质！'),
        d('man', '别听他放屁，绳子是松的。'),
        d('she', '沈白鹭把我当狗使了八年！那批货出了事，他第一个要灭口的就是我！'),
        d('she', '你放我一马，我把火车站那批货的底细全告诉你。'),
      ], {}),
      sChoice('怎么处置蛇皮？', [
        d('nar', '蛇皮瘫坐在摩天轮的控制台前，手里的刀当啷一声掉在地上。'),
      ], [
        {
          label: '放他走，让他当污点证人',
          lines: [
            d('you', '滚。别让我再看见你。'),
            d('she', '……火车站货运场，站长室里有货单。沈白鹭下周三走货。我说到做到。'),
            d('nar', '蛇皮连滚带爬钻进人群，很快消失在解放西的霓虹里。'),
          ],
          after: function () { S.flags.sheFree = true; api().giveMoney(500); api().notify('蛇皮逃走了 · 他承诺在火车站接应你 · +$500', '#9fe8ff'); },
        },
        {
          label: '把他交给警察',
          lines: [
            d('you', '周队，人我替你留住了。'),
            d('nar', '警笛声由远及近。蛇皮被带上警车时，回头看了你一眼，什么都没说。'),
          ],
          after: function () { S.flags.sheCaught = true; api().giveMoney(1000); api().notify('蛇皮被警方带走 · 获得 $1000 赏金', '#7dffb2'); },
        },
      ], { prompt: '放他走，还是交给警察？', after: function () { api().removeNpc('she'); } }),
      sTalk('', [
        d('man', '……吓死我了。'),
        d('man', '不过我在控制室听见蛇皮打电话，他说沈白鹭下周三要在火车站货运场走一批货，货单锁在站长室。'),
        d('man', '你救了我一命，这事我跟你干到底。'),
        d('phone', '老K：你们两个都没事吧？刚才摩天轮的动静，整条解放西都看见了。'),
      ], { after: function () { api().removeNpc('man'); api().notify('新目标：去长沙火车站货运场', '#ffe08a'); } }),
      sWanted('摩天轮保安报了警！甩掉警察', { n: 2, sub: '远离警车与警察，热度降下来通缉就会消除', notify: '摩天轮保安报了警！带着小满先离开这儿' }),
      sTalk('', [
        d('phone', '老K：甩掉了？好。我查到了货运场的班次表——下周三凌晨两点，白鹭号的货柜从火车站发车。'),
        d('phone', '老K：货单在站长室，那里现在全是沈白鹭的人。'),
      ], { after: function () { api().notify('新目标：去长沙火车站货运场', '#ffe08a'); } }),
    ],
  });

  // ───────── 第八章 · 火车站货运场 ─────────
  CH.push({
    kicker: 'ACT II · CHAPTER 8', tag: '第八章', title: '第八章 · 火车站货运场', sub: '货单 · 警报 · 刑警周平',
    steps: [
      sGoto('去长沙火车站货运场', function () { return spot('huochezhan'); }, 7, {
        sub: '路远，按 F 上车 · 火车站人多眼杂，带上枪',
        arrive: function (p) { npcAt('zhou', p, 'RPM_Male_04', 'idle-foldarms', 2.2, 1.2); },
      }),
      sNpc('和突然出现的刑警搭话', 'zhou', [
        d('zhou', '市局刑侦，周平。你就是陈叔说的那个孩子？'),
        d('zhou', '白鹭集团我盯了三年，每次都在证据到手前一步被掐断。'),
        d('zhou', '货单在站长室。我能在外面替你拦住巡警十分钟。拿到东西，从货运场后门走。'),
        d('you', '我凭什么信你？'),
        d('zhou', '凭你爸当年那桩案子的卷宗上，还愿意翻的人只剩我一个。'),
      ], { after: function () { api().notify('周队会在外面接应 · 快去站长室', '#9fe8ff'); } }),
      sGoto('摸进货运场月台，去站长室找货单', function () { return spot('huochezhan2'); }, 6.5, {
        sub: '小心月台上的看守',
        arrive: function () { api().notify('站长室的电子锁要几分钟才能解开——顶住看守！', '#ff8b6b'); },
      }),
      sSurvive('守住站长室，等老K远程解锁', 25, {
        n: 3, max: 4,
        live: '顶住看守',
        notify: '看守冲了上来！撑住！',
        wave: '又有看守从月台那头围了上来！',
        done: function () { api().notify('电子锁开了！', '#7dffb2'); },
      }),
      sTalk('', [
        d('nar', '站长室的门咔哒一声开了。货单就压在玻璃板底下：白鹭集团 · 工艺品一批 · 目的地：境外 · 发货人：沈白鹭。'),
        d('nar', '你刚把货单塞进怀里，墙上的警报器突然红了。'),
      ], { after: function () { api().giveMoney(500); api().notify('获得：货运单 · +$500', '#7dffb2'); } }),
      sWanted('警报响了！甩掉车站警察', { n: 2, sub: '从货运场后门走，周队会替你拖住一部分警察', notify: '警报响了！快从后门撤' }),
      sTalk('', [
        d('phone', '老K：货单我看到了——什么工艺品，箱子里装的是当年从省博物馆流出去的那批东西！'),
        d('phone', '老K：还有，陈叔的粉面馆今天没开门。门上贴了张字条：“白鹭请我喝茶，勿念。”'),
        d('phone', '小满：陈叔被他们带走了！我查了沈白鹭名下的车，最后出现在湘江风光带的白鹭公馆！'),
      ], { after: function () { api().notify('新目标：去湘江风光带救陈叔', '#ffe08a'); } }),
    ],
  });

  // ───────── 第九章 · 白鹭公馆 ─────────
  CH.push({
    kicker: 'ACT II · CHAPTER 9', tag: '第九章', title: '第九章 · 白鹭公馆', sub: '陈叔 · 周队 · 九爷的铁盒',
    steps: [
      sGoto('去湘江风光带的白鹭公馆救陈叔', function () { return spot('xiangjiang'); }, 7, {
        sub: '路远，按 F 上车 · 公馆里全是沈白鹭的人',
        arrive: function (p) { api().spawnGang(p.x, p.z, 3, {}); api().notify('公馆的保镖冲了出来！', '#ff8b6b'); },
      }),
      sWaves('击倒白鹭公馆的保镖', [
        { n: 3, notify: '保镖冲了上来！' },
        { n: 3, notify: '公馆二楼又下来几个人！' },
      ], { sub: '花坛和廊柱可以做掩体' }),
      sTalk('', [
        d('nar', '你在公馆后院的茶室里找到了陈叔。他坐在藤椅上，面前的茶还冒着热气。'),
        d('chen', '来了？坐。他们没为难我，就是让我给你带句话。'),
        d('chen', '明晚十点，橘子洲头，白鹭号游船。沈白鹭要你带着账本和磁带上船。'),
        d('chen', '他说，一个人来。'),
        d('you', '那就不去。'),
        d('chen', '……账本下半本在他手里。你不去，你爸的名字就永远只是一行“失足落水”。'),
      ], {}),
      sChoice('怎么走下一步？', [
        d('nar', '陈叔把茶碗推到一边，看着你。'),
      ], [
        {
          label: '交给周队，让警察收网',
          lines: [
            d('you', '我不去送死。东西交给周队，让警察在江边等着。'),
            d('phone', '周队：好。明晚我带人在橘子洲大桥下设伏，但船上得有人接应——只能是你。'),
            d('chen', '……长大了。'),
          ],
          after: function () { S.flags.policeBackup = true; api().notify('已通知周队 · 明晚江边会有埋伏', '#9fe8ff'); },
        },
        {
          label: '自己去，亲手了结',
          lines: [
            d('you', '这是我的家事。我自己去。'),
            d('chen', '你跟你爸一个犟脾气。'),
            d('phone', '小满：那我陪你去。别劝我，我已经在网咖门口了。'),
          ],
          after: function () { S.flags.policeBackup = false; api().notify('决定独自赴约 · 小满会陪着你', '#ffe08a'); },
        },
      ], { prompt: '交给警察，还是自己去？' }),
      sTalk('', [
        d('chen', '去准备吧。老K在网咖等你，他说有东西要给你。'),
        d('chen', '还有——九爷托人送来一个铁盒，放在太平街旧码头的老地方。他说，这回换他送你一程。'),
      ], { after: function () { api().removeNpc('chen'); } }),
      sGoto('去星城网咖找老K拿装备', function () { return doorPos('netcafe'); }, 5.5, { sub: '走到门口按 E 进入' }),
      sInside('走进星城网咖', 'netcafe', {
        mark: function () { return doorPos('netcafe'); },
        enter: function () { netcafeCast(); },
      }),
      sNpc('从老K手里接过装备', 'k', [
        d('k', '来了。东西都在这儿。'),
        d('k', '冲锋枪，满弹匣；防弹衣，我托人从武装国度顺的。'),
        d('k', '账本和磁带，我复制了三份。一份发给了周队，一份存在云端，还有一份……在你自己兜里。'),
        d('k', '要是明晚你没回来，我就把三份一起公开。'),
        d('man', '九爷的铁盒在太平街旧码头，第三根缆桩下面。'),
      ], {
        after: function () {
          api().removeNpc('man'); api().removeNpc('k');
          api().giveWeapon('smg', 3, 120); api().heal(100);
          api().notify('获得：冲锋枪 + 120 发子弹 · 体力回满', '#ffd166');
        },
      }),
      sGoto('去太平街旧码头取九爷留下的铁盒', function () { return spot('taiping'); }, 6.5, { sub: '第三根缆桩下面' }),
      sTalk('', [
        d('nar', '铁盒里是一把老式霰弹枪、一盒霰弹，还有一张泛黄的旧船票。'),
        d('nar', '船票背面是九爷的字迹：“阿海，这回换我送你一程。”'),
        d('phone', '小满：东西拿到了吗？明晚十点，橘子洲头。我等你。'),
      ], {
        after: function () {
          api().giveWeapon('shotgun', 6, 24); api().giveMoney(1000);
          api().notify('获得：霰弹枪 + 24 发霰弹 · +$1000', '#7dffb2');
        },
      }),
    ],
  });

  // ═══════════════════ 第三幕 · 白鹭之夜 ═══════════════════

  // ───────── 第十章 · 白鹭之夜 ─────────
  CH.push({
    kicker: 'ACT III · CHAPTER 10', tag: '第十章', title: '第十章 · 白鹭之夜', sub: '橘子洲头 · 白鹭号游船',
    steps: [
      sGoto('去星城网咖和小满、老K碰头', function () { return doorPos('netcafe'); }, 5.5, { sub: '走到门口按 E 进入' }),
      sInside('走进星城网咖', 'netcafe', {
        mark: function () { return doorPos('netcafe'); },
        enter: function () { netcafeCast(); },
      }),
      sNpc('和小满、老K道别', 'man', [
        d('man', '都准备好了？'),
        d('k', '船十点靠岸，白鹭号，三层甲板。沈白鹭习惯在顶层等他的人。'),
        d('man', '我跟你一起去。'),
        d('you', '你在岸上等我。放烟花的时候，我就回来了。'),
        d('man', '……那你可别骗我。'),
        d('k', '喂，别搞得跟生离死别一样。零点之前，我在这儿等你们吃粉。'),
      ], { after: function () { api().notify('新目标：去橘子洲头赴约', '#ffe08a'); } }),
      sGoto('去橘子洲头赴约（白鹭号游船）', function () { return spot('juzi'); }, 8, {
        sub: '路远，按 F 上车 · 今晚把二十年的账算清',
        arrive: function (p) { npcAt('shen', p, 'RPM_Male_06_G', 'idle-foldarms', 2.4, 1.2); },
      }),
      sNpc('听沈白鹭把话说完', 'shen', [
        d('shen', '你跟你父亲长得真像。尤其是眼睛，都不肯低头。'),
        d('you', '二十年前那批货，是你运的。'),
        d('shen', '是我。那年头，一船货能换半座城的地皮。你父亲看见的，不只是货，是白鹭号底舱里的东西。'),
        d('shen', '我本来只想给他一笔钱。是雷子动的手，年轻人，做事不知道轻重。'),
        d('you', '账本下半本呢？'),
        d('shen', '你手里那半本，记的是九码头。下半本记的是白鹭——它从来不在纸上，在船上，在今晚的货柜里。'),
        d('shen', '把账本和磁带留下，你可以带着陈叔的粉面馆好好活着。或者……今晚谁也别想离开洲头。'),
      ], { after: function () { api().removeNpc('shen'); } }),
      sWaves('击退白鹭的保镖', [
        { n: 3, notify: '白鹭的保镖冲了上来！' },
        { n: 4, boss: true, notify: '沈白鹭的贴身保镖拔了枪！' },
        { n: 3, notify: '甲板上又冲下来一队人！' },
      ], { sub: '多阶段战斗 · 利用雕像和台阶做掩体 · 留意小地图红点' }),
      sTalk('', function () {
        const lines = [ d('nar', '最后一个保镖倒在台阶下。沈白鹭站在江风里，整了整领口。') ];
        if (S.flags.policeBackup) {
          lines.push(d('zhou', '周队：市局！所有人不许动！'));
          lines.push(d('nar', '十几辆警车从橘子洲大桥方向呼啸而至，红蓝灯光映在江面上。'));
        } else {
          lines.push(d('nar', '警笛声由远及近，十几辆警车把橘子洲头围得水泄不通。'));
          lines.push(d('zhou', '周队：老K把东西发给了我。我说过，我盯了白鹭三年。'));
        }
        lines.push(d('shen', '……二十年前的那一船，到底还是靠了岸。'));
        lines.push(d('nar', '周队从沈白鹭的公文包里搜出一本黑色封皮的账册——下半本。'));
        lines.push(d('zhou', '周队：白鹭集团今晚正式立案调查。账本、磁带、货运单，一样都不少。'));
        lines.push(d('nar', '江风很大。你把那本牛皮账本放在台阶上，划着了火柴。'));
        lines.push(d('nar', '纸灰被风卷起来的时候，第一朵烟花在湘江上空炸开。'));
        lines.push(d('phone', '陈叔：回来吧。粉还热着。'));
        return lines;
      }, {
        after: function () {
          api().removeNpc('zhou');
          api().giveMoney(8000);
          if (api().faceTo) api().faceTo(-1830, 1600);
          api().fireworks();
          api().notify('主线完结 · 白鹭集团覆灭 · 获得 $8000', '#7dffb2');
        },
      }),
      sTalk('', [
        d('phone', '小满：看到烟花了吗？我在网咖楼顶，全看见了。'),
        d('phone', '老K：行了行了，回来吃粉。我请客。'),
        d('nar', '江面上，白鹭号的灯一盏一盏熄灭。湘江旧渡的故事结束了——但另一张船票，才刚刚开始。'),
      ], { after: function () { api().notify('第二季「新船票」筹备中 · 自由模式已解锁', '#ffd166'); } }),
    ],
  });

  // ───────── 尾声 · 自由模式 ─────────
  CH.push({
    kicker: 'EPILOGUE', tag: '尾声', title: '尾声 · 烟花落尽之后', sub: '湘江旧渡，到此为止',
    free: true,
    freeText: '主线完结 · 自由模式：跑差事、看烟花、逛长沙',
    freeSub: '按 G 可随时放橘子洲烟花 · 随机差事已恢复 · 第二季「新船票」筹备中',
    onEnter: function () { api().notify('主线完结！随机差事已恢复，按 G 可放橘子洲烟花', '#ffd166'); },
  });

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
      S.done = true;
      api().hideMarker();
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
      closeDlgNow();
      clearTimeout(cardTimer);
      S.started = true; S.done = false; S.ci = -1; S.si = 0; S.pos = {}; S.dlg = null; S.dlgDone = false; S.mk = null; S.lastObj = ''; S.flags = {};
      enterChapter(0);
    },
    // 存档恢复：直接回到指定章节，或进入尾声自由模式
    resume: function (st) {
      closeDlgNow();
      clearTimeout(cardTimer);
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
      S.started = false; S.done = false; S.ci = 0; S.si = 0; S.pos = {}; S.mk = null; S.objText = ''; S.objSub = ''; S.chapterTag = ''; S.distTxt = ''; S.lastObj = ''; S.flags = {};
      clearTimeout(cardTimer);
      const cc = $('chapterCard'); if (cc) cc.classList.add('hidden');
      const bar = $('storyBar'); if (bar) bar.classList.add('hidden');
      const de = $('storyDist'); if (de) de.textContent = '';
      if (api()) api().hideMarker();
    },
    update: function (dt) {
      if (!S.started) return;
      if (api() && api().syncNpcs) api().syncNpcs();
      if (S.dlg) return;
      if (S.done) return;
      const ch = CH[S.ci], st = ch && ch.steps && ch.steps[S.si];
      if (!st) return;
      S.stepT += dt;
      if (st.tick && st.tick(dt)) {
        if (S.dlg) return;          // 本步 tick 里开启了新对话
        advanceStep();
        return;
      }
      // 目标距离提示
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
    // 调试 / 自动测试：直接跳到第 ci 章
    _jump: function (ci) { closeDlgNow(); if (ci >= 0 && ci < CH.length) enterChapter(ci); },
  };

  // 对话推进：点击对话框任意处
  function bindDlg() {
    const el = $('dlg');
    if (!el) return;
    el.addEventListener('mousedown', function (e) { e.preventDefault(); advance(); });
    el.addEventListener('touchstart', function (e) { e.preventDefault(); advance(); }, { passive: false });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindDlg); else bindDlg();
})(window.NC = window.NC || {});

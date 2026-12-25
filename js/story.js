/* 星城 3D — 主线剧情「湘江旧渡」
 * 章节 / 步骤状态机：走到标记点、进入店铺与 NPC 对话、击退九码头打手、甩掉警察、橘子洲头看烟花。
 * 通过 NC.StoryAPI（main.js 注册）与游戏世界交互，不直接依赖 main.js 内部变量。 */
(function (NC) {
  'use strict';
  const $ = function (id) { return document.getElementById(id); };
  const api = function () { return NC.StoryAPI; };

  const S = {
    started: false, done: false, ci: 0, si: 0, stepT: 0,
    dlg: null, dlgDone: false, mk: null, pos: {}, objText: '', objSub: '', lastObj: '', chapterTag: '', distTxt: '',
  };
  let cardTimer = 0;

  // ============================================================ 对话系统
  const SPEAKERS = {
    chen: { name: '陈叔', role: '老长沙粉面馆', color: '#ffc24a' },
    man: { name: '小满', role: '星城网咖', color: '#b18cff' },
    jiu: { name: '九爷', role: '九码头', color: '#ff6b7a' },
    lei: { name: '雷子', role: '九码头 · 打手', color: '#ff8b4a' },
    you: { name: '你', role: '', color: '#7dffb2' },
    phone: { name: '电话', role: '', color: '#8be9ff' },
    nar: { name: '', role: '', color: '#cfe3ff' },
  };
  function d(who, text) { return { who: who, text: text }; }

  function openDialog(lines, onDone) {
    if (!lines || !lines.length) { S.dlgDone = true; if (onDone) onDone(); return; }
    S.dlg = { lines: lines, i: 0, onDone: onDone };
    if (api()) api().setDialog(true);
    renderLine();
    const el = $('dlg'); if (el) el.classList.remove('hidden');
    if (NC.audio && NC.audio.ui) NC.audio.ui();
  }
  function renderLine() {
    const dl = S.dlg; if (!dl) return;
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
  function advance() {
    const dl = S.dlg; if (!dl) return;
    dl.i++;
    if (dl.i >= dl.lines.length) {
      const cb = dl.onDone;
      S.dlg = null; S.dlgDone = true;
      const el = $('dlg'); if (el) el.classList.add('hidden');
      if (api()) api().setDialog(false);
      if (cb) { try { cb(); } catch (e) { console.error(e); } }
    } else { renderLine(); if (NC.audio && NC.audio.ui) NC.audio.ui(); }
  }
  function closeDlgNow() {
    S.dlg = null;
    const el = $('dlg'); if (el) el.classList.add('hidden');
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
  function setTag(tag) {
    S.chapterTag = tag || '';
    const t = $('storyCh'); if (t) t.textContent = tag || '';
  }

  // ============================================================ 步骤工厂
  // ① 对话（可同时带目标标记与到达判定）
  function sTalk(text, lines, o) {
    o = o || {};
    return {
      t: text, sub: o.sub,
      enter: function () {
        S.mk = o.mark ? o.mark() : null;
        if (S.mk) api().marker(S.mk.x, S.mk.z, o.color === undefined ? 0xffc24a : o.color);
        if (o.enter) o.enter(S.mk);
        if (lines && lines.length) openDialog(lines, function () { S.dlgDone = true; if (o.after) o.after(); });
        else S.dlgDone = true;
      },
      tick: function () {
        if (lines && lines.length && !S.dlgDone) return false;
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
      t: text, sub: o.sub,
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
  // ③ 进入某类店铺（室内）
  function sInside(text, kind, o) {
    o = o || {};
    return {
      t: text, sub: o.sub,
      enter: function () { if (o.mark) { S.mk = o.mark(); api().marker(S.mk.x, S.mk.z, 0xffc24a); } if (o.enter) o.enter(); },
      tick: function () { return api().insideKind() === kind; },
      leave: function () { api().hideMarker(); if (o.leave) o.leave(); },
    };
  }
  // ④ 离开室内
  function sOutside(text, o) {
    o = o || {};
    return {
      t: text, sub: o.sub,
      enter: function () { if (o.enter) o.enter(); },
      tick: function () { return !api().insideCell(); },
      leave: function () { if (o.leave) o.leave(); },
    };
  }
  // ⑤ 走近 NPC 触发对话
  function sNpc(text, npcId, lines, o) {
    o = o || {};
    return {
      t: text, sub: o.sub,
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
          openDialog(lines, function () { S.dlgDone = true; if (o.after) o.after(); });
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
      t: text, sub: o.sub || '击倒所有打手',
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
  // ⑦ 被通缉 → 甩掉警察
  function sWanted(text, o) {
    o = o || {};
    return {
      t: text, sub: o.sub,
      enter: function () { if (o.enter) o.enter(); api().addWanted(o.n || 2); api().notify(o.notify || '有人报警了！甩掉警察！', '#ff8b6b'); },
      tick: function () { return api().wanted() === 0; },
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

  // ============================================================ 章节数据
  const CH = [];

  // ───────── 序章 · 回到长沙 ─────────
  CH.push({
    kicker: 'CHAPTER 0', tag: '序章', title: '序章 · 回到长沙', sub: '一张旧船票，一碗热粉',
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
    kicker: 'CHAPTER 1', tag: '第一章', title: '第一章 · 第一单', sub: '国金中心，小满',
    steps: [
      sOutside('带着货箱离开粉面馆', { sub: '走到门口按 E 离开' }),
      sGoto('把货箱送到国金中心南门广场（小满在等）', function () { return spot('guojin'); }, 6.5, {
        sub: '国金中心进不去，小满在「长沙国金中心」大屏下的广场 · 路远可路边按 F 上车',
        arrive: function (p) { npcAt('man', p, 'Female_Adult_13', 'idle-phone', 1.8, 1.4); },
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
        enter: function () { npcInCell('man', 'netcafe', 3.2, 0.4, 'Female_Adult_13', 'idle-foldarms'); },
      }),
      sNpc('听小满说陈叔的事', 'man', [
        d('man', '二十年前，你爸和陈叔在湘江上摆渡。'),
        d('man', '那年冬天，九码头在船上卸走私货，被你爸撞见了。没过几天，你爸就“失足”掉进了湘江。'),
        d('man', '陈叔不敢报案。他手里留着一本九码头的旧账本，一藏就是二十年。'),
        d('you', '账本在哪？'),
        d('man', '陈叔把账本拆成了三份，藏在城里三个地方。三张旧船票，拼在一起才是答案。'),
        d('man', '黄兴广场的老樟树、天心阁的城墙根、杜甫江阁的渡口——去把三张票找回来。九码头的人也在找，小心点。'),
      ], {
        after: function () { api().removeNpc('man'); api().notify('新目标：找回三张旧船票', '#ffe08a'); },
      }),
    ],
  });

  // ───────── 第二章 · 三张旧船票 ─────────
  CH.push({
    kicker: 'CHAPTER 2', tag: '第二章', title: '第二章 · 三张旧船票', sub: '黄兴广场 · 天心阁 · 杜甫江阁',
    steps: [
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
    kicker: 'CHAPTER 3', tag: '第三章', title: '第三章 · 太平街的旧码头', sub: '九码头会所',
    steps: [
      sTalk('', [
        d('man', '三张拼起来是暗号——“太平街，旧码头，第三根缆桩”。'),
        d('nar', '小满骑着电动车赶来，把一个沉甸甸的油布包塞到你手里。'),
        d('man', '陈叔说：“别逞强，活着回来吃粉。”'),
        d('nar', '油布包里是一把保养得很好的老式霰弹枪，和 24 发霰弹。'),
      ], {
        after: function () {
          api().giveWeapon('shotgun', 6, 24);
          api().notify('获得：老式霰弹枪 + 24 发霰弹（按 4 切换）', '#ffd166');
        },
      }),
      sGoto('去太平街的旧码头（九码头会所）', function () { return spot('taiping'); }, 6.5, {
        sub: '九爷就在那里',
        arrive: function (p) {
          npcAt('jiu', p, 'Business_Male_03', 'idle-foldarms', 2.2, 1.0);
          npcAt('lei', p, 'Male_Adult_13', 'idle', -2.4, 1.8);
        },
      }),
      sNpc('和九爷对质', 'jiu', [
        d('jiu', '陈年旧事，也值得你们翻出来？'),
        d('jiu', '你爸当年要是识相，也不至于掉进湘江。'),
        d('you', '是你把他推下去的。'),
        d('jiu', '账本交出来，我给你们父子留个全尸。'),
        d('lei', '九爷，跟一个毛头小子废什么话——上！'),
      ], { after: function () { api().removeNpc('jiu'); api().removeNpc('lei'); } }),
      sFight('击倒雷子和九码头的打手', { n: 3, boss: true, sub: '霰弹枪近距离威力最大（按 4 切换）· 留意小地图上的红点', notify: '雷子带着打手冲了上来！' }),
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
    kicker: 'CHAPTER 4', tag: '第四章', title: '第四章 · 湘江夜渡', sub: '二十年前的那个雾夜',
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
        d('chen', '账本你拿着。交给警察，还是烧了，你自己决定。'),
      ], { after: function () { api().removeNpc('chen'); } }),
      sWanted('有人报警了！甩掉警察', { n: 2, sub: '远离警车与警察，热度降下来通缉就会消除', notify: '有人报警了！甩掉警察，别让账本落到别人手里' }),
      sTalk('', [
        d('phone', '陈叔：甩掉了？好。'),
        d('chen', '今晚十点，九爷约你在橘子洲头做个了断。他说，要把当年的真相当面讲清楚。'),
        d('chen', '……小心雷子。那小子，没那么容易倒下。'),
      ], { after: function () { api().notify('新目标：开车去橘子洲头', '#ffe08a'); } }),
    ],
  });

  // ───────── 第五章 · 橘子洲头 ─────────
  CH.push({
    kicker: 'CHAPTER 5', tag: '第五章', title: '第五章 · 橘子洲头', sub: '今晚把账算清',
    steps: [
      sGoto('开车去橘子洲头（青年毛泽东雕像下）', function () { return spot('juzi'); }, 9, {
        sub: '找到橘子洲大桥，一路开到洲头',
        arrive: function (p) { npcAt('jiu', p, 'Business_Male_03', 'idle-foldarms', 2.4, 1.2); },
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
      sFight('击倒雷子和他的打手', { n: 4, boss: true, sub: '打不过就绕着雕像跑，逐个击破', notify: '雷子一伙扑了上来！' }),
      sTalk('', [
        d('nar', '雷子倒在雕像的台阶下。九爷站在一旁，很久没有说话。'),
        d('jiu', '……原来是他。当年最后碰过你爸的人，是雷子。'),
        d('jiu', '这笔账，我认。要多少，开个价。'),
        d('chen', '（电话）够了。二十年的账，今天清了。'),
        d('nar', '江风很大。你把那本牛皮账本放在台阶上，划着了火柴。'),
        d('nar', '纸灰被风卷起来的时候，第一朵烟花在湘江上空炸开。'),
        d('chen', '（电话）回来吧。粉还热着。'),
      ], {
        after: function () {
          api().removeNpc('jiu');
          api().giveMoney(5000);
          if (api().faceTo) api().faceTo(-1830, 1600);
          api().fireworks();
          api().notify('主线完结 · 获得 $5000', '#7dffb2');
        },
      }),
    ],
  });

  // ───────── 尾声 · 自由模式 ─────────
  CH.push({
    kicker: 'EPILOGUE', tag: '尾声', title: '尾声 · 烟花落尽之后', sub: '湘江旧渡，到此为止',
    free: true,
    freeText: '主线完结 · 自由模式：跑差事、看烟花、逛长沙',
    freeSub: '按 G 可随时放橘子洲烟花 · 随机差事已恢复',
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
      S.started = true; S.done = false; S.ci = -1; S.si = 0; S.pos = {}; S.dlg = null; S.dlgDone = false; S.mk = null; S.lastObj = '';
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
        enterChapter(Math.max(0, (st && st.ci) || 0));
      }
    },
    reset: function () {
      closeDlgNow();
      S.started = false; S.done = false; S.ci = 0; S.si = 0; S.pos = {}; S.mk = null; S.objText = ''; S.objSub = ''; S.chapterTag = ''; S.distTxt = ''; S.lastObj = '';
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

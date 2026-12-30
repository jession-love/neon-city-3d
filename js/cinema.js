/* ============================================================
   cinema.js — 电影化演出
   黑边 / 顶部字幕 / 全屏标题卡 / 黑场与闪白 / 慢动作 / 记忆滤镜 /
   镜头预设（主角环绕、低机位英雄镜头、远景、仰拍天空）/ 片尾字幕
   由 main.js 在 boot() 中调用 NC.Cinema.init(player, cam, camera) 注入引用。
   ============================================================ */
(function (NC) {
  'use strict';
  const C = {
    timeScale: 1, shotKind: null, shotUntil: 0, shotT0: 0,
  };
  let P = null, CAM = null, CAMERA = null;
  let capT = 0, cardT = 0, slowT = 0, credT = 0, credDone = null;
  const $ = function (id) { return document.getElementById(id); };

  C.init = function (player, cam, camera) { P = player; CAM = cam; CAMERA = camera; };

  C.bars = function (on) { const e = $('cine'); if (e) e.classList.toggle('on', !!on); };

  C.caption = function (text, ms) {
    const e = $('cineCap'); if (!e) return;
    if (!text) { e.classList.add('hidden'); return; }
    e.textContent = text; e.classList.remove('hidden');
    e.style.animation = 'none'; void e.offsetWidth; e.style.animation = '';
    clearTimeout(capT);
    capT = setTimeout(function () { e.classList.add('hidden'); }, ms || 2800);
  };

  C.card = function (kicker, title, sub, ms, cb) {
    const e = $('cineCard'); if (!e) { if (cb) cb(); return; }
    const k = $('cineCardK'), t = $('cineCardT'), s = $('cineCardS');
    if (k) k.textContent = kicker || '';
    if (t) t.textContent = title || '';
    if (s) s.textContent = sub || '';
    e.classList.remove('hidden');
    e.style.animation = 'none';
    e.style.animationDuration = (ms || 3200) + 'ms';
    void e.offsetWidth; e.style.animation = '';
    clearTimeout(cardT);
    cardT = setTimeout(function () { e.classList.add('hidden'); if (cb) cb(); }, ms || 3200);
  };

  C.fade = function (out, ms) {
    const e = $('cineFade'); if (!e) return;
    e.style.transitionDuration = (ms || 600) + 'ms';
    e.style.opacity = out ? '1' : '0';
  };

  C.flash = function (color, ms) {
    const e = $('cineFlash'); if (!e) return;
    e.style.background = color || '#fff';
    e.style.transitionDuration = '60ms';
    e.style.opacity = '1';
    setTimeout(function () { e.style.transitionDuration = (ms || 520) + 'ms'; e.style.opacity = '0'; }, 70);
  };

  C.memory = function (on) { const e = $('cineMemory'); if (e) e.classList.toggle('on', !!on); };

  // 慢动作：只缩放主循环 dt，按真实时间恢复
  C.slow = function (factor, secs) {
    C.timeScale = factor > 0 ? factor : 1;
    clearTimeout(slowT);
    slowT = setTimeout(function () { C.timeScale = 1; }, Math.max(120, (secs || 1.2) * 1000));
  };
  C.resetSlow = function () { clearTimeout(slowT); C.timeScale = 1; };

  C.shot = function (kind, durMs) {
    C.shotKind = kind || null;
    C.shotT0 = performance.now();
    C.shotUntil = durMs ? C.shotT0 + durMs : 0;
  };
  C.clearShot = function () { C.shotKind = null; };

  // 全城反应：星城快讯
  C.news = function (text) {
    if (NC.StoryAPI && NC.StoryAPI.notify) NC.StoryAPI.notify('星城快讯 · ' + text, '#9fe8ff');
  };

  // 镜头预设：每帧由 updateCamera 调用；返回 true 表示接管相机
  C.applyCam = function () {
    if (!C.shotKind || !P || !CAMERA) return false;
    const now = performance.now();
    if (C.shotUntil && now > C.shotUntil) { C.shotKind = null; return false; }
    const t = (now - C.shotT0) / 1000;
    const px = P.x || 0, py = P.y || 0, pz = P.z || 0, a = P.angle || 0;
    const fx = Math.sin(a), fz = Math.cos(a);
    let cx, cy, cz, tx, ty, tz, fov = 52;
    if (C.shotKind === 'front') {
      cx = px + fx * 4.4; cy = py + 1.55; cz = pz + fz * 4.4;
      tx = px; ty = py + 1.42; tz = pz; fov = 48;
    } else if (C.shotKind === 'hero') {
      cx = px + fx * 3.1 + fz * 1.0; cy = py + 0.5; cz = pz + fz * 3.1 - fx * 1.0;
      tx = px; ty = py + 1.6; tz = pz; fov = 42;
    } else if (C.shotKind === 'orbit') {
      const o = t * 0.32 + 0.7;
      cx = px + Math.sin(o) * 5.4; cy = py + 1.75 + Math.sin(t * 0.5) * 0.22; cz = pz + Math.cos(o) * 5.4;
      tx = px; ty = py + 1.35; tz = pz; fov = 46;
    } else if (C.shotKind === 'wide') {
      cx = px + fx * 9 + fz * 4; cy = py + 5.2; cz = pz + fz * 9 - fx * 4;
      tx = px; ty = py + 1.2; tz = pz; fov = 52;
    } else if (C.shotKind === 'sky') {
      cx = px - fx * 3.2; cy = py + 1.1; cz = pz - fz * 3.2;
      tx = px + fx * 7; ty = py + 30; tz = pz + fz * 7; fov = 62;
    } else if (C.shotKind === 'back') {
      cx = px - fx * 4.6; cy = py + 1.95; cz = pz - fz * 4.6;
      tx = px + fx * 8; ty = py + 1.25; tz = pz + fz * 8; fov = 48;
    } else if (C.shotKind === 'side') {
      cx = px + fz * 4.2 + fx * 1.2; cy = py + 1.25; cz = pz - fx * 4.2 + fz * 1.2;
      tx = px; ty = py + 1.35; tz = pz; fov = 44;
    } else return false;
    const gh = NC.groundH ? NC.groundH(cx, cz) : 0;
    if (cy < gh + 0.4) cy = gh + 0.4;
    CAMERA.position.set(cx, cy, cz);
    CAMERA.lookAt(tx, ty, tz);
    if (CAMERA.fov !== fov) { CAMERA.fov = fov; CAMERA.updateProjectionMatrix(); }
    return true;
  };

  // QTE 按键提示：浮在底部黑边之上，显示按键徽标 / 动作 / 剩余秒数
  C.prompt = function (key, text, left) {
    const e = $('cinePrompt'); if (!e) return;
    const k = $('cinePromptK'), t = $('cinePromptT'), tm = $('cinePromptTm');
    if (k) k.textContent = key || 'E';
    if (t) t.textContent = text || '';
    if (tm) tm.textContent = (left !== undefined && left !== null) ? Math.max(0, left).toFixed(1) + 's' : '';
    e.classList.remove('hidden');
  };
  C.hidePrompt = function () { const e = $('cinePrompt'); if (e) e.classList.add('hidden'); };

  // 片尾字幕：从下往上滚动，可点击 / 按 E 跳过
  function finishCredits() {
    const box = $('credits'); if (box) box.classList.add('hidden');
    clearTimeout(credT);
    const f = credDone; credDone = null;
    if (f) f();
  }
  C.credits = function (html, dur, cb) {
    const box = $('credits'), roll = $('creditsRoll'); if (!box || !roll) { if (cb) cb(); return; }
    roll.innerHTML = html || '';
    roll.style.transition = 'none';
    roll.style.top = '100%';
    box.classList.remove('hidden');
    void roll.offsetHeight;
    const h = roll.scrollHeight || 600;
    const d = (dur || 14) * 1000;
    roll.style.transition = 'top ' + (d / 1000) + 's linear';
    roll.style.top = (-(h + 40)) + 'px';
    clearTimeout(credT);
    credDone = cb || null;
    credT = setTimeout(finishCredits, d + 200);
    box.onclick = function () { finishCredits(); };
  };
  C.endCredits = finishCredits;
  C.hideCredits = function () {
    const box = $('credits'); if (box) box.classList.add('hidden');
    clearTimeout(credT); credDone = null;
  };

  // 重置所有演出状态（重开 / 读档 / 回菜单时调用）
  C.reset = function () {
    C.timeScale = 1; clearTimeout(slowT);
    C.shotKind = null; C.shotUntil = 0;
    C.bars(false); C.memory(false); C.fade(false, 200); C.hideCredits(); C.hidePrompt();
    const cap = $('cineCap'); if (cap) cap.classList.add('hidden');
    const card = $('cineCard'); if (card) card.classList.add('hidden');
    const fl = $('cineFlash'); if (fl) fl.style.opacity = '0';
  };

  NC.Cinema = C;
})(window.NC = window.NC || {});

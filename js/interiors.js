/* NEON CITY 3D — 可进入建筑：街边入口门面 + 室内场景（便利店 / 枪店 / 理发店 / 服饰店 / 粉面馆 / 网咖 / 公寓大堂 / 酒吧）
   室内为独立场景单元（远离城区的封闭房间），玩家在门口按 E 进入，室内按 E 与店员交易或离开 */
(function (NC) {
  'use strict';
  const RX = 10, RZ = 7, H = 3.6, FLOOR = 0.035;

  // ============================================================ 贴图工具
  function cnv(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); draw(x, w, h);
    const t = new THREE.CanvasTexture(c);
    try { t.encoding = THREE.sRGBEncoding; } catch (e) {}
    t.anisotropy = 16;
    return t;
  }
  function tileTex(bg, line, alt) {
    return cnv(256, 256, function (x, w, h) {
      const n = 2, s = w / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (alt && ((i + j) & 1)) ? alt : bg; x.fillRect(i * s, j * s, s, s); }
      x.strokeStyle = line; x.lineWidth = 3;
      for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, h); x.moveTo(0, i * s); x.lineTo(w, i * s); x.stroke(); }
    });
  }
  function plankTex(base, dark) {
    return cnv(256, 256, function (x, w, h) {
      const rows = 4, ph = h / rows;
      for (let r = 0; r < rows; r++) {
        x.fillStyle = base; x.fillRect(0, r * ph, w, ph);
        const off = (r * 97) % 160;
        x.fillStyle = dark; x.fillRect(off, r * ph, 3, ph); x.fillRect((off + 128) % w, r * ph, 3, ph); x.fillRect(0, r * ph, w, 2);
        x.globalAlpha = 0.14;
        for (let k = 0; k < 6; k++) x.fillRect(0, r * ph + 5 + k * (ph / 7), w, 1);
        x.globalAlpha = 1;
      }
    });
  }
  function concreteTex(base, dark) {
    return cnv(256, 256, function (x, w, h) {
      x.fillStyle = base; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { x.fillStyle = Math.random() < 0.5 ? dark : '#ffffff'; x.globalAlpha = 0.04 + Math.random() * 0.07; const s = 1 + Math.random() * 3; x.fillRect(Math.random() * w, Math.random() * h, s, s); }
      x.globalAlpha = 0.22; x.strokeStyle = dark; x.lineWidth = 1.2;
      for (let i = 0; i < 4; i++) { x.beginPath(); let px = Math.random() * w, py = Math.random() * h; x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (Math.random() - 0.5) * 50; py += (Math.random() - 0.5) * 50; x.lineTo(px, py); } x.stroke(); }
      x.globalAlpha = 1;
    });
  }
  function marbleTex(base, vein) {
    return cnv(256, 256, function (x, w, h) {
      x.fillStyle = base; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 24; i++) {
        x.strokeStyle = vein; x.globalAlpha = 0.08 + Math.random() * 0.14; x.lineWidth = 1 + Math.random() * 2.4;
        x.beginPath(); let px = Math.random() * w, py = Math.random() * h; x.moveTo(px, py);
        for (let k = 0; k < 5; k++) { px += (Math.random() - 0.35) * 60; py += (Math.random() - 0.5) * 46; x.lineTo(px, py); }
        x.stroke();
      }
      x.globalAlpha = 1; x.strokeStyle = 'rgba(0,0,0,0.16)'; x.lineWidth = 2;
      for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, h); x.moveTo(0, i * 128); x.lineTo(w, i * 128); x.stroke(); }
    });
  }
  function carpetTex(base, dot) {
    return cnv(128, 128, function (x, w, h) {
      x.fillStyle = base; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 500; i++) { x.fillStyle = dot; x.globalAlpha = 0.2 + Math.random() * 0.3; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      x.globalAlpha = 1;
    });
  }
  function shelfTex(seed, pal) {
    return cnv(256, 256, function (x, w, h) {
      x.fillStyle = '#16181e'; x.fillRect(0, 0, w, h);
      const rows = 4, rh = h / rows;
      for (let r = 0; r < rows; r++) {
        const y1 = r * rh + rh - 7;
        x.fillStyle = '#2b303a'; x.fillRect(0, y1, w, 7); x.fillStyle = '#3a414d'; x.fillRect(0, y1, w, 2);
        let px = 3, k = 0;
        while (px < w - 6) {
          const bw = 9 + ((seed * 13 + r * 7 + k * 11) % 17), bh = (rh - 14) * (0.45 + ((seed * 5 + r * 3 + k * 17 + px) % 10) / 18);
          x.fillStyle = pal[(k + r * 2 + seed) % pal.length]; x.fillRect(px, y1 - bh, bw, bh);
          x.fillStyle = 'rgba(255,255,255,0.28)'; x.fillRect(px + 1, y1 - bh + 2, Math.max(2, bw - 3), 3);
          px += bw + 2 + (k % 3 === 0 ? 2 : 0); k++;
        }
      }
    });
  }
  function bottleTex(seed) {
    const pal = ['#ff4d8d', '#ffd24a', '#48e0ff', '#7dff9a', '#ff8a3c', '#c48cff', '#ffffff'];
    return cnv(256, 128, function (x, w, h) {
      const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1a1020'); gr.addColorStop(1, '#3a1c3a');
      x.fillStyle = gr; x.fillRect(0, 0, w, h);
      for (let r = 0; r < 2; r++) {
        const y1 = 56 + r * 60; x.fillStyle = '#0c0810'; x.fillRect(0, y1, w, 6);
        for (let i = 0; i < 16; i++) {
          const bx = 6 + i * 15.6, bh = 24 + ((seed * 7 + i * 5 + r * 9) % 14), c = pal[(i + r * 3 + seed) % pal.length];
          x.shadowColor = c; x.shadowBlur = 10; x.fillStyle = c; x.fillRect(bx, y1 - bh, 7, bh); x.fillRect(bx + 2, y1 - bh - 6, 3, 6); x.shadowBlur = 0;
        }
      }
    });
  }
  function signTex(text, sub, css) {
    return cnv(512, 128, function (x, w, h) {
      x.fillStyle = '#0a0c13'; x.fillRect(0, 0, w, h);
      x.strokeStyle = css; x.lineWidth = 5; x.strokeRect(5, 5, w - 10, h - 10);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.shadowColor = css; x.shadowBlur = 26; x.fillStyle = '#ffffff';
      x.font = '700 56px "Microsoft YaHei", "PingFang SC", sans-serif';
      x.fillText(text, w / 2, sub ? h / 2 - 12 : h / 2);
      if (sub) { x.shadowBlur = 12; x.fillStyle = css; x.font = '700 21px Consolas, monospace'; x.fillText(sub, w / 2, h - 26); }
    });
  }
  function posterTex(title, sub, bg, fg) {
    return cnv(256, 320, function (x, w, h) {
      const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, bg); g.addColorStop(1, '#0a0c12');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(10, 10, w - 20, h - 20);
      x.fillStyle = fg; x.textAlign = 'center';
      x.font = '800 54px "Microsoft YaHei", sans-serif'; x.fillText(title, w / 2, 130);
      x.font = '700 22px Consolas, monospace'; x.fillStyle = '#ffffff'; x.fillText(sub, w / 2, 176);
      x.fillStyle = fg; x.globalAlpha = 0.5; x.fillRect(48, 214, w - 96, 5); x.fillRect(70, 232, w - 140, 5); x.globalAlpha = 1;
    });
  }
  function targetTex() {
    return cnv(256, 256, function (x, w, h) {
      x.fillStyle = '#14161a'; x.fillRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2;
      const cols = ['#e8e4da', '#d94b4b', '#e8e4da', '#d94b4b', '#e8e4da', '#d94b4b'];
      for (let i = 0; i < 6; i++) { x.fillStyle = cols[i]; x.beginPath(); x.arc(cx, cy, 112 - i * 18, 0, 7); x.fill(); }
      x.fillStyle = '#1c1e24';
      x.beginPath(); x.arc(cx, cy - 42, 20, 0, 7); x.fill();               // 头
      x.fillRect(cx - 40, cy - 22, 80, 92);                                // 躯干
      x.fillRect(cx - 26, cy - 110, 52, 50); x.beginPath(); x.arc(cx, cy - 100, 26, 0, 7); x.fill();
    });
  }
  function gunRackTex(seed) {
    return cnv(512, 192, function (x, w, h) {
      x.fillStyle = '#16181c'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#24282e'; x.fillRect(0, 0, w, 8); x.fillRect(0, h - 10, w, 10);
      for (let i = 0; i < 3; i++) {
        const gx = 30 + i * 160, gy = 46 + (seed + i) % 2 * 14;
        x.fillStyle = '#9aa3ad'; x.fillRect(gx, gy + 18, 108, 13);              // 枪管/机匣
        x.fillStyle = '#c9a26a'; x.fillRect(gx + 66, gy + 31, 20, 34);         // 握把
        x.fillStyle = '#5c646e'; x.fillRect(gx + 22, gy + 31, 16, 40);         // 弹匣
        x.fillStyle = '#2c3036'; x.fillRect(gx + 98, gy + 8, 34, 10);          // 枪托
        x.fillStyle = '#ff8b4a'; x.fillRect(gx, gy + 14, 26, 5);               // 橙色导轨点缀
      }
    });
  }
  function menuTex() {
    return cnv(512, 256, function (x, w, h) {
      x.fillStyle = '#1c1410'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#c9963c'; x.lineWidth = 6; x.strokeRect(6, 6, w - 12, h - 12);
      x.textAlign = 'center'; x.fillStyle = '#ffd98a'; x.font = '700 40px "Microsoft YaHei", sans-serif'; x.fillText('老 长 沙 粉 面', w / 2, 58);
      const items = [['招牌牛肉粉', '22'], ['酸辣米粉', '16'], ['辣椒炒肉码', '20'], ['臭豆腐', '10'], ['糖油粑粑', '8'], ['绿豆沙', '6']];
      for (let i = 0; i < items.length; i++) {
        const cx = i % 2 ? w * 0.74 : w * 0.28, cy = 108 + Math.floor(i / 2) * 46;
        x.font = '600 24px "Microsoft YaHei", sans-serif'; x.fillStyle = '#f2e6d0'; x.textAlign = 'left'; x.fillText(items[i][0], cx - 92, cy);
        x.fillStyle = '#ffb04a'; x.textAlign = 'right'; x.fillText('¥' + items[i][1], cx + 92, cy);
      }
    });
  }
  function screenTex(seed) {
    const pal = [['#0a1a3a', '#2a7cff', '#7dffea'], ['#220a3a', '#b04aff', '#ff6ad5'], ['#0a2a1a', '#2adf7a', '#eaff6a'], ['#2a0a12', '#ff4a5a', '#ffb04a']];
    const p = pal[seed % pal.length];
    return cnv(128, 80, function (x, w, h) {
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, p[1]); g.addColorStop(1, p[0]); x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, h * 0.62, w, h * 0.38);
      x.fillStyle = p[2]; x.fillRect(10 + (seed * 13) % 30, 16, 28, 22); x.fillRect(60, 30 + (seed * 7) % 10, 34, 14);
      x.fillStyle = 'rgba(255,255,255,0.85)'; x.fillRect(8, 6, 40, 5);
      x.fillStyle = p[2]; x.fillRect(w - 22, h - 16, 14, 8);
    });
  }
  function poleTex() {
    return cnv(64, 128, function (x, w, h) {
      x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, w, h);
      x.lineWidth = 12;
      for (let i = -4; i < 8; i++) { x.strokeStyle = i % 2 ? '#e23b4a' : '#2f6fd6'; x.beginPath(); x.moveTo(-20, i * 30); x.lineTo(w + 20, i * 30 + 40); x.stroke(); }
    });
  }
  function danceTex() {
    return cnv(128, 128, function (x, w, h) {
      const cols = ['#2a0f3a', '#3a0f4a', '#0f2a4a', '#4a0f2a'];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = cols[(i + j * 3) % 4]; x.fillRect(i * 32, j * 32, 32, 32); x.strokeStyle = '#ff3d8a'; x.globalAlpha = 0.55; x.lineWidth = 2; x.strokeRect(i * 32 + 1, j * 32 + 1, 30, 30); x.globalAlpha = 1; }
    });
  }
  function mailTex() {
    return cnv(256, 256, function (x, w, h) {
      x.fillStyle = '#3a3f48'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
        x.fillStyle = '#6b7280'; x.fillRect(6 + i * 62, 8 + j * 49, 54, 40);
        x.fillStyle = '#2a2e36'; x.fillRect(6 + i * 62, 14 + j * 49, 54, 4); x.fillRect(6 + i * 62, 32 + j * 49, 54, 2);
        x.fillStyle = '#ffd98a'; x.fillRect(10 + i * 62, 42 + j * 49, 12, 4);
      }
    });
  }
  function glowTex() {
    return cnv(128, 128, function (x, w, h) {
      const g = x.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.45, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
  }

  // ============================================================ 几何工具
  function bx(g, w, h, d, x, y, z, mat, ry) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); if (ry) m.rotation.y = ry; g.add(m); return m; }
  function pl(g, w, h, x, y, z, mat, rx, ry, rz) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; g.add(m); return m; }
  function cyl(g, rt, rb, h, seg, x, y, z, mat) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 12), mat); m.position.set(x, y, z); g.add(m); return m; }
  function sph(g, r, x, y, z, mat, seg) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg || 14, seg ? seg - 2 : 10), mat); m.position.set(x, y, z); g.add(m); return m; }
  function std(color, rough, metal, extra) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: rough === undefined ? 0.82 : rough, metalness: metal || 0.02, envMapIntensity: 0.3 }, extra || {})); }
  function emis(r, g, b) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false }); }
  function mapMat(tex, mul) { return new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(mul || 1, mul || 1, mul || 1), toneMapped: false }); }
  function glassMat(color, opacity) { return new THREE.MeshStandardMaterial({ color: color || 0xbfe6ff, roughness: 0.06, metalness: 0.25, transparent: true, opacity: opacity === undefined ? 0.24 : opacity, envMapIntensity: 1.1, depthWrite: false }); }
  function signPlane(g, text, sub, css, w, h, x, y, z, ry, mul) {
    const m = pl(g, w, h, x, y, z, new THREE.MeshBasicMaterial({ map: signTex(text, sub, css), color: new THREE.Color(mul || 1.5, mul || 1.5, mul || 1.5), toneMapped: false }), 0, ry || 0);
    return m;
  }

  // ============================================================ 房间外壳
  function shell(g, o) {
    const floorMap = o.floor; floorMap.wrapS = floorMap.wrapT = THREE.RepeatWrapping; floorMap.repeat.set(RX, RZ);
    const fm = new THREE.MeshStandardMaterial({ map: floorMap, roughness: o.floorRough === undefined ? 0.5 : o.floorRough, metalness: o.floorMetal || 0.04, envMapIntensity: 0.4 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(RX * 2 + 0.8, RZ * 2 + 3.2), fm);
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, FLOOR, 0.7); floor.receiveShadow = true; g.add(floor);
    const wm = new THREE.MeshStandardMaterial({ color: o.wall, roughness: 0.92, metalness: 0.02, envMapIntensity: 0.15 });
    const wm2 = new THREE.MeshStandardMaterial({ color: o.wainscot === undefined ? o.wall : o.wainscot, roughness: 0.72, metalness: 0.04, envMapIntensity: 0.25 });
    // 墙体
    bx(g, RX * 2 + 0.4, H, 0.2, 0, H / 2, -RZ - 0.1, wm);
    bx(g, 0.2, H, RZ * 2 + 0.2, -RX - 0.1, H / 2, 0, wm);
    bx(g, 0.2, H, RZ * 2 + 0.2, RX + 0.1, H / 2, 0, wm);
    const sw = RX + 0.2 - 1.05;
    bx(g, sw, H, 0.2, -(1.05 + sw / 2), H / 2, RZ + 0.1, wm);
    bx(g, sw, H, 0.2, (1.05 + sw / 2), H / 2, RZ + 0.1, wm);
    bx(g, 2.1, H - 2.55, 0.2, 0, 2.55 + (H - 2.55) / 2, RZ + 0.1, wm);
    // 门厅
    bx(g, 0.2, H, 1.7, -1.15, H / 2, RZ + 1.05, wm); bx(g, 0.2, H, 1.7, 1.15, H / 2, RZ + 1.05, wm);
    bx(g, 2.5, 0.2, 1.7, 0, H + 0.1, RZ + 1.05, wm);
    // 玻璃门（两扇，透出室外天光）
    const gm = new THREE.MeshStandardMaterial({ color: 0x16202c, emissive: new THREE.Color(o.doorGlow || 0x9fc8ff), emissiveIntensity: 0.8, roughness: 0.1, metalness: 0.3, envMapIntensity: 1.0 });
    bx(g, 0.92, 2.42, 0.06, -0.49, 1.22, RZ + 1.86, gm); bx(g, 0.92, 2.42, 0.06, 0.49, 1.22, RZ + 1.86, gm);
    const fmM = std(0x15171c, 0.45, 0.6);
    bx(g, 0.07, 2.56, 0.1, -1.0, 1.28, RZ + 1.86, fmM); bx(g, 0.07, 2.56, 0.1, 1.0, 1.28, RZ + 1.86, fmM); bx(g, 0.07, 2.56, 0.1, 0, 1.28, RZ + 1.86, fmM); bx(g, 2.1, 0.09, 0.1, 0, 2.54, RZ + 1.86, fmM);
    bx(g, 0.04, 0.5, 0.05, -0.16, 1.15, RZ + 1.8, std(0xc9ced6, 0.3, 0.9)); bx(g, 0.04, 0.5, 0.05, 0.16, 1.15, RZ + 1.8, std(0xc9ced6, 0.3, 0.9));
    // 出口灯牌（室内侧）
    pl(g, 0.86, 0.22, 0, 2.76, RZ - 0.012, mapMat(cnv(128, 32, function (x, w, h) { x.fillStyle = '#04140c'; x.fillRect(0, 0, w, h); x.fillStyle = '#5dff9a'; x.font = '700 20px Consolas, monospace'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('EXIT 出口', w / 2, h / 2 + 1); }), 1.6), 0, Math.PI);
    // 踢脚线
    bx(g, RX * 2 - 0.04, 0.16, 0.05, 0, 0.115, -RZ + 0.03, wm2);
    bx(g, 0.05, 0.16, RZ * 2 - 0.04, -RX + 0.03, 0.115, 0, wm2);
    bx(g, 0.05, 0.16, RZ * 2 - 0.04, RX - 0.03, 0.115, 0, wm2);
    // 天花板 + 顶灯灯带
    const cm = new THREE.MeshStandardMaterial({ color: o.ceil || 0x202329, roughness: 0.95, metalness: 0.02 });
    bx(g, RX * 2 + 0.8, 0.18, RZ * 2 + 3.4, 0, H + 0.09, 0.7, cm);
    const lm = emis(o.lightR, o.lightG, o.lightB);
    const panels = o.panels || [[-5, -3], [5, -3], [-5, 2.5], [5, 2.5]];
    for (let i = 0; i < panels.length; i++) pl(g, 2.6, 0.42, panels[i][0], H - 0.012, panels[i][1], lm, Math.PI / 2);
    return { wm: wm, wm2: wm2, fm: fm };
  }

  // 店员 / 收银员
  function addClerk(g, x, z, ry, shirt, skin, hair) {
    const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry || 0;
    const sk = std(skin || 0xe8b98f, 0.7, 0.0), sh = std(shirt || 0x2f6fb0, 0.8, 0.0), pt = std(0x1c2028, 0.85, 0.0);
    cyl(grp, 0.15, 0.17, 0.82, 10, -0.11, 0.44, 0, pt); cyl(grp, 0.15, 0.17, 0.82, 10, 0.11, 0.44, 0, pt);
    bx(grp, 0.46, 0.62, 0.26, 0, 1.16, 0, sh);
    bx(grp, 0.36, 0.72, 0.04, 0, 0.92, 0.145, std(0x2a2f3a, 0.85));
    bx(grp, 0.12, 0.56, 0.14, -0.3, 1.14, 0, sh); bx(grp, 0.12, 0.56, 0.14, 0.3, 1.14, 0, sh);
    sph(grp, 0.145, 0, 1.62, 0, sk, 12);
    const hr = sph(grp, 0.153, 0, 1.65, -0.01, std(hair || 0x1a1410, 0.9), 12); hr.scale.y = 0.72;
    g.add(grp); return grp;
  }
  function addPlant(g, x, z, s) {
    s = s || 1;
    cyl(g, 0.3 * s, 0.24 * s, 0.55 * s, 12, x, 0.275 * s, z, std(0x8a5a3c, 0.8));
    const lm = std(0x2c7a4a, 0.85), lm2 = std(0x3d9a5c, 0.85);
    sph(g, 0.42 * s, x, 0.95 * s, z, lm, 10); sph(g, 0.3 * s, x + 0.24 * s, 1.22 * s, z - 0.1 * s, lm2, 10); sph(g, 0.28 * s, x - 0.2 * s, 1.2 * s, z + 0.12 * s, lm2, 10);
  }

  // ============================================================ 各店铺室内
  // ---- 便利店 ----
  function buildStore(g, v, W) {
    const S = [];
    shell(g, { floor: tileTex('#eef1ee', '#b8c1bd', '#dde3df'), wall: 0xdfe6e0, wainscot: 0x2f8f74, ceil: 0xcfd5d8, lightR: 1.7, lightG: 2.0, lightB: 2.3, doorGlow: 0xbfe0ff });
    const pal = ['#ff6b6b', '#ffd166', '#4ecdc4', '#5b8def', '#f78fb3', '#9b6be8', '#ff9f43', '#39c18a'];
    const shelfM = std(0x22262e, 0.7, 0.2), shelfTop = std(0x3a404a, 0.6, 0.3);
    // 中岛货架
    function gondola(x, z, w, seed, ry) {
      const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry || 0; g.add(grp);
      const m = new THREE.MeshStandardMaterial({ map: shelfTex(seed, pal), roughness: 0.65, metalness: 0.1, envMapIntensity: 0.3 });
      bx(grp, w, 1.72, 0.82, 0, 0.9, 0, shelfM);
      const f1 = pl(grp, w - 0.08, 1.58, 0, 0.92, 0.415, m); const f2 = pl(grp, w - 0.08, 1.58, 0, 0.92, -0.415, m, 0, Math.PI);
      bx(grp, w + 0.04, 0.06, 0.88, 0, 1.78, 0, shelfTop);
      const hw = w / 2, hd = 0.45;
      if (!ry) S.push({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd }); else S.push({ x0: x - hd, x1: x + hd, z0: z - hw, z1: z + hw });
    }
    gondola(-3.4, -3.1, 7.2, 3); gondola(-3.4, -0.7, 7.2, 7);
    // 靠墙货架（背墙）
    { const m = new THREE.MeshStandardMaterial({ map: shelfTex(11, pal), roughness: 0.65, metalness: 0.1 }); bx(g, 9.2, 2.1, 0.42, -3.2, 1.05, -6.68, shelfM); pl(g, 9.0, 1.95, -3.2, 1.06, -6.46, m); S.push({ x0: -7.8, x1: 1.4, z0: -7, z1: -6.45 }); }
    // 冷柜（右墙）
    const fridgeM = new THREE.MeshStandardMaterial({ color: 0xdff2ff, emissive: 0xa9d8ff, emissiveIntensity: 1.0, roughness: 0.15, metalness: 0.2 });
    for (let i = 0; i < 3; i++) {
      const z = -4.6 + i * 2.5;
      bx(g, 0.72, 2.15, 2.2, 9.5, 1.12, z, std(0x2a3038, 0.5, 0.4));
      bx(g, 0.06, 1.75, 1.96, 9.12, 1.18, z, fridgeM);
      for (let k = 0; k < 3; k++) bx(g, 0.08, 0.05, 1.96, 9.08, 0.62 + k * 0.55, z, std(0x1c2026, 0.5, 0.4));
      S.push({ x0: 9.05, x1: 10, z0: z - 1.1, z1: z + 1.1 });
    }
    // 收银台
    const cM = std(0x2f8f74, 0.6, 0.1), cT = std(0xe8e2d0, 0.4, 0.05);
    bx(g, 3.6, 1.02, 0.95, 6.2, 0.54, 4.25, cM); bx(g, 3.8, 0.08, 1.1, 6.2, 1.08, 4.25, cT);
    bx(g, 0.42, 0.34, 0.36, 5.3, 1.3, 4.25, std(0x23262c, 0.5, 0.3));
    pl(g, 0.34, 0.22, 5.3, 1.46, 4.06, emis(0.35, 1.5, 0.9), -0.35);
    bx(g, 0.5, 0.5, 0.4, 6.9, 1.38, 4.3, new THREE.MeshStandardMaterial({ color: 0xe8f4ff, emissive: 0x8fd0ff, emissiveIntensity: 0.7, roughness: 0.2 }));
    S.push({ x0: 4.4, x1: 8.0, z0: 3.78, z1: 4.72 });
    addClerk(g, 6.2, 5.3, Math.PI, 0x2f8f74, 0xe8b98f, 0x1a1410);
    // 冰淇淋柜
    bx(g, 2.4, 0.86, 1.0, -6.8, 0.46, 4.6, std(0xf0f2f5, 0.4, 0.2));
    bx(g, 2.2, 0.06, 0.84, -6.8, 0.93, 4.6, glassMat(0xcfeaff, 0.45));
    S.push({ x0: -8.0, x1: -5.6, z0: 4.1, z1: 5.1 });
    // 海报与招牌
    pl(g, 1.1, 1.5, -9.86, 2.0, 2.0, mapMat(posterTex('特价', 'SALE 50%', '#0f3d33', '#35e0a1'), 0.95), 0, Math.PI / 2);
    pl(g, 1.1, 1.5, 9.86, 2.0, 4.6, mapMat(posterTex('新品', 'NEW ARRIVAL', '#3a2410', '#ffb04a'), 0.95), 0, -Math.PI / 2);
    signPlane(g, '星城便利店', '24H · 便利生活', '#35e0a1', 4.8, 0.92, -3.2, 3.05, -6.88, 0, 1.4);
    return { solids: S, counter: { x: 6.2, z: 3.1, r: 2.4 }, lights: [[-4.2, 2.95, -1.2], [4.6, 2.95, 2.6]] };
  }

  // ---- 枪店 ----
  function buildGun(g, v, W) {
    const S = [];
    shell(g, { floor: concreteTex('#5a5d62', '#2c2e33'), wall: 0x343833, wainscot: 0x1f221f, ceil: 0x17191b, lightR: 2.0, lightG: 1.5, lightB: 0.85, floorRough: 0.75, doorGlow: 0xffc890 });
    const wood = std(0x3a2a1e, 0.7, 0.05), top = std(0x1d1d20, 0.45, 0.15), metal = std(0x8a9098, 0.35, 0.85);
    // 背墙柜台
    bx(g, 11.5, 1.02, 0.92, 0, 0.54, -5.6, wood); bx(g, 11.8, 0.08, 1.06, 0, 1.08, -5.6, top);
    bx(g, 11.0, 0.06, 0.5, 0, 1.13, -5.66, emis(1.5, 0.72, 0.25));
    for (let i = 0; i < 5; i++) bx(g, 1.3, 0.16, 0.34, -4.4 + i * 2.2, 1.32, -5.66, std(0x22252a, 0.4, 0.5));
    S.push({ x0: -5.9, x1: 5.9, z0: -6.06, z1: -5.14 });
    addClerk(g, -2.0, -6.35, 0, 0x4a5a2c, 0xd9a273, 0x14100c);
    // 背墙枪架
    for (let i = 0; i < 3; i++) {
      bx(g, 3.7, 1.55, 0.1, -4.0 + i * 3.9, 2.2, -6.86, std(0x101215, 0.6, 0.3));
      pl(g, 3.56, 1.42, -4.0 + i * 3.9, 2.2, -6.8, mapMat(gunRackTex(i + 2), 0.95));
    }
    signPlane(g, '武装国度', 'GUN SHOP · 合法持枪', '#ff7b4a', 3.6, 0.56, 0, 3.28, -6.86, 0, 1.45);
    // 玻璃展示柜
    function showCase(x, z) {
      bx(g, 3.3, 0.78, 0.92, x, 0.42, z, std(0x241a12, 0.6, 0.1));
      bx(g, 3.34, 0.07, 0.96, x, 0.84, z, top);
      bx(g, 3.2, 0.52, 0.86, x, 1.14, z, glassMat(0xbfe8ff, 0.2));
      bx(g, 3.06, 0.03, 0.72, x, 0.885, z, emis(1.3, 0.62, 0.2));
      bx(g, 1.1, 0.1, 0.14, x - 0.7, 0.98, z, metal); bx(g, 0.22, 0.2, 0.12, x - 0.15, 0.96, z, std(0x2a2d32, 0.5, 0.4));
      bx(g, 1.2, 0.1, 0.14, x + 0.65, 0.98, z, metal); bx(g, 0.24, 0.2, 0.12, x + 1.15, 0.96, z, std(0x2a2d32, 0.5, 0.4));
      for (let k = 0; k < 4; k++) { bx(g, 0.08, 0.16, 0.16, x - 1.35 + k * 0.22, 1.02, z, std(0xc9a26a, 0.6, 0.1)); }
      S.push({ x0: x - 1.7, x1: x + 1.7, z0: z - 0.5, z1: z + 0.5 });
    }
    showCase(-4.4, 1.6); showCase(3.0, 1.6);
    // 靶纸
    pl(g, 1.5, 1.5, -9.86, 2.1, -1.5, mapMat(targetTex(), 0.9), 0, Math.PI / 2);
    pl(g, 1.5, 1.5, -9.86, 2.1, 0.8, mapMat(targetTex(), 0.9), 0, Math.PI / 2);
    pl(g, 1.2, 1.5, 9.86, 2.0, -3.0, mapMat(posterTex('安全', 'SAFETY FIRST', '#3a1a10', '#ff8b4a'), 0.9), 0, -Math.PI / 2);
    // 弹药箱
    const crate = std(0x4a4f2c, 0.8, 0.05), band = std(0xd9a828, 0.6, 0.1);
    for (let i = 0; i < 3; i++) { const z = -1.6 + i * 1.15; bx(g, 1.0, 0.55, 0.8, 8.9, 0.3 + (i === 1 ? 0.56 : 0), z, crate); bx(g, 1.02, 0.1, 0.82, 8.9, 0.3 + (i === 1 ? 0.56 : 0), z, band); }
    S.push({ x0: 8.35, x1: 10, z0: -2.2, z1: 1.2 });
    addPlant(g, -8.9, 5.6, 0.9);
    return { solids: S, counter: { x: 0, z: -4.2, r: 3.0 }, lights: [[-4.0, 2.95, -0.5], [4.2, 2.95, 2.4]] };
  }

  // ---- 理发店 ----
  function buildBarber(g, v, W) {
    const S = [];
    shell(g, { floor: tileTex('#ece9e3', '#9a968e', '#23262c'), wall: 0xe6e0d6, wainscot: 0x2f3a4a, ceil: 0xe8e4dc, lightR: 2.0, lightG: 2.0, lightB: 2.05, doorGlow: 0xcfe8ff });
    const chrome = std(0xc8ced6, 0.25, 0.9), leather = std(0x2a2d33, 0.55, 0.1), wood = std(0x4a3424, 0.65, 0.05);
    // 三个理发位（左墙）
    for (let i = 0; i < 3; i++) {
      const z = -3.4 + i * 3.4;
      bx(g, 0.08, 1.75, 1.25, -9.84, 1.95, z, std(0xbfd4e0, 0.06, 0.95, { envMapIntensity: 1.6 }));   // 镜子
      bx(g, 0.12, 1.9, 1.4, -9.9, 1.95, z, std(0x2a2622, 0.6, 0.2));
      bx(g, 0.5, 0.07, 1.5, -9.55, 0.95, z, wood);
      bx(g, 0.16, 0.3, 0.1, -9.5, 1.12, z - 0.45, std(0x22252a, 0.4, 0.5)); bx(g, 0.16, 0.3, 0.1, -9.5, 1.12, z + 0.45, std(0x22252a, 0.4, 0.5));
      // 理发椅
      cyl(g, 0.3, 0.36, 0.12, 14, -8.3, 0.09, z, chrome);
      cyl(g, 0.08, 0.1, 0.42, 10, -8.3, 0.36, z, chrome);
      bx(g, 0.72, 0.16, 0.72, -8.3, 0.64, z, leather);
      bx(g, 0.16, 0.72, 0.66, -8.68, 1.02, z, leather);
      bx(g, 0.5, 0.1, 0.12, -8.3, 0.92, z - 0.4, std(0x1c1e22, 0.5, 0.2)); bx(g, 0.5, 0.1, 0.12, -8.3, 0.92, z + 0.4, std(0x1c1e22, 0.5, 0.2));
      bx(g, 0.5, 0.08, 0.42, -7.88, 0.42, z, chrome);
      S.push({ x0: -8.8, x1: -7.7, z0: z - 0.42, z1: z + 0.42 });
      S.push({ x0: -9.9, x1: -9.25, z0: z - 0.8, z1: z + 0.8 });
    }
    // 旋转灯柱
    const pole = cyl(g, 0.15, 0.15, 1.15, 16, 8.7, 2.15, 5.4, new THREE.MeshBasicMaterial({ map: poleTex(), toneMapped: false, color: new THREE.Color(1.5, 1.5, 1.5) }));
    pole.material.map.wrapS = pole.material.map.wrapT = THREE.RepeatWrapping;
    cyl(g, 0.18, 0.18, 0.12, 16, 8.7, 1.52, 5.4, chrome); cyl(g, 0.18, 0.18, 0.12, 16, 8.7, 2.78, 5.4, chrome);
    cyl(g, 0.05, 0.05, 1.4, 8, 8.7, 0.72, 5.4, chrome); cyl(g, 0.26, 0.3, 0.08, 14, 8.7, 0.06, 5.4, chrome);
    if (W && W.spinners) W.spinners.push({ obj: pole, axis: 'y', speed: 2.4 });
    S.push({ x0: 8.42, x1: 8.98, z0: 5.12, z1: 5.68 });
    // 前台
    bx(g, 0.95, 1.02, 3.6, 8.2, 0.54, -2.0, std(0x2f3a4a, 0.55, 0.15)); bx(g, 1.1, 0.08, 3.8, 8.2, 1.08, -2.0, std(0xe8e2d0, 0.35, 0.05));
    bx(g, 0.36, 0.32, 0.42, 8.2, 1.3, -3.0, std(0x23262c, 0.5, 0.3));
    pl(g, 0.3, 0.2, 8.0, 1.45, -3.0, emis(0.3, 1.4, 1.8), 0, -Math.PI / 2, 0.3);
    S.push({ x0: 7.7, x1: 8.7, z0: -3.9, z1: -0.1 });
    addClerk(g, 9.1, -2.0, -Math.PI / 2, 0x2f3a4a, 0xf0c8a0, 0x3a2416);
    // 等候长椅
    bx(g, 2.6, 0.14, 0.6, -4.2, 0.5, 5.4, wood); bx(g, 2.6, 0.6, 0.12, -4.2, 0.86, 5.68, wood);
    bx(g, 0.12, 0.5, 0.5, -5.35, 0.25, 5.4, std(0x22252a, 0.5, 0.4)); bx(g, 0.12, 0.5, 0.5, -3.05, 0.25, 5.4, std(0x22252a, 0.5, 0.4));
    S.push({ x0: -5.6, x1: -2.8, z0: 5.05, z1: 5.75 });
    // 海报 / 招牌
    pl(g, 1.2, 1.5, -6.2, 2.0, -6.86, mapMat(posterTex('洗剪吹', '¥38 起', '#0f2a3a', '#4fd8ff'), 0.95));
    pl(g, 1.2, 1.5, 6.4, 2.0, -6.86, mapMat(posterTex('烫染', 'TREND COLOR', '#2a1030', '#ff5fa8'), 0.95));
    signPlane(g, '星城理发', 'HAIR SALON · 洗剪吹 · 烫染', '#4fd8ff', 4.2, 0.78, 0.2, 3.05, -6.88, 0, 1.45);
    addPlant(g, -8.9, 6.0, 0.85);
    return { solids: S, counter: { x: 7.0, z: -2.0, r: 2.4 }, lights: [[-4.2, 2.95, -1.0], [4.4, 2.95, 2.2]] };
  }

  // ---- 服饰店 ----
  function buildClothes(g, v, W) {
    const S = [];
    shell(g, { floor: plankTex('#8a5a36', '#4a2c16'), wall: 0xd6cdc0, wainscot: 0x3a2c22, ceil: 0x241d18, lightR: 2.1, lightG: 1.65, lightB: 1.0, floorRough: 0.55, doorGlow: 0xffd9c0 });
    const chrome = std(0xc8ced6, 0.25, 0.9), wood = std(0x4a3424, 0.65, 0.05);
    const cols = [0xe85d75, 0x4a90e2, 0xf2b134, 0x39c18a, 0x9b6be8, 0xf07c3c, 0xe8e8e8, 0x2ec4d6, 0xff6fa5, 0x27324a, 0xd9d4c8, 0x8a5cd6];
    function clothMat(c) { return std(c, 0.88, 0.0); }
    // 中岛挂衣架
    function rack(x, z, len, seed) {
      bx(g, len, 0.06, 0.06, x, 1.72, z, chrome);
      bx(g, 0.06, 1.72, 0.06, x - len / 2 + 0.05, 0.86, z, chrome); bx(g, 0.06, 1.72, 0.06, x + len / 2 - 0.05, 0.86, z, chrome);
      bx(g, len + 0.2, 0.08, 0.7, x, 0.06, z, std(0x2a2119, 0.7, 0.1));
      const n = Math.floor((len - 0.3) / 0.42);
      for (let i = 0; i < n; i++) {
        const c = cols[(seed + i * 3) % cols.length];
        bx(g, 0.36, 1.05 + ((seed + i) % 3) * 0.1, 0.1, x - len / 2 + 0.3 + i * 0.42, 1.1, z + (((i + seed) % 2) ? 0.12 : -0.12), clothMat(c));
        bx(g, 0.04, 0.14, 0.04, x - len / 2 + 0.3 + i * 0.42, 1.68, z, chrome);
      }
      S.push({ x0: x - len / 2, x1: x + len / 2, z0: z - 0.42, z1: z + 0.42 });
    }
    rack(-3.6, -3.2, 6.4, 1); rack(-3.6, 0.6, 6.4, 5);
    // 左墙挂衣
    bx(g, 0.06, 0.06, 7.6, -9.55, 1.78, -2.2, chrome);
    for (let i = 0; i < 17; i++) { bx(g, 0.1, 1.1 + (i % 3) * 0.08, 0.5, -9.5, 1.15, -5.7 + i * 0.44, clothMat(cols[(i * 5 + 2) % cols.length])); }
    S.push({ x0: -10, x1: -9.1, z0: -6.2, z1: 1.6 });
    // 叠装展示台
    bx(g, 2.6, 0.86, 1.1, 5.8, 0.46, 4.4, wood); bx(g, 2.7, 0.06, 1.2, 5.8, 0.92, 4.4, std(0xe8e2d0, 0.4, 0.05));
    for (let i = 0; i < 6; i++) { const c = cols[(i * 4 + 1) % cols.length]; for (let k = 0; k < 3; k++) bx(g, 0.52, 0.05, 0.42, 4.85 + (i % 3) * 0.62 + 0.31, 0.98 + k * 0.055, 4.2 + Math.floor(i / 3) * 0.45, clothMat(c)); }
    S.push({ x0: 4.4, x1: 7.2, z0: 3.8, z1: 5.0 });
    // 假人模特
    function mannequin(x, z, c, ry) {
      const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry || 0; g.add(grp);
      cyl(grp, 0.32, 0.34, 0.1, 16, 0, 0.05, 0, std(0x2a2622, 0.6, 0.1));
      cyl(grp, 0.04, 0.04, 0.5, 8, 0, 0.34, 0, chrome);
      bx(grp, 0.42, 0.62, 0.24, 0, 1.12, 0, std(c, 0.8));
      bx(grp, 0.36, 0.36, 0.22, 0, 0.66, 0, std(0x27324a, 0.8));
      bx(grp, 0.1, 0.52, 0.12, -0.27, 1.12, 0, std(c, 0.8)); bx(grp, 0.1, 0.52, 0.12, 0.27, 1.12, 0, std(c, 0.8));
      sph(grp, 0.14, 0, 1.6, 0, std(0xe8e2d8, 0.5, 0.05), 12);
    }
    mannequin(1.4, 1.4, 0xff6fa5, 0.4); mannequin(2.9, 1.4, 0x4a90e2, -0.4);
    S.push({ x0: 0.9, x1: 3.4, z0: 1.0, z1: 1.8 });
    // 收银台（右后）
    bx(g, 3.4, 1.02, 0.95, 6.4, 0.54, -5.2, std(0x4a3424, 0.6, 0.08)); bx(g, 3.6, 0.08, 1.1, 6.4, 1.08, -5.2, std(0xe8e2d0, 0.35, 0.05));
    bx(g, 0.42, 0.34, 0.36, 5.6, 1.3, -5.2, std(0x23262c, 0.5, 0.3)); pl(g, 0.34, 0.22, 5.6, 1.46, -5.01, emis(1.8, 0.5, 1.1), -0.35);
    S.push({ x0: 4.6, x1: 8.2, z0: -5.7, z1: -4.65 });
    addClerk(g, 6.4, -6.25, 0, 0x1f1f26, 0xf0c8a0, 0xb5473a);
    // 试衣间（左后角）
    const fit = std(0x3a2c22, 0.75, 0.05);
    bx(g, 2.6, 2.5, 0.12, -7.9, 1.25, -6.9, fit); bx(g, 0.12, 2.5, 2.4, -9.15, 1.25, -5.75, fit); bx(g, 0.12, 2.5, 2.4, -6.65, 1.25, -5.75, fit);
    bx(g, 2.6, 0.12, 2.4, -7.9, 2.5, -5.75, fit);
    pl(g, 1.0, 2.2, -7.9, 1.15, -4.56, std(0x8a2f4a, 0.85), 0, 0);
    S.push({ x0: -9.2, x1: -6.6, z0: -7, z1: -4.5 });
    // 海报 / 招牌
    pl(g, 1.2, 1.5, 9.86, 2.1, 1.6, mapMat(posterTex('潮流', 'NEW SEASON', '#3a1030', '#ff5fa8'), 0.95), 0, -Math.PI / 2);
    pl(g, 1.2, 1.5, -9.86, 2.6, 3.8, mapMat(posterTex('夏季', 'SUMMER SALE', '#10303a', '#4fd8ff'), 0.95), 0, Math.PI / 2);
    signPlane(g, '潮流服饰', 'TREND WEAR · 新品上架', '#ff5fa8', 4.4, 0.82, -2.2, 3.05, -6.88, 0, 1.45);
    addPlant(g, -8.9, 6.0, 0.85);
    return { solids: S, counter: { x: 6.4, z: -4.0, r: 2.4 }, lights: [[-4.2, 2.95, -1.2], [4.4, 2.95, 2.4]] };
  }

  // ---- 粉面馆 ----
  function buildNoodle(g, v, W) {
    const S = [];
    shell(g, { floor: tileTex('#9c5a3c', '#6e3c26', '#8e5034'), wall: 0xd9c7a8, wainscot: 0x6b3a22, ceil: 0x2a1d14, lightR: 2.2, lightG: 1.6, lightB: 0.9, floorRough: 0.6, doorGlow: 0xffd0a0 });
    const wood = std(0x5a3620, 0.65, 0.06), top = std(0xd9c9a8, 0.45, 0.05), red = std(0x8a2f2a, 0.6, 0.08);
    // 后厨柜台
    bx(g, 8.6, 1.02, 0.95, 2.2, 0.54, -5.6, wood); bx(g, 8.9, 0.09, 1.12, 2.2, 1.09, -5.6, top);
    // 后厨出餐口（暖光）
    pl(g, 7.4, 1.5, 2.2, 1.95, -6.86, emis(1.5, 0.95, 0.45));
    bx(g, 7.8, 0.12, 0.16, 2.2, 2.74, -6.84, wood); bx(g, 7.8, 0.12, 0.16, 2.2, 1.16, -6.84, wood);
    for (let i = 0; i < 4; i++) { const x = -0.8 + i * 2.0; cyl(g, 0.03, 0.03, 0.9, 6, x, 2.92, -6.5, std(0x22252a, 0.5, 0.4)); sph(g, 0.16, x, 2.5, -6.5, emis(2.2, 1.5, 0.7), 10); }
    // 锅/碗剪影
    for (let i = 0; i < 3; i++) { cyl(g, 0.3, 0.26, 0.26, 14, 0.0 + i * 2.2, 1.42, -6.62, std(0x2a2d33, 0.4, 0.6)); }
    S.push({ x0: -2.2, x1: 6.6, z0: -6.08, z1: -5.12 });
    addClerk(g, 2.2, -6.35, 0, 0xb03a2a, 0xe8b98f, 0x1a1410);
    // 红灯笼
    for (let i = 0; i < 5; i++) { const x = -1.6 + i * 1.9; cyl(g, 0.012, 0.012, 0.62, 6, x, 3.22, -4.3, std(0x1a1a1a, 0.6, 0.2)); sph(g, 0.22, x, 2.78, -4.3, emis(2.3, 0.42, 0.18), 12); bx(g, 0.16, 0.05, 0.16, x, 2.56, -4.3, std(0xd9a828, 0.5, 0.4)); bx(g, 0.16, 0.05, 0.16, x, 3.0, -4.3, std(0xd9a828, 0.5, 0.4)); }
    // 餐桌 + 方凳
    function table(x, z) {
      cyl(g, 0.78, 0.78, 0.07, 20, x, 0.78, z, top);
      cyl(g, 0.07, 0.1, 0.74, 10, x, 0.4, z, std(0x22252a, 0.5, 0.5));
      cyl(g, 0.42, 0.46, 0.05, 16, x, 0.06, z, std(0x22252a, 0.5, 0.5));
      for (let k = 0; k < 2; k++) { cyl(g, 0.11, 0.1, 0.09, 12, x - 0.25 + k * 0.5, 0.86, z + 0.1, std(0xf2efe8, 0.35, 0.05)); }
      cyl(g, 0.035, 0.035, 0.16, 8, x + 0.32, 0.9, z - 0.28, red);
      for (const a of [0.6, 2.4, 4.2, 5.6]) {
        const sx = x + Math.cos(a) * 1.15, sz = z + Math.sin(a) * 1.15;
        cyl(g, 0.2, 0.22, 0.46, 12, sx, 0.26, sz, red); cyl(g, 0.24, 0.24, 0.06, 12, sx, 0.52, sz, std(0xa03a34, 0.6, 0.08));
      }
      S.push({ x0: x - 0.82, x1: x + 0.82, z0: z - 0.82, z1: z + 0.82 });
    }
    table(-5.6, -2.6); table(-5.6, 1.6); table(-0.6, -1.2); table(2.4, 1.8); table(-5.4, 5.0);
    // 菜单牌 + 招牌
    pl(g, 3.3, 1.65, -5.6, 2.45, -6.86, mapMat(menuTex(), 1.0));
    signPlane(g, '老长沙粉面馆', 'CHANGSHA NOODLES · 现煮现卖', '#ffc24a', 3.4, 0.52, -5.6, 3.36, -6.84, 0, 1.4);
    pl(g, 1.2, 1.5, -9.86, 2.1, -0.6, mapMat(posterTex('长沙', 'CHANGSHA', '#3a1a10', '#ffb04a'), 0.9), 0, Math.PI / 2);
    addPlant(g, 8.9, 5.8, 0.85);
    return { solids: S, counter: { x: 2.2, z: -4.1, r: 3.0 }, lights: [[-4.4, 2.95, 0.2], [3.4, 2.95, 1.0]] };
  }

  // ---- 网咖 ----
  function buildNetcafe(g, v, W) {
    const S = [];
    shell(g, { floor: carpetTex('#232a45', '#3a4570'), wall: 0x252232, wainscot: 0x15131f, ceil: 0x121019, lightR: 0.72, lightG: 0.5, lightB: 1.9, panels: [[-5, -3.4], [1, -3.4], [-5, 1.2], [1, 1.2]], floorRough: 0.95, doorGlow: 0xb08cff });
    const desk = std(0x1b1b24, 0.55, 0.15), chair = std(0x2a1c26, 0.7, 0.05), bezel = std(0x0e0e12, 0.4, 0.3);
    function station(x, z, seed, face) {
      // face: +1 屏幕朝 +z（玩家坐在 +z 侧）
      bx(g, 1.8, 0.74, 0.8, x, 0.4, z, desk);
      bx(g, 1.84, 0.05, 0.86, x, 0.79, z, std(0x2a2c38, 0.45, 0.2));
      // 显示器
      bx(g, 0.76, 0.46, 0.05, x, 1.08, z + face * 0.16, bezel);
      pl(g, 0.7, 0.4, x, 1.08, z + face * 0.19, mapMat(screenTex(seed), 1.25), 0, face > 0 ? 0 : Math.PI);
      bx(g, 0.08, 0.2, 0.08, x, 0.9, z + face * 0.12, bezel);
      // 键盘鼠标
      bx(g, 0.44, 0.03, 0.15, x, 0.83, z + face * 0.2, std(0x15151c, 0.5, 0.2));
      bx(g, 0.07, 0.03, 0.11, x + 0.36, 0.83, z + face * 0.2, std(0x15151c, 0.5, 0.2));
      // 耳机挂架
      bx(g, 0.16, 0.22, 0.06, x - 0.74, 1.04, z + face * 0.22, std(0x1a1a22, 0.6, 0.1));
      // 椅子（+z 侧）
      const cz = z + face * 0.92;
      cyl(g, 0.04, 0.06, 0.42, 8, x, 0.24, cz, std(0x14141a, 0.5, 0.4));
      cyl(g, 0.26, 0.28, 0.07, 14, x, 0.05, cz, std(0x14141a, 0.5, 0.4));
      bx(g, 0.56, 0.1, 0.54, x, 0.5, cz, chair);
      bx(g, 0.54, 0.7, 0.1, x, 0.86, cz + face * 0.26, chair);
      S.push({ x0: x - 0.92, x1: x + 0.92, z0: Math.min(z - 0.42, cz - 0.3), z1: Math.max(z + 0.42, cz + 0.3) });
    }
    // 两排机位
    for (let i = 0; i < 5; i++) { station(-7.0 + i * 2.0, -3.2, i, 1); }
    for (let i = 0; i < 5; i++) { station(-7.0 + i * 2.0, 0.8, i + 5, 1); }
    // 前台
    bx(g, 3.6, 1.02, 0.95, 6.4, 0.54, 4.3, std(0x1b1b26, 0.55, 0.2)); bx(g, 3.8, 0.07, 1.08, 6.4, 1.08, 4.3, std(0x2c2c3c, 0.4, 0.2));
    bx(g, 3.3, 0.04, 0.04, 6.4, 0.95, 3.8, emis(0.5, 1.8, 2.2));
    bx(g, 0.44, 0.36, 0.38, 5.5, 1.3, 4.3, std(0x23262c, 0.5, 0.3)); pl(g, 0.36, 0.24, 5.5, 1.46, 4.1, emis(0.6, 0.4, 2.0), -0.35);
    S.push({ x0: 4.6, x1: 8.2, z0: 3.82, z1: 4.78 });
    addClerk(g, 6.4, 5.35, Math.PI, 0x2a2440, 0xe8b98f, 0x2a1c4a);
    // 饮料冷柜（右墙）
    const fm = new THREE.MeshStandardMaterial({ color: 0xdff2ff, emissive: 0x8fc8ff, emissiveIntensity: 0.95, roughness: 0.15, metalness: 0.2 });
    for (let i = 0; i < 2; i++) { const z = -3.8 + i * 2.5; bx(g, 0.72, 2.15, 2.2, 9.5, 1.12, z, std(0x1a1c24, 0.5, 0.4)); bx(g, 0.06, 1.75, 1.96, 9.12, 1.18, z, fm); S.push({ x0: 9.05, x1: 10, z0: z - 1.1, z1: z + 1.1 }); }
    // 霓虹灯条（左墙 + 背墙）
    bx(g, 0.05, 0.07, 11.5, -9.86, 2.75, -1.0, emis(0.4, 1.9, 2.3));
    bx(g, 0.05, 0.07, 11.5, -9.86, 2.55, -1.0, emis(2.1, 0.5, 1.5));
    signPlane(g, '星城网咖', 'INTERNET CAFE · 24H 电竞', '#a06bff', 4.6, 0.86, -2.6, 3.0, -6.88, 0, 1.45);
    pl(g, 1.15, 1.5, 9.86, 2.0, 2.6, mapMat(posterTex('电竞', 'ESPORTS', '#1a103a', '#a06bff'), 0.95), 0, -Math.PI / 2);
    addPlant(g, -8.9, 6.0, 0.85);
    return { solids: S, counter: { x: 6.4, z: 3.2, r: 2.5 }, lights: [[-4.4, 2.95, -1.2], [3.4, 2.95, 2.2]] };
  }

  // ---- 公寓大堂 ----
  function buildLobby(g, v, W) {
    const S = [];
    shell(g, { floor: marbleTex('#cfc7b6', '#8c8578'), wall: 0xd8cdb8, wainscot: 0x5a4a3a, ceil: 0x241f1a, lightR: 2.1, lightG: 1.7, lightB: 1.1, floorRough: 0.28, floorMetal: 0.12, doorGlow: 0xffe2b8 });
    const dark = std(0x2c2118, 0.6, 0.08), gold = std(0xc9a25a, 0.35, 0.75), leather = std(0x5a2f3a, 0.6, 0.06), metal = std(0x9aa3ad, 0.3, 0.85);
    // 前台 + 背景墙
    bx(g, 6.2, 1.12, 1.2, -2.0, 0.6, -5.2, std(0x4a3a2c, 0.5, 0.12)); bx(g, 6.5, 0.1, 1.36, -2.0, 1.2, -5.2, std(0xd8c9a8, 0.3, 0.08));
    bx(g, 0.5, 0.34, 0.42, -3.2, 1.42, -5.2, std(0x23262c, 0.5, 0.3)); pl(g, 0.4, 0.24, -3.2, 1.6, -4.98, emis(1.7, 1.25, 0.6), -0.35);
    S.push({ x0: -5.2, x1: 1.2, z0: -5.82, z1: -4.58 });
    bx(g, 6.6, 2.9, 0.14, -2.0, 1.9, -6.8, dark);
    signPlane(g, '五一公寓', 'WUYI RESIDENCE · 大堂', '#ffd98a', 4.6, 0.86, -2.0, 2.75, -6.72, 0, 1.4);
    addClerk(g, -2.0, -6.1, 0, 0x2c2118, 0xe8b98f, 0x1a1410);
    // 电梯（右墙）
    for (let i = 0; i < 2; i++) {
      const z = -4.4 + i * 3.0;
      bx(g, 0.16, 2.5, 1.9, 9.84, 1.3, z, std(0x2a2622, 0.5, 0.3));
      bx(g, 0.06, 2.3, 1.06, 9.72, 1.2, z - 0.42, metal); bx(g, 0.06, 2.3, 1.06, 9.72, 1.2, z + 0.42, metal);
      bx(g, 0.06, 0.05, 1.2, 9.71, 2.45, z, std(0x14161a, 0.4, 0.4));
      pl(g, 0.5, 0.16, 9.68, 2.62, z, emis(2.0, 0.9, 0.25), 0, -Math.PI / 2);
      pl(g, 0.14, 0.24, 9.64, 1.25, z + 1.1, emis(0.9, 1.6, 1.9), 0, -Math.PI / 2);
      S.push({ x0: 9.4, x1: 10, z0: z - 1.0, z1: z + 1.0 });
    }
    // 沙发区（左侧）
    pl(g, 4.6, 3.4, -6.3, FLOOR + 0.012, 1.0, std(0x5a1f2a, 0.95, 0.0), -Math.PI / 2);
    function sofa(x, z, ry) {
      const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry || 0; g.add(grp);
      bx(grp, 2.4, 0.42, 0.95, 0, 0.3, 0, leather); bx(grp, 2.4, 0.62, 0.22, 0, 0.72, -0.4, leather);
      bx(grp, 0.24, 0.58, 0.95, -1.2, 0.6, 0, leather); bx(grp, 0.24, 0.58, 0.95, 1.2, 0.6, 0, leather);
      bx(grp, 1.04, 0.14, 0.8, -0.54, 0.57, 0.03, std(0x6b3a46, 0.65, 0.05)); bx(grp, 1.04, 0.14, 0.8, 0.54, 0.57, 0.03, std(0x6b3a46, 0.65, 0.05));
      S.push(ry ? { x0: x - 0.55, x1: x + 0.55, z0: z - 1.3, z1: z + 1.3 } : { x0: x - 1.3, x1: x + 1.3, z0: z - 0.55, z1: z + 0.55 });
    }
    sofa(-7.6, 1.0, Math.PI / 2); sofa(-5.0, 1.0, -Math.PI / 2);
    // 茶几
    bx(g, 1.1, 0.06, 1.7, -6.3, 0.46, 1.0, glassMat(0xbfe6ff, 0.35)); bx(g, 0.9, 0.36, 1.5, -6.3, 0.24, 1.0, std(0x2a2118, 0.6, 0.1));
    S.push({ x0: -6.9, x1: -5.7, z0: 0.1, z1: 1.9 });
    // 信报箱（左墙近门）
    pl(g, 1.9, 1.9, -9.86, 1.55, 4.4, mapMat(mailTex(), 0.9), 0, Math.PI / 2);
    bx(g, 0.16, 2.0, 2.0, -9.92, 1.55, 4.4, std(0x2a2d33, 0.5, 0.4));
    // 绿植 + 吊灯
    addPlant(g, -9.0, -5.9, 1.15); addPlant(g, 8.9, 5.9, 1.1); addPlant(g, -9.0, 6.0, 0.95);
    for (let i = 0; i < 2; i++) { const z = -1.0 + i * 4.0; cyl(g, 0.02, 0.02, 0.9, 6, 0.2, 3.15, z, gold); cyl(g, 0.62, 0.5, 0.26, 20, 0.2, 2.66, z, emis(2.0, 1.6, 1.0)); }
    pl(g, 1.2, 1.5, 9.86, 2.1, 3.6, mapMat(posterTex('五一', 'WUYI PLAZA', '#2a1c10', '#ffd98a'), 0.9), 0, -Math.PI / 2);
    return { solids: S, counter: { x: -2.0, z: -4.0, r: 2.7 }, lights: [[-3.6, 2.95, -1.6], [3.8, 2.95, 2.6]] };
  }

  // ---- 酒吧 ----
  function buildBar(g, v, W) {
    const S = [];
    shell(g, { floor: tileTex('#241a2a', '#120c16', '#2c2034'), wall: 0x1d1622, wainscot: 0x120c16, ceil: 0x0f0b14, lightR: 1.9, lightG: 0.5, lightB: 1.3, floorRough: 0.45, doorGlow: 0xff7ab8 });
    const dark = std(0x16121c, 0.5, 0.2), wood = std(0x2a1c16, 0.6, 0.08), chrome = std(0xb8c0c8, 0.25, 0.9), red = std(0x7a1f2c, 0.6, 0.08);
    // 吧台（左侧沿 z）
    bx(g, 1.15, 1.08, 9.4, -7.0, 0.56, -1.0, wood); bx(g, 1.4, 0.09, 9.7, -7.0, 1.14, -1.0, dark);
    bx(g, 0.04, 0.05, 9.3, -6.41, 0.86, -1.0, emis(0.3, 1.9, 2.2));
    bx(g, 0.04, 0.04, 9.3, -6.41, 0.12, -1.0, emis(2.2, 0.35, 1.2));
    S.push({ x0: -7.6, x1: -6.4, z0: -5.85, z1: 3.85 });
    // 吧台后酒柜（左墙）
    pl(g, 8.2, 1.9, -9.86, 2.0, -1.0, mapMat(bottleTex(3), 1.35), 0, Math.PI / 2);
    bx(g, 0.1, 0.1, 8.6, -9.84, 0.98, -1.0, dark); bx(g, 0.1, 0.1, 8.6, -9.84, 3.0, -1.0, dark);
    // 吧台高脚凳
    for (let i = 0; i < 5; i++) {
      const z = -4.4 + i * 1.7;
      cyl(g, 0.2, 0.22, 0.08, 14, -5.8, 0.72, z, red); cyl(g, 0.04, 0.05, 0.7, 8, -5.8, 0.36, z, chrome); cyl(g, 0.22, 0.24, 0.05, 14, -5.8, 0.03, z, chrome);
      cyl(g, 0.14, 0.14, 0.04, 12, -5.8, 0.3, z, chrome);
    }
    addClerk(g, -8.6, -1.0, Math.PI / 2, 0x1a1620, 0xe0b090, 0x0f0c0a);
    // 舞池
    const dTex = danceTex(); dTex.wrapS = dTex.wrapT = THREE.RepeatWrapping; dTex.repeat.set(4, 3);
    pl(g, 5.4, 4.0, 3.2, FLOOR + 0.015, 1.0, new THREE.MeshBasicMaterial({ map: dTex, color: new THREE.Color(0.95, 0.85, 0.95), toneMapped: false }), -Math.PI / 2);
    // 镜面球
    const ball = sph(g, 0.42, 3.2, 3.1, 1.0, std(0xcfd8e2, 0.08, 1.0, { envMapIntensity: 1.8 }), 18);
    cyl(g, 0.015, 0.015, 0.5, 6, 3.2, 3.4, 1.0, chrome);
    if (W && W.spinners) W.spinners.push({ obj: ball, axis: 'y', speed: 0.9 });
    // 卡座（右墙）
    for (let i = 0; i < 2; i++) {
      const z = -3.6 + i * 4.2;
      bx(g, 1.9, 0.9, 0.55, 8.6, 0.47, z - 0.9, red); bx(g, 1.9, 0.9, 0.55, 8.6, 0.47, z + 0.9, red);
      cyl(g, 0.6, 0.6, 0.06, 18, 8.2, 0.78, z, dark); cyl(g, 0.06, 0.08, 0.74, 8, 8.2, 0.4, z, chrome);
      cyl(g, 0.05, 0.05, 0.2, 8, 8.2, 0.9, z - 0.1, emis(2.2, 0.6, 0.3)); cyl(g, 0.05, 0.05, 0.16, 8, 8.42, 0.88, z + 0.18, emis(0.5, 1.6, 2.2));
      S.push({ x0: 7.5, x1: 9.6, z0: z - 1.25, z1: z + 1.25 });
    }
    // 霓虹招牌
    signPlane(g, '解放西酒吧', 'JIE FANG XI · LIVE MUSIC', '#ff3d8a', 5.0, 0.92, -1.2, 3.0, -6.88, 0, 1.55);
    signPlane(g, 'COCKTAIL', 'HAPPY HOUR 20:00-02:00', '#3be0ff', 2.6, 0.56, -1.2, 2.2, -6.88, 0, 1.45);
    bx(g, 0.05, 0.06, 10.5, 9.86, 2.5, -1.0, emis(2.2, 0.35, 1.2)); bx(g, 0.05, 0.06, 10.5, 9.86, 2.3, -1.0, emis(0.3, 1.8, 2.2));
    return { solids: S, counter: { x: -5.6, z: -1.0, r: 3.0 }, lights: [[-4.6, 2.95, -1.2], [3.6, 2.95, 1.6]] };
  }

  // ============================================================ 店铺定义
  const VENUES = [
    { kind: 'store', name: '星城便利店 24H', short: '便利店', en: '24H CONVENIENCE', color: 0x35e0a1, css: '#35e0a1', shop: { kind: 'store', name: '星城便利店' }, build: buildStore, lightCol: 0xeaf4ff },
    { kind: 'gun', name: '武装国度', short: '武装国度', en: 'GUN SHOP', color: 0xff7b4a, css: '#ff7b4a', shop: { kind: 'gun', name: '武装国度' }, build: buildGun, lightCol: 0xffd9a0 },
    { kind: 'barber', name: '星城理发', short: '理发店', en: 'HAIR SALON', color: 0x4fd8ff, css: '#4fd8ff', shop: { kind: 'barber', name: '星城理发' }, build: buildBarber, lightCol: 0xf2f6ff },
    { kind: 'clothes', name: '潮流服饰', short: '服饰店', en: 'TREND WEAR', color: 0xff5fa8, css: '#ff5fa8', shop: { kind: 'clothes', name: '潮流服饰' }, build: buildClothes, lightCol: 0xffe2c4 },
    { kind: 'noodle', name: '老长沙粉面馆', short: '粉面馆', en: 'CHANGSHA NOODLES', color: 0xffc24a, css: '#ffc24a', shop: { kind: 'noodle', name: '老长沙粉面馆' }, build: buildNoodle, lightCol: 0xffd2a0 },
    { kind: 'netcafe', name: '星城网咖', short: '网咖', en: 'INTERNET CAFE', color: 0xa06bff, css: '#a06bff', shop: { kind: 'netcafe', name: '星城网咖' }, build: buildNetcafe, lightCol: 0xc9a8ff },
    { kind: 'lobby', name: '五一公寓大堂', short: '公寓大堂', en: 'WUYI RESIDENCE', color: 0xffd98a, css: '#ffd98a', shop: { kind: 'lobby', name: '五一公寓大堂' }, build: buildLobby, lightCol: 0xffe6c0 },
    { kind: 'bar', name: '解放西酒吧', short: '酒吧', en: 'LIVE MUSIC BAR', color: 0xff3d8a, css: '#ff3d8a', shop: { kind: 'bar', name: '解放西酒吧' }, build: buildBar, lightCol: 0xffb0d8 },
  ];

  // ============================================================ 入口选址
  function roadGrid() {
    const C = window.NC_CITY, grid = new Map(), CS = 80;
    if (!C || !C.r) return { get: function () { return null; } };
    for (let ri = 0; ri < C.r.length; ri++) {
      const r = C.r[ri]; if (r[0] > 5) continue;
      for (let i = 2; i < r.length - 2; i += 2) {
        const ax = r[i], az = r[i + 1], bx = r[i + 2], bz = r[i + 3];
        const s = [ax, az, bx, bz];
        const x0 = Math.floor((Math.min(ax, bx) - 32) / CS), x1 = Math.floor((Math.max(ax, bx) + 32) / CS);
        const z0 = Math.floor((Math.min(az, bz) - 32) / CS), z1 = Math.floor((Math.max(az, bz) + 32) / CS);
        for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) { const k = gx * 10000 + gz; let a = grid.get(k); if (!a) { a = []; grid.set(k, a); } a.push(s); }
      }
    }
    return {
      dist: function (x, z) {
        const a = grid.get(Math.floor(x / CS) * 10000 + Math.floor(z / CS)); if (!a) return 999;
        let best = 999;
        for (let i = 0; i < a.length; i++) {
          const s = a[i], dx = s[2] - s[0], dz = s[3] - s[1], L2 = dx * dx + dz * dz || 1;
          let t = ((x - s[0]) * dx + (z - s[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const d = Math.hypot(x - (s[0] + dx * t), z - (s[1] + dz * t)); if (d < best) best = d;
        }
        return best;
      },
    };
  }
  function findFacades(W, n) {
    const sp = W.spawn || { x: -250, z: 144 };
    const rg = roadGrid();
    const cands = [];
    for (let i = 0; i < W.aabbs.length; i++) {
      const b = W.aabbs[i]; const w = b.x1 - b.x0, d = b.z1 - b.z0;
      if (w < 6 || d < 6 || w > 70 || d > 70 || b.h < 9 || b.h > 150) continue;
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; const dist = Math.hypot(cx - sp.x, cz - sp.z);
      if (dist > 430) continue;
      const sides = [[cx, b.z0, 0, -1, 1, 0, w], [cx, b.z1, 0, 1, 1, 0, w], [b.x0, cz, -1, 0, 0, 1, d], [b.x1, cz, 1, 0, 0, 1, d]];
      let found = null;
      for (let si = 0; si < 4 && !found; si++) {
        const sd = sides[si], sx = sd[0], sz = sd[1], nx = sd[2], nz = sd[3], tx = sd[4], tz = sd[5], span = sd[6];
        const half = Math.min(span * 0.5, 6);
        const shifts = [0, -half * 0.5, half * 0.5];
        for (let k = 0; k < shifts.length && !found; k++) {
          const dx0 = sx + tx * shifts[k], dz0 = sz + tz * shifts[k];
          let ok = true;
          for (let o = -2.2; o <= 2.21 && ok; o += 1.1) { const px = dx0 + tx * o + nx * 0.9, pz = dz0 + tz * o + nz * 0.9; if (NC.hitAABB(px, pz, 0.5) || NC.inWater(px, pz)) ok = false; }
          if (!ok) continue;
          const px2 = dx0 + nx * 2.6, pz2 = dz0 + nz * 2.6;
          if (NC.hitAABB(px2, pz2, 0.8) || NC.inWater(px2, pz2)) continue;
          const rd = rg.dist(px2, pz2); if (rd > 26) continue;
          found = { bi: i, wx: dx0, wz: dz0, nx: nx, nz: nz, dist: dist, score: rd + dist * 0.02 };
        }
      }
      if (found) cands.push(found);
    }
    cands.sort(function (a, b) { return a.dist - b.dist; });
    // 每个建筑只取一个入口；优先近处、其次临街
    const picked = [], used = {};
    for (let i = 0; i < cands.length && picked.length < n; i++) {
      const c = cands[i]; if (used[c.bi]) continue; used[c.bi] = 1; picked.push(c);
    }
    return picked;
  }

  // ============================================================ 街边入口门面
  const glowMap = { t: null };
  function makeDoor(scene, W, venue, facade, idx) {
    const g = new THREE.Group();
    g.position.set(facade.wx, 0.03, facade.wz);
    g.rotation.y = Math.atan2(facade.nx, facade.nz);   // 本地 +z 指向室外
    const dark = std(0x1b1e24, 0.4, 0.65), brass = std(0xc9a25a, 0.3, 0.85);
    // 门框
    bx(g, 0.16, 2.6, 0.26, -1.05, 1.3, 0.12, dark); bx(g, 0.16, 2.6, 0.26, 1.05, 1.3, 0.12, dark);
    bx(g, 2.26, 0.16, 0.28, 0, 2.66, 0.12, dark);
    // 玻璃门扇
    const gm = new THREE.MeshStandardMaterial({ color: 0x1a2430, emissive: new THREE.Color(venue.color), emissiveIntensity: 0.55, roughness: 0.08, metalness: 0.25, envMapIntensity: 1.2 });
    bx(g, 0.9, 2.42, 0.06, -0.47, 1.28, 0.11, gm); bx(g, 0.9, 2.42, 0.06, 0.47, 1.28, 0.11, gm);
    bx(g, 0.05, 2.42, 0.08, 0, 1.28, 0.12, dark);
    bx(g, 0.05, 0.62, 0.05, -0.14, 1.2, 0.18, brass); bx(g, 0.05, 0.62, 0.05, 0.14, 1.2, 0.18, brass);
    // 两侧霓虹灯条
    const nm = emis(venue.color === 0xffd98a ? 1.6 : 1.5, 1, 1); nm.color.setHex(venue.color); nm.color.multiplyScalar(1.9);
    bx(g, 0.05, 2.45, 0.06, -1.18, 1.32, 0.2, nm); bx(g, 0.05, 2.45, 0.06, 1.18, 1.32, 0.2, nm);
    // 雨棚
    bx(g, 3.7, 0.1, 1.0, 0, 3.52, 0.5, dark);
    bx(g, 3.66, 0.04, 0.9, 0, 3.46, 0.5, emis(venue.color === 0xffd98a ? 1.3 : 0.9, 0.9, 0.9)); // 棚底灯带（占位，下方覆写颜色）
    g.children[g.children.length - 1].material.color.setHex(venue.color).multiplyScalar(0.9);
    // 招牌
    const sg = signPlane(g, venue.short, venue.en, venue.css, 3.1, 0.74, 0, 3.02, 0.2, 0, 1.45);
    // 门口地垫 + 地面光晕
    const matM = new THREE.MeshStandardMaterial({ color: 0x14161c, emissive: new THREE.Color(venue.color), emissiveIntensity: 0.22, roughness: 0.9 });
    pl(g, 2.2, 1.15, 0, 0.012, 0.82, matM, -Math.PI / 2);
    if (!glowMap.t) glowMap.t = glowTex();
    const gl = new THREE.MeshBasicMaterial({ map: glowMap.t, color: new THREE.Color(venue.color), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const gp = pl(g, 4.4, 3.2, 0, 0.02, 1.25, gl, -Math.PI / 2); gp.renderOrder = 2;
    // 门边小灯箱（营业中）
    pl(g, 0.5, 0.2, 1.02, 2.2, 0.2, mapMat(cnv(96, 40, function (x, w, h) { x.fillStyle = '#06140c'; x.fillRect(0, 0, w, h); x.fillStyle = '#6dff9a'; x.font = '700 22px "Microsoft YaHei", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('营业中', w / 2, h / 2 + 1); }), 1.5));
    scene.add(g);
    return g;
  }

  // ============================================================ 室内单元
  function buildCell(scene, W, venue, idx) {
    // 选址：城区东南远郊的空旷带（不与任何建筑/水域重叠）
    let cx = 4340, cz = 3230 + idx * 84;
    for (let t = 0; t < 12; t++) {
      let ok = true;
      for (let i = 0; i < W.aabbs.length && ok; i++) { const b = W.aabbs[i]; if (b.x1 > cx - 13 && b.x0 < cx + 13 && b.z1 > cz - 11 && b.z0 < cz + 11) ok = false; }
      if (ok) for (let dx = -10; dx <= 10 && ok; dx += 5) for (let dz = -7; dz <= 9 && ok; dz += 4) if (NC.inWater(cx + dx, cz + dz)) ok = false;
      if (ok) break;
      cz += 37; if (cz > 3850) { cz = 3240; cx -= 28; }
    }
    const g = new THREE.Group(); g.position.set(cx, 0, cz); g.visible = false; scene.add(g);
    const res = venue.build(g, venue, W);
    // 室内可交互物：自动售货机 / 壁挂电视 / 点唱机（靠近按 E 互动）
    const props = [], solids = res.solids || [];
    function addProp(kind, x, z, w, h, d, col, glow) {
      const grp = new THREE.Group(); grp.position.set(x, 0, z);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(col, 0.42, 0.22));
      body.position.y = h / 2; grp.add(body);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.78, h * 0.58),
        emis((glow >> 16 & 255) / 255, (glow >> 8 & 255) / 255, (glow & 255) / 255));
      face.position.set(0, h * 0.6, -d / 2 - 0.008); face.rotation.y = Math.PI; grp.add(face);
      g.add(grp);
      solids.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
      props.push({ kind: kind, x: x, z: z, r: 2.1, mesh: grp, screen: face });
    }
    addProp('vending', RX - 1.05, RZ - 4.1, 0.95, 2.05, 0.65, 0x1e4b7a, 0x4fd8ff);
    addProp('jukebox', -RX + 1.05, RZ - 4.1, 0.92, 1.85, 0.62, 0x6b2438, 0xff9a52);
    // 壁挂电视（不占地面空间）
    const tvGrp = new THREE.Group(); tvGrp.position.set(0, 2.05, -RZ + 0.18);
    tvGrp.add(new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.92, 0.1), std(0x14161c, 0.3, 0.35)));
    const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.74), emis(0.35, 0.65, 0.9));
    tvScreen.position.z = 0.058; tvGrp.add(tvScreen); g.add(tvGrp);
    props.push({ kind: 'tv', x: 0, z: -RZ + 1.4, r: 2.2, mesh: tvGrp, screen: tvScreen });
    // 室内补光（作为单元子节点，仅当该室内单元可见时参与渲染）
    const Ls = res.lights || [[-4, 2.95, -1], [4, 2.95, 2]];
    for (let li = 0; li < Ls.length; li++) {
      const lt = new THREE.PointLight(venue.lightCol || 0xfff0d8, 1.2, 17, 1.55);
      lt.position.set(Ls[li][0], Ls[li][1], Ls[li][2]);
      g.add(lt);
    }
    g.traverse(function (o) {
      if (!o.isMesh) return;
      const m = o.material;
      if (m && m.isMeshStandardMaterial && !m.transparent) { o.castShadow = true; o.receiveShadow = true; }
      else if (m && m.isMeshBasicMaterial) { o.castShadow = false; o.receiveShadow = false; }
    });
    return {
      id: idx, kind: venue.kind, name: venue.name, short: venue.short, color: venue.color, css: venue.css,
      cx: cx, cz: cz, RX: RX, RZ: RZ, H: H, group: g,
      solids: solids, props: props, counter: res.counter || null, lights: res.lights || [[-4, 2.95, -1], [4, 2.95, 2]],
      lightCol: venue.lightCol || 0xfff0d8,
      shop: venue.shop || null,
      entry: { x: cx, z: cz + RZ - 2.4, yaw: Math.PI },
      exit: { x: cx, z: cz + RZ - 0.2 },
      backYaw: 0,
    };
  }

  // ============================================================ 对外接口
  NC.Interiors = {
    VENUES: VENUES,
    RX: RX, RZ: RZ, H: H,
    init: function (scene, W) {
      const doors = [], cells = [];
      const facades = findFacades(W, VENUES.length);
      for (let i = 0; i < VENUES.length; i++) {
        const v = VENUES[i];
        const cell = buildCell(scene, W, v, i);
        cells.push(cell);
        const f = facades[i];
        if (!f) continue;
        const mesh = makeDoor(scene, W, v, f, i);
        const d = {
          id: i, kind: v.kind, name: v.name, short: v.short, color: v.color, css: v.css, cell: i, group: mesh,
          x: f.wx, z: f.wz, nx: f.nx, nz: f.nz, inYaw: Math.atan2(-f.nx, -f.nz), outYaw: Math.atan2(f.nx, f.nz),
        };
        doors.push(d);
        if (W.addLabel) W.addLabel(f.wx + f.nx * 2.5, f.wz + f.nz * 2.5, v.short);
      }
      NC.Interiors.doors = doors; NC.Interiors.cells = cells;
      return { doors: doors, cells: cells };
    },
    // 玩家（圆形半径 r）在室内单元中是否被阻挡
    hit: function (cell, x, z, r) {
      const lx = x - cell.cx, lz = z - cell.cz;
      const inMain = lx > -RX + r && lx < RX - r && lz > -RZ + r && lz < RZ - r;
      const inDoor = Math.abs(lx) < 0.9 - r && lz >= RZ - r && lz < RZ + 0.62 - r;
      if (!inMain && !inDoor) return true;
      const S = cell.solids;
      for (let i = 0; i < S.length; i++) {
        const b = S[i];
        const cx = lx < b.x0 ? b.x0 : lx > b.x1 ? b.x1 : lx, cz = lz < b.z0 ? b.z0 : lz > b.z1 ? b.z1 : lz;
        const dx = lx - cx, dz = lz - cz;
        if (dx * dx + dz * dz < r * r) return true;
      }
      return false;
    },
    hitSolid: function (cell, lx, lz) {
      const S = cell.solids;
      for (let i = 0; i < S.length; i++) { const b = S[i]; if (lx > b.x0 && lx < b.x1 && lz > b.z0 && lz < b.z1) return true; }
      return false;
    },
    // 电视 / 售货机屏幕闪烁与频道轮换
    tick: function (time) {
      const cells = NC.Interiors.cells;
      if (!cells) return;
      const ch = Math.floor(time / 7) % 4;
      const cols = [[0.35, 0.65, 0.9], [0.9, 0.42, 0.35], [0.35, 0.85, 0.55], [0.85, 0.75, 0.35]];
      const c = cols[ch], flick = 0.88 + 0.12 * Math.sin(time * 5.3);
      for (const cell of cells) {
        for (const p of cell.props || []) {
          if (p.kind === 'tv') p.screen.material.color.setRGB(c[0] * flick, c[1] * flick, c[2] * flick);
          else if (p.kind === 'vending') p.screen.material.color.setRGB(0.28 + 0.08 * Math.sin(time * 2.4), 0.82, 1.0);
        }
      }
    },
    // 室内平面图（小地图）
    drawPlan: function (ctx, S, cell, px, pz, camYaw) {
      ctx.fillStyle = '#0c1220'; ctx.fillRect(0, 0, S, S);
      const sc = S / 27, ox = S / 2 - cell.cx * sc, oz = S / 2 - (cell.cz + 0.8) * sc;
      const X = function (x) { return ox + x * sc; }, Z = function (z) { return oz + z * sc; };
      // 房间
      ctx.fillStyle = 'rgba(70,92,140,0.35)';
      ctx.fillRect(X(cell.cx - RX), Z(cell.cz - RZ), RX * 2 * sc, RZ * 2 * sc);
      ctx.fillStyle = 'rgba(70,92,140,0.2)';
      ctx.fillRect(X(cell.cx - 1.05), Z(cell.cz + RZ), 2.1 * sc, 1.9 * sc);
      ctx.strokeStyle = 'rgba(190,220,255,0.85)'; ctx.lineWidth = 2;
      ctx.strokeRect(X(cell.cx - RX), Z(cell.cz - RZ), RX * 2 * sc, RZ * 2 * sc);
      // 家具
      ctx.fillStyle = 'rgba(160,185,230,0.45)';
      for (let i = 0; i < cell.solids.length; i++) { const b = cell.solids[i]; ctx.fillRect(X(cell.cx + b.x0), Z(cell.cz + b.z0), (b.x1 - b.x0) * sc, (b.z1 - b.z0) * sc); }
      // 出口
      ctx.fillStyle = '#5dff9a'; ctx.fillRect(X(cell.cx - 1.05), Z(cell.cz + RZ) - 3, 2.1 * sc, 6);
      // 柜台（可交易）
      if (cell.counter) { ctx.strokeStyle = cell.css; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(cell.cx + cell.counter.x), Z(cell.cz + cell.counter.z), cell.counter.r * sc, 0, 7); ctx.stroke(); }
      // 玩家
      const qx = X(px), qz = Z(pz);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(qx, qz, 4, 0, 7); ctx.fill();
      ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(qx, qz); ctx.lineTo(qx + Math.sin(camYaw) * 14, qz + Math.cos(camYaw) * 14); ctx.stroke();
      ctx.font = '700 10px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = cell.css;
      ctx.fillText(cell.name, S / 2, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '600 9px "Microsoft YaHei", sans-serif';
      ctx.fillText('室内平面图 · 门口按 E 离开', S / 2, S - 8);
    },
  };
})(window.NC);

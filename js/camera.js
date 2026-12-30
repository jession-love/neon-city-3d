/* 星城 3D — 相机模块（零延迟旋转 / 距离平滑 / 碰撞遮挡 / 引擎盖视角） */
(function (NC) {
  'use strict';
  let G, player, cam, I, camera, _inside, camRay;
  function computeCamPos() {
    let tx, ty, tz, dist;
    if (player.car && G.camMode === 1) {
      // 引擎盖 / 第一人称视角：镜头固定在车头（摩托为头盔位），鼠标可环视
      const c = player.car, S = c.spec || {}, moto = c.type === 'moto';
      const fx = Math.sin(c.angle), fz = Math.cos(c.angle);
      const off = moto ? 0.02 : (S.l || 4.4) * 0.17;
      const hy = moto ? 1.42 : (c.type === 'suv' || c.type === 'van' || c.type === 'apc' || c.type === 'tank' || c.type === 'truck') ? 1.58 : 1.22;
      const px = c.x + fx * off, pz = c.z + fz * off, py = hy + (c.pitch || 0) * 0.5;
      const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      const lx = Math.sin(cam.yaw) * cp, ly = -sp + 0.06, lz = Math.cos(cam.yaw) * cp;
      return { x: px, y: py, z: pz, tx: px + lx * 20, ty: py + ly * 20, tz: pz + lz * 20 };
    }
    if (player.car) {
      const c = player.car;
      tx = c.x; ty = 2.0; tz = c.z;
      dist = 9.8 + Math.min(2.4, Math.abs(c.speed) * 0.035);
    } else {
      // 越肩镜头：视点向右侧偏移，主角位于画面左下方，准星不被身体遮挡
      const cp0 = Math.cos(cam.pitch), fx0 = Math.sin(cam.yaw), fz0 = Math.cos(cam.yaw);
      const sh = player.aiming ? (player.inCover ? 0.52 : 0.66) : 0.42;
      tx = player.x - fz0 * sh;
      ty = player.y + (player.swimming ? (player.underwater ? 0.45 : 0.68) : player.slideT > 0 ? 0.95 : player.vaultT > 0 ? 1.7 : player.landT > 0 ? 1.3 : 1.5);
      tz = player.z + fx0 * sh;
      dist = player.swimming ? (player.underwater ? 5.0 : 5.4) : player.aiming ? (player.inCover ? 3.3 : 4.0) : 5.7;
    }
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
    let dx = tx - fx * cp * dist, dy = ty + sp * dist + 0.3, dz = tz - fz * cp * dist;
    const hit = camRay(tx, ty, tz, dx, dy, dz);
    if (hit < 1) {
      const k = Math.max(0.05, hit - 0.04);
      dx = tx + (dx - tx) * k; dy = ty + (dy - ty) * k; dz = tz + (dz - tz) * k;
    }
    const minY = player.swimming ? (player.underwater ? -0.35 : 0.42) : 0.55;
    if (dy < minY) dy = minY;
    if (_inside()) {
      // 室内：把相机沿视线收进房间盒内（墙 / 天花板 / 地面）
      const c = _inside(), x0 = c.cx - c.RX + 0.4, x1 = c.cx + c.RX - 0.4, z0 = c.cz - c.RZ + 0.4, z1 = c.cz + c.RZ + 1.5, y0 = 0.5, y1 = c.H - 0.3;
      const ddx = dx - tx, ddy = dy - ty, ddz = dz - tz;
      let t = 1;
      if (ddx > 1e-6) t = Math.min(t, (x1 - tx) / ddx); else if (ddx < -1e-6) t = Math.min(t, (x0 - tx) / ddx);
      if (ddy > 1e-6) t = Math.min(t, (y1 - ty) / ddy); else if (ddy < -1e-6) t = Math.min(t, (y0 - ty) / ddy);
      if (ddz > 1e-6) t = Math.min(t, (z1 - tz) / ddz); else if (ddz < -1e-6) t = Math.min(t, (z0 - tz) / ddz);
      t = Math.max(0.05, t - 0.02);
      if (t < 1) { dx = tx + ddx * t; dy = ty + ddy * t; dz = tz + ddz * t; }
      dy = NC.clamp(dy, y0, y1);
    }
    return { x: dx, y: dy, z: dz, tx, ty, tz };
  }
  function snapCamera() {
    const p = computeCamPos();
    cam.x = p.x; cam.y = p.y; cam.z = p.z;
    cam.dist = Math.hypot(p.x - p.tx, p.y - p.ty, p.z - p.tz);
    camera.position.set(cam.x, cam.y, cam.z);
    camera.lookAt(p.tx, p.ty, p.tz);
  }

  // 非锁定模式的边缘转向曲线：小死区 + 1.3 次幂（小幅移动就有响应，越靠边转得越快）
  function edgeSteer(v) {
    const dz = 0.07, a = Math.abs(v);
    if (a <= dz) return 0;
    const k = Math.pow((a - dz) / (1 - dz), 1.3);
    return v < 0 ? -k : k;
  }

  function updateCamera(dt) {
    if (G.freeCam) {
      const f = G.freeCam;
      camera.position.set(f.p[0], f.p[1], f.p[2]);
      camera.lookAt(f.t[0], f.t[1], f.t[2]);
      if (f.fov && camera.fov !== f.fov) { camera.fov = f.fov; camera.updateProjectionMatrix(); }
      I.mouse.dx = 0; I.mouse.dy = 0;
      return;
    }
    if (G.state === 'menu') {
      if (G.menuYaw === undefined) G.menuYaw = -2.02;
      G.menuYaw += dt * 0.028;
      const cx = -330, cz = 130, R = 580;
      camera.position.set(cx + Math.sin(G.menuYaw) * R, 190 + Math.sin(G.time * 0.16) * 8, cz + Math.cos(G.menuYaw) * R);
      camera.lookAt(-250, 135, 30);
      if (camera.fov !== 52) { camera.fov = 52; camera.updateProjectionMatrix(); }
      I.mouse.dx = 0; I.mouse.dy = 0;
      return;
    }
    // 瞄准 / 腰射分开灵敏度：举枪瞄准时按 aimSens 比例放慢，便于精确跟枪
    const sens = 0.0034 * (G.sens || 1) * (!player.car && player.aiming ? (G.aimSens || 0.75) : 1);
    const sensE = 1 + ((G.sens || 1) - 1) * 0.7;   // 边缘转向随灵敏度同步调整（幅度略缓）
    if (player.car) {
      const c = player.car;
      let steer = 0;
      if (I.mouse.locked) {
        if (Math.abs(I.mouse.dx) > 0.1) { cam.yaw -= I.mouse.dx * sens * 1.15; cam.manualT = 2.0; }
      } else {
        if (I.mouse.has) {
          if (Math.abs(I.mouse.dx) > 0.1) { cam.yaw -= I.mouse.dx * sens * 0.9; cam.manualT = 2.0; }
          steer = edgeSteer((I.mouse.cx / Math.max(1, window.innerWidth)) * 2 - 1);
        }
        if (Math.abs(steer) > 0.02) { cam.yaw -= steer * 2.6 * sensE * dt; cam.manualT = 0.45; }
      }
      cam.manualT = Math.max(0, cam.manualT - dt);
      if (cam.manualT <= 0) cam.yaw = NC.angleTo(cam.yaw, c.angle, dt * 1.6);
      cam.pitch = NC.lerp(cam.pitch, 0.19, Math.min(1, dt * 1.6));
    } else if (!(G.panelOpen || G.wheelOpen || G.phoneOpen)) {
      if (I.mouse.locked) {
        cam.yaw -= I.mouse.dx * sens;
        cam.pitch = NC.clamp(cam.pitch + I.mouse.dy * sens, -0.32, 1.02);
      } else if (I.mouse.has) {
        // 非指针锁定（内嵌预览 / 无法锁定鼠标）：相对位移即时转向 + 鼠标偏离画面中心持续转向（双通道，跟手）
        cam.yaw -= I.mouse.dx * sens * 0.9;
        cam.pitch = NC.clamp(cam.pitch + I.mouse.dy * sens * 0.9, -0.32, 1.02);
        const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
        const ax = edgeSteer((I.mouse.cx / w) * 2 - 1), ay = edgeSteer((I.mouse.cy / h) * 2 - 1);
        cam.yaw -= ax * 4.6 * sensE * dt;
        cam.pitch = NC.clamp(cam.pitch + ay * 2.4 * sensE * dt, -0.32, 1.02);
      }
    }
    I.mouse.dx = 0; I.mouse.dy = 0;
    const p = computeCamPos();
    if (player.car && G.camMode === 1) {
      // 引擎盖视角：相机直接贴在车头，零延迟跟随
      cam.x = p.x; cam.y = p.y; cam.z = p.z; cam.dist = 0;
    } else {
      // 视角旋转零延迟：相机始终在「目标点 + 当前朝向 × 距离」上，鼠标一动手就立刻转过去；
      // 只对镜头距离做平滑（贴墙收近快、离开恢复慢），避免碰撞收放时镜头瞬移，也不会再拖慢转向
      const odx = p.x - p.tx, ody = p.y - p.ty, odz = p.z - p.tz;
      const dNow = Math.hypot(odx, ody, odz) || 0.001;
      if (!(cam.dist > 0)) cam.dist = dNow;
      // 镜头碰撞弹性：被墙体突然顶近时给一点轻微震感，收近后回弹更柔和
      if (dNow < cam.dist - 0.55 && dt > 0) G.shake = Math.max(G.shake, 1.3);
      if (Math.abs(cam.dist - dNow) < 0.004) cam.dist = dNow;
      else cam.dist += (dNow - cam.dist) * (1 - Math.exp(-dt * (dNow < cam.dist ? 34 : 7)));
      const ds = cam.dist / dNow;
      cam.x = p.tx + odx * ds; cam.y = p.ty + ody * ds; cam.z = p.tz + odz * ds;
      // 仅在距离平滑“外扩恢复”时相机可能越过遮挡，补一次射线检测（贴墙、拐角不穿模）
      if (cam.dist > dNow + 0.004) {
        const h2 = camRay(p.tx, p.ty, p.tz, cam.x, cam.y, cam.z);
        if (h2 < 1) {
          const kk = Math.max(0.05, h2 - 0.04);
          cam.x = p.tx + (cam.x - p.tx) * kk; cam.y = p.ty + (cam.y - p.ty) * kk; cam.z = p.tz + (cam.z - p.tz) * kk;
          cam.dist = Math.hypot(cam.x - p.tx, cam.y - p.ty, cam.z - p.tz);
        }
      }
    }
    if (cam.y < (player.swimming ? (player.underwater ? -0.35 : 0.42) : 0.55)) cam.y = player.swimming ? (player.underwater ? -0.35 : 0.42) : 0.55;
    if (_inside()) {
      cam.x = NC.clamp(cam.x, _inside().cx - _inside().RX + 0.35, _inside().cx + _inside().RX - 0.35);
      cam.z = NC.clamp(cam.z, _inside().cz - _inside().RZ + 0.35, _inside().cz + _inside().RZ + 1.45);
      cam.y = NC.clamp(cam.y, 0.5, _inside().H - 0.25);
    }
    // 镜头贴得太近时隐藏主角，避免看到模型内部
    const cd = Math.hypot(cam.x - p.tx, cam.y - p.ty, cam.z - p.tz);
    G.camClose = cd < 1.05;
    if (G.camClose && player.mesh) player.mesh.visible = false;
    let sx = 0, sy = 0;
    if (G.shake > 0.05) {
      G.shake *= Math.pow(0.015, dt);
      sx = (Math.random() - 0.5) * G.shake * 0.045; sy = (Math.random() - 0.5) * G.shake * 0.045;
    } else G.shake = 0;
    camera.position.set(cam.x + sx, cam.y + sy, cam.z + sx);
    camera.lookAt(p.tx + sx * 0.4, p.ty + sy * 0.4, p.tz);
    // 开火后坐力（视角上抬 + 随机水平偏移，指数回落）
    if (cam.kickP !== 0 || cam.kickY !== 0) {
      cam.kickP *= Math.exp(-dt * 7); cam.kickY *= Math.exp(-dt * 7);
      if (Math.abs(cam.kickP) < 0.0004) cam.kickP = 0;
      if (Math.abs(cam.kickY) < 0.0004) cam.kickY = 0;
      camera.rotateX(cam.kickP); camera.rotateY(cam.kickY);
    }
    const targetFov = player.car
      ? (G.camMode === 1 ? 66 + Math.min(14, Math.abs(player.car.speed) * 0.26) : 62 + Math.min(15, Math.abs(player.car.speed) * 0.3))
      : player.swimming ? (player.sprinting ? 70 : 66)
      : (player.aiming ? 52 : (player.sprinting ? 68 : 62));
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
  }

  NC.Camera = {
    init: function (api) { G = api.G; player = api.player; cam = api.cam; I = api.I; camera = api.camera; _inside = api.insideCell; camRay = api.camRay; },
    computeCamPos: computeCamPos, snapCamera: snapCamera, edgeSteer: edgeSteer, updateCamera: updateCamera,
  };
})(window.NC);

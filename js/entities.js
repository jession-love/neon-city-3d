/* NEON CITY 3D — 车辆物理 / 行人 */
(function (NC) {
  'use strict';

  // ======================= 车辆 =======================
  // 夜间车灯体积光 + 地面光池（共享几何与材质，按距离动态开关）
  let BEAM_GEO = null, BEAM_MAT = null, POOL_GEO = null, POOL_MAT = null, TAIL_MAT = null, POOL_TEX = null;
  function poolTexture(kind) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 78, 4, 32, 78, 76);
    if (kind === 'tail') {
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.42)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    } else {
      gr.addColorStop(0, 'rgba(255,255,255,0.98)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.72, 'rgba(255,255,255,0.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    }
    g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
    const t = new THREE.CanvasTexture(c); t.needsUpdate = true;
    return t;
  }
  class Vehicle {
    constructor(type, color, x, z, angle, opts) {
      opts = opts || {};
      this.type = type;
      this.mesh = NC.makeCar(type, color);
      if (type === 'sport' && opts && opts.ferrari && NC.Assets3D && NC.Assets3D.makeFerrari) {
        const fm = NC.Assets3D.makeFerrari(color);
        if (fm) this.mesh = fm;
      }
      this.spec = this.mesh.userData.spec;
      this.x = x; this.z = z; this.angle = angle;
      this.vx = 0; this.vz = 0; this.speed = 0;
      this.steer = 0; this.steerInput = 0; this.throttle = 0; this.brake = 0; this.handbrake = false; this.reverse = false;
      this.hp = this.spec.hp; this.dead = false; this.deadT = 0;
      this.driver = opts.driver || 'none';
      this.ai = opts.ai || null;
      this.wallCd = 0; this.wheelSpin = 0; this.braking = false;
      this.smokeT = 0; this.fireT = 0; this.copOut = false;
      this.nitro = 100; this.boost = 0;
      this.sirenT = Math.random() * 3;
      this.hitFlash = 0;
      this.pitch = 0; this.roll = 0; this.leanZ = 0; this.accelS = 0; this.skidT = 0;
      this.sync(0);
    }

    setBeams(on) {
      if (!this._beams && on) {
        if (!BEAM_GEO) {
          BEAM_GEO = new THREE.ConeGeometry(1.6, 11, 12, 1, true);
          BEAM_GEO.rotateX(-Math.PI / 2); BEAM_GEO.translate(0, 0, 5.5);
          BEAM_MAT = new THREE.MeshBasicMaterial({ color: 0xfff0c4, transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
          // 地面光池：贴地椭圆渐变（前灯暖白 / 尾灯红），共享几何与材质
          POOL_GEO = new THREE.PlaneGeometry(1, 1); POOL_GEO.rotateX(-Math.PI / 2);
          POOL_TEX = poolTexture('head');
          POOL_MAT = new THREE.MeshBasicMaterial({ map: POOL_TEX, color: 0xffe2a8, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
          TAIL_MAT = new THREE.MeshBasicMaterial({ map: POOL_TEX, color: 0xff2f22, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
        }
        const g = new THREE.Group(), hx = (this.spec.w || 1.9) * 0.34, hz = (this.spec.l || 4.4) * 0.48;
        for (const sx of [-1, 1]) { const c = new THREE.Mesh(BEAM_GEO, BEAM_MAT); c.position.set(sx * hx, 0.62, hz); g.add(c); }
        const W0 = this.spec.w || 1.9, L0 = this.spec.l || 4.4;
        // 前灯地面光池：车头前方拉长椭圆
        const hp = new THREE.Mesh(POOL_GEO, POOL_MAT);
        hp.position.set(0, 0.095, hz + L0 * 1.1); hp.scale.set(W0 * 2.4, 1, L0 * 2.6); hp.renderOrder = 3; g.add(hp);
        // 尾灯地面红光：车尾小范围
        const tp = new THREE.Mesh(POOL_GEO, TAIL_MAT);
        tp.position.set(0, 0.09, -hz - L0 * 0.26); tp.scale.set(W0 * 1.3, 1, L0 * 0.7); tp.renderOrder = 3; g.add(tp);
        this.mesh.add(g); this._beams = g;
      }
      if (this._beams) this._beams.visible = !!on;
    }

    sync(dt) {
      const m = this.mesh, S = this.spec, u = m.userData;
      m.position.set(this.x, 0, this.z);
      m.rotation.y = this.angle;
      // 悬挂与姿态：加速抬头 / 刹车点头（俯仰）+ 过弯侧倾；摩托大幅压弯
      const moto = this.type === 'moto', spdA = Math.abs(this.speed);
      const leanT = NC.clamp(-this.steer * spdA * (moto ? 0.03 : 0.0022), moto ? -0.46 : -0.07, moto ? 0.46 : 0.07);
      const latG = (this.yawRate || 0) * this.speed;
      const rollT = NC.clamp(leanT + latG * (moto ? 0.0015 : 0.008), moto ? -0.5 : -0.11, moto ? 0.5 : 0.11);
      const pitchT = NC.clamp(-(this.accelS || 0) * 0.0042, -0.075, 0.075);
      const k = dt > 0 ? Math.min(1, dt * 8) : 0;
      this.roll += (rollT - this.roll) * k;
      this.pitch += (pitchT - this.pitch) * k;
      this.leanZ = this.roll;
      m.rotation.x = this.pitch;
      m.rotation.z = this.roll;
      this.wheelSpin += this.speed * dt / S.wr;
      for (let i = 0; i < u.wheels.length; i++) u.wheels[i].rotation.x = this.wheelSpin;
      for (let i = 0; i < u.fronts.length; i++) u.fronts[i].rotation.y = this.steer * 0.52;
      const b = (this.braking || this.handbrake) ? 3.6 : 1.5;
      u.tailMats[0].emissiveIntensity = b;
    }

    physics(dt) {
      if (this.dead) return;
      const S = this.spec;
      this.wallCd = Math.max(0, this.wallCd - dt);
      // 转向平滑（响应更快：0.09s 到位）
      this.steer += (this.steerInput - this.steer) * Math.min(1, dt * 11);

      const fx = Math.sin(this.angle), fz = Math.cos(this.angle);
      const lx = Math.cos(this.angle), lz = -Math.sin(this.angle); // 局部“左”方向
      let vF = this.vx * fx + this.vz * fz;   // 前向速度
      let vL = this.vx * lx + this.vz * lz;   // 侧向滑移速度
      const vF0 = vF;
      const acc = S.acc;
      // 车型操控差异：跑车手刹更滑（漂移）、SUV / 货车更稳、警车居中；摩托转向更灵活
      const ty = this.type;
      const hbGrip = ty === 'sport' ? 0.85 : ty === 'moto' ? 1.15 : (ty === 'suv' || ty === 'van' || ty === 'truck' || ty === 'apc' || ty === 'tank') ? 2.5 : ty === 'police' ? 1.75 : 1.5;
      const hbYaw = ty === 'sport' ? 1.68 : ty === 'moto' ? 1.25 : (ty === 'suv' || ty === 'van' || ty === 'truck' || ty === 'apc' || ty === 'tank') ? 1.12 : 1.45;

      if (this.throttle > 0) {
        vF += acc * this.throttle * dt * (vF < -0.5 ? 1.7 : 1);
      }
      if (this.brake > 0) {
        if (vF > 0.4) vF -= acc * 1.7 * this.brake * dt;
        else if (this.reverse) vF -= acc * 0.62 * this.brake * dt;
      }
      // 氮气推进
      if (this.boost > 0 && this.throttle > 0) vF += (22 * this.boost) * dt;
      // 阻力
      const drag = this.handbrake ? 2.4 : 0.5;
      vF -= vF * drag * dt;
      if (this.throttle <= 0 && this.brake <= 0) {
        const roll = (this.handbrake ? 9 : 2.6) * dt;
        vF -= Math.sign(vF) * Math.min(Math.abs(vF), roll);
      }
      const vmax = S.vmax * (1 + (this.boost || 0) * 0.32);
      vF = NC.clamp(vF, -S.vmax * 0.38, vmax);
      // 侧向抓地：手刹时抓地骤降 → 漂移；雨天湿滑抓地力下降
      const wet = (NC.Env && NC.Env.S && NC.Env.S.cur) ? (NC.Env.S.cur.wet || 0) : 0;
      const grip = (this.handbrake ? hbGrip : S.grip) * (1 - wet * 0.36);
      vL -= vL * Math.min(1, grip * dt);
      // 胎痕：手刹漂移 / 大侧滑时在路面上留下轮胎印（所有车辆通用）
      this.skidT -= dt;
      if (NC.Skid && this.skidT <= 0 && Math.abs(vF) > 2.6 && (this.handbrake ? (Math.abs(vL) > 0.7 || Math.abs(vF) > 4.5) : Math.abs(vL) > 3.0)) {
        this.skidT = 0.03;
        const rl = (S.l || 4.4) * 0.3, hw = (S.w || 1.9) * 0.38;
        const rx = this.x - fx * rl, rz = this.z - fz * rl;
        NC.Skid.add(rx + lx * hw, rz + lz * hw, this.angle, 0.21);
        NC.Skid.add(rx - lx * hw, rz - lz * hw, this.angle, 0.21);
      }

      // 转向角速度（自行车模型近似）：低速即可打满方向，高速逐渐收敛
      const spd = Math.abs(vF);
      const sf = Math.min(1, spd / 5.5) * (1 - 0.5 * Math.min(1, spd / S.vmax));
      const yawRate = this.steer * (ty === 'moto' ? 2.95 : 2.4) * sf * (vF < -0.2 ? -1 : 1) * (this.handbrake ? hbYaw : 1);
      this.angle += yawRate * dt;
      this.yawRate = yawRate;
      this.accelS = NC.clamp((vF - vF0) / Math.max(dt, 0.001), -26, 26);

      // 以旧角度合成世界速度（保持侧滑矢量），再推进位置
      this.vx = fx * vF + lx * vL;
      this.vz = fz * vF + lz * vL;
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      this.speed = vF;

      this.collideWorld();
      this.sync(dt);
    }

    collideWorld() {
      const S = this.spec, r = (S.tank || S.apc) ? S.w * 0.42 : 1.12;
      const px0 = this.x, pz0 = this.z;
      const fx = Math.sin(this.angle), fz = Math.cos(this.angle);
      const off = S.l * 0.27;
      const pts = [{ x: this.x + fx * off, z: this.z + fz * off }, { x: this.x - fx * off, z: this.z - fz * off }];
      let hitPower = 0, hx = 0, hz = 0;
      const A = NC.queryAABBs ? NC.queryAABBs(this.x - 7, this.z - 7, this.x + 7, this.z + 7) : NC.WORLD.aabbs;
      for (let k = 0; k < 2; k++) {
        const p = pts[k];
        for (let i = 0; i < A.length; i++) {
          const b = A[i];
          let nx, nz, pen, cx, cz;
          if (b.poly) {
            // 多边形建筑：按真实轮廓求最近边界点（旋转 / 异形建筑不再用外接矩形挡路）
            const q = NC.polyClosest(b.poly, p.x, p.z);
            if (!q.inside) {
              if (q.d >= r) continue;
              const d = q.d || 1e-4; nx = (p.x - q.x) / d; nz = (p.z - q.z) / d; pen = r - q.d;
            } else {
              const ex = q.x - p.x, ez = q.z - p.z, el = Math.hypot(ex, ez) || 1e-4;
              nx = ex / el; nz = ez / el; pen = r + q.d;
            }
            cx = q.x; cz = q.z;
          } else {
            cx = NC.clamp(p.x, b.x0, b.x1); cz = NC.clamp(p.z, b.z0, b.z1);
            const dx = p.x - cx, dz = p.z - cz;
            const d2 = dx * dx + dz * dz;
            if (d2 >= r * r) continue;
            const d = Math.sqrt(d2);
            if (d > 1e-4) { nx = dx / d; nz = dz / d; pen = r - d; }
            else {
              const dl = p.x - b.x0, dr = b.x1 - p.x, dn = p.z - b.z0, df = b.z1 - p.z;
              const m = Math.min(dl, dr, dn, df);
              if (m === dl) { nx = -1; nz = 0; pen = dl + r; }
              else if (m === dr) { nx = 1; nz = 0; pen = dr + r; }
              else if (m === dn) { nx = 0; nz = -1; pen = dn + r; }
              else { nx = 0; nz = 1; pen = df + r; }
            }
          }
          this.x += nx * pen; this.z += nz * pen; p.x += nx * pen; p.z += nz * pen;
          const vn = this.vx * nx + this.vz * nz;
          if (vn < 0) {
            hitPower = Math.max(hitPower, -vn);
            this.vx -= nx * vn * 1.22; this.vz -= nz * vn * 1.22;
            this.vx *= 0.84; this.vz *= 0.84;
            hx = cx; hz = cz;
          }
        }
      }
      const B = NC.BOUNDS;
      if (this.x > B.x1) { this.x = B.x1; if (this.vx > 0) this.vx = -this.vx * 0.25; }
      if (this.x < B.x0) { this.x = B.x0; if (this.vx < 0) this.vx = -this.vx * 0.25; }
      if (this.z > B.z1) { this.z = B.z1; if (this.vz > 0) this.vz = -this.vz * 0.25; }
      if (this.z < B.z0) { this.z = B.z0; if (this.vz < 0) this.vz = -this.vz * 0.25; }
      // 落水保护：退回上一帧位置
      if (NC.inWater && NC.inWater(this.x, this.z)) { this.x = px0; this.z = pz0; this.vx *= -0.2; this.vz *= -0.2; }

      if (hitPower > 5.5) {
        NC.particles.sparks(hx, 0.6, hz, Math.min(14, 3 + Math.floor(hitPower)));
        if (hitPower > 7.5 && this.wallCd <= 0) {
          this.wallCd = 0.4;
          const dmg = (hitPower - 6) * (S.tank ? 0.2 : S.apc ? 0.5 : 1.0);
          this.hp -= dmg;
          if (this.driver === 'player') {
            NC.game.shake = Math.max(NC.game.shake, Math.min(9, hitPower * 0.28));
            NC.audio.crash(Math.min(1, hitPower / 30));
            NC.game.damagePlayer(S.tank ? 0 : Math.min(14, dmg * 0.5), this.x, this.z, false, '碰撞');
          } else if (this.driver === 'traffic' || this.driver === 'police' || this.driver === 'army') {
            this.aiSpeedCut = 0.5;
          }
          if (this.hp <= 0) this.explode();
        }
      }
    }

    damage(a) {
      if (this.dead) return;
      this.hp -= a;
      if (this.hp <= 0) this.explode();
    }

    explode() {
      if (this.dead) return;
      this.dead = true; this.hp = 0; this.deadT = 0;
      const wasDriver = this.driver;
      this.driver = 'none'; this.ai = null; this.throttle = 0; this.brake = 0; this.handbrake = true; this.steerInput = 0;
      this.speed = 0; this.vx = 0; this.vz = 0;
      NC.particles.explosion(this.x, 1.3, this.z);
      NC.audio.explode();
      const d = Math.hypot(this.x - NC.game.focusX(), this.z - NC.game.focusZ());
      NC.game.shake = Math.max(NC.game.shake, NC.clamp(20 - d * 0.14, 0, 15));
      // 焦黑残骸
      const u = this.mesh.userData;
      u.paint.color.setHex(0x1b1b20); u.paint.roughness = 1; u.paint.metalness = 0;
      for (let i = 0; i < u.tailMats.length; i++) u.tailMats[i].emissiveIntensity = 0;
      u.headMat.emissiveIntensity = 0;
      if (u.lightBar) { u.lightBar.redM.color.setHex(0x220608); u.lightBar.blueM.color.setHex(0x060a22); }
      this.sync(0);
      NC.game.onVehicleExploded(this, wasDriver);
    }
  }
  NC.Vehicle = Vehicle;

  // ======================= 胎痕（实例化贴地轮胎印，自动淡出回收） =======================
  NC.Skid = (function () {
    const MAX = 260, LIFE = 7;
    let mesh = null, data = [], head = 0, inited = false;
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
    const _zero = new THREE.Vector3(0, -50, 0);
    function init(scene) {
      if (inited) return; inited = true;
      const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0x0a0a0c, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      mesh = new THREE.InstancedMesh(geo, mat, MAX);
      mesh.frustumCulled = false; mesh.renderOrder = 1;
      mesh.layers.set(2);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      _q.identity(); _s.set(0, 0, 0);
      _m.compose(_zero, _q, _s);
      for (let i = 0; i < MAX; i++) { mesh.setMatrixAt(i, _m); data.push({ life: 0, x: 0, y: 0, z: 0, a: 0, w: 0.2 }); }
      scene.add(mesh);
    }
    function add(x, z, angle, w) {
      if (!mesh) return;
      const d = data[head];
      d.x = x; d.z = z; d.a = angle; d.w = w || 0.2; d.life = LIFE;
      d.y = (NC.groundH ? NC.groundH(x, z) : 0) + 0.03;
      head = (head + 1) % MAX;
    }
    function update(dt) {
      if (!mesh) return;
      let dirty = false;
      for (let i = 0; i < MAX; i++) {
        const d = data[i];
        if (d.life <= 0) continue;
        d.life -= dt;
        if (d.life <= 0) {
          _q.identity(); _s.set(0, 0, 0); _m.compose(_zero, _q, _s); mesh.setMatrixAt(i, _m);
        } else {
          const k = d.life / LIFE, w = d.w * (0.45 + 0.55 * Math.min(1, k * 2.2));
          _e.set(0, d.a, 0); _q.setFromEuler(_e);
          _p.set(d.x, d.y, d.z); _s.set(w, 1, 1.05);
          _m.compose(_p, _q, _s); mesh.setMatrixAt(i, _m);
        }
        dirty = true;
      }
      if (dirty) mesh.instanceMatrix.needsUpdate = true;
    }
    return { init: init, add: add, update: update };
  })();

  // ======================= 行人 / 警察 =======================
  // 雨天雨伞（共享几何，按路人随机配色）
  const UMB = { canopy: null, stick: null, cols: [0x1a1c24, 0x9c2f3a, 0x2a5fa8, 0xd4a72c, 0x2f8f6a, 0xe7e7ea] };

  class Ped {
    constructor(scene, cfg, look) {
      this.ch = (NC.Chars && NC.Chars.ready) ? NC.Chars.make(look || NC.Chars.randomLook(), 1.72 + Math.random() * 0.14) : null;
      this.mesh = this.ch ? this.ch.holder : NC.makeHuman(cfg || {});
      this.mesh.visible = false;
      scene.add(this.mesh);
      this.cfg = cfg || {};
      this.x = 0; this.z = 0; this.angle = 0; this.phase = Math.random() * 6;
      this.hp = 34; this.maxHp = 34; this.dead = false; this.deadT = 0;
      this.state = 'walk';       // walk | flee | cop | homie
      this.isCop = false;
      this.homie = false; this.mil = false; this.rpg = false; this.byPlayer = false; this._dropped = false;
      this.panicT = 0;
      this.shootT = 1.2;
      this.bx = 0; this.bz = 0; this.t = 0; this.dir = 1;
      this.knockVx = 0; this.knockVz = 0; this.fall = 0;
      this.remove = false;
      this.umbrella = null; this.umbWant = Math.random() < 0.55;
      this.hx = 24; this.hz = 24;
      this.per = 4 * (this.hx + this.hz);
      // 扫描类新角色腿长与骨架略有差异，统一用抬脚更低的 walk-relaxed，避免高抬腿
      this.walkClip = (look && typeof look.model === 'string' && look.model.indexOf('SF_') === 0)
        ? 'walk2' : NC.pick(['walk', 'walk2', 'walk3']);
      this.idleClip = Math.random() < 0.5 ? 'idle' : 'idle2';
      this.deathClip = Math.random() < 0.72 ? 'death1' : 'death2';
      this.hitT = 0; this.shootAnimT = 0;
    }

    // 雨天打伞：由 main.js 的 syncUmbrellas 按天气同步
    setUmbrella(on) {
      if (on === !!this.umbrella) return;
      if (!on) { if (this.umbrella) { this.mesh.remove(this.umbrella); this.umbrella = null; } return; }
      if (!UMB.canopy) {
        UMB.canopy = new THREE.ConeGeometry(0.62, 0.24, 12, 1, true);
        UMB.stick = new THREE.CylinderGeometry(0.014, 0.014, 0.94, 6);
      }
      const g = new THREE.Group();
      const col = UMB.cols[Math.floor(Math.random() * UMB.cols.length)];
      const cm = new THREE.MeshStandardMaterial({ color: col, roughness: 0.62, metalness: 0.04, side: THREE.DoubleSide });
      const can = new THREE.Mesh(UMB.canopy, cm); can.position.y = 1.79; g.add(can);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.11, 6), cm); tip.position.y = 1.93; g.add(tip);
      const st = new THREE.Mesh(UMB.stick, new THREE.MeshStandardMaterial({ color: 0x2a2a30, metalness: 0.55, roughness: 0.42 }));
      st.position.y = 1.33; g.add(st);
      g.rotation.z = 0.1; g.rotation.x = -0.06;
      this.mesh.add(g); this.umbrella = g;
    }

    setBlock(bx, bz, t, dir, hx, hz) {
      this.bx = bx; this.bz = bz; this.hx = hx; this.hz = hz;
      this.per = 4 * (hx + hz);
      this.t = ((t % this.per) + this.per) % this.per; this.dir = dir;
      this.mesh.visible = true;
      this.applyPos(0);
      if (this.ch) this.ch.play(this.walkClip, { fade: 0, ground: 1.5 });
    }

    // 沿矩形街区人行道绕行
    applyPos(dt) {
      const hx = this.hx, hz = this.hz, per = this.per;
      let tt = ((this.t % per) + per) % per;
      let x, z, ang;
      const s0 = hx * 2, s1 = s0 + hz * 2, s2 = s1 + hx * 2;
      if (tt < s0) { x = this.bx - hx + tt; z = this.bz - hz; ang = Math.PI / 2; }
      else if (tt < s1) { x = this.bx + hx; z = this.bz - hz + (tt - s0); ang = 0; }
      else if (tt < s2) { x = this.bx + hx - (tt - s1); z = this.bz + hz; ang = -Math.PI / 2; }
      else { x = this.bx - hx; z = this.bz + hz - (tt - s2); ang = Math.PI; }
      if (this.dir < 0) ang += Math.PI;
      this.x = x; this.z = z;
      if (dt > 0) this.angle = NC.angleTo(this.angle, ang, dt * 9); else this.angle = ang;
    }

    update(dt) {
      if (this.ch) this.ch.update(dt);
      if (this.dead) {
        this.deadT += dt;
        this.x += this.knockVx * dt; this.z += this.knockVz * dt;
        const k = Math.exp(-5 * dt); this.knockVx *= k; this.knockVz *= k;
        if (this.ch) {
          this.mesh.position.set(this.x, NC.groundH(this.x, this.z), this.z);
          this.mesh.rotation.set(0, this.angle, 0);
        } else {
          this.fall = Math.min(1, this.fall + dt * 6);
          this.mesh.position.set(this.x, NC.groundH(this.x, this.z) + 0.18 * this.fall, this.z);
          this.mesh.rotation.x = -Math.PI / 2 * this.fall;
        }
        return;
      }
      if (this.hitT > 0) this.hitT -= dt;
      if (this.drop && !this.dead) {
        this.mesh.position.set(this.x, NC.groundH(this.x, this.z) + this.drop.h, this.z);
        this.mesh.rotation.set(0, this.angle, 0);
        return;
      }
      if (this.state === 'cop') { this.updateCop(dt); return; }
      if (this.state === 'homie') { this.updateHomie(dt); return; }
      if (this.state === 'story') {
        // 剧情 NPC：原地待机，玩家靠近时缓缓转身面向玩家
        const P = NC.player;
        if (P) {
          const dx = P.x - this.x, dz = P.z - this.z;
          if (dx * dx + dz * dz < 15 * 15) this.angle = NC.angleTo(this.angle, Math.atan2(dx, dz), dt * 3.2);
        }
        if (this.ch) {
          if (this.hitT <= 0) this.ch.play(this.storyClip || this.idleClip, { fade: 0.25 });
          this.mesh.position.set(this.x, NC.groundH(this.x, this.z), this.z);
          this.mesh.rotation.set(0, this.angle, 0);
        }
        return;
      }

      let sp = 1.5;
      if (this.panicT > 0) {
        this.panicT -= dt;
        sp = 5.2;
        if (this.panicT <= 0 && this.state === 'flee') this.state = 'walk';
      }
      // 行人等红灯：路口附近遇上红灯时在人行道边驻足等候
      let waitRed = false;
      if (this.panicT <= 0 && this.hitT <= 0 && NC.crossingsNear && NC.tlPhase) {
        const cs = NC.crossingsNear(this.x, this.z, 9);
        if (cs.length) {
          const it = cs[0];
          // 沿道路方向取对应相位；红灯停、绿灯行
          const st = NC.tlPhase(it.ci, 0, NC.game.time);
          const st2 = NC.tlPhase(it.ci, 1, NC.game.time);
          if (st === 2 || st2 === 2) waitRed = true;
        }
      }
      if (waitRed) {
        if (this.ch) { this.ch.play(this.idleClip, { fade: 0.18 }); this.mesh.position.set(this.x, NC.groundH(this.x, this.z), this.z); this.mesh.rotation.set(0, this.angle, 0); }
        else NC.poseHuman(this.mesh, this.phase, 0, {});
        return;
      }
      this.t += this.dir * sp * dt;
      this.applyPos(dt);
      this.phase += sp * dt * 2.5;
      const run = sp > 3;
      if (this.ch) {
        if (this.hitT <= 0) this.ch.play(run ? 'run2' : this.walkClip, { ground: sp, fade: 0.16 });
        this.mesh.position.set(this.x, NC.groundH(this.x, this.z), this.z);
        this.mesh.rotation.set(0, this.angle, 0);
      } else {
        NC.poseHuman(this.mesh, this.phase, 1, { lean: run ? 0.24 : 0.03, run });
        this.mesh.position.set(this.x, NC.groundH(this.x, this.z), this.z);
        this.mesh.rotation.set(0, this.angle, 0);
      }
    }

    updateCop(dt) {
      const P = NC.player;
      const search = NC.game && NC.game.search && NC.game.lastSeen;
      const tx = search ? NC.game.lastSeen.x : (P.car ? P.car.x : P.x);
      const tz = search ? NC.game.lastSeen.z : (P.car ? P.car.z : P.z);
      const dx = tx - this.x, dz = tz - this.z;
      const dist = Math.hypot(dx, dz) || 1;
      this.angle = NC.angleTo(this.angle, Math.atan2(dx, dz), dt * 9);
      const mil = !!this.mil, rpg = !!this.rpg;
      const keep = rpg ? 19 : mil ? 11 : 8.5;
      let moving = false;
      const sp = mil ? 5.9 : 5.4;
      if (dist > keep) {
        const nx = this.x + dx / dist * sp * dt, nz = this.z + dz / dist * sp * dt;
        if (!NC.hitAABB(nx, this.z, 0.5) && !NC.inWater(nx, this.z)) this.x = nx;
        if (!NC.hitAABB(this.x, nz, 0.5) && !NC.inWater(this.x, nz)) this.z = nz;
        const B = NC.BOUNDS;
        this.x = NC.clamp(this.x, B.x0, B.x1); this.z = NC.clamp(this.z, B.z0, B.z1);
        this.phase += sp * dt * 2.6; moving = true;
      }
      this.shootT -= dt;
      const range = rpg ? 62 : 36;
      const willFire = dist < range && dist > 3 && this.shootT <= 0;
      if (this.ch) {
        if (this.shootAnimT > 0) this.shootAnimT -= dt;
        if (willFire) {
          this.ch.play('shoot1', { once: true, restart: true, fade: 0.05, speed: 2.5 });
          this.shootAnimT = 0.42;
        } else if (this.shootAnimT <= 0 && this.hitT <= 0) {
          if (moving) this.ch.play('runRifle', { ground: sp, fade: 0.16 });
          else this.ch.play('aim1', { fade: 0.16 });
        }
        this.mesh.position.set(this.x, NC.groundH(this.x, this.z), this.z);
        this.mesh.rotation.set(0, this.angle, 0);
      } else {
        NC.poseHuman(this.mesh, this.phase, moving ? 1 : 0, { aim: true, run: moving, lean: moving ? 0.16 : 0 });
        this.mesh.position.set(this.x, NC.groundH(this.x, this.z), this.z);
        this.mesh.rotation.set(0, this.angle, 0);
      }
      if (willFire) {
        let sx = this.x + Math.sin(this.angle) * 0.5, sy = 1.35 + NC.groundH(this.x, this.z), sz = this.z + Math.cos(this.angle) * 0.5;
        if (this.ch) { const v = this.ch.muzzleWorld(); sx = v.x; sy = v.y; sz = v.z; }
        if (rpg) {
          this.shootT = NC.rand(3.6, 5.0);
          if (NC.game && NC.game.enemyRocket) NC.game.enemyRocket(this, sx, sy, sz);
        } else {
          this.shootT = mil ? NC.rand(0.55, 0.9) : NC.rand(0.95, 1.5);
          NC.game.copShoot(sx, sy, sz, mil ? 0.075 : 0.11, mil ? 9 : 7);
        }
      }
    }

    // 小弟：跟随玩家、自动射击警察 / 军队 / 九码头打手
    updateHomie(dt) {
      const P = NC.player, G = NC.game;
      const tx = P.car ? P.car.x : P.x, tz = P.car ? P.car.z : P.z;
      const dx = tx - this.x, dz = tz - this.z, dist = Math.hypot(dx, dz) || 1;
      let foe = null, fd = 36;
      if (G && G.peds) {
        for (let i = 0; i < G.peds.length; i++) {
          const p = G.peds[i];
          if (p === this || p.dead || p.homie) continue;
          if (!(p.isCop || p.gang || p.mil)) continue;
          const d = Math.hypot(p.x - this.x, p.z - this.z);
          if (d < fd) { fd = d; foe = p; }
        }
      }
      const hold = !!this.holdMode;
      if (hold) { if (this.holdX === undefined) { this.holdX = this.x; this.holdZ = this.z; } }
      const ax = hold ? this.holdX : tx, az = hold ? this.holdZ : tz;
      const adx = ax - this.x, adz = az - this.z, ad = Math.hypot(adx, adz) || 1;
      let moving = false, run = false, moveSp = 0;
      if (foe) {
        const ex = foe.x - this.x, ez = foe.z - this.z, ed = Math.hypot(ex, ez) || 1;
        this.angle = NC.angleTo(this.angle, Math.atan2(ex, ez), dt * 10);
        if (ed > 16 && !hold) {
          const sp = 6.0, nx = this.x + ex / ed * sp * dt, nz = this.z + ez / ed * sp * dt;
          if (!NC.hitAABB(nx, this.z, 0.45) && !NC.inWater(nx, this.z)) this.x = nx;
          if (!NC.hitAABB(this.x, nz, 0.45) && !NC.inWater(this.x, nz)) this.z = nz;
          this.phase += sp * dt * 2.6; moving = true; run = true; moveSp = sp;
        }
      } else if ((hold && ad > 1.2) || (!hold && dist > 5.5)) {
        this.angle = NC.angleTo(this.angle, Math.atan2(adx, adz), dt * 9);
        const sp = !hold && ad > 14 ? 6.4 : 4.6;
        const nx = this.x + adx / ad * sp * dt, nz = this.z + adz / ad * sp * dt;
        if (!NC.hitAABB(nx, this.z, 0.45) && !NC.inWater(nx, this.z)) this.x = nx;
        if (!NC.hitAABB(this.x, nz, 0.45) && !NC.inWater(this.x, nz)) this.z = nz;
        this.phase += sp * dt * 2.4; moving = true; run = !hold && ad > 14; moveSp = sp;
      } else {
        this.angle = NC.angleTo(this.angle, Math.atan2(dx, dz), dt * 6);
      }
      // 掉队太远：瞬移到玩家附近（避免被建筑卡死永远跟不上；驻守模式不瞬移）
      if (!hold && dist > 75) {
        for (let k = 0; k < 32; k++) {
          const a = Math.random() * 6.283, r = 4 + Math.random() * 22;
          const x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r;
          if (!NC.hitAABB(x, z, 0.5) && !NC.inWater(x, z)) { this.x = x; this.z = z; this.phase = 0; break; }
        }
      }
      this.shootT -= dt;
      const willFire = !!foe && fd < 36 && this.shootT <= 0;
      if (this.ch) {
        if (this.shootAnimT > 0) this.shootAnimT -= dt;
        if (willFire) {
          this.ch.play('shoot1', { once: true, restart: true, fade: 0.05, speed: 2.4 });
          this.shootAnimT = 0.36;
        } else if (this.shootAnimT <= 0 && this.hitT <= 0) {
          if (moving) this.ch.play('runRifle', { ground: moveSp, fade: 0.16 });
          else if (foe) this.ch.play('aim1', { fade: 0.16 });
          else this.ch.play('idle', { fade: 0.25 });
        }
        this.mesh.position.set(this.x, NC.groundH(this.x, this.z), this.z);
        this.mesh.rotation.set(0, this.angle, 0);
      } else {
        NC.poseHuman(this.mesh, this.phase, moving ? 1 : 0, { aim: !!foe, run: run, lean: run ? 0.14 : 0 });
        this.mesh.position.set(this.x, NC.groundH(this.x, this.z), this.z);
        this.mesh.rotation.set(0, this.angle, 0);
      }
      if (willFire) {
        this.shootT = NC.rand(0.65, 1.05);
        let sx = this.x + Math.sin(this.angle) * 0.5, sy = 1.35 + NC.groundH(this.x, this.z), sz = this.z + Math.cos(this.angle) * 0.5;
        if (this.ch) { const v = this.ch.muzzleWorld(); sx = v.x; sy = v.y; sz = v.z; }
        if (NC.game && NC.game.homieShoot) NC.game.homieShoot(this, sx, sy, sz, foe);
      }
    }

    // 被子弹击中：返回是否死亡
    hit(dmg, dx, dz, zone) {
      if (this.dead) return false;
      if (this.story) return false;   // 剧情 NPC 不可被击倒
      this.hp -= dmg;
      if (this.ch) this.ch.flash(zone === 'head' ? 0xff5040 : 0xffffff, 0.13);
      if (this.hp <= 0) { this.kill((dx || 0) * 4.6, (dz || 0) * 4.6); return true; }
      if (this.ch) { this.ch.play('hit1', { once: true, restart: true, fade: 0.05, speed: 1.7 }); this.hitT = 0.42; }
      this.scare(5);
      return false;
    }

    scare(t) {
      // 小弟是自己人，枪声 / 爆炸不会吓跑他们（否则会永久脱离跟随）
      if (this.dead || this.isCop || this.gang || this.story || this.homie) return;
      this.state = 'flee'; this.panicT = Math.max(this.panicT, t || 5);
    }

    kill(vx, vz) {
      if (this.dead) return;
      this.dead = true; this.deadT = 0; this.hp = 0;
      this.knockVx = vx || 0; this.knockVz = vz || 0;
      if (this.ch) {
        const dc = this.deathClip;
        // 这几个动作片段的末尾自带“重新站起来”，必须定格在完全倒地的那一帧
        this.ch.play(dc, { once: true, restart: true, fade: 0.06, speed: dc === 'death2' ? 1.5 : 1.35, hold: DEATH_HOLD[dc] || 0 });
      }
    }
  }
  const DEATH_HOLD = { death1: 1.55, death2: 1.9, death3: 0, deathLong: 4.0 };
  NC.Ped = Ped;
})(window.NC);

/* NEON CITY 3D — 写实骨骼人物系统
 * 角色：Rocketbox 写实人物（MIT，23 套：街头男女 / 白领 / 商务 / 医生 / 巡警 / 特警，PBR 贴图 + 法线）
 * 动作：Mesh2Motion 动作库（CC0，90 个动作）离线重定向烘焙到 Bip01 骨架（30fps 量化关键帧）
 * 骨架：Bip01 → Bip01_Pelvis → Bip01_Spine/Spine1/Spine2 → Bip01_Neck → Bip01_Head；
 *       Bip01_L/R_Clavicle → UpperArm → Forearm → Hand；Bip01_L/R_Thigh → Calf → Foot → Toe0
 */
(function (NC) {
  'use strict';
  const loader = new THREE.GLTFLoader();
  if (typeof MeshoptDecoder !== 'undefined' && loader.setMeshoptDecoder) loader.setMeshoptDecoder(MeshoptDecoder);

  function b64buf(s) {
    const bin = atob(s), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function b64i16(s) {
    const bin = atob(s), n = bin.length, u = new Uint8Array(n);
    for (let i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return new Int16Array(u.buffer);
  }
  function parseGLB(buf) { return new Promise(function (res, rej) { loader.parse(buf, '', res, rej); }); }

  // ---------------- 角色名册 ----------------
  // skel:'rpm' = Ready Player Me 高清角色（Mixamo 命名骨架，1024 贴图 + 法线/粗糙度），其余为 Rocketbox（Bip01 骨架）
  const RPM_M = 'RPM_Male_02', RPM_F = 'RPM_Female_01';
  const RPM_MALES = ['RPM_Male_01', 'RPM_Male_02', 'RPM_Male_03', 'RPM_Male_04', 'RPM_Male_05', 'RPM_Male_06'];
  const RPM_FEMALES = ['RPM_Female_01', 'RPM_Female_02'];
  const MODELS = {
    'RPM_Male_01': { name: '蓝色球衣', h: 1.82, skel: 'rpm' },
    'RPM_Male_02': { name: '灰卫衣', h: 1.80, skel: 'rpm' },
    'RPM_Male_03': { name: '黑毛衣', h: 1.80, skel: 'rpm' },
    'RPM_Male_04': { name: '白衬衫', h: 1.80, skel: 'rpm' },
    'RPM_Male_05': { name: '粉西装', h: 1.80, skel: 'rpm' },
    'RPM_Male_06': { name: '黑西装', h: 1.80, skel: 'rpm' },
    'RPM_Female_01': { name: '运动套装', h: 1.68, skel: 'rpm' },
    'RPM_Female_02': { name: '白色大衣', h: 1.70, skel: 'rpm' },
    'Male_Adult_13': { name: '黑皮夹克', h: 1.82 },
    'Male_Adult_08': { name: '蓝衬衫', h: 1.80 },
    'Male_Adult_05': { name: '米色夹克', h: 1.81 },
    'Male_Adult_10': { name: '红T恤', h: 1.80 },
    'Male_Adult_18': { name: '灰毛衣', h: 1.78 },
    'Business_Male_03': { name: '西装', h: 1.82 },
    'Medical_Male_01': { name: '白大褂', h: 1.80 },
    'Female_Adult_01': { name: '粉T恤', h: 1.66 },
    'Female_Adult_13': { name: '背心牛仔', h: 1.68 },
    'Female_Adult_08': { name: '运动背心', h: 1.67 },
    'Police_Male_01': { name: '巡警', h: 1.84 },
    'Police_Female_01': { name: '女警', h: 1.72 },
    'Police_Male_03': { name: '特警', h: 1.84 },
    'Male_Adult_04': { name: '深色夹克', h: 1.80 },
    'Male_Adult_06': { name: '红T恤', h: 1.82 },
    'Male_Adult_07': { name: '格子衬衫', h: 1.78 },
    'Male_Adult_12': { name: '蓝夹克', h: 1.80 },
    'Male_Adult_17': { name: '蓝外套', h: 1.79 },
    'Female_Adult_02': { name: '灰T恤', h: 1.65 },
    'Female_Adult_04': { name: '棕外套', h: 1.66 },
    'Female_Adult_09': { name: '灰裙', h: 1.68 },
    'Delivery_Male_01': { name: '外卖员', h: 1.78 },
    'Business_Male_01': { name: '商务男', h: 1.81 },
  };
  const POLICE = ['Police_Male_01', 'Police_Female_01'];
  const SWAT = ['Police_Male_03'];
  const CIV = ['Male_Adult_04', 'Male_Adult_06', 'Male_Adult_07', 'Male_Adult_12', 'Male_Adult_17', 'Delivery_Male_01', 'Business_Male_01',
    'Male_Adult_08', 'Male_Adult_10', 'Male_Adult_18', 'Male_Adult_05', 'Business_Male_03',
    'Female_Adult_02', 'Female_Adult_04', 'Female_Adult_09', 'Female_Adult_01', 'Female_Adult_13', 'Female_Adult_08'];
  const CIV_MALE = ['Male_Adult_04', 'Male_Adult_06', 'Male_Adult_07', 'Male_Adult_12', 'Male_Adult_17', 'Delivery_Male_01', 'Business_Male_01',
    'Male_Adult_08', 'Male_Adult_10', 'Male_Adult_18', 'Male_Adult_05', 'Business_Male_03'];
  const CIV_FEMALE = ['Female_Adult_02', 'Female_Adult_04', 'Female_Adult_09', 'Female_Adult_01', 'Female_Adult_13', 'Female_Adult_08'];
  const PLAYER_DEFAULT = RPM_M;
  // 服装店 / 理发店可更换的造型
  const OUTFITS = [
    { id: 'RPM_Male_02', name: '灰卫衣 · 星城主角', desc: '高清角色 · 街头夜色里的常客' },
    { id: 'RPM_Male_01', name: '蓝色球衣 · 运动风', desc: '高清角色 · 球场上的常客' },
    { id: 'RPM_Male_03', name: '黑毛衣 · 白领', desc: '高清角色 · 写字楼通勤风' },
    { id: 'RPM_Male_04', name: '白衬衫 · 斯文男', desc: '高清角色 · 简约干净' },
    { id: 'RPM_Male_05', name: '粉西装 · 夜场', desc: '高清角色 · 解放西最靓的仔' },
    { id: 'RPM_Male_06', name: '黑西装 · 商务精英', desc: '高清角色 · 解放西路夜场常客' },
    { id: 'RPM_Female_01', name: '运动套装 · 她', desc: '高清角色 · 清爽活力' },
    { id: 'RPM_Female_02', name: '白色大衣 · 她', desc: '高清角色 · 都市夜归人' },
    { id: 'Male_Adult_12', name: '深蓝夹克 · 街头主角', desc: '夹克配牛仔裤，星城夜色里的常客' },
    { id: 'Male_Adult_13', name: '印花 T 恤 · 潮人', desc: '黑白印花短袖配牛仔裤' },
    { id: 'Male_Adult_08', name: '蓝衬衫 · 白领', desc: '写字楼通勤风' },
    { id: 'Male_Adult_05', name: '米色夹克 · 休闲', desc: '周末放松装' },
    { id: 'Male_Adult_10', name: '红 T 恤 · 活力', desc: '卡其裤配纯色短袖' },
    { id: 'Male_Adult_18', name: '灰毛衣 · 大叔', desc: '成熟稳重' },
    { id: 'Business_Male_03', name: '西装 · 商务精英', desc: '解放西路夜场常客' },
    { id: 'Medical_Male_01', name: '白大褂 · 医生', desc: '湘雅风 · 救死扶伤' },
    { id: 'Female_Adult_01', name: '粉 T 恤 · 她', desc: '街头清爽风' },
    { id: 'Female_Adult_13', name: '背心牛仔 · 她', desc: '酷飒街头' },
    { id: 'Female_Adult_08', name: '运动背心 · 她', desc: '活力四射' },
  ];

  // 动画别名 → 动作片段（与烘焙数据中的 clip 名一致）
  const CLIPS = {
    // 待机
    idle: 'idle-a', idle2: 'idle-subtle', idleArms: 'idle-foldarms', idlePhone: 'idle-talkingphone',
    idleTalk: 'idle-talking', idleListen: 'idle-listening', idleHurt: 'idle-hurt', idleRail: 'idle-rail',
    idleRailCall: 'idle-rail-call', idleTired: 'tired-hunched', idleFight: 'fighting-idle', idleWeapon: 'one-hand-weapon-idle',
    // 行走
    walk: 'walk', walk2: 'walk-relaxed', walk3: 'walk-female', walkFormal: 'walk-formal', walkHappy: 'walk-happy',
    walkLarge: 'walk-large', walkCarry: 'walk-carry', walkCautious: 'walk-cautious', walkInjured: 'walk-injured',
    walkBack: 'walk-backwards', walkStealth: 'walk-stealth', drunkWalk: 'drunk-walk', textingWalk: 'texting-walk',
    // 奔跑
    run: 'jog', run2: 'sprint', runF: 'run-female', runRifle: 'rifle-run', runStealth: 'run-stealth',
    // 武器
    aim1: 'pistol-idle-aim', shoot1: 'pistol-shoot', fire1: 'pistol-shoot', reload1: 'pistol-reload',
    aim2: 'rifle-idle', shoot2: 'rifle-fire', fire2: 'rifle-fire', reload2: 'rifle-reload', fireLong: 'rifle-fire',
    pistolIdle: 'pistol-idle', pistolWalk: 'pistol-walk', rifleWalk: 'rifle-walk', twoHand: 'two-hand-blast',
    strafeL: 'strafe-left', strafeR: 'strafe-right', drawWeapon: 'weapon-draw',
    // 近战 / 受击 / 死亡
    punch: 'punch-jab', punch2: 'punch-cross', kick: 'kick-front', death1: 'death-b', death2: 'death-c', death3: 'death-d', deathLong: 'death-a',
    hit1: 'hit-chest', hit2: 'hit-head', hitKnock: 'hit-knockback', dodgeL: 'dodge-left', dodgeR: 'dodge-right', roll: 'roll',
    // 跳跃
    jump: 'jump-2', jumpStart: 'jump-start', jumpAir: 'jump-air', land: 'jump-land', jumpRun: 'jump-running',
    // 街头生活
    sit: 'sitting-idle', sitTalk: 'sitting-talking', sitGround: 'sit-ground-idle', sleep: 'sleeping', lay: 'laytoidle',
    dance1: 'dance-simple', dance2: 'dance-arm-pump', dance3: 'dance-body-roll', cheer: 'cheer-one-arms',
    clap: 'clapping', greet: 'greeting', salute: 'salute', victory: 'victory', nod: 'head-nod', yes: 'yes',
    no: 'no', angry: 'angry', insult: 'insult', confused: 'confused', dizzy: 'dizzy', shiver: 'shiver',
    fishing: 'fishing-cast', golf: 'golf-idle', pickup: 'pick-up', openDoor: 'open-door', knock: 'knock',
  };

  // 移动动作的「自然地面速度」（m/s，离线按步幅 / 周期实测）：角色实际位移速度与片段自然速度一致时脚不打滑
  const NAT = {
    'walk': 0.70, 'walk-relaxed': 0.80, 'walk-female': 0.77, 'walk-formal': 0.70, 'walk-happy': 1.08,
    'walk-large': 0.67, 'walk-carry': 0.58, 'walk-cautious': 0.38, 'walk-backwards': 0.92,
    'walk-injured': 0.53, 'walk-stealth': 0.62, 'drunk-walk': 0.61, 'texting-walk': 0.71,
    'jog': 1.79, 'sprint': 2.47, 'run-female': 2.38, 'run-stealth': 3.99, 'rifle-run': 2.07,
    'pistol-walk': 1.04, 'rifle-walk': 1.00,
  };

  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  const Q_GUN_LEVEL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const _wHandQ = new THREE.Quaternion(), _wRootQ = new THREE.Quaternion(), _wMountQ = new THREE.Quaternion();

  // 随机路人造型（约四分之一概率用高清 RPM 角色）
  function randomLook() { return { model: Math.random() < 0.24 ? pick(Math.random() < 0.62 ? RPM_MALES : RPM_FEMALES) : pick(CIV) }; }
  function randomMaleLook() { return { model: Math.random() < 0.24 ? pick(RPM_MALES) : pick(CIV_MALE) }; }
  function randomFemaleLook() { return { model: Math.random() < 0.2 ? pick(RPM_FEMALES) : pick(CIV_FEMALE) }; }
  function randomCopLook() { return { model: pick(POLICE) }; }
  function swatLook() { return { model: pick(SWAT) }; }
  // 旧 cfg（skin/shirt/pants/…/model）→ 新 look
  function lookFromCfg(cfg) {
    cfg = cfg || {};
    let id = cfg.model;
    if (!id || !MODELS[id]) id = PLAYER_DEFAULT;
    return { model: id };
  }
  function normalizeLook(look) {
    if (!look) return { model: PLAYER_DEFAULT };
    if (typeof look === 'string') return { model: MODELS[look] ? look : PLAYER_DEFAULT };
    if (look.model && MODELS[look.model]) return look;
    return { model: PLAYER_DEFAULT };
  }

  // 烘焙动作 → THREE.AnimationClip（量化四元数 + 骨盆位移）
  function buildClips(A, out) {
    out = out || Chars.clips;
    const bones = A.bones, nb = bones.length, fps = A.fps || 30, QS = 32767, PS = 2000;
    for (const name in A.clips) {
      const c = A.clips[name], f = c.f;
      const times = new Float32Array(f);
      for (let i = 0; i < f; i++) times[i] = Math.min(c.d, i / fps);
      const q = b64i16(c.q), p = b64i16(c.p);
      const tracks = [];
      for (let j = 0; j < nb; j++) {
        const vals = new Float32Array(f * 4);
        for (let i = 0; i < f; i++) {
          const k = (i * nb + j) * 4;
          let x = q[k] / QS, y = q[k + 1] / QS, z = q[k + 2] / QS, w = q[k + 3] / QS;
          const il = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1);
          const k2 = i * 4;
          vals[k2] = x * il; vals[k2 + 1] = y * il; vals[k2 + 2] = z * il; vals[k2 + 3] = w * il;
        }
        tracks.push(new THREE.QuaternionKeyframeTrack(bones[j] + '.quaternion', times, vals));
      }
      const pel = bones[0];
      const rp = (A.rest && A.rest[pel] && A.rest[pel].p) || [0, 0.895, 0];
      const pv = new Float32Array(f * 3);
      for (let i = 0; i < f; i++) {
        pv[i * 3] = rp[0] + p[i * 3] / PS;
        pv[i * 3 + 1] = rp[1] + p[i * 3 + 1] / PS;
        pv[i * 3 + 2] = rp[2] + p[i * 3 + 2] / PS;
      }
      tracks.push(new THREE.VectorKeyframeTrack(pel + '.position', times, pv));
      out.set(name, new THREE.AnimationClip(name, c.d, tracks));
    }
  }

  // 骨架类型 → 关键骨骼名（Bip01 / RPM-Mixamo）
  const BONES = {
    bip: { head: 'Bip01_Head', foot: 'Bip01_L_Foot', handR: 'Bip01_R_Hand', handL: 'Bip01_L_Hand', headTop: '' },
    rpm: { head: 'Head', foot: 'LeftFoot', handR: 'RightHand', handL: 'LeftHand', headTop: 'HeadTop_End' },
  };
  function skelOf(id) { const m = MODELS[id]; return m && m.skel === 'rpm' ? 'rpm' : 'bip'; }

  const Chars = NC.Chars = {
    ready: false, clips: new Map(), clipsRpm: new Map(), _glb: {}, _tpl: new Map(), _tplKeys: [], missing: [],
    MODELS: MODELS, POLICE: POLICE, SWAT: SWAT, CIV: CIV, OUTFITS: OUTFITS, PLAYER_DEFAULT: PLAYER_DEFAULT, RPM_MALES: RPM_MALES, RPM_FEMALES: RPM_FEMALES,
    init: function (onProgress) {
      const D = window.NC_RB || { chars: {}, anims: null };
      if (D.anims) buildClips(D.anims, Chars.clips);
      const R = window.NC_RPM || { chars: {}, anims: null };
      if (R.anims) buildClips(R.anims, Chars.clipsRpm);
      const jobs = [];
      for (const k in D.chars || {}) jobs.push([k, D.chars[k]]);
      for (const k in R.chars || {}) jobs.push([k, R.chars[k]]);
      let done = 0;
      return Promise.all(jobs.map(function (job) {
        return parseGLB(b64buf(job[1])).then(function (g) {
          Chars._glb[job[0]] = g;
          done++;
          if (onProgress) onProgress(done / jobs.length);
        }).catch(function (e) {
          console.warn('chars asset failed', job[0], e); done++;
          if (onProgress) onProgress(done / jobs.length);
        });
      })).then(function () { Chars.ready = true; return Chars; });
    },

    // 生成造型模板（克隆骨架 + 计算身高 + 用瞄准姿势预算持枪朝向）
    _template: function (id) {
      let tpl = Chars._tpl.get(id);
      if (tpl) return tpl;
      const g = Chars._glb[id];
      if (!g) { Chars.missing.push(id); return null; }
      const sk = skelOf(id), BN = BONES[sk], clips = sk === 'rpm' ? Chars.clipsRpm : Chars.clips;
      const root = THREE.SkeletonUtils.clone(g.scene);
      root.traverse(function (o) { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } });
      root.updateMatrixWorld(true);
      // 身高：Bip01 由头骨 + 头高推算；RPM 直接取头顶骨（HeadTop_End）高度（脚底在 y=0）
      let baseH, yShift = 0;
      if (sk === 'rpm') {
        const ht = root.getObjectByName(BN.headTop), hp = root.getObjectByName('Hips');
        const htY = ht ? ht.getWorldPosition(new THREE.Vector3()).y : 1.78;
        const hpY = hp ? hp.getWorldPosition(new THREE.Vector3()).y : 1.02;
        const A = window.NC_RPM && window.NC_RPM.anims && window.NC_RPM.anims.rest && window.NC_RPM.anims.rest.Hips;
        const animHipsY = A && A.p ? A.p[1] : hpY;
        // 动作数据的骨盆基线来自参考角色（RPM_Male_01），其他 RPM 角色按自身髋高整体平移，保证脚踩在地面
        yShift = hpY - animHipsY;
        baseH = htY + yShift;
      } else {
        const hb = root.getObjectByName(BN.head), fb = root.getObjectByName(BN.foot);
        const hy = hb ? hb.getWorldPosition(new THREE.Vector3()).y : 1.587;
        const fy = fb ? fb.getWorldPosition(new THREE.Vector3()).y : 0.102;
        baseH = Math.max(0.5, (hy + 0.13) - (fy - 0.102));
      }
      const minY = -yShift;
      // 持枪挂点朝向：在瞄准姿势下让枪口(-Y)指向角色正前方(+Z)、枪身(+Z)朝上(+Y)
      let mountQ = null, mountQR = null;
      const hand = root.getObjectByName(BN.handR);
      const qDesired = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
      function calcMount(clipName, tSec) {
        const clip = clips.get(clipName);
        if (!hand || !clip) return null;
        const mixer = new THREE.AnimationMixer(root);
        const act = mixer.clipAction(clip); act.play(); mixer.update(tSec);
        root.updateMatrixWorld(true);
        const qH = new THREE.Quaternion(), qR = new THREE.Quaternion();
        hand.getWorldQuaternion(qH); root.getWorldQuaternion(qR);
        qH.premultiply(qR.invert());
        const mq = qH.invert().multiply(qDesired);
        mixer.stopAllAction();
        return mq;
      }
      if (hand) {
        mountQ = calcMount('pistol-idle-aim', 0.45);
        mountQR = calcMount('rifle-idle', 0.6);
      }
      tpl = { root: root, baseH: baseH, minY: minY, mountQ: mountQ, mountQR: mountQR || mountQ, skel: sk, clips: clips, handR: BN.handR, handL: BN.handL };
      Chars._tpl.set(id, tpl);
      Chars._tplKeys.push(id);
      if (Chars._tplKeys.length > 24) { const k = Chars._tplKeys.shift(); Chars._tpl.delete(k); }
      return tpl;
    },

    // 创建角色实例
    make: function (look, height) {
      if (!Chars.ready) return null;
      look = normalizeLook(look);
      const tpl = Chars._template(look.model);
      if (!tpl) return null;
      const root = THREE.SkeletonUtils.clone(tpl.root);
      const holder = new THREE.Group();
      holder.add(root);
      const targetH = height || 1.78;
      const sc = targetH / tpl.baseH;
      holder.scale.setScalar(sc);
      root.position.y = -tpl.minY;
      const bones = new Map(), mats = [], meshes = [];
      root.traverse(function (o) {
        if (o.isBone) bones.set(o.name, o);
        if (o.isMesh) {
          o.frustumCulled = false; o.castShadow = true;
          if (o.material) {
            o.material = o.material.clone();
            if (o.material.emissive) o.material.emissive.setRGB(0, 0, 0);
            o.material.userData.baseColor = o.material.color ? o.material.color.getHex() : 0xffffff;
            mats.push(o.material); meshes.push(o);
          }
        }
      });
      // 脚下接触阴影（随角色移动，补足低角度阳光下的落地感）
      if (NC.makeBlob) { const bl = NC.makeBlob(1.25 / sc, 1.05 / sc, 0.5); bl.position.y = 0.045 / sc; bl.rotation.z = 0; holder.add(bl); }
      const mixer = new THREE.AnimationMixer(root);
      const actions = {};
      let current = null, currentName = '', flashT = 0, flashCol = 0;
      const ctl = {
        holder: holder, root: root, bones: bones, mixer: mixer, mats: mats, meshes: meshes,
        height: targetH, model: look.model, scale: sc, skel: tpl.skel, handR: tpl.handR, handL: tpl.handL, _clips: tpl.clips,
        mountQ: tpl.mountQ, mountQR: tpl.mountQR || tpl.mountQ,
        gun: null, gunKind: null, gunMount: null,
        play: function (name, o) {
          o = o || {};
          const clipName = CLIPS[name] || name;
          const clip = this._clips.get(clipName);
          if (!clip) return false;
          // 步频自动匹配：传 ground（实际地面速度 m/s）时按片段自然速度换算播放倍率，消除脚底打滑
          let ts = o.speed === undefined ? 1 : o.speed;
          if (o.ground !== undefined) {
            const nat = NAT[clipName];
            if (nat) {
              ts = o.ground / nat;
              const lo = o.tsMin === undefined ? 0.62 : o.tsMin, hi = o.tsMax === undefined ? 2.35 : o.tsMax;
              ts = Math.max(lo, Math.min(hi, ts));
            }
          }
          if (currentName === name && current && !o.restart) { current.timeScale = ts; return true; }
          let a = actions[name];
          if (!a) { a = mixer.clipAction(clip); actions[name] = a; }
          a.reset(); a.enabled = true; a.paused = false;
          a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, o.once ? 1 : Infinity);
          a.clampWhenFinished = !!o.once;
          a._holdAt = o.hold || 0;   // 定格时间（秒，动作自身时间轴）：到达后暂停在该姿势
          a.timeScale = ts;
          a.setEffectiveWeight(1);
          a.play();
          const prev = current;
          current = a; currentName = name;
          if (prev && prev !== a) {
            const fade = o.fade === undefined ? 0.16 : o.fade;
            if (fade <= 0) { prev.stop(); } else { a.crossFadeFrom(prev, fade, false); }
          }
          return true;
        },
        stop: function () { if (current) { current.stop(); current = null; currentName = ''; } },
        playing: function () { return currentName; },
        duration: function (name) { const c = this._clips.get(CLIPS[name] || name); return c ? c.duration : 0; },
        update: function (dt) {
          mixer.update(dt);
          // 武器挂点动态对准：无论播到哪一帧或正在 crossfade，都保证枪管(-Y)沿角色正前方(+Z)、枪身(+Z)朝上(+Y)
          if (this.gun && this.gunMount) {
            const hb = bones.get(this.handR);
            if (hb) {
              hb.updateWorldMatrix(true, false);
              hb.getWorldQuaternion(_wHandQ);
              root.getWorldQuaternion(_wRootQ);
              _wMountQ.copy(_wHandQ).invert().multiply(_wRootQ).multiply(Q_GUN_LEVEL);
              let dq = Math.abs(_wMountQ.angleTo(this.gunMount.quaternion));
              this.gunMount.quaternion.slerp(_wMountQ, Math.min(1, dt * (dq > 0.8 ? 22 : 14)));
            }
          }
          // 定格：一次性动作（如倒地）到达指定时间后停住，避免播放到末尾自带的“爬起来”片段
          if (current && current._holdAt && current.time >= current._holdAt) { current.time = current._holdAt; current.paused = true; }
          if (flashT > 0) {
            flashT -= dt;
            const k = Math.max(0, flashT / 0.14);
            for (let i = 0; i < mats.length; i++) mats[i].emissive.setRGB(k * ((flashCol >> 16 & 255) / 255), k * ((flashCol >> 8 & 255) / 255), k * (flashCol & 255) / 255);
            if (flashT <= 0) for (let i = 0; i < mats.length; i++) mats[i].emissive.setRGB(0, 0, 0);
          }
        },
        flash: function (col, t) { flashT = t || 0.14; flashCol = col === undefined ? 0xffffff : col; },
        // 在右手挂载枪械
        setWeapon: function (kind) {
          if (this.gunMount) { if (this.gunMount.parent) this.gunMount.parent.remove(this.gunMount); this.gunMount = null; this.gun = null; this.gunKind = null; }
          if (!kind) return null;
          const hand = bones.get(this.handR) || bones.get(this.handL);
          if (!hand) return null;
          const mount = new THREE.Group();
          const isLong = kind === 'smg' || kind === 'shotgun' || kind === 'rpg';
          const mq = (isLong && this.mountQR) ? this.mountQR : tpl.mountQ;
          if (mq) mount.quaternion.copy(mq);
          else mount.rotation.set(Math.PI, 0, 0);
          mount.position.set(0.02, 0.0, 0.0);
          mount.scale.setScalar(1 / sc);
          const g = NC.buildGun ? NC.buildGun(kind) : null;
          if (!g) return null;
          g.position.set(0, 0, 0);
          g.scale.setScalar(kind === 'pistol' ? 1.0 : 1.0);
          mount.add(g);
          hand.add(mount);
          this.gunMount = mount; this.gun = g; this.gunKind = kind;
          return g;
        },
        // 枪口世界坐标
        muzzleWorld: function (out) {
          out = out || new THREE.Vector3();
          if (this.gun) {
            if (this.holder) this.holder.updateMatrixWorld(true);
            out.set(0, this.gun.userData.muzzleY + 0.02, this.gun.userData.muzzleZ !== undefined ? this.gun.userData.muzzleZ : 0.02);
            this.gun.localToWorld(out);
          } else {
            const hand = bones.get(this.handR) || bones.get(this.handL);
            if (hand) { hand.getWorldPosition(out); out.y += 0.05; }
          }
          return out;
        },
        dispose: function () {
          if (this.holder.parent) this.holder.parent.remove(this.holder);
          mixer.stopAllAction();
          for (let i = 0; i < mats.length; i++) { mats[i].map = null; mats[i].dispose(); }
        },
      };
      return ctl;
    },

    randomLook: randomLook,
    randomMaleLook: randomMaleLook,
    randomFemaleLook: randomFemaleLook,
    randomCopLook: randomCopLook,
    swatLook: swatLook,
    lookFromCfg: lookFromCfg,
    normalizeLook: normalizeLook,
  };
})(window.NC);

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
    if (s instanceof ArrayBuffer) return s;
    if (ArrayBuffer.isView(s)) return s.buffer;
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
  const RPM_MALES = ['RPM_Male_01', 'RPM_Male_02', 'RPM_Male_03', 'RPM_Male_04', 'RPM_Male_05', 'RPM_Male_06',
    'RPM_Male_02_N', 'RPM_Male_02_R', 'RPM_Male_03_B', 'RPM_Male_04_K', 'RPM_Male_06_G',
    'RPM_Male_01_S', 'RPM_Male_02_O', 'RPM_Male_03_D', 'RPM_Male_05_C'];
  const RPM_FEMALES = ['RPM_Female_01', 'RPM_Female_02', 'RPM_Female_03', 'RPM_Female_01_M', 'RPM_Female_02_P',
    'RPM_Female_01_L', 'RPM_Female_03_S',
    // Sketchfab CC-BY 都市夏日辣妹扫描角色（统一 67 骨 RPM/Mixamo 骨架，复用全部动作与持枪 IK）
    'SF_Urban', 'SF_Nova', 'SF_College', 'SF_Arianna', 'SF_Beach', 'SF_Fit'];
  const MODELS = {
    'RPM_Male_01': { name: '蓝色球衣', h: 1.82, skel: 'rpm' },
    'RPM_Male_02': { name: '灰卫衣', h: 1.80, skel: 'rpm' },
    'RPM_Male_03': { name: '黑毛衣', h: 1.80, skel: 'rpm' },
    'RPM_Male_04': { name: '白衬衫', h: 1.80, skel: 'rpm' },
    'RPM_Male_05': { name: '粉西装', h: 1.80, skel: 'rpm' },
    'RPM_Male_06': { name: '黑西装', h: 1.80, skel: 'rpm' },
    'RPM_Female_01': { name: '运动套装', h: 1.68, skel: 'rpm' },
    'RPM_Female_02': { name: '白色大衣', h: 1.70, skel: 'rpm' },
    'RPM_Female_03': { name: '瑜伽套装', h: 1.67, skel: 'rpm' },
    'SF_Urban': { name: '皮夹克夜行', h: 1.70, skel: 'rpm' },
    'SF_Nova': { name: '红白束腰', h: 1.70, skel: 'rpm' },
    'SF_College': { name: '校园女友', h: 1.66, skel: 'rpm' },
    'SF_Arianna': { name: '白色比基尼', h: 1.68, skel: 'rpm' },
    'SF_Beach': { name: '比基尼漫步', h: 1.67, skel: 'rpm' },
    'SF_Fit': { name: '运动短装', h: 1.68, skel: 'rpm' },
    // 同款换色变体（共用基础模型骨架与动作，仅给上衣换色 → 路人造型更丰富）
    'RPM_Male_02_N': { name: '藏青卫衣', h: 1.80, skel: 'rpm', base: 'RPM_Male_02', tint: 0x4a6fa5 },
    'RPM_Male_02_R': { name: '酒红卫衣', h: 1.80, skel: 'rpm', base: 'RPM_Male_02', tint: 0xb5484f },
    'RPM_Male_03_B': { name: '宝蓝毛衣', h: 1.80, skel: 'rpm', base: 'RPM_Male_03', tint: 0x3f63c8 },
    'RPM_Male_04_K': { name: '卡其衬衫', h: 1.80, skel: 'rpm', base: 'RPM_Male_04', tint: 0xd9c49a },
    'RPM_Male_06_G': { name: '深灰西装', h: 1.80, skel: 'rpm', base: 'RPM_Male_06', tint: 0x5b6270 },
    'RPM_Female_01_M': { name: '薄荷运动装', h: 1.68, skel: 'rpm', base: 'RPM_Female_01', tint: 0x6fd0b8 },
    'RPM_Female_02_P': { name: '樱粉大衣', h: 1.70, skel: 'rpm', base: 'RPM_Female_02', tint: 0xe8a0b8 },
    'RPM_Male_01_S': { name: '墨绿球衣', h: 1.82, skel: 'rpm', base: 'RPM_Male_01', tint: 0x2e6b52 },
    'RPM_Male_02_O': { name: '焦糖卫衣', h: 1.80, skel: 'rpm', base: 'RPM_Male_02', tint: 0xc98a4b },
    'RPM_Male_03_D': { name: '藏蓝毛衣', h: 1.80, skel: 'rpm', base: 'RPM_Male_03', tint: 0x3b4c78 },
    'RPM_Male_05_C': { name: '米白西装', h: 1.80, skel: 'rpm', base: 'RPM_Male_05', tint: 0xe6ded0 },
    'RPM_Female_01_L': { name: '丁香运动装', h: 1.68, skel: 'rpm', base: 'RPM_Female_01', tint: 0xa998d8 },
    'RPM_Female_03_S': { name: '珊瑚瑜伽服', h: 1.67, skel: 'rpm', base: 'RPM_Female_03', tint: 0xe58b78 },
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
    { id: 'RPM_Female_03', name: '瑜伽套装 · 她', desc: '高清角色 · 运动达人' },
    { id: 'SF_Urban', name: '皮夹克夜行 · 她', desc: '都市扫描 · 皮夹克配短裙长靴' },
    { id: 'SF_Nova', name: '红白束腰 · 她', desc: '都市扫描 · 红白束腰舞台造型' },
    { id: 'SF_College', name: '校园女友 · 她', desc: '都市扫描 · 夏日校园造型' },
    { id: 'SF_Arianna', name: '白色比基尼 · 她', desc: '都市扫描 · 白色比基尼夏日造型' },
    { id: 'SF_Beach', name: '比基尼漫步 · 她', desc: '都市扫描 · 海滩夏日造型' },
    { id: 'SF_Fit', name: '运动短装 · 她', desc: '都市扫描 · 蓝色短袖配黑色短裤' },
    { id: 'RPM_Male_02_N', name: '藏青卫衣 · 街头', desc: '高清角色 · 换色款' },
    { id: 'RPM_Male_02_R', name: '酒红卫衣 · 街头', desc: '高清角色 · 换色款' },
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
  const _wHandQ = new THREE.Quaternion(), _wRootQ = new THREE.Quaternion(), _wMountQ = new THREE.Quaternion(), _wFingerQ = new THREE.Quaternion();
  const _wFootV = new THREE.Vector3();
  const _AX_X = new THREE.Vector3(1, 0, 0), _AX_Y = new THREE.Vector3(0, 1, 0), _AX_Z = new THREE.Vector3(0, 0, 1);
  // 握持手指弯曲量（弧度，按指节 1/2/3）：手枪单手握 / 长枪双手握 / 空手拳
  const GRIP = {
    pistol: {
      R: { Thumb: [0.45, 0.35, 0.25], Index: [0.45, 0.55, 0.35], Middle: [0.95, 1.05, 0.75], Ring: [1.0, 1.1, 0.8], Pinky: [1.05, 1.1, 0.8] },
      L: { Thumb: [0.35, 0.3, 0.2], Index: [0.7, 0.8, 0.55], Middle: [0.8, 0.9, 0.6], Ring: [0.85, 0.95, 0.65], Pinky: [0.9, 1.0, 0.65] },
    },
    long: {
      R: { Thumb: [0.5, 0.4, 0.25], Index: [0.55, 0.65, 0.4], Middle: [0.95, 1.05, 0.75], Ring: [1.0, 1.1, 0.8], Pinky: [1.05, 1.1, 0.8] },
      L: { Thumb: [0.5, 0.4, 0.3], Index: [0.85, 0.95, 0.65], Middle: [0.9, 1.0, 0.7], Ring: [0.95, 1.0, 0.7], Pinky: [1.0, 1.05, 0.7] },
    },
    fist: {
      R: { Thumb: [0.6, 0.5, 0.3], Index: [1.15, 1.2, 0.85], Middle: [1.15, 1.2, 0.85], Ring: [1.15, 1.2, 0.85], Pinky: [1.15, 1.2, 0.85] },
      L: { Thumb: [0.6, 0.5, 0.3], Index: [1.15, 1.2, 0.85], Middle: [1.15, 1.2, 0.85], Ring: [1.15, 1.2, 0.85], Pinky: [1.15, 1.2, 0.85] },
    },
  };

  // 随机路人造型（约 86% 高清 RPM：9 套基础 + 13 套换色变体，并随机配眼镜/帽子/背包削弱克隆感）
  function rollAcc() {
    const p = Math.random();
    return p < 0.20 ? 'glasses' : p < 0.32 ? 'cap' : p < 0.43 ? 'bag' : null;
  }
  const SF_FEMALES = ['SF_Urban', 'SF_Nova', 'SF_College', 'SF_Arianna', 'SF_Beach', 'SF_Fit'];
  function pickRpmFemale() {
    // 新接入的都市女性角色占女性路人的绝大多数，确保街上能明显看到
    const ready = SF_FEMALES.filter(function (id) { return !!Chars._glb[id]; });
    if (ready.length && Math.random() < 0.92) return pick(ready);
    return pick(RPM_FEMALES.filter(function (id) { return id.indexOf('SF_') !== 0; }));
  }
  function randomSFLook() {
    const ready = SF_FEMALES.filter(function (id) { return !!Chars._glb[id]; });
    if (!ready.length) return null;
    return { model: pick(ready), acc: rollAcc() };
  }
  function randomLook() {
    const rpm = Math.random() < 0.9;
    // 女性分支直接取模型 ID，避免把字符串再传进 pick() 导致随机截成一个字符
    const model = rpm ? (Math.random() < 0.52 ? pick(RPM_MALES) : pickRpmFemale()) : pick(CIV);
    return { model: model, acc: rpm ? rollAcc() : null };
  }
  function randomMaleLook() {
    const rpm = Math.random() < 0.85;
    return { model: rpm ? pick(RPM_MALES) : pick(CIV_MALE), acc: rpm ? rollAcc() : null };
  }
  function randomFemaleLook() {
    const rpm = Math.random() < 0.85;
    return { model: rpm ? pickRpmFemale() : pick(CIV_FEMALE), acc: rpm ? rollAcc() : null };
  }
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

  // 高清路人的轻量配饰（眼镜 / 棒球帽 / 双肩包），削弱同款换色的克隆感
  const ACC_MAT = {
    frame: new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.34, metalness: 0.55 }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0x14202e, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.72, envMapIntensity: 1.5 }),
    cap: new THREE.MeshStandardMaterial({ color: 0x2c3a4c, roughness: 0.88, metalness: 0.0 }),
    bag: new THREE.MeshStandardMaterial({ color: 0x343a42, roughness: 0.9, metalness: 0.0 }),
  };
  function attachAccessory(root, bones, acc, sc) {
    const bone = bones.get('Head') || bones.get('Spine2');
    if (!bone) return;
    root.updateMatrixWorld(true);
    const bw = new THREE.Vector3(), bq = new THREE.Quaternion(), bs = new THREE.Vector3();
    bone.matrixWorld.decompose(bw, bq, bs);
    const inv = new THREE.Matrix4().copy(bone.matrixWorld).invert();
    const head = bones.get('Head'), top = bones.get('HeadTop_End');
    const hw = new THREE.Vector3();
    if (head) head.getWorldPosition(hw); else hw.copy(bw);
    const tw = new THREE.Vector3();
    const topY = (top && (top.getWorldPosition(tw), tw.y > hw.y + 0.05)) ? tw.y : hw.y + 0.22 * sc;
    const g = new THREE.Group();
    if (acc === 'glasses') {
      const eyeY = topY - 0.115 * sc, fz = hw.z + 0.095 * sc;
      const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); };
      add(new THREE.BoxGeometry(0.052 * sc, 0.034 * sc, 0.01 * sc), ACC_MAT.lens, -0.037 * sc, eyeY, fz);
      add(new THREE.BoxGeometry(0.052 * sc, 0.034 * sc, 0.01 * sc), ACC_MAT.lens, 0.037 * sc, eyeY, fz);
      add(new THREE.BoxGeometry(0.022 * sc, 0.005 * sc, 0.01 * sc), ACC_MAT.frame, 0, eyeY + 0.004 * sc, fz);
      for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.006 * sc, 0.006 * sc, 0.11 * sc), ACC_MAT.frame, sx * 0.065 * sc, eyeY + 0.004 * sc, fz - 0.055 * sc);
    } else if (acc === 'cap') {
      const cy = topY - 0.015 * sc;
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.115 * sc, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), ACC_MAT.cap);
      crown.scale.y = 0.62; crown.position.set(hw.x, cy, hw.z); g.add(crown);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.18 * sc, 0.012 * sc, 0.11 * sc), ACC_MAT.cap);
      brim.position.set(hw.x, cy + 0.005 * sc, hw.z + 0.115 * sc); brim.rotation.x = 0.12; g.add(brim);
    } else if (acc === 'bag') {
      const sp = bones.get('Spine2') || bones.get('Spine1');
      const sw = new THREE.Vector3();
      if (sp) sp.getWorldPosition(sw); else sw.copy(hw).setY(hw.y - 0.42 * sc);
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.28 * sc, 0.36 * sc, 0.14 * sc), ACC_MAT.bag);
      bag.position.set(sw.x, sw.y - 0.02 * sc, sw.z - 0.17 * sc); g.add(bag);
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.20 * sc, 0.14 * sc, 0.025 * sc), ACC_MAT.frame);
      pocket.position.set(sw.x, sw.y - 0.08 * sc, sw.z - 0.245 * sc); g.add(pocket);
      for (const sx of [-1, 1]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.035 * sc, 0.38 * sc, 0.02 * sc), ACC_MAT.frame);
        strap.position.set(sw.x + sx * 0.10 * sc, sw.y + 0.02 * sc, sw.z - 0.09 * sc); g.add(strap);
      }
    }
    // 配件以世界坐标生成，换算到挂点骨骼局部空间后随动画一起运动
    const invQ = bq.clone().invert();
    g.children.slice().forEach(function (m) {
      m.position.applyMatrix4(inv);
      m.quaternion.premultiply(invQ);
      bone.add(m);
    });
  }

  const Chars = NC.Chars = {
    ready: false, clips: new Map(), clipsRpm: new Map(), _glb: {}, _tpl: new Map(), _tplKeys: [], missing: [],
    MODELS: MODELS, POLICE: POLICE, SWAT: SWAT, CIV: CIV, OUTFITS: OUTFITS, PLAYER_DEFAULT: PLAYER_DEFAULT, RPM_MALES: RPM_MALES, RPM_FEMALES: RPM_FEMALES,
    // 首屏只解析主角/剧情/首批路人与警察所需造型，其余后台分帧预取，避免几十个 GLB 阻塞进游戏
    CORE: [PLAYER_DEFAULT, 'RPM_Male_02', 'RPM_Male_03', 'RPM_Female_01', 'SF_Urban', 'SF_Nova', 'SF_College', 'SF_Arianna', 'SF_Beach', 'SF_Fit', 'Police_Male_01', 'Male_Adult_04'],
    _pending: [], _preloading: false,
    init: function (onProgress) {
      const D = window.NC_RB || { chars: {}, anims: null };
      if (D.anims) buildClips(D.anims, Chars.clips);
      const R = window.NC_RPM || { chars: {}, anims: null };
      if (R.anims) buildClips(R.anims, Chars.clipsRpm);
      const all = [];
      for (const k in D.chars || {}) all.push([k, D.chars[k]]);
      for (const k in R.chars || {}) all.push([k, R.chars[k]]);
      Chars._pending = all.filter(function (j) { return Chars.CORE.indexOf(j[0]) < 0; });
      const core = all.filter(function (j) { return Chars.CORE.indexOf(j[0]) >= 0; });
      let done = 0;
      return Promise.all(core.map(function (job) {
        return parseGLB(b64buf(job[1])).then(function (g) {
          Chars._glb[job[0]] = g;
          done++;
          if (onProgress) onProgress(done / Math.max(1, core.length));
        }).catch(function (e) {
          console.warn('chars asset failed', job[0], e); done++;
          if (onProgress) onProgress(done / Math.max(1, core.length));
        });
      })).then(function () {
        Chars._scheduled = {};
        for (const k in Chars._glb) Chars._scheduled[k] = 1;
        Chars.ready = true; Chars.preload(); return Chars;
      });
    },
    _scheduled: {},
    preload: function () {
      if (Chars._preloading) return;
      Chars._preloading = true;
      function scheduleNew() {
        const cr = (window.NC_RB && window.NC_RB.chars) || {}, rr = (window.NC_RPM && window.NC_RPM.chars) || {};
        for (const k in cr) if (!Chars._scheduled[k]) { Chars._scheduled[k] = 1; Chars._pending.push([k, cr[k]]); }
        for (const k in rr) if (!Chars._scheduled[k]) { Chars._scheduled[k] = 1; Chars._pending.push([k, rr[k]]); }
        if (Chars._pending.length && Chars._pending.some(function (j) { return j[0].indexOf('SF_') === 0; })) {
          Chars._pending.sort(function (a, b) {
            const fa = a[0].indexOf('SF_') === 0 ? 0 : 1, fb = b[0].indexOf('SF_') === 0 ? 0 : 1;
            return fa - fb;
          });
        }
      }
      // 新角色（SF_*）优先解析：越早可用，街上越早出现，不必等全部 RPM/Rocketbox 角色解析完
      function sortPending() {
        Chars._pending.sort(function (a, b) {
          const fa = a[0].indexOf('SF_') === 0 ? 0 : 1, fb = b[0].indexOf('SF_') === 0 ? 0 : 1;
          return fa - fb;
        });
      }
      sortPending();
      function sfReadyCount() {
        let n = 0;
        for (let i = 0; i < SF_FEMALES.length; i++) if (Chars._glb[SF_FEMALES[i]]) n++;
        return n;
      }
      function step() {
        scheduleNew();
        if (!Chars._pending.length) {
          if (NC.Loader && !NC.Loader.legacy && !NC.Loader.restDone) { setTimeout(step, 1500); return; }
          Chars._preloading = false;
          if (!Chars._readyFired) { Chars._readyFired = true; if (Chars.onReady) Chars.onReady(); }
          return;
        }
        const job = Chars._pending.shift();
        parseGLB(b64buf(job[1])).then(function (g) {
          Chars._glb[job[0]] = g;
          // 新角色（SF_*）陆续就绪：第 1 个、3 个、6 个到齐各通知一次，街上尽早换成新角色
          if (job[0].indexOf('SF_') === 0) {
            const n = sfReadyCount(), prev = Chars._sfSeen || 0;
            if (n >= SF_FEMALES.length) Chars._sfFired = true;
            if (n > prev && (prev === 0 || (prev < 3 && n >= 3) || n >= SF_FEMALES.length)) {
              Chars._sfSeen = n;
              if (Chars.onSFReady) Chars.onSFReady();
            }
          }
        })
          .catch(function (e) { console.warn('chars preload failed', job[0], e); })
          .then(function () { setTimeout(step, 45); });
      }
      setTimeout(step, 500);
    },

    // 生成造型模板（克隆骨架 + 计算身高 + 用瞄准姿势预算持枪朝向）
    _template: function (id) {
      let tpl = Chars._tpl.get(id);
      if (tpl) return tpl;
      const baseId = (MODELS[id] && MODELS[id].base) || id;
      const sk = skelOf(id), BN = BONES[sk], clips = sk === 'rpm' ? Chars.clipsRpm : Chars.clips;
      let g = Chars._glb[baseId];
      const fallback = !g;
      if (!g) {
        // 后台预取尚未完成时，用同骨架已载入角色兜底，避免首屏出现空角色
        const fb = sk === 'rpm' ? PLAYER_DEFAULT : 'Male_Adult_04';
        g = Chars._glb[fb] || Chars._glb[PLAYER_DEFAULT];
        if (!g) { Chars.missing.push(id); return null; }
      }
      const root = THREE.SkeletonUtils.clone(g.scene);
      const M = MODELS[id] || {};
      if (M.tint !== undefined) {
        root.traverse(function (o) {
          if (o.isMesh && o.material && /Outfit_Top/.test(o.material.name || '')) {
            o.material = o.material.clone(); o.material.color.setHex(M.tint);
          }
        });
      }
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
      // 手指握持 / 躯干前倾标定（RPM 骨架）：自动判断手指弯曲轴向与脊柱前倾轴向，适配不同角色
      let fingers = null, curlSign = 1, leanSign = 1, leanAxis = _AX_X, spineName = '';
      if (sk === 'rpm') {
        const hb = root.getObjectByName('RightHand'), i1 = root.getObjectByName('RightHandIndex1'), i4 = root.getObjectByName('RightHandIndex4');
        if (hb && i1 && i4) {
          const hp = new THREE.Vector3(), p4 = new THREE.Vector3(), q0 = i1.quaternion.clone(), tq = new THREE.Quaternion();
          hb.getWorldPosition(hp); i4.getWorldPosition(p4);
          const d0 = p4.distanceTo(hp);
          i1.quaternion.copy(q0).multiply(tq.setFromAxisAngle(_AX_X, 1.1)); root.updateMatrixWorld(true); i4.getWorldPosition(p4);
          const d1 = p4.distanceTo(hp);
          i1.quaternion.copy(q0).multiply(tq.setFromAxisAngle(_AX_X, -1.1)); root.updateMatrixWorld(true); i4.getWorldPosition(p4);
          const d2 = p4.distanceTo(hp);
          i1.quaternion.copy(q0); root.updateMatrixWorld(true);
          curlSign = d1 <= d2 ? 1 : -1;
          if (Math.min(d1, d2) > d0 - 0.004) curlSign = 0;   // 无法弯曲则不做握持
        }
        const sp = root.getObjectByName('Spine1') || root.getObjectByName('Spine');
        const hd = root.getObjectByName('Head'), hpB = root.getObjectByName('Hips');
        if (sp && hd && hpB) {
          spineName = sp.name;
          const q0 = sp.quaternion.clone(), tq = new THREE.Quaternion(), hw = new THREE.Vector3(), hz = new THREE.Vector3();
          const mz = function () { root.updateMatrixWorld(true); hd.getWorldPosition(hw); hpB.getWorldPosition(hz); return hw.z - hz.z; };
          const z0 = mz();
          let best = 0, ax = _AX_X, sg = 1;
          for (let ai = 0; ai < 2; ai++) {
            const A = ai === 0 ? _AX_X : _AX_Z;
            for (let si = -1; si <= 1; si += 2) {
              sp.quaternion.copy(q0).multiply(tq.setFromAxisAngle(A, 0.3 * si));
              const dz = mz() - z0;
              if (dz > best) { best = dz; ax = A; sg = si; }
            }
          }
          sp.quaternion.copy(q0); root.updateMatrixWorld(true);
          if (best > 0.01) { leanAxis = ax; leanSign = sg; } else spineName = '';
        }
        if (curlSign) {
          fingers = [];
          const fl = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
          for (let si = 0; si < 2; si++) {
            const side = si === 0 ? 'Right' : 'Left', key = si === 0 ? 'R' : 'L';
            for (let fi = 0; fi < fl.length; fi++) {
              const f = fl[fi];
              for (let k = 1; k <= 3; k++) {
                const bn = side + 'Hand' + f + k, b = root.getObjectByName(bn);
                if (!b) continue;
                fingers.push({ name: bn, q: b.quaternion.clone(), f: f, k: k,
                  c: { pistol: GRIP.pistol[key][f][k - 1], long: GRIP.long[key][f][k - 1], fist: GRIP.fist[key][f][k - 1] } });
              }
            }
          }
          if (!fingers.length) fingers = null;
        }
      }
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
      tpl = { root: root, baseH: baseH, minY: minY, mountQ: mountQ, mountQR: mountQR || mountQ, skel: sk, clips: clips, handR: BN.handR, handL: BN.handL,
        fingers: fingers, curlSign: curlSign, leanSign: leanSign, leanAxis: leanAxis, spineName: spineName };
      // 兜底模板不写入缓存，否则 tier1 延迟加载的角色会永久停留在默认造型
      if (!fallback) {
        Chars._tpl.set(id, tpl);
        Chars._tplKeys.push(id);
        if (Chars._tplKeys.length > 24) { const k = Chars._tplKeys.shift(); Chars._tpl.delete(k); }
      }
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
            // 透明+双面会让 Three.js 每帧切 side 并强制重编译着色器（睫毛/发丝等部件），统一改单面
            if (o.material.transparent && o.material.side === THREE.DoubleSide) o.material.side = THREE.FrontSide;
            if (o.material.emissive) o.material.emissive.setRGB(0, 0, 0);
            if (tpl.skel === 'rpm') {
              // RPM 原材质偏塑料：收敛高光与金属度，布料/皮肤更哑光柔和
              const nm = (o.material.name || '').toLowerCase();
              const isSkin = /skin|face|head|neck|hand|ear/.test(nm) && !/shirt|cloth|pants|jacket|hair|shoe/.test(nm);
              o.material.roughness = isSkin ? Math.max(0.58, Math.min(0.76, o.material.roughness || 0.7)) : Math.max(0.72, Math.min(0.94, (o.material.roughness || 0.75) + 0.14));
              o.material.metalness = Math.min(o.material.metalness || 0, isSkin ? 0.0 : 0.05);
              o.material.envMapIntensity = isSkin ? 0.32 : 0.40;
              if (o.material.clearcoat !== undefined) o.material.clearcoat = 0;
              // roughness/metalness/envMapIntensity 均为 uniform，无需 needsUpdate 触发着色器重编译
            }
            o.material.userData.baseColor = o.material.color ? o.material.color.getHex() : 0xffffff;
            mats.push(o.material); meshes.push(o);
          }
        }
      });
      // 高清路人随机配饰（眼镜 / 帽子 / 背包）；主角与剧情角色不传 acc
      if (look.acc && tpl.skel === 'rpm') attachAccessory(root, bones, look.acc, sc);
      // 默认全部角色网格只在主相机渲染（layer 2），不进反射镜像；玩家重建时再切回 layer 0
      root.traverse(function (o) { if (o.isMesh) o.layers.set(2); });
      // 脚下接触阴影（随角色移动，补足低角度阳光下的落地感）
      if (NC.makeBlob) { const bl = NC.makeBlob(1.25 / sc, 1.05 / sc, 0.5); bl.position.y = 0.045 / sc; bl.rotation.z = 0; if (bl.layers) bl.layers.set(2); holder.add(bl); }
      const mixer = new THREE.AnimationMixer(root);
      const actions = {};
      let current = null, currentName = '', flashT = 0, flashCol = 0;
      const fingerBones = [];
      if (tpl.fingers) for (let i = 0; i < tpl.fingers.length; i++) {
        const f = tpl.fingers[i], b = bones.get(f.name);
        if (b) fingerBones.push({ bone: b, q: f.q, c: f.c });
      }
      const spineBone = tpl.spineName ? bones.get(tpl.spineName) : null;
      // 游泳姿态骨骼：兼容 RPM 与 BIP 两套骨架
      const SB = tpl.skel === 'rpm'
        ? { la: 'LeftArm', ra: 'RightArm', lf: 'LeftForeArm', rf: 'RightForeArm', lu: 'LeftUpLeg', ru: 'RightUpLeg', ll: 'LeftLeg', rl: 'RightLeg', hd: 'Head', nk: 'Neck' }
        : { la: 'Bip01_L_UpperArm', ra: 'Bip01_R_UpperArm', lf: 'Bip01_L_Forearm', rf: 'Bip01_R_Forearm', lu: 'Bip01_L_Thigh', ru: 'Bip01_R_Thigh', ll: 'Bip01_L_Calf', rl: 'Bip01_R_Calf', hd: 'Bip01_Head', nk: 'Bip01_Neck' };
      const swimBones = {};
      for (const k in SB) swimBones[k] = bones.get(SB[k]);
      const ctl = {
        holder: holder, root: root, bones: bones, mixer: mixer, mats: mats, meshes: meshes,
        height: targetH, model: look.model, scale: sc, skel: tpl.skel, handR: tpl.handR, handL: tpl.handL, _clips: tpl.clips,
        mountQ: tpl.mountQ, mountQR: tpl.mountQR || tpl.mountQ,
        gun: null, gunKind: null, gunMount: null,
        gripMode: null, gripW: 0, _gripOn: false, lean: 0, leanW: 0,
        ik: true, ikY: 0, _footL: bones.get('LeftFoot') || bones.get('Bip01_L_Foot'), _footR: bones.get('RightFoot') || bones.get('Bip01_R_Foot'),
        swimW: 0, swimPhase: 0, swimActive: false, swimMoving: false,
        // 握持姿势：'pistol' 单手握枪 / 'long' 双手长枪 / 'fist' 握拳 / null 放松
        setGrip: function (m) { this.gripMode = m || null; },
        // 程序化游泳姿态：无专用动作片段，直接叠加划臂/打腿/抬头增量，退水时平滑淡出
        setSwim: function (phase, moving) { this.swimActive = true; this.swimPhase = phase || 0; this.swimMoving = !!moving; },
        // 躯干前倾（弧度，奔跑时使用；平滑过渡）
        setLean: function (a) { this.lean = a || 0; },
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
          // 手指握持（RPM 骨架：动作不含手指轨道，按武器叠加静态弯曲）
          if (fingerBones.length) {
            const gt = this.gripMode ? 1 : 0;
            if (this.gripW !== gt) this.gripW += (gt - this.gripW) * Math.min(1, dt * 12);
            if (Math.abs(this.gripW - gt) < 0.01) this.gripW = gt;
            if (this.gripW > 0.001) {
              const mode = this.gripMode || 'pistol', w = this.gripW * tpl.curlSign;
              for (let i = 0; i < fingerBones.length; i++) {
                const fb = fingerBones[i], c = fb.c[mode] || 0;
                _wFingerQ.setFromAxisAngle(_AX_X, c * w);
                fb.bone.quaternion.copy(fb.q).multiply(_wFingerQ);
              }
              this._gripOn = true;
            } else if (this._gripOn) {
              for (let i = 0; i < fingerBones.length; i++) fingerBones[i].bone.quaternion.copy(fingerBones[i].q);
              this._gripOn = false;
            }
          }
          // 躯干前倾（奔跑 / 冲刺时叠加在动画脊柱之上）
          if (spineBone) {
            if (this.leanW !== this.lean) {
              this.leanW += (this.lean - this.leanW) * Math.min(1, dt * 6);
              if (Math.abs(this.lean - this.leanW) < 0.002) this.leanW = this.lean;
            }
            if (Math.abs(this.leanW) > 0.002) {
              _wFingerQ.setFromAxisAngle(tpl.leanAxis, this.leanW * tpl.leanSign);
              spineBone.quaternion.multiply(_wFingerQ);
            }
          }
          // 程序化游泳姿态：划臂 + 打腿 + 抬头，叠加在 idle 上，出入水平滑淡出
          const swimTarget = this.swimActive ? 1 : 0;
          if (Math.abs(this.swimW - swimTarget) > 0.0005) {
            this.swimW += (swimTarget - this.swimW) * Math.min(1, dt * 8);
            if (Math.abs(swimTarget - this.swimW) < 0.004) this.swimW = swimTarget;
          }
          if (this.swimW > 0.002) {
            const w = this.swimW, ph = this.swimPhase, amp = this.swimMoving ? 1 : 0.3;
            const s = Math.sin(ph), kick = Math.sin(ph * 2);
            const addRot = function (b, ax, ang) {
              if (!b) return;
              _wFingerQ.setFromAxisAngle(ax, ang * w);
              b.quaternion.multiply(_wFingerQ);
            };
            // 双臂交替前伸抱水，肩部外展；肘部朝前屈
            addRot(swimBones.la, _AX_X, -0.95 - s * 0.72 * amp);
            addRot(swimBones.ra, _AX_X, -0.95 + s * 0.72 * amp);
            addRot(swimBones.la, _AX_Z, -0.26);
            addRot(swimBones.ra, _AX_Z, 0.26);
            addRot(swimBones.lf, _AX_X, -0.42 - Math.max(0, -s) * 0.55 * amp);
            addRot(swimBones.rf, _AX_X, -0.42 - Math.max(0, s) * 0.55 * amp);
            // 双腿交替小幅打水，膝向后屈
            addRot(swimBones.lu, _AX_X, kick * 0.30 * amp);
            addRot(swimBones.ru, _AX_X, -kick * 0.30 * amp);
            addRot(swimBones.ll, _AX_X, 0.22 + Math.max(0, -kick) * 0.26 * amp);
            addRot(swimBones.rl, _AX_X, 0.22 + Math.max(0, kick) * 0.26 * amp);
            // 抬头换气、躯干随划水轻摆
            addRot(swimBones.hd, _AX_X, -0.46);
            addRot(swimBones.nk, _AX_X, -0.18);
            if (spineBone) addRot(spineBone, _AX_Y, s * 0.10 * amp);
            this.swimActive = false;  // 由主循环每帧续期，离开水时自动淡出
          }
          // 脚底 IK 锁地：取双脚最低点，平滑补偿骨盆高度，消除步态中的轻微陷地 / 悬空（跳跃 / 滑铲时关闭）
          if (this.ik && this._footL && this._footR && dt > 0) {
            holder.updateMatrixWorld(true);
            const yl = this._footL.getWorldPosition(_wFootV).y;
            const yr = this._footR.getWorldPosition(_wFootV).y;
            const minF = Math.min(yl, yr) - holder.position.y;
            const corr = Math.max(-0.11, Math.min(0.11, -minF / sc));
            this.ikY += (corr - this.ikY) * Math.min(1, dt * 9);
            root.position.y = -tpl.minY + this.ikY;
          } else if (!this.ik && this.ikY !== 0) {
            this.ikY = 0; root.position.y = -tpl.minY;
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
          if (!kind) { if (this.gripMode !== 'fist') this.gripMode = null; return null; }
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
          this.gripMode = isLong ? 'long' : 'pistol';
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
          // 不 dispose 克隆材质：贴图本身是共享的，材质对象会随 holder 回收；
          // 若 dispose 会让共享着色器程序 usedTimes 归零被销毁，导致每生成/回收路人都重新编译
          for (let i = 0; i < mats.length; i++) mats[i].map = null;
        },
      };
      return ctl;
    },

    randomLook: randomLook,
    randomSFLook: randomSFLook,
    sfReadyCount: function () {
      let n = 0;
      for (let i = 0; i < SF_FEMALES.length; i++) if (Chars._glb[SF_FEMALES[i]]) n++;
      return n;
    },
    SF_FEMALES: SF_FEMALES,
    randomMaleLook: randomMaleLook,
    randomFemaleLook: randomFemaleLook,
    randomCopLook: randomCopLook,
    swatLook: swatLook,
    lookFromCfg: lookFromCfg,
    normalizeLook: normalizeLook,
  };
})(window.NC);

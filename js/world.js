/* 星城 3D — 长沙城市生成：湘江、橘子洲、岳麓山、五一大道、跨江大桥与各地标 */
(function (NC) {
  'use strict';
  const PI = Math.PI;
  const CS = NC.CS;
  NC.BOUNDS = { x0: -292, x1: 326, z0: -316, z1: 316 };

  // 道路：EW 沿 x 方向（东西向），NS 沿 z 方向（南北向）
  const EW = [
    { z: -286, x1: -72, x2: 72, w: 14, bridge: true, name: '福元路大桥' },
    { z: -286, x1: 72, x2: 290, w: 14, name: '福元路' },
    { z: -286, x1: -218, x2: -72, w: 14, name: '福元路' },
    { z: -200, x1: 87, x2: 290, w: 14, name: '浏阳河大道' },
    { z: -200, x1: -218, x2: -87, w: 14, name: '梅溪湖路' },
    { z: -120, x1: -72, x2: 72, w: 18, bridge: true, name: '银盆岭大桥' },
    { z: -120, x1: 72, x2: 290, w: 18, name: '营盘路' },
    { z: -120, x1: -214, x2: -72, w: 18, name: '岳麓大道' },
    { z: -20, x1: -72, x2: 72, w: 20, bridge: true, name: '橘子洲大桥' },
    { z: -20, x1: 72, x2: 304, w: 20, name: '五一大道' },
    { z: -20, x1: -214, x2: -72, w: 20, name: '枫林路' },
    { z: 60, x1: 87, x2: 290, w: 14, name: '劳动路' },
    { z: 60, x1: -160, x2: -87, w: 14, name: '麓山南路' },
    { z: 130, x1: 87, x2: 290, w: 14, name: '人民路' },
    { z: 130, x1: -160, x2: -87, w: 14, name: '阜埠河路' },
    { z: 210, x1: -72, x2: 72, w: 18, bridge: true, name: '猴子石大桥' },
    { z: 210, x1: 72, x2: 290, w: 18, name: '南二环' },
    { z: 210, x1: -214, x2: -72, w: 18, name: '南二环' },
    { z: 300, x1: -72, x2: 72, w: 14, bridge: true, name: '湘府路大桥' },
    { z: 300, x1: 72, x2: 290, w: 14, name: '湘府路' },
    { z: 300, x1: -214, x2: -72, w: 14, name: '湘府路' },
  ];
  const NS = [
    { x: 0, z1: -20, z2: 250, w: 7, name: '橘子洲路' },
    { x: 96, z1: -316, z2: 316, w: 18, name: '湘江大道' },
    { x: 164, z1: -316, z2: 316, w: 18, name: '芙蓉路' },
    { x: 232, z1: -316, z2: 316, w: 16, name: '韶山路' },
    { x: 290, z1: -316, z2: 316, w: 14, name: '车站路' },
    { x: -96, z1: -316, z2: 316, w: 18, name: '潇湘大道' },
    { x: -160, z1: -316, z2: 316, w: 14, name: '麓山路' },
  ];
  const BRIDGES = [
    { z: -20, w: 20, kind: 'orange' }, { z: -120, w: 18, kind: 'yinpen' }, { z: 210, w: 18, kind: 'houzi' },
    { z: -286, w: 14, kind: 'fuyuan' }, { z: 300, w: 14, kind: 'xiangfu' },
  ];
  const LAKE = { x: -266, z: -172, rx: 42, rz: 34 };

  // 街区（cx, cz 中心；hx, hz 半宽深）
  const BLOCKS = [
    // 东岸：滨江 / 五一商圈 / 芙蓉路 / 韶山路 / 车站路
    { cx: 130, cz: -243, hx: 25, hz: 36, type: 'binjiang' },
    { cx: 198.5, cz: -243, hx: 25.5, hz: 36, type: 'city', tall: 1.2 },
    { cx: 261.5, cz: -243, hx: 21.5, hz: 36, type: 'broadcast' },
    { cx: 130, cz: -161, hx: 25, hz: 32, type: 'city', tall: 1.3 },
    { cx: 198.5, cz: -161, hx: 25.5, hz: 32, type: 'city', tall: 1.1 },
    { cx: 261.5, cz: -161, hx: 21.5, hz: 32, type: 'city', tall: 0.9 },
    { cx: 130, cz: -70.5, hx: 25, hz: 40.5, type: 'plaza' },
    { cx: 198.5, cz: -70.5, hx: 25.5, hz: 40.5, type: 'ifs' },
    { cx: 261.5, cz: -70.5, hx: 21.5, hz: 40.5, type: 'city', tall: 1.25 },
    { cx: 130, cz: 21.5, hx: 25, hz: 31.5, type: 'mall' },
    { cx: 198.5, cz: 21.5, hx: 25.5, hz: 31.5, type: 'city', tall: 0.95 },
    { cx: 261.5, cz: 21.5, hx: 21.5, hz: 31.5, type: 'city', tall: 0.85 },
    { cx: 130, cz: 95, hx: 25, hz: 28, type: 'huogong' },
    { cx: 198.5, cz: 95, hx: 25.5, hz: 28, type: 'tianxin' },
    { cx: 261.5, cz: 95, hx: 21.5, hz: 28, type: 'ferris' },
    { cx: 130, cz: 169, hx: 25, hz: 32, type: 'city', tall: 0.55 },
    { cx: 198.5, cz: 169, hx: 25.5, hz: 32, type: 'city', tall: 0.7 },
    { cx: 261.5, cz: 169, hx: 21.5, hz: 32, type: 'stadium' },
    { cx: 130, cz: 256, hx: 25, hz: 37, type: 'city', tall: 0.6 },
    { cx: 198.5, cz: 256, hx: 25.5, hz: 37, type: 'city', tall: 0.7 },
    { cx: 261.5, cz: 256, hx: 21.5, hz: 37, type: 'southstation' },
    // 西岸：潇湘大道 - 麓山路
    { cx: -129, cz: -243, hx: 24, hz: 36, type: 'city', tall: 1.15 },
    { cx: -129, cz: -161, hx: 24, hz: 32, type: 'city', tall: 0.95 },
    { cx: -129, cz: -70.5, hx: 24, hz: 40.5, type: 'city', tall: 0.85 },
    { cx: -129, cz: 21.5, hx: 24, hz: 31.5, type: 'city', tall: 0.6 },
    { cx: -129, cz: 95, hx: 24, hz: 28, type: 'park' },
    { cx: -129, cz: 169, hx: 24, hz: 32, type: 'city', tall: 0.55 },
    { cx: -129, cz: 256, hx: 24, hz: 37, type: 'city', tall: 0.6 },
    // 西岸：大学城 / 岳麓山 / 梅溪湖
    { cx: -196, cz: -243, hx: 27, hz: 36, type: 'city', tall: 1.0 },
    { cx: -196, cz: -161, hx: 27, hz: 32, type: 'meixihu' },
    { cx: -196, cz: -70.5, hx: 27, hz: 40.5, type: 'city', tall: 0.8 },
    { cx: -196, cz: 21.5, hx: 27, hz: 31.5, type: 'hnu' },
    { cx: -196, cz: 95, hx: 27, hz: 28, type: 'academy' },
    { cx: -196, cz: 169, hx: 27, hz: 32, type: 'yuelu' },
    { cx: -196, cz: 256, hx: 27, hz: 37, type: 'city', tall: 0.65 },
  ];
  const SLAB = {
    city: 0x8f8b84, plaza: 0xb59a86, mall: 0xc8b49c, huogong: 0xc2ab94, tianxin: 0x3d7a4c, ferris: 0x6f7a6a,
    stadium: 0x9a958c, southstation: 0x9a958c, ifs: 0xa39a92, broadcast: 0x8f8b84, binjiang: 0xb0a696,
    meixihu: 0xb8b2a8, hnu: 0x3d7a4c, academy: 0x9a958e, yuelu: 0x3d7a4c, park: 0x3d7a4c,
  };
  const LOOPS = [
    [[96, -20], [290, -20], [290, 60], [96, 60]],
    [[96, -120], [290, -120], [290, -200], [96, -200]],
    [[96, 130], [290, 130], [290, 210], [96, 210]],
    [[96, -286], [290, -286], [290, -120], [96, -120]],
    [[96, 210], [290, 210], [290, 300], [96, 300]],
    [[164, -20], [232, -20], [232, 130], [164, 130]],
    [[164, -200], [232, -200], [232, -120], [164, -120]],
    [[-160, -120], [-96, -120], [-96, -200], [-160, -200]],
    [[-160, 60], [-96, 60], [-96, 130], [-160, 130]],
    [[-160, -286], [-96, -286], [-96, -120], [-160, -120]],
    [[-160, 130], [-96, 130], [-96, 210], [-160, 210]],
    [[96, -20], [-96, -20], [-96, -120], [96, -120]],
    [[96, -20], [-96, -20], [-96, 210], [96, 210]],
    [[96, -286], [-96, -286], [-96, -120], [96, -120]],
    [[96, 210], [-96, 210], [-96, 300], [96, 300]],
  ];
  const NEON_TEXTS = ['星城大厦', '湘江国际', '华天大酒店', '芙蓉广场', '万达广场', '平和堂', '王府井', '解放西', '湘菜馆', '茶楼', 'KTV', '商务中心', '银行', '手机城', '长沙大厦', '潇湘大厦', '星城银行', '五一广场'];

  NC.buildWorld = function (scene) {
    const rnd = NC.mulberry32(20261218);
    const W = {
      aabbs: [], blocks: [], pickups: [], parked: [], trees: [], lamps: [], spinners: [], labels: [], walk: [],
      roadsEW: EW, roadsNS: NS,
    };
    NC.WORLD = W;
    NC.CS.initTextures();
    CS.buildMaoStatue(scene, W);   // 先建橘子洲头雕塑（它会把 W.labels 占位清掉）
    W.labels.length = 0;

    // ============================================================ 水面
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200), new THREE.MeshStandardMaterial({ color: 0x1a4a68, roughness: 0.2, metalness: 0.55 }));
    sea.rotation.x = -PI / 2; sea.position.y = -1.4; scene.add(sea);
    const river = new THREE.Mesh(new THREE.PlaneGeometry(142, 700), new THREE.MeshStandardMaterial({ color: 0x1f5c80, roughness: 0.13, metalness: 0.6 }));
    river.rotation.x = -PI / 2; river.position.set(0, -0.95, 0); scene.add(river);
    // 夕阳在江面上的反光带
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(24, 680), new THREE.MeshBasicMaterial({ color: 0xffa050, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    glow.rotation.x = -PI / 2; glow.position.set(-22, -0.9, 0); scene.add(glow);
    const glow2 = new THREE.Mesh(new THREE.PlaneGeometry(9, 680), new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    glow2.rotation.x = -PI / 2; glow2.position.set(-27, -0.88, 0); scene.add(glow2);

    // ============================================================ 地面与水体判定
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(760, 760), new THREE.MeshStandardMaterial({ color: 0x2e3138, roughness: 0.95 }));
    ground.rotation.x = -PI / 2; ground.position.y = 0.02; ground.receiveShadow = true; scene.add(ground);

    NC.inWater = function (x, z) {
      const lx = (x - LAKE.x) / LAKE.rx, lz = (z - LAKE.z) / LAKE.rz;
      if (lx * lx + lz * lz < 1) return true;
      if (Math.abs(x) > 70.2) return false;
      if (Math.abs(x) <= 16.4 && z > -35 && z < 269) return false;
      for (let i = 0; i < BRIDGES.length; i++) { const b = BRIDGES[i]; if (z > b.z - b.w / 2 && z < b.z + b.w / 2) return false; }
      return true;
    };
    W.inWalk = function (x, z) {
      const R = W.walk;
      for (let i = 0; i < R.length; i++) { const r = R[i]; if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return true; }
      return false;
    };
    NC.groundH = function (x, z) { return (W.inWalk(x, z)) ? 0.16 : 0.03; };

    // 梅溪湖
    const lake = new THREE.Mesh(new THREE.CircleGeometry(1, 44), new THREE.MeshStandardMaterial({ color: 0x1f5c80, roughness: 0.13, metalness: 0.6 }));
    lake.rotation.x = -PI / 2; lake.scale.set(LAKE.rx, LAKE.rz, 1); lake.position.set(LAKE.x, -0.9, LAKE.z); scene.add(lake);
    const lakeRing = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.3, 44), new THREE.MeshStandardMaterial({ color: 0x3d7a4c, roughness: 0.95 }));
    lakeRing.rotation.x = -PI / 2; lakeRing.scale.set(LAKE.rx, LAKE.rz, 1); lakeRing.position.set(LAKE.x, 0.06, LAKE.z); scene.add(lakeRing);
    CS.box(scene, 1.6, 2.6, 6.5, LAKE.x + LAKE.rx + 2, 0.16, LAKE.z, CS.mat(0x8f8a80, { roughness: 0.9 }));
    CS.sign(scene, '梅溪湖', 5.5, 1.6, LAKE.x + LAKE.rx + 2.85, 1.5, LAKE.z, PI / 2, { lit: true, bg: '#6a655c', fg: '#d8f0ff', font: 0.7 });

    // ============================================================ 橘子洲
    (function () {
      const R = 15, zN = -20, zS = 254;
      const sh = new THREE.Shape();
      sh.moveTo(-R, zN); sh.lineTo(-R, zS); sh.absarc(0, zS, R, PI, 0, true);
      sh.lineTo(R, zN); sh.absarc(0, zN, R, 0, PI, true);
      const g = new THREE.ShapeGeometry(sh, 20);
      const isle = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x3f7a4a, roughness: 0.95, side: THREE.DoubleSide }));
      isle.rotation.x = PI / 2; isle.position.y = 0.03; isle.receiveShadow = true; scene.add(isle);
      // 洲上主路
      CS.box(scene, 7, 0.06, 270, 0, 0.02, 115, CS.mat(0x35383f, { roughness: 0.95 }), 0, true);
      for (const s of [-1, 1]) CS.box(scene, 0.16, 0.03, 268, s * 0.32, 0.08, 115, CS.basic(0xe0a92e), 0, true);
      // 环洲步道
      for (const s of [-1, 1]) CS.box(scene, 2.2, 0.05, 250, s * 11.4, 0.03, 110, CS.mat(0x8f8a80, { roughness: 0.95 }), 0, true);
      // 问天台（南端）
      const wt = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.8, 0.3, 26), CS.mat(0xb0a89a, { roughness: 0.9 }));
      wt.position.set(0, 0.1, 261); scene.add(wt);
      CS.box(scene, 1.2, 2.2, 4.2, 5.6, 0.03, 262.5, CS.mat(0x8f8a80, { roughness: 0.9 }));
      CS.sign(scene, '橘子洲头', 3.4, 1.0, 6.25, 1.5, 262.5, PI / 2, { lit: true, bg: '#6a655c', fg: '#ffd84a', font: 0.72 });
      // 洲上树木：橘树 + 棕榈
      for (let i = 0; i < 84; i++) {
        const z = -6 + rnd() * 252, x = (rnd() * 2 - 1) * 9.6;
        if (Math.abs(x) < 5.2 || (z > 222 && z < 256)) continue;
        if (Math.abs(Math.abs(x) - 11.4) < 1.8) continue;
        W.trees.push({ x, z, s: 0.8 + rnd() * 0.45, palm: rnd() < 0.42, y: 0.03 });
      }
      for (let z = -6; z < 246; z += 21) for (const s of [-1, 1]) W.lamps.push({ x: s * 4.8, z, y: 0.03 });
      // 橘子洲牌坊（桥南侧）
      const red = CS.mat(0x8a2c24, { roughness: 0.7 });
      for (const s of [-1, 1]) CS.box(scene, 1.0, 6.4, 1.0, s * 5.6, 0.03, -6.5, red);
      CS.box(scene, 12.6, 1.5, 1.1, 0, 6.43, -6.5, red);
      CS.sign(scene, '橘子洲', 8.6, 1.8, 0, 7.2, -5.85, 0, { bg: '#1a0c08', fg: '#ffd84a', glow: '#ff9a1f', font: 0.7 });
      CS.sign(scene, '橘子洲', 8.6, 1.8, 0, 7.2, -7.15, PI, { bg: '#1a0c08', fg: '#ffd84a', glow: '#ff9a1f', font: 0.7 });
      W.labels.push({ x: 0, z: 200, t: '橘子洲' });
      // 洲上停放的观光车
      W.parked.push({ x: 7.6, z: 66, angle: PI, type: 'suv', color: 0x3f9a6a }, { x: -7.6, z: 120, angle: 0, type: 'taxi', color: 0xf7c531 }, { x: 7.6, z: 176, angle: PI, type: 'sedan', color: 0xf0f0f0 }, { x: -7.6, z: 208, angle: 0, type: 'sport', color: 0xd94b4b });
    })();

    // ============================================================ 江岸栏杆（同时是碰撞体）
    const railM = CS.mat(0xd0cbc0, { roughness: 0.8 });
    function addRailX(x, z0, z1, h0, thick) {
      if (z1 - z0 < 1.5) return;
      CS.box(scene, thick || 0.5, 0.95, z1 - z0, x, h0, (z0 + z1) / 2, railM);
      W.aabbs.push({ x0: x - 0.55, x1: x + 0.55, z0: z0, z1: z1, h: h0 + 1.05 });
    }
    function bankRails(x, h0, thick) {
      const gaps = BRIDGES.map(b => [b.z - b.w / 2 - 0.5, b.z + b.w / 2 + 0.5]).sort((a, b) => a[0] - b[0]);
      let cur = -318;
      for (const g of gaps) { addRailX(x, cur, g[0], h0, thick); cur = g[1]; }
      addRailX(x, cur, 318, h0, thick);
    }
    bankRails(70.8, 0.16, 0.5); bankRails(-70.8, 0.16, 0.5);
    // 橘子洲两侧栏杆（在橘子洲大桥处留口）
    for (const s of [-1, 1]) {
      addRailX(s * 15.6, -30, -10.8, 0.03, 0.4); addRailX(s * 15.6, -9.2, 268, 0.03, 0.4);
    }

    // ============================================================ 街区底板 / 建筑
    const slabGeoCache = {};
    function slab(cx, cz, hx, hz, color, topY) {
      const key = color;
      if (!slabGeoCache[key]) slabGeoCache[key] = new THREE.MeshStandardMaterial({ color: color, roughness: 0.94 });
      const top = topY === undefined ? 0.16 : topY;
      const m = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, 0.14, hz * 2), slabGeoCache[key]);
      m.position.set(cx, top - 0.07, cz); m.receiveShadow = true; scene.add(m); return m;
    }

    for (const b of BLOCKS) {
      slab(b.cx, b.cz, b.hx, b.hz, SLAB[b.type] !== undefined ? SLAB[b.type] : 0x8f8b84, 0.16);
      W.blocks.push({ cx: b.cx, cz: b.cz, hx: b.hx, hz: b.hz, type: b.type });
      W.walk.push({ x0: b.cx - b.hx, x1: b.cx + b.hx, z0: b.cz - b.hz, z1: b.cz + b.hz });
      // 四角路灯
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) W.lamps.push({ x: b.cx + sx * (b.hx - 0.8), z: b.cz + sz * (b.hz - 0.8), y: 0.16 });
      // 沿街路灯
      const nLx = Math.max(1, Math.round(b.hx * 2 / 20)), nLz = Math.max(1, Math.round(b.hz * 2 / 20));
      for (let i = 1; i < nLx; i++) for (const sz of [-1, 1]) W.lamps.push({ x: b.cx - b.hx + i * (b.hx * 2 / nLx), z: b.cz + sz * (b.hz - 0.8), y: 0.16 });
      for (let i = 1; i < nLz; i++) for (const sx of [-1, 1]) W.lamps.push({ x: b.cx + sx * (b.hx - 0.8), z: b.cz - b.hz + i * (b.hz * 2 / nLz), y: 0.16 });
      if (b.type === 'city') buildCity(scene, b, rnd, W);
      else CS.build(b.type, scene, W, b);
    }
    CS.buildStation(scene, W);

    // 火车站站前广场
    for (const zr of [[-50, -30], [-10, 10]]) {
      slab(304, (zr[0] + zr[1]) / 2, 7, (zr[1] - zr[0]) / 2, 0xbfb6a6, 0.16);
      W.walk.push({ x0: 297, x1: 311, z0: zr[0], z1: zr[1] });
    }

    // ============================================================ 湘江风光带（滨江步道）
    const promSegs = [[-316, -294.2], [-277.8, -130.2], [-109.8, -31.2], [-8.8, 200.2], [219.8, 292.2], [307.8, 316]];
    for (const seg of promSegs) {
      for (const side of [1, -1]) {
        const x0 = side > 0 ? 71.1 : -87, x1 = side > 0 ? 87 : -71.1;
        slab((x0 + x1) / 2, (seg[0] + seg[1]) / 2, (x1 - x0) / 2, (seg[1] - seg[0]) / 2, 0x4f7a58, 0.16);
        W.walk.push({ x0: x0, x1: x1, z0: seg[0], z1: seg[1] });
      }
    }
    // 风光带上的棕榈 / 香樟 / 路灯
    for (const seg of promSegs) {
      for (let z = seg[0] + 6; z < seg[1] - 4; z += 13) {
        for (const side of [1, -1]) {
          const x = side * 79.2 + (rnd() - 0.5) * 3;
          if (side > 0 && z > 104 && z < 170) continue;  // 杜甫江阁前留出视线
          if (rnd() < 0.75) W.trees.push({ x, z: z + (rnd() - 0.5) * 4, s: 0.85 + rnd() * 0.4, palm: rnd() < 0.58 });
        }
      }
      for (let z = seg[0] + 10; z < seg[1] - 6; z += 26) for (const side of [1, -1]) W.lamps.push({ x: side * 73.6, z, y: 0.16 });
    }
    // 杜甫江阁（东岸江畔）
    buildDufu(scene, W);

    // ============================================================ 岳麓山（西岸远景 + 山脚）
    buildMountain(scene, W, rnd);
    // 岳麓山体碰撞
    W.aabbs.push({ x0: -370, x1: -236, z0: -8, z1: 248, h: 90 });

    // ============================================================ 道路标线
    buildMarkings(scene);

    // ============================================================ 跨江大桥
    for (const b of BRIDGES) buildBridge(scene, b, W);

    // ============================================================ 路灯（实例化）
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.13, 6.4, 6); poleGeo.translate(0, 3.2, 0);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2d36, roughness: 0.6, metalness: 0.5 });
    instanced(scene, poleGeo, poleMat, W.lamps.map(l => ({ x: l.x, z: l.z, y: l.y })));
    const headGeo = new THREE.BoxGeometry(0.8, 0.16, 0.34); headGeo.translate(0, 6.46, 0);
    instanced(scene, headGeo, new THREE.MeshStandardMaterial({ color: 0xfff1cc, emissive: 0xffd890, emissiveIntensity: 1.6, roughness: 0.4 }), W.lamps.map(l => ({ x: l.x, z: l.z, y: l.y })));

    // ============================================================ 树木（实例化）
    const broad = W.trees.filter(t => !t.palm), palms = W.trees.filter(t => t.palm);
    const item = (t) => ({ x: t.x, z: t.z, y: t.y !== undefined ? t.y : 0.16, sx: t.s, sy: t.s, sz: t.s });
    const trunkGeo = new THREE.CylinderGeometry(0.17, 0.28, 4.6, 6); trunkGeo.translate(0, 2.3, 0);
    const leafGeo = new THREE.IcosahedronGeometry(2.0, 0); leafGeo.scale(1, 0.62, 1); leafGeo.translate(0, 5.3, 0);
    const leafGeo2 = new THREE.IcosahedronGeometry(1.35, 0); leafGeo2.scale(1, 0.7, 1); leafGeo2.translate(0.5, 6.4, -0.2);
    if (broad.length) {
      instanced(scene, trunkGeo, new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.9 }), broad.map(item));
      instanced(scene, leafGeo, new THREE.MeshStandardMaterial({ color: 0x2f9160, roughness: 0.85, flatShading: true }), broad.map(item));
      instanced(scene, leafGeo2, new THREE.MeshStandardMaterial({ color: 0x3aa66c, roughness: 0.85, flatShading: true }), broad.map(item));
    }
    if (palms.length) {
      const pTrunk = new THREE.CylinderGeometry(0.15, 0.3, 6.6, 6); pTrunk.translate(0, 3.3, 0);
      const pCrown = CS.palmCrownGeo(); pCrown.translate(0, 6.4, 0);
      instanced(scene, pTrunk, new THREE.MeshStandardMaterial({ color: 0x8a7350, roughness: 0.9 }), palms.map(item));
      instanced(scene, pCrown, new THREE.MeshStandardMaterial({ color: 0x3f9a52, roughness: 0.8, flatShading: true }), palms.map(item));
    }

    // ============================================================ 行车路线
    W.routes = buildRoutes();
    NC.routePoint = function (route, dist) {
      const n = route.pts.length;
      dist = ((dist % route.total) + route.total) % route.total;
      let i = 0; while (i < n - 1 && route.cum[i + 1] <= dist) i++;
      const a = route.pts[i], b = route.pts[(i + 1) % n];
      const seg = Math.max(0.001, route.cum[i + 1] - route.cum[i]);
      const t = (dist - route.cum[i]) / seg;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, ang: Math.atan2(b.x - a.x, b.z - a.z), idx: (i + 1) % n };
    };

    // ============================================================ 现金拾取点
    const used = [];
    function tryPickup(x, z, val) {
      if (NC.inWater(x, z)) return false;
      if (used.some(u => Math.hypot(u.x - x, u.z - z) < 12)) return false;
      if (NC.hitAABB(x, z, 0.9)) return false;
      used.push({ x, z }); W.pickups.push({ x, z, val }); return true;
    }
    // 橘子洲 / 岳麓山 / 风光带 固定点
    tryPickup(0, 40, 150); tryPickup(0, 120, 200); tryPickup(0, 218, 260); tryPickup(-196, 186, 150); tryPickup(80, 60, 100); tryPickup(80, 190, 120);
    for (let i = 0; i < 40 && used.length < 26; i++) {
      const blk = BLOCKS[Math.floor(rnd() * BLOCKS.length)];
      const side = Math.floor(rnd() * 4), o = rnd() * 1.5 - 0.75;
      let x, z;
      if (side === 0) { x = blk.cx + o * blk.hx; z = blk.cz - blk.hz; }
      else if (side === 1) { x = blk.cx + blk.hx; z = blk.cz + o * blk.hz; }
      else if (side === 2) { x = blk.cx + o * blk.hx; z = blk.cz + blk.hz; }
      else { x = blk.cx - blk.hx; z = blk.cz + o * blk.hz; }
      tryPickup(x, z, NC.pick([40, 60, 80, 100, 150, 200]));
    }

    // ============================================================ 路边停放车辆
    for (const x of [112, 119, 126, 133, 140, 147]) W.parked.push({ x, z: -27.4, angle: -PI / 2, type: NC.pick(['sedan', 'suv', 'taxi', 'sport', 'sedan']), color: NC.pick([0xd94b4b, 0x3f7fd6, 0xf0f0f0, 0x2b2d36, 0x14a3b8, 0xe8c33a]) });
    for (const z of [70, 78, 86, 94, 102]) W.parked.push({ x: 102.3, z, angle: PI, type: NC.pick(['sedan', 'suv', 'taxi', 'sedan']), color: NC.pick([0xf0f0f0, 0x2b2d36, 0x39a86b, 0x8a5cd6, 0x9aa4b2]) });

    return W;
  };

  // ============================================================ 通用实例化
  const dummy = new THREE.Object3D();
  function instanced(scene, geo, m, items, defY) {
    if (!items.length) return null;
    const im = new THREE.InstancedMesh(geo, m, items.length);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, it.y !== undefined ? it.y : (defY !== undefined ? defY : 0.16), it.z);
      dummy.rotation.set(0, it.ry || 0, 0);
      dummy.scale.set(it.sx || 1, it.sy || 1, it.sz || 1);
      dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; scene.add(im);
    return im;
  }

  // ============================================================ 通用城市楼群
  function buildCity(scene, b, rnd, W) {
    const cx = b.cx, cz = b.cz, hx = b.hx - 3, hz = b.hz - 3, t = b.tall || 1;
    const p = rnd();
    const H = (lo, hi) => (lo + rnd() * (hi - lo)) * t;
    const tex = () => (rnd() < 0.42 ? NC.tex.glass[Math.floor(rnd() * NC.tex.glass.length)] : NC.tex.building[Math.floor(rnd() * NC.tex.building.length)]);
    const add = (x, z, w, d, h, tx) => addTower(scene, W, x, z, w, d, h, tx, rnd);
    if (p < 0.26) {
      add(cx + (rnd() - 0.5) * 4, cz + (rnd() - 0.5) * 4, hx * 1.5, hz * 1.5, H(34, 78), tex());
    } else if (p < 0.56) {
      const w = hx * 0.92, d = hz * 1.6;
      add(cx - hx * 0.5, cz, w, d, H(26, 62), tex());
      add(cx + hx * 0.5, cz, w, d, H(24, 66), tex());
    } else if (p < 0.86) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(cx + sx * hx * 0.5, cz + sz * hz * 0.5, hx * 0.9, hz * 0.9, H(16, 44), tex());
    } else {
      add(cx - hx * 0.3, cz - hz * 0.3, hx * 1.25, hz * 1.25, H(30, 64), tex());
      add(cx + hx * 0.62, cz - hz * 0.35, hx * 0.68, hz * 0.9, H(14, 34), tex());
      add(cx + hx * 0.5, cz + hz * 0.55, hx * 0.85, hz * 0.8, H(18, 40), tex());
    }
  }

  function addTower(scene, W, x, z, w, d, h, tx, rnd) {
    const isGlass = NC.tex.glass.indexOf(tx) >= 0;
    CS.boxTower(scene, W, x, z, w, d, h, tx, isGlass ? { rep: 12, rough: 0.3, metal: 0.5 } : { rep: 13, rough: 0.72, metal: 0.18 });
    if (h > 26) {
      const roofM = CS.mat(0x2b303c, { roughness: 0.9 });
      CS.box(scene, w * 0.3, 2.4, d * 0.3, x + (rnd() - 0.5) * w * 0.2, h + 0.16, z + (rnd() - 0.5) * d * 0.2, roofM);
      if (rnd() < 0.5) {
        CS.cyl(scene, 0.08, 0.14, 9, x, h + 2.4, z, roofM, 6);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), CS.basic(0xff3b5c)); tip.position.set(x, h + 11.6, z); scene.add(tip);
      }
    }
    if (rnd() < 0.72) {
      const cols = [['#ff2e88', '#ff2e88'], ['#22e0ff', '#22e0ff'], ['#ffb020', '#ffb020'], ['#39ff88', '#39ff88'], ['#ff5a3c', '#ff5a3c'], ['#ffe066', '#ffd84a']];
      const c = cols[Math.floor(rnd() * cols.length)];
      const text = NEON_TEXTS[Math.floor(rnd() * NEON_TEXTS.length)];
      const side = Math.floor(rnd() * 4);
      const sy = h - 2.2 - rnd() * 3, off = 0.35;
      const o = { bg: '#100c14', fg: c[0], glow: c[1], font: 0.64 };
      if (side === 0) { const sw = Math.min(w * 0.78, 16); CS.sign(scene, text, sw, NC.clamp(sw * 0.22, 1.5, 2.6), x + (rnd() - 0.5) * w * 0.3, sy, z + d / 2 + off, 0, o); }
      else if (side === 1) { const sw = Math.min(w * 0.78, 16); CS.sign(scene, text, sw, NC.clamp(sw * 0.22, 1.5, 2.6), x + (rnd() - 0.5) * w * 0.3, sy, z - d / 2 - off, PI, o); }
      else if (side === 2) { const sw = Math.min(d * 0.78, 16); CS.sign(scene, text, sw, NC.clamp(sw * 0.22, 1.5, 2.6), x + w / 2 + off, sy, z + (rnd() - 0.5) * d * 0.3, PI / 2, o); }
      else { const sw = Math.min(d * 0.78, 16); CS.sign(scene, text, sw, NC.clamp(sw * 0.22, 1.5, 2.6), x - w / 2 - off, sy, z + (rnd() - 0.5) * d * 0.3, -PI / 2, o); }
    }
  }

  // ============================================================ 杜甫江阁
  function buildDufu(scene, W) {
    const x = 80, z = 150;
    const g = new THREE.Group(); scene.add(g);
    const stone = CS.mat(0xb0a99c, { roughness: 0.88 });
    const red = CS.mat(0x8a2c24, { roughness: 0.72 });
    const roofM = CS.mat(0x2e5a52, { roughness: 0.55, metalness: 0.15 });
    const gold = CS.mat(0xd8b25a, { roughness: 0.35, metalness: 0.6 });
    CS.box(g, 12, 1.8, 12, x, 0.16, z, stone);
    const tiers = [[10, 4.8, 13.4, 2.2], [8, 3.5, 11, 2.0], [6, 3.1, 8.6, 1.9], [4, 2.7, 6.6, 2.5]];
    let y = 1.96;
    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i];
      CS.box(g, t[0], t[1], t[0], x, y, z, red);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) CS.cyl(g, 0.3, 0.3, t[1], x + sx * (t[0] / 2 - 0.3), y, z + sz * (t[0] / 2 - 0.3), CS.mat(0x6a1f18, { roughness: 0.7 }), 8);
      y += t[1];
      CS.box(g, t[0] + 0.5, 0.45, t[0] + 0.5, x, y, z, CS.mat(0xe6dcc8, { roughness: 0.8 }));
      y += 0.45;
      CS.hipRoof(g, t[2], t[2], t[3], i === 3 ? 0.6 : 3.2, x, y, z, roofM, 0, gold);
      y += t[3] * 0.78;
    }
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), gold); fin.position.set(x, y + 1.5, z); g.add(fin);
    CS.cyl(g, 0.1, 0.18, 1.8, x, y + 1.7, z, gold, 8);
    CS.sign(g, '杜甫江阁', 7, 1.6, x - 5.25, 6.6, z, -PI / 2, { bg: '#1a0c08', fg: '#ffd24a', glow: '#ff9a1f', font: 0.66 });
    CS.sign(g, '杜甫江阁', 7, 1.6, x, 6.6, z - 5.25, PI, { bg: '#1a0c08', fg: '#ffd24a', glow: '#ff9a1f', font: 0.66 });
    const pl = new THREE.PointLight(0xffb060, 1.9, 46, 2); pl.position.set(x, 12, z); scene.add(pl);
    CS.solid(W, x, z, 12, 12, 24);
    // 檐角灯笼
    const lanM = new THREE.MeshStandardMaterial({ color: 0xe23a2a, emissive: 0xff3a1a, emissiveIntensity: 0.85, roughness: 0.6 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), lanM); lan.scale.set(1, 1.25, 1);
      lan.position.set(x + sx * 6.1, 7.0, z + sz * 6.1); g.add(lan);
    }
    W.trees.push({ x: 73, z: 143, s: 1.0, palm: true }, { x: 87, z: 158, s: 1.05, palm: true }, { x: 86.5, z: 140, s: 0.9 });
    W.labels.push({ x: 82, z: 158, t: '杜甫江阁' });
  }

  // ============================================================ 岳麓山
  function buildMountain(scene, W, rnd) {
    const hills = [
      { x: -298, z: 118, rx: 62, rz: 70, h: 88, col: 0x2c5a3c },
      { x: -276, z: 52, rx: 36, rz: 44, h: 46, col: 0x2f6242 },
      { x: -282, z: 186, rx: 40, rz: 46, h: 54, col: 0x2a5638 },
      { x: -326, z: 40, rx: 34, rz: 40, h: 42, col: 0x28523a },
      { x: -322, z: 200, rx: 36, rz: 44, h: 44, col: 0x28523a },
      { x: -302, z: 246, rx: 38, rz: 26, h: 28, col: 0x2f6242 },
    ];
    for (const hl of hills) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 12, 0, PI * 2, 0, PI / 2), CS.mat(hl.col, { roughness: 0.95, flatShading: true }));
      m.scale.set(hl.rx, hl.h, hl.rz); m.position.set(hl.x, 0.1, hl.z); m.receiveShadow = true; m.castShadow = true; scene.add(m);
    }
    // 山坡树
    for (let i = 0; i < 170; i++) {
      const hl = hills[Math.floor(rnd() * 3)];
      const a = rnd() * PI * 2, r = 0.22 + rnd() * 0.72;
      const x = hl.x + Math.cos(a) * hl.rx * r, z = hl.z + Math.sin(a) * hl.rz * r;
      if (x > -241) continue;
      const yy = Math.sqrt(Math.max(0, 1 - r * r)) * hl.h;
      W.trees.push({ x, z, s: 0.9 + rnd() * 0.7, y: yy - 0.6 });
    }
    // 山顶云麓宫
    const g = new THREE.Group(); scene.add(g);
    CS.box(g, 5.6, 3.6, 5.6, -298, 87.4, 118, CS.mat(0x8a2c24, { roughness: 0.7 }));
    CS.hipRoof(g, 8.2, 8.2, 2.4, 2.0, -298, 91.0, 118, CS.mat(0x36424c, { roughness: 0.7 }));
    W.labels.push({ x: -292, z: 120, t: '岳麓山' });
  }

  // ============================================================ 道路标线
  function buildMarkings(scene) {
    const yellow = [], dashes = [], zebra = [];
    function lanes(r, isNS) {
      const a = isNS ? r.z1 : r.x1, b = isNS ? r.z2 : r.x2;
      const cross = [];
      if (isNS) { for (const e of EW) if (e.x1 < r.x && e.x2 > r.x && e.z > a && e.z < b) cross.push(e.z); }
      else { for (const n of NS) if (n.z1 < r.z && n.z2 > r.z && n.x > a && n.x < b) cross.push(n.x); }
      cross.sort((p, q) => p - q);
      const pts = [a].concat(cross, [b]);
      for (let i = 0; i < pts.length - 1; i++) {
        const s0 = pts[i] + (i === 0 ? 3 : 7.5), s1 = pts[i + 1] - (i === pts.length - 2 ? 3 : 7.5);
        if (s1 - s0 < 6) continue;
        const mid = (s0 + s1) / 2, len = s1 - s0;
        if (isNS) {
          yellow.push({ x: r.x - 0.28, z: mid, sx: 0.16, sz: len }, { x: r.x + 0.28, z: mid, sx: 0.16, sz: len });
          for (const off of [-r.w / 4, r.w / 4]) for (let p = s0 + 1; p < s1 - 2.6; p += 7) dashes.push({ x: r.x + off, z: p + 1.3, sx: 0.14, sz: 2.7 });
        } else {
          yellow.push({ x: mid, z: r.z - 0.28, sx: len, sz: 0.16 }, { x: mid, z: r.z + 0.28, sx: len, sz: 0.16 });
          for (const off of [-r.w / 4, r.w / 4]) for (let p = s0 + 1; p < s1 - 2.6; p += 7) dashes.push({ x: p + 1.3, z: r.z + off, sx: 2.7, sz: 0.14 });
        }
      }
      // 斑马线
      if (isNS) {
        for (const cz of cross) {
          for (let k = 0; k < 5; k++) {
            const o = (k - 2) * (r.w * 0.17);
            zebra.push({ x: r.x + o, z: cz - 10.4, sx: 0.6, sz: 2.6 }, { x: r.x + o, z: cz + 10.4, sx: 0.6, sz: 2.6 });
          }
        }
      }
    }
    for (const r of NS) lanes(r, true);
    for (const r of EW) lanes(r, false);
    const markGeo = new THREE.BoxGeometry(1, 0.02, 1);
    instanced(scene, markGeo, new THREE.MeshBasicMaterial({ color: 0xe0a92e }), yellow, 0.06);
    instanced(scene, markGeo, new THREE.MeshBasicMaterial({ color: 0xcfd2d6 }), dashes, 0.06);
    instanced(scene, markGeo, new THREE.MeshBasicMaterial({ color: 0xdfe1e4, transparent: true, opacity: 0.85 }), zebra, 0.06);
  }

  // ============================================================ 跨江大桥
  function buildBridge(scene, b, W) {
    const z = b.z, w = b.w, half = w / 2, L = 144;
    const deckM = CS.mat(0x3b3e46, { roughness: 0.92 });
    CS.box(scene, L, 1.15, w, 0, -0.6, z, deckM);
    // 桥墩
    for (const px of [-52, -28, 28, 52]) {
      if (b.kind === 'yinpen' && Math.abs(px) > 34) continue;
      CS.box(scene, 3.4, 2.8, w - 5, px, -2.5, z, CS.mat(0x8f8a82, { roughness: 0.92 }));
    }
    // 栏杆 + 碰撞
    const railM = CS.mat(b.kind === 'houzi' ? 0x4a86c8 : (b.kind === 'orange' ? 0xcfc9bc : 0xd0cbc0), { roughness: 0.72, metalness: 0.2 });
    for (const s of [-1, 1]) {
      const rz = z + s * (half - 0.3);
      const gap = (b.kind === 'orange' && s < 0);
      if (gap) {
        CS.box(scene, 65, 0.95, 0.36, -39.5, 0.045, rz, railM); CS.box(scene, 65, 0.95, 0.36, 39.5, 0.045, rz, railM);
        W.aabbs.push({ x0: -72, x1: -7, z0: rz - 0.3, z1: rz + 0.3, h: 1.05 }, { x0: 7, x1: 72, z0: rz - 0.3, z1: rz + 0.3, h: 1.05 });
      } else {
        CS.box(scene, L, 0.95, 0.36, 0, 0.045, rz, railM);
        W.aabbs.push({ x0: -72, x1: 72, z0: rz - 0.3, z1: rz + 0.3, h: 1.05 });
      }
    }
    // 桥面路灯
    for (let x = -64; x <= 64; x += 16) for (const s of [-1, 1]) W.lamps.push({ x, z: z + s * (half - 0.85), y: 0.045 });

    if (b.kind === 'yinpen') {
      // 银盆岭大桥：双塔斜拉桥
      const pyM = CS.mat(0xe6e8ec, { roughness: 0.45, metalness: 0.3 });
      const cabM = CS.basic(0xd8dde6);
      for (const sx of [-1, 1]) {
        const px = sx * 74;
        for (const sz of [-1, 1]) {
          CS.cyl(scene, 0.7, 0.95, 40, px, 0.16, z + sz * 6.4, pyM, 10);
          CS.solid(W, px, z + sz * 6.4, 2.0, 2.0, 40);
        }
        CS.box(scene, 2.0, 1.6, 14.4, px, 21.5, z, pyM);
        CS.box(scene, 2.0, 1.6, 14.4, px, 35.0, z, pyM);
        CS.box(scene, 2.4, 2.2, 15.4, px, 38.4, z, pyM);
        for (const sz of [-1, 1]) for (const dx of [-34, -24, -15, -7, 7, 15, 24, 34]) {
          CS.strut(scene, px, 38.2, z + sz * 0.6, px + dx, 0.95, z + sz * (half - 0.5), 0.1, cabM);
        }
      }
    } else if (b.kind === 'fuyuan') {
      // 福元路大桥：三连拱
      const archM = CS.mat(0xe0563a, { roughness: 0.5, metalness: 0.3 });
      for (const cx of [-32, 0, 32]) {
        const tor = new THREE.Mesh(new THREE.TorusGeometry(16, 0.55, 8, 26, PI), archM);
        tor.scale.set(1, 0.56, 1); tor.position.set(cx, 0.045, z); tor.castShadow = true; scene.add(tor);
        for (const t of [-12, -8, -4, 0, 4, 8, 12]) {
          const ay = 0.045 + 0.56 * 16 * Math.sin(Math.acos(t / 16));
          CS.strut(scene, cx + t, ay, z, cx + t, 0.1, z, 0.12, archM);
        }
      }
    } else if (b.kind === 'houzi') {
      // 猴子石大桥：蓝色灯带
      for (const s of [-1, 1]) CS.box(scene, L, 0.16, 0.14, 0, 0.95, z + s * (half - 0.3), CS.basic(0x4aa8ff), 0, true);
    } else if (b.kind === 'orange') {
      // 橘子洲大桥：桥头堡 + 灯带
      for (const s of [-1, 1]) CS.box(scene, L, 0.14, 0.14, 0, 0.95, z + s * (half - 0.3), CS.basic(0xffc86a), 0, true);
    }
  }

  // ============================================================ 行车路线（右侧车道偏移）
  function buildRoutes() {
    const routes = [];
    function add(loop, off) {
      const n = loop.length, pts = [];
      for (let i = 0; i < n; i++) {
        const p = loop[i], a = loop[(i + n - 1) % n], b = loop[(i + 1) % n];
        let d1x = p[0] - a[0], d1z = p[1] - a[1], l1 = Math.hypot(d1x, d1z) || 1; d1x /= l1; d1z /= l1;
        let d2x = b[0] - p[0], d2z = b[1] - p[1], l2 = Math.hypot(d2x, d2z) || 1; d2x /= l2; d2z /= l2;
        const r1x = -d1z, r1z = d1x, r2x = -d2z, r2z = d2x;
        const k = off / Math.max(0.35, 1 + r1x * r2x + r1z * r2z);
        pts.push({ x: p[0] + (r1x + r2x) * k, z: p[1] + (r1z + r2z) * k });
      }
      let total = 0; const cum = [0];
      for (let i = 0; i < n; i++) { const q = pts[(i + 1) % n]; total += Math.hypot(q.x - pts[i].x, q.z - pts[i].z); cum.push(total); }
      routes.push({ pts, cum, total });
    }
    for (const L of LOOPS) { add(L, 2.9); add(L.slice().reverse(), 2.9); }
    return routes;
  }
})(window.NC);

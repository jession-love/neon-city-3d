/* NEON CITY 3D — 街景道具（CC0 低模 GLB：公交站 / 消防栓 / 邮筒 / 长椅 / 花坛 / 棕榈树 / 垃圾桶 …） */
(function (NC) {
  'use strict';
  const loader = new THREE.GLTFLoader();
  function b64buf(s) {
    if (s instanceof ArrayBuffer) return s;
    if (ArrayBuffer.isView(s)) return s.buffer;
    const bin = atob(s), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function parseGLB(buf) { return new Promise(function (res, rej) { loader.parse(buf, '', res, rej); }); }

  // 需要加载并实例化的道具（与 assets/props-data.js 中的键一致）
  const USE = ['bus_shelter', 'fire_hydrant', 'mailbox', 'bollard', 'concrete_planter', 'bush', 'flowering_bush', 'broadleaf_clump',
    'park_bench', 'phone_booth', 'parking_meter', 'potted_plant', 'potted_palm', 'palm_tree_small', 'shopping_cart', 'old_tire',
    'information_totem', 'bike_rack', 'market_crate_fruit', 'street_trash_bin', 'traffic_cone', 'tall_planter_grass', 'trimmed_hedge',
    'metal_drum_blue', 'roadworks_sawhorse', 'wheeled_trash_container', 'telegraph_pole', 'steel_guard_rail', 'stone_slab',
    'street_palm_tree', 'shipping_container', 'town_square_fountain'];

  // 把一个道具的所有网格烘焙成几何体（保留贴图 UV 与顶点色；同材质合并，多材质用 groups）
  function bakeProp(scene) {
    scene.updateMatrixWorld(true);
    const parts = [];
    scene.traverse(function (o) {
      if (!o.isMesh || !o.geometry || !o.material) return;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      for (const k in g.attributes) if (['position', 'normal', 'uv', 'color'].indexOf(k) < 0) g.deleteAttribute(k);
      const n = g.attributes.position.count;
      if (!g.attributes.color) {
        const c = new Float32Array(n * 3); c.fill(1);
        g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      }
      if (!g.attributes.uv) {
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      }
      parts.push({ geo: g, mat: o.material });
    });
    if (!parts.length) return null;
    const groups = [], index = new Map();
    for (let i = 0; i < parts.length; i++) {
      const k = parts[i].mat.uuid;
      if (!index.has(k)) { index.set(k, groups.length); groups.push({ mat: parts[i].mat, geos: [] }); }
      groups[index.get(k)].geos.push(parts[i].geo);
    }
    let vc = 0;
    for (let i = 0; i < parts.length; i++) vc += parts[i].geo.attributes.position.count;
    const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), uv = new Float32Array(vc * 2), col = new Float32Array(vc * 3);
    let vo = 0, start = 0;
    for (let gi = 0; gi < groups.length; gi++) {
      const list = groups[gi].geos;
      let cnt = 0;
      for (let i = 0; i < list.length; i++) {
        const g = list[i], a = g.attributes, n = a.position.count;
        const P = a.position, N = a.normal, U = a.uv, Cc = a.color;
        for (let j = 0; j < n; j++) {
          const o3 = (vo + j) * 3, o2 = (vo + j) * 2;
          pos[o3] = P.getX(j); pos[o3 + 1] = P.getY(j); pos[o3 + 2] = P.getZ(j);
          nor[o3] = N.getX(j); nor[o3 + 1] = N.getY(j); nor[o3 + 2] = N.getZ(j);
          uv[o2] = U.getX(j); uv[o2 + 1] = U.getY(j);
          col[o3] = Cc.getX(j); col[o3 + 1] = Cc.getY(j); col[o3 + 2] = Cc.getZ(j);
        }
        vo += n; cnt += n;
      }
      groups[gi].start = start; groups[gi].count = cnt * 3; start += cnt * 3;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (groups.length > 1) for (let gi = 0; gi < groups.length; gi++) out.addGroup(groups[gi].start, groups[gi].count, gi);
    out.computeBoundingBox();
    for (let gi = 0; gi < groups.length; gi++) {
      const m = groups[gi].mat;
      m.vertexColors = true;
      if (m.map) { m.map.encoding = THREE.sRGBEncoding; m.map.needsUpdate = true; }
      m.needsUpdate = true;
    }
    return { geo: out, mat: groups.length > 1 ? groups.map(function (x) { return x.mat; }) : groups[0].mat };
  }

  const Props = NC.Props = {
    ready: false, geos: {}, mats: {}, yOff: {}, count: 0, instanced: 0,
    init: function (onProgress) {
      const B64 = window.NC_PROPS || {};
      const names = USE.filter(function (n) { return B64[n]; });
      let done = 0;
      return Promise.all(names.map(function (n) {
        return parseGLB(b64buf(B64[n])).then(function (g) {
          const baked = bakeProp(g.scene);
          if (baked) { Props.geos[n] = baked.geo; Props.mats[n] = baked.mat; Props.yOff[n] = -baked.geo.boundingBox.min.y; }
          done++;
          if (onProgress) onProgress(done / names.length);
        });
      })).then(function () { Props.ready = true; return Props; });
    },

    // 沿真实路网 / 路口摆放道具实例
    place: function (scene, W) {
      if (!Props.ready) return 0;
      const rnd = NC.mulberry32(20261219);
      const C = window.NC_CITY;
      if (!C || !C.r) return 0;
      // 与 osmworld 相同的道路宽度 / 人行道宽度表
      const ROADW = [16, 14, 12, 10, 8, 6, 4, 5.5, 2.6, 6];
      const SW = [5.5, 5, 4.2, 3.6, 3, 2.2, 1.6, 0, 0, 2];
      const sp = W.spawn || { x: -250, z: 144 };
      const bins = {};
      const cap = {
        bus_shelter: 170, street_palm_tree: 0, palm_tree_small: 0, telegraph_pole: 110, steel_guard_rail: 150, shipping_container: 24,
        phone_booth: 90, town_square_fountain: 0, trimmed_hedge: 260, broadleaf_clump: 320, stone_slab: 160, roadworks_sawhorse: 60,
        wheeled_trash_container: 120, park_bench: 260, bike_rack: 120, information_totem: 90, market_crate_fruit: 90,
        concrete_planter: 200, tall_planter_grass: 200, potted_plant: 220, potted_palm: 0, parking_meter: 280,
        fire_hydrant: 220, mailbox: 100, street_trash_bin: 260, bollard: 220, bush: 200, flowering_bush: 140,
        traffic_cone: 90, metal_drum_blue: 40, old_tire: 40, shopping_cart: 30,
      };
      const CAP = 7200;
      let total = 0;
      // ---- 道路栅格索引：避免把人行道道具放进车行道 / 路口 / 两幅路中间 ----
      const CELL = 32, roadGrid = new Map();
      const RALL = [16, 14, 12, 10, 8, 6, 4, 5.5, 2.6, 6];
      const rAx = [], rAz = [], rBx = [], rBz = [], rHw = [];
      for (let ri = 0; ri < C.r.length; ri++) {
        const r = C.r[ri], cls = r[0];
        const hw = (RALL[cls] || 6) * 0.5;
        for (let k = 2; k < r.length - 2; k += 2) {
          const ax = r[k], az = r[k + 1], bx = r[k + 2], bz = r[k + 3];
          const id = rAx.length;
          rAx.push(ax); rAz.push(az); rBx.push(bx); rBz.push(bz); rHw.push(hw);
          const pad = hw + 2.8;
          const i0 = Math.floor((Math.min(ax, bx) - pad) / CELL), i1 = Math.floor((Math.max(ax, bx) + pad) / CELL);
          const j0 = Math.floor((Math.min(az, bz) - pad) / CELL), j1 = Math.floor((Math.max(az, bz) + pad) / CELL);
          for (let ii = i0; ii <= i1; ii++) for (let jj = j0; jj <= j1; jj++) {
            const key = ii * 4096 + jj; let a = roadGrid.get(key);
            if (!a) { a = []; roadGrid.set(key, a); }
            a.push(id);
          }
        }
      }
      function onRoad(x, z, margin) {
        const a = roadGrid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL));
        if (!a) return false;
        for (let i = 0; i < a.length; i++) {
          const id = a[i], ax = rAx[id], az = rAz[id], dx = rBx[id] - ax, dz = rBz[id] - az;
          const L2 = dx * dx + dz * dz || 1e-6;
          let t = ((x - ax) * dx + (z - az) * dz) / L2; if (t < 0) t = 0; else if (t > 1) t = 1;
          const qx = ax + dx * t - x, qz = az + dz * t - z, rr = rHw[id] + margin;
          if (qx * qx + qz * qz < rr * rr) return true;
        }
        return false;
      }
      // 大件道具需要更大的离路距离（避免伸进车道）
      const MARGIN = {
        bus_shelter: 2.3, phone_booth: 1.3, park_bench: 1.1, trimmed_hedge: 1.0, concrete_planter: 1.0, tall_planter_grass: 1.0,
        steel_guard_rail: 0.8, wheeled_trash_container: 1.3, information_totem: 0.9, bike_rack: 1.1, market_crate_fruit: 1.1,
        telegraph_pole: 0.9, shopping_cart: 0.9, old_tire: 0.9, metal_drum_blue: 0.9, street_palm_tree: 0.8, palm_tree_small: 0.75,
      };
      const dbg = Props.debug = { cap: 0, geo: 0, water: 0, aabb: 0, road: 0, spawn: 0, dup: 0, ok: 0 };
      function add(name, x, z, ry, s) {
        if (!Props.geos[name] || total >= CAP) { dbg.cap++; return false; }
        if (cap[name] !== undefined && (bins[name] || []).length >= cap[name]) { dbg.cap++; return false; }
        if (NC.inWater && NC.inWater(x, z)) { dbg.water++; return false; }
        if (NC.hitAABB && NC.hitAABB(x, z, 0.75)) { dbg.aabb++; return false; }
        if (onRoad(x, z, MARGIN[name] === undefined ? 0.6 : MARGIN[name])) { dbg.road++; return false; }
        if (Math.hypot(x - sp.x, z - sp.z) < 3) { dbg.spawn++; return false; }
        const b = bins[name] || (bins[name] = []);
        // 避免同类道具贴在一起
        for (let i = b.length - 1; i >= 0 && i > b.length - 14; i--) { if (Math.abs(b[i][0] - x) < 3 && Math.abs(b[i][1] - z) < 3) { dbg.dup++; return false; } }
        b.push([x, z, ry, s === undefined ? 1 : s]);
        total++; dbg.ok++;
        return true;
      }
      // 面向道路的道具（绕 Y 轴朝向车行道一侧）
      const FACE = { bus_shelter: 1, park_bench: 1, phone_booth: 1, mailbox: 1, information_totem: 1, bike_rack: 1, parking_meter: 1, street_trash_bin: 1, fire_hydrant: 1, concrete_planter: 1, tall_planter_grass: 1, potted_plant: 1, potted_palm: 1, shopping_cart: 1, market_crate_fruit: 1, wheeled_trash_container: 1, metal_drum_blue: 1, old_tire: 1, roadworks_sawhorse: 1, trimmed_hedge: 1 };
      // 加权随机表：[名称, 权重]
      const TABLE = [
        ['street_palm_tree', 12], ['palm_tree_small', 3.5], ['broadleaf_clump', 7], ['trimmed_hedge', 5], ['bush', 7], ['flowering_bush', 4.5],
        ['fire_hydrant', 7], ['parking_meter', 9], ['street_trash_bin', 9], ['mailbox', 4], ['bollard', 7], ['potted_plant', 6], ['potted_palm', 3],
        ['concrete_planter', 5], ['tall_planter_grass', 5], ['park_bench', 6.5], ['bike_rack', 4], ['phone_booth', 2], ['information_totem', 3],
        ['traffic_cone', 3], ['stone_slab', 2], ['telegraph_pole', 4], ['metal_drum_blue', 1.2], ['old_tire', 1.2], ['shopping_cart', 1],
        ['market_crate_fruit', 2], ['roadworks_sawhorse', 1.2], ['wheeled_trash_container', 2], ['steel_guard_rail', 2], ['bus_shelter', 1.8],
      ];
      let tw = 0; for (let i = 0; i < TABLE.length; i++) tw += TABLE[i][1];
      function pickProp() {
        let r = rnd() * tw;
        for (let i = 0; i < TABLE.length; i++) { r -= TABLE[i][1]; if (r <= 0) return TABLE[i][0]; }
        return 'bush';
      }
      // ---- 沿主干道两侧摆放（按到出生点的距离由近及远，越靠近市中心越密） ----
      const segs = [];
      for (let ri = 0; ri < C.r.length; ri++) {
        const r = C.r[ri], cls = r[0];
        if (cls > 3 || (r[1] & 1)) continue;
        const hw = (ROADW[cls] || 8) * 0.5, sw = SW[cls] || 0;
        if (sw <= 0) continue;
        for (let k = 2; k < r.length - 2; k += 2) {
          const ax = r[k], az = r[k + 1], bx = r[k + 2], bz = r[k + 3];
          const L = Math.hypot(bx - ax, bz - az);
          if (L < 1.5) continue;
          const d = Math.hypot((ax + bx) * 0.5 - sp.x, (az + bz) * 0.5 - sp.z);
          if (d > 2300) continue;
          segs.push({ ax: ax, az: az, bx: bx, bz: bz, hw: hw, sw: sw, cls: cls, L: L, d: d });
        }
      }
      segs.sort(function (p, q) { return p.d - q.d; });
      // 卡组：按权重洗牌后依次抽取，保证棕榈树 / 长椅 / 垃圾桶 / 花坛等均匀出现，不会连片空白或扎堆
      const deck = [];
      for (let i = 0; i < TABLE.length; i++) { const n = Math.max(1, Math.round(TABLE[i][1] * 1.2)); for (let j = 0; j < n; j++) deck.push(TABLE[i][0]); }
      function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } }
      shuffle(deck);
      let deckPos = 0;
      function drawProp() { if (deckPos >= deck.length) { shuffle(deck); deckPos = 0; } return deck[deckPos++]; }
      const STEPS = [8, 11, 15, 23], KEEPS = [0.97, 0.9, 0.78, 0.6];
      for (let si = 0; si < segs.length && total < CAP; si++) {
        const sg = segs[si];
        const zone = sg.d < 420 ? 0 : sg.d < 950 ? 1 : sg.d < 1650 ? 2 : 3;
        const step = STEPS[zone], keep = KEEPS[zone];
        const dx = sg.bx - sg.ax, dz = sg.bz - sg.az, L = sg.L;
        const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
        let d = 1.2 + rnd() * step;
        while (d < L - 1.2 && total < CAP) {
          const px = sg.ax + ux * d, pz = sg.az + uz * d;
          for (let s = -1; s <= 1; s += 2) {
            if (rnd() > keep) continue;
            for (let att = 0; att < 3; att++) {
              const off = sg.hw + 0.65 + rnd() * Math.max(0.4, sg.sw - 1.7);
              const x = px + nx * off * s, z = pz + nz * off * s;
              const name = drawProp();
              const ry = FACE[name] ? Math.atan2(nx * s, nz * s) : rnd() * Math.PI * 2;
              const sc = name === 'street_palm_tree' ? 0.85 + rnd() * 0.32 : name === 'palm_tree_small' ? 0.85 + rnd() * 0.35 : 0.92 + rnd() * 0.16;
              if (add(name, x, z, ry, sc)) break;
            }
          }
          d += step;
        }
      }
      // ---- 路口四角：公交站 / 电话亭 / 邮筒 / 消防栓 / 垃圾桶 ----
      const cross = W.crossings || [];
      for (let q = 0; q < cross.length; q++) {
        const it = cross[q];
        const off = (it.w1 > it.w2 ? it.w1 : it.w2) * 0.5 + 3.4;
        for (let s1 = -1; s1 <= 1; s1 += 2) for (let s2 = -1; s2 <= 1; s2 += 2) {
          const cx = it.x + it.d1x * (it.w2 * 0.5 + off - 2.2) * s1 + it.d2x * (it.w1 * 0.5 + off - 2.2) * s2;
          const cz = it.z + it.d1z * (it.w2 * 0.5 + off - 2.2) * s1 + it.d2z * (it.w1 * 0.5 + off - 2.2) * s2;
          const face = Math.atan2(-(it.d1x * s1 + it.d2x * s2), -(it.d1z * s1 + it.d2z * s2));
          const rr = rnd();
          if (rr < 0.42) add('bus_shelter', cx, cz, face + Math.PI * 0.5, 1);
          else if (rr < 0.56) add('phone_booth', cx, cz, face, 1);
          else if (rr < 0.72) add('mailbox', cx, cz, face, 1);
          else if (rr < 0.88) add('fire_hydrant', cx, cz, face, 1);
          else add('wheeled_trash_container', cx, cz, face, 1);
        }
      }
      // ---- 生成 InstancedMesh ----
      const dummy = new THREE.Object3D();
      let instN = 0;
      for (const name in bins) {
        const list = bins[name], geo = Props.geos[name], pmat = Props.mats[name];
        if (!list.length || !geo || Array.isArray(pmat)) continue;
        const im = new THREE.InstancedMesh(geo, pmat, list.length);
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          dummy.position.set(b[0], 0.05 + (Props.yOff[name] || 0) * b[3], b[1]);
          dummy.rotation.set(0, b[2], 0);
          dummy.scale.setScalar(b[3]);
          dummy.updateMatrix();
          im.setMatrixAt(i, dummy.matrix);
        }
        im.instanceMatrix.needsUpdate = true;
        im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false;
        im.layers.set(2);
        scene.add(im);
        instN += list.length;
      }
      // 少量地标性大件：广场喷泉 + 集装箱（放在远离车行道的空地/广场上）
      function findLot(x0, z0, rMin, rMax, rad, tries) {
        for (let i = 0; i < tries; i++) {
          const a = rnd() * Math.PI * 2, d = rMin + rnd() * (rMax - rMin);
          const x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d;
          if (onRoad(x, z, rad)) continue;
          if (NC.inWater && NC.inWater(x, z)) continue;
          if (NC.hitAABB && NC.hitAABB(x, z, Math.min(rad, 6))) continue;
          return [x, z];
        }
        return null;
      }
      if (Props.geos.town_square_fountain) {
        const lot = findLot(sp.x, sp.z, 45, 150, 10, 400);
        if (lot) {
          const fm = new THREE.Mesh(Props.geos.town_square_fountain, Props.mats.town_square_fountain);
          fm.position.set(lot[0], 0.02, lot[1]); fm.layers.set(2); scene.add(fm); instN++;
        }
      }
      if (Props.geos.shipping_container) {
        const lot = findLot(sp.x, sp.z, 90, 260, 14, 400);
        if (lot) {
          for (let i = 0; i < 8; i++) {
            const row = Math.floor(i / 2), col = i % 2;
            const sm = new THREE.Mesh(Props.geos.shipping_container, Props.mats.shipping_container);
            const ox = col * 9 - 4.5, oz = row * 12 - 12;
            sm.position.set(lot[0] + ox, 0.02, lot[1] + oz);
            sm.rotation.y = 0.1 * (i % 3); sm.layers.set(2); scene.add(sm); instN++;
          }
        }
      }
      Props.instanced = instN; Props.count = total;
      return instN;
    },
  };
})(window.NC);

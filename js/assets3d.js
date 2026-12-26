/* 星城长沙 3D — 写实精模车 / 枪 / 道具装配层（三期）
 * 资源来源（内嵌于 assets/models3d-data.js）：
 *  - CC0 Mint.gg 车辆（新能源轿跑、带顶灯出租、SUV、跑车、皮卡、公交、救护车）
 *  - three.js 官方 Ferrari 458 Spider（Draco 压缩，独立四轮/方向盘/内饰；CC-BY 来源见 README）
 *  - CC0 Poly Haven 枪械与道具（手枪、木柄手榴弹、混凝土隔离墩、配电箱、塑料椅、折叠木凳）
 *  - Apache-2.0 kylr 枪械（战术步枪/冲锋枪、防暴发射枪）
 * 接口：
 *  - Assets3D.load()：开局预加载并解码全部 GLB（file:// 下用纯 JS Draco Worker 内嵌源码解压）
 *  - Assets3D.makeCar3D(type, color, isPlayer)：返回完全符合 NC.Vehicle 约定的 THREE.Group（含 spec/wheels/fronts/tailMats/paint）
 *  - Assets3D.upgradeSport(car)：玩家坐进跑车时切换为法拉利精细内饰与可转车轮版
 *  - Assets3D.buildGun3D(kind)：返回 NC.buildGun 兼容的武器组（枪口朝 -Y、上方 +Z、muzzleY 属性）
 *  - Assets3D.propAsset(key)：返回可用于 InstancedMesh 的 { geo, mat, size }（原点已移至底部中心）
 */
(function (NC) {
  'use strict';

  const S = { ready: false, tpl: {}, carCache: {}, gunProto: {}, propCache: {} };
  let loader = null;

  function b64buf(s) { if (s instanceof ArrayBuffer) return s; if (ArrayBuffer.isView(s)) return s.buffer; const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }

  function shadowBlobTexture() {
    if (shadowBlobTexture.t) return shadowBlobTexture.t;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), rg = g.createRadialGradient(64, 64, 10, 64, 64, 62);
    rg.addColorStop(0, 'rgba(0,0,0,0.58)'); rg.addColorStop(0.65, 'rgba(0,0,0,0.32)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); shadowBlobTexture.t = t; return t;
  }
  function makeBlob(w, l) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.22, l * 1.08), new THREE.MeshBasicMaterial({ map: shadowBlobTexture(), transparent: true, opacity: 0.65, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.03; m.renderOrder = 1;
    return m;
  }

  // 尺寸归一化：把模型放进一个局部组，使其统一缩放至目标长度 L（沿 Z 轴），底面贴 y=0、XZ 中心对齐
  function normalizeModel(obj, targetL, targetW) {
    const outer = new THREE.Group(), holder = new THREE.Group();
    holder.add(obj);
    outer.add(holder);
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder), sz = new THREE.Vector3(), c = new THREE.Vector3();
    box.getSize(sz); box.getCenter(c);
    const lenZ = sz.z || 1, sx = targetW ? (targetW / (sz.x || targetW)) : (targetL / lenZ), szF = targetL / lenZ;
    const sy = (sx + szF) * 0.5;
    holder.scale.set(sx, sy, szF);
    holder.position.set(-c.x * sx, -box.min.y * sy, -c.z * szF);
    outer.updateMatrixWorld(true);
    outer.userData.size = { w: sz.x * sx, h: sz.y * sy, l: lenZ * szF };
    return outer;
  }

  function prepMeshMaterials(root, isCar) {
    root.traverse(function (o) {
      if (!o.isMesh) return;
      o.castShadow = !!isCar; o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(function (m) {
        if (!m) return;
        m.envMapIntensity = isCar ? 1.45 : 1.0;
        if (m.name === 'Glass_Gray' || /Glass_Gray|glass/i.test(m.name)) {
          m.transparent = true; m.opacity = Math.min(m.opacity === undefined ? 0.6 : m.opacity, 0.62);
          m.roughness = 0.06; m.metalness = 0.4; m.envMapIntensity = 1.8; m.depthWrite = false;
        }
      });
    });
  }

  // ---------------- 车辆装配 ----------------
  const SINGLE_CAR_KEY = {
    sedan: 'car_sedan', taxi: 'car_taxi', suv: 'car_suv', sport: 'car_sport_traffic',
    pickup: 'car_pickup', bus: 'car_bus', ambulance: 'car_ambulance',
  };
  // 单网格车模原生前向均为 +Z；lenScale 微调用车长
  function buildSingleCar(type, color, keyOverride) {
    const k = keyOverride || SINGLE_CAR_KEY[type];
    const tpl = S.tpl[k];
    if (!tpl || !NC.CAR_SPECS[type]) return null;
    const spec = NC.CAR_SPECS[type];
    const inst = tpl.clone(true);
    // 每辆车独立材质实例，统一车漆/玻璃/轮胎/镀铬的 PBR 参数，避免精模与程序化车风格割裂
    const cloned = new Set();
    function own(m) { if (!m || cloned.has(m)) return m; const c = m.clone(); cloned.add(m); return c; }
    inst.traverse(function (o) {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
      o.castShadow = true; o.receiveShadow = true;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(function (m) {
        if (!m) return;
        const nm = (m.name || '').toLowerCase();
        if (/glass|window|windshield/.test(nm)) {
          m.transparent = true; m.opacity = Math.min(m.opacity === undefined ? 0.6 : m.opacity, 0.62);
          m.roughness = 0.06; m.metalness = 0.35; m.envMapIntensity = 1.85; m.depthWrite = false;
        } else if (/tire|rubber|tyre/.test(nm)) {
          m.roughness = 0.88; m.metalness = 0.02; m.envMapIntensity = 0.35;
        } else if (/chrome|metal|rim|alloy/.test(nm)) {
          m.roughness = 0.18; m.metalness = 0.88; m.envMapIntensity = 1.65;
        } else m_tweak(m);
        m.needsUpdate = true;
      });
    });
    let mainMat = null;
    inst.traverse(function (o) { if (o.isMesh && !mainMat) mainMat = Array.isArray(o.material) ? o.material[0] : o.material; });
    function m_tweak(m) { m.roughness = Math.min(0.55, Math.max(0.28, m.roughness === undefined ? 0.4 : m.roughness)); m.metalness = Math.min(0.45, Math.max(0.08, m.metalness === undefined ? 0.2 : m.metalness)); m.envMapIntensity = 1.5; }

    const outer = normalizeModel(inst, spec.l, spec.w);
    const g = new THREE.Group();
    g.add(outer);
    const sz = outer.userData.size;

    // 车身原色策略：轿车为白底新能源轿跑，按色卡染色；其余保留原厂配色更真实
    let paint = mainMat;
    if (type === 'sedan') {
      const col = (color === undefined || color === null) ? 0xdde3ea : color;
      mainMat.color.setHex(col);
      mainMat.metalness = 0.35; mainMat.roughness = 0.32;
    } else if (type === 'sport') {
      // 交通跑车：有指定色卡用色卡，否则保留原厂车漆（此前误把主材质覆盖成 b,b,b 近白导致跑车发白）
      if (color !== undefined && color !== null) mainMat.color.set(color); else mainMat.color.multiplyScalar(0.92 + Math.random() * 0.14);
      mainMat.metalness = 0.42; mainMat.roughness = 0.26; mainMat.envMapIntensity = 1.3;
    }
    // 车头灯补光材质（不额外加网格，供接口兼容）与刹车灯材质
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, emissive: 0xfff2d0, emissiveIntensity: 2.2, roughness: 0.2 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x5c0c14, emissive: 0xff1a28, emissiveIntensity: 1.5, roughness: 0.3 });

    g.add(makeBlob(spec.w, spec.l));
    g.userData = {
      spec: spec, wheels: [], fronts: [], tailMats: [tailMat], headMat: headMat, paint: paint, lightBar: null, type: type, blob: g.children[g.children.length - 1],
      glb: true, bodyGroup: outer,
    };
    return g;
  }

  // 法拉利精细版：四轮独立转动与转向、车漆专属材质、真实尾灯自发光
  function buildFerrari(color) {
    const tpl = S.tpl.car_ferrari;
    if (!tpl) return buildSingleCar('sport', color, 'car_sport_traffic');
    const spec = NC.CAR_SPECS.sport;
    const inst = tpl.clone(true);
    prepMeshMaterials(inst, true);

    // 原生车头朝 -Z：先将模型旋转 π 使车头朝 +Z，再走标准归一化落地与居中
    inst.rotation.y = Math.PI;
    const outer = normalizeModel(inst, spec.l, spec.w * 1.08);
    const g = new THREE.Group();
    g.add(outer);

    // 材质定制
    let paintMat = null, tailMat = null, headMat = null;
    const bodyMesh = inst.getObjectByName('body');
    inst.traverse(function (o) {
      if (!o.isMesh) return;
      const mn = o.material && o.material.name || '';
      if (mn === 'Body_Color') {
        if (!paintMat) {
          paintMat = o.material.clone();
          const pc = new THREE.Color(color === undefined || color === null ? 0xb80f10 : color);
          // 若上游传入接近白/灰的车漆色，回退为经典法拉利红，保证跑车质感
          const mx = Math.max(pc.r, pc.g, pc.b), mn = Math.min(pc.r, pc.g, pc.b);
          if (mx > 0.55 && mx - mn < 0.08) pc.setHex(0xb80f10);
          // 避免高明度大红经 ACES 高光去饱和偏粉：略降亮度加深 Rosso Corsa 正红
          paintMat.color.setRGB(pc.r * 0.72, pc.g * 0.55, pc.b * 0.55);
          paintMat.metalness = 0.3; paintMat.roughness = 0.27; paintMat.envMapIntensity = 0.95;
        }
        o.material = paintMat;
      } else if (mn === 'Taillight_Glass') {
        if (!tailMat) { tailMat = o.material.clone(); tailMat.color.setHex(0x8c1018); tailMat.emissive = new THREE.Color(0xff1624); tailMat.emissiveIntensity = 1.6; tailMat.transparent = false; tailMat.opacity = 1; }
        o.material = tailMat;
      } else if (mn === 'Projector_Glass') {
        if (!headMat) { headMat = o.material.clone(); headMat.emissive = new THREE.Color(0xfff1cc); headMat.emissiveIntensity = 1.8; headMat.transparent = false; headMat.opacity = 1; }
        o.material = headMat;
      } else if (mn === 'metal_gray') {
        // 轮毂/金属灰原材质在强光下发白，改为深枪灰合金
        o.material = o.material.clone();
        o.material.color.setHex(0x363a42); o.material.metalness = 0.72; o.material.roughness = 0.32;
      } else if (mn === 'Leather_red') {
        // 内饰红色保留但调暗避免抢眼
        o.material.color.setHex(0x2b1d1a);
      }
    });
    if (!paintMat) { paintMat = new THREE.MeshStandardMaterial({ color: color || 0xc82828, roughness: 0.3, metalness: 0.5 }); }
    if (!tailMat) tailMat = new THREE.MeshStandardMaterial({ color: 0x5c0c14, emissive: 0xff1a28, emissiveIntensity: 1.5 });
    if (!headMat) headMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, emissive: 0xfff2d0, emissiveIntensity: 1.8 });

    // 四轮 pivot：保持世界变换重挂到以轮心为原点的 pivot 下，实现纯绕 X 滚动与绕 Y 转向
    outer.updateMatrixWorld(true);
    const wheelNodes = [
      { name: 'wheel_fl', front: true }, { name: 'wheel_fr', front: true },
      { name: 'wheel_rl', front: false }, { name: 'wheel_rr', front: false },
    ];
    const wheels = [], fronts = [];
    wheelNodes.forEach(function (w) {
      const node = outer.getObjectByName(w.name);
      if (!node) return;
      outer.updateMatrixWorld(true);
      const wp = new THREE.Vector3(); node.getWorldPosition(wp);
      const localP = outer.worldToLocal(wp.clone());
      const pivot = new THREE.Group(); pivot.rotation.order = 'YXZ'; pivot.position.copy(localP);
      outer.add(pivot);
      pivot.updateMatrixWorld(true);
      pivot.attach(node); // 保持世界变换挂载
      wheels.push(pivot);
      if (w.front) fronts.push(pivot);
    });

    g.add(makeBlob(spec.w, spec.l));
    g.userData = {
      spec: spec, wheels: wheels, fronts: fronts, tailMats: [tailMat], headMat: headMat, paint: paintMat, lightBar: null, type: 'sport', blob: g.children[g.children.length - 1],
      glb: true, ferrari: true, bodyGroup: outer,
    };
    return g;
  }

  // ---------------- 枪械装配 ----------------
  const GUN_MAP = { pistol: 'gun_pistol', smg: 'gun_rifle', shotgun: 'gun_shotgun', grenade: 'gun_grenade' };

  // 以「握把锚点 gN」（原生模型坐标）对齐手部挂点 (0,0,0)，并按 boreN 计算膛线相对掌心的高度 muzzleZ
  function buildGunFromTemplate(key, basisVectors, targetLen, gN, boreN, rotXFirst) {
    const tpl = S.tpl[key];
    if (!tpl) return null;
    const model = tpl.clone(true);
    model.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.frustumCulled = true; } });
    model.updateMatrixWorld(true);
    const b0 = new THREE.Box3().setFromObject(model), c0 = new THREE.Vector3();
    b0.getCenter(c0);
    model.position.sub(c0);
    const wrap0 = new THREE.Group(); wrap0.add(model);
    if (rotXFirst) wrap0.rotation.x = rotXFirst;
    const basisG = new THREE.Group();
    const bq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(basisVectors[0], basisVectors[1], basisVectors[2]));
    basisG.quaternion.copy(bq);
    basisG.add(wrap0);
    const stage = new THREE.Group(); stage.add(basisG);
    stage.updateMatrixWorld(true);
    const b1 = new THREE.Box3().setFromObject(stage), s1 = new THREE.Vector3(); b1.getSize(s1);
    const sc = targetLen / (s1.y || 1);
    stage.scale.setScalar(sc);

    // 模型内部点（相对 b0 中心的原生局部坐标）经过 wrap0 旋转 + basis 旋转 + 缩放后的位置
    const preQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), rotXFirst || 0);
    const fullQ = bq.clone().multiply(preQ);
    const toGun = function (p) { return p.clone().sub(c0).applyQuaternion(fullQ).multiplyScalar(sc); };
    const gp = toGun(gN), bp = toGun(boreN);
    // 令 gp（握把点）落在 (0, 0, 0)，stage 需要平移 -gp
    stage.position.copy(gp).negate();
    // 修正 center2 中的 x 残余：强制枪管对称面 X 居中到 0（x 方向厚度中心对齐手掌中心）
    const outer = new THREE.Group(); outer.add(stage);
    outer.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(stage);
    const cx = (b2.min.x + b2.max.x) * 0.5;
    stage.position.x -= cx;
    outer.updateMatrixWorld(true);
    const b3 = new THREE.Box3().setFromObject(outer);
    outer.userData.muzzleY = b3.min.y;
    outer.userData.muzzleZ = (bp.z - gp.z);
    outer.userData.gripCenterY = -gp.y; // 调试参考
    return outer;
  }

  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  function buildGun3D(kind) {
    const key = GUN_MAP[kind];
    if (!key || !S.ready || !S.tpl[key]) return null;
    let g = null;
    if (kind === 'pistol') {
      // 原生 +X 枪口、+Y 上方、厚度 Z；握把/虎口点约 (0.008, 0.022, 0)，膛线 y≈0.062
      g = buildGunFromTemplate(key, [V3(0, -1, 0), V3(0, 0, 1), V3(-1, 0, 0)], 0.25, V3(0.008, 0.022, 0), V3(0.05, 0.062, 0), 0);
    } else if (kind === 'smg') {
      // 战术步枪 原生 +Z 枪口、+Y 上方、厚度 X；握把点约 (0, 0.14, -0.05)，膛线 y≈0.205
      g = buildGunFromTemplate(key, [V3(1, 0, 0), V3(0, 0, 1), V3(0, -1, 0)], 0.70, V3(0, 0.156, -0.045), V3(0, 0.205, 0.12), 0);
    } else if (kind === 'shotgun') {
      // 防暴发射器/霰弹 原生 +Z 枪口、+Y 上方；握把锚点让膛线位于掌心上方约 5cm
      g = buildGunFromTemplate(key, [V3(1, 0, 0), V3(0, 0, 1), V3(0, -1, 0)], 0.68, V3(0, 0.13, -0.045), V3(0, 0.175, 0.1), 0);
    } else if (kind === 'grenade') {
      // 木柄手榴弹 原生 +Y 弹头，rotXFirst=π 翻转后弹头朝 -Y；木柄中握点 y≈-0.06（翻转后 +0.06）
      g = buildGunFromTemplate(key, [V3(1, 0, 0), V3(0, 1, 0), V3(0, 0, 1)], 0.30, V3(0, -0.06, 0), V3(0, 0.06, 0), Math.PI);
    }
    if (!g) return null;
    const wrap = new THREE.Group();
    wrap.add(g);
    wrap.userData.muzzleY = g.userData.muzzleY;
    wrap.userData.muzzleZ = g.userData.muzzleZ;
    wrap.userData.glb = true;
    return wrap;
  }

  // 道具：合并为单几何体供 InstancedMesh（这些模型本身只有 1 个 mesh）
  function propAsset(key) {
    if (S.propCache[key]) return S.propCache[key];
    const tpl = S.tpl[key];
    if (!tpl) return null;
    let found = null;
    tpl.updateMatrixWorld(true);
    tpl.traverse(function (o) { if (o.isMesh && !found) found = o; });
    if (!found) return null;
    const geo = found.geometry.clone();
    geo.applyMatrix4(found.matrixWorld);
    // 去掉多余属性（保留 position/normal/uv），转非索引便于复用
    for (const k in geo.attributes) if (['position', 'normal', 'uv'].indexOf(k) < 0) geo.deleteAttribute(k);
    const b = new THREE.Box3().setFromBufferAttribute(geo.attributes.position), c = new THREE.Vector3(), sz = new THREE.Vector3();
    b.getCenter(c); b.getSize(sz);
    geo.translate(-c.x, -b.min.y, -c.z);
    // 保留原平滑法线（更贴合曲面光照）
    const mat = found.material;
    mat.roughness = Math.min(0.95, mat.roughness === undefined ? 0.7 : mat.roughness);
    S.propCache[key] = { geo: geo, mat: mat, size: [sz.x, sz.y, sz.z] };
    return S.propCache[key];
  }

  // ---------------- 对外接口 ----------------
  NC.Assets3D = {
    S: S,
    load: function () {
      if (S.ready) return Promise.resolve(S);
      if (!window.NC_M3D) return Promise.resolve(S);
      const draco = new THREE.DRACOLoader();
      draco.setDecoderConfig({ type: 'js' }); draco.setWorkerLimit(2);
      draco._loadLibrary = function () { return Promise.resolve(window.NC_DRACO_SRC || ''); };
      loader = new THREE.GLTFLoader();
      loader.setDRACOLoader(draco);

      const keys = Object.keys(window.NC_M3D);
      const jobs = keys.map(function (k) {
        return new Promise(function (res) {
          loader.parse(b64buf(window.NC_M3D[k]), '', function (g) { S.tpl[k] = g.scene; res(true); }, function (e) { console.warn('assets3d parse fail', k, e && e.message); res(false); });
        });
      });
      // 树叶（diff + alpha 合成 RGBA）与树皮贴图预加载
      const tLoader = new THREE.TextureLoader();
      if (window.NC_TREE_TEX) {
        const loadTex = function (uri) { return new Promise(function (res) { tLoader.load(uri, res, undefined, function () { res(null); }); }); };
        jobs.push(Promise.all([loadTex(NC_TREE_TEX.leafDiff), loadTex(NC_TREE_TEX.leafAlpha)]).then(function (r) {
          if (!r[0] || !r[1]) return;
          const SZ = 512, c = document.createElement('canvas'); c.width = c.height = SZ;
          const g = c.getContext('2d');
          const ca = document.createElement('canvas'); ca.width = ca.height = SZ;
          const ga = ca.getContext('2d');
          g.drawImage(r[0].image, 0, 0, SZ, SZ);
          ga.drawImage(r[1].image, 0, 0, SZ, SZ);
          // 遮罩存在灰度 JPG 的 RGB 亮度中（白=叶片、黑=背景），逐像素写入 RGBA 的 alpha 通道
          const img = g.getImageData(0, 0, SZ, SZ), ad = ga.getImageData(0, 0, SZ, SZ).data, px = img.data;
          for (let i = 0; i < px.length; i += 4) px[i + 3] = ad[i];
          g.putImageData(img, 0, 0);
          const lt = new THREE.CanvasTexture(c); lt.encoding = THREE.sRGBEncoding; lt.anisotropy = 8;
          r[0].dispose(); r[1].dispose();
          S.leafTex = lt;
        }));
        jobs.push(loadTex(NC_TREE_TEX.barkDiff).then(function (bt) {
          if (!bt) return;
          bt.wrapS = bt.wrapT = THREE.RepeatWrapping; bt.encoding = THREE.sRGBEncoding; bt.anisotropy = 4;
          S.barkTex = bt;
        }));
      }
      return Promise.all(jobs).then(function () {
        S.ready = true;
        // 后台包（法拉利/装饰道具）下载完成后补解析
        if (NC.Loader && NC.Loader.loadRest) {
          NC.Loader.loadRest().then(function () {
            const rest = Object.keys(window.NC_M3D || {}).filter(function (k) { return !S.tpl[k] && window.NC_M3D[k]; });
            Promise.all(rest.map(function (k) {
              return new Promise(function (res) {
                loader.parse(b64buf(window.NC_M3D[k]), '', function (g) { S.tpl[k] = g.scene; res(true); }, function () { res(false); });
              });
            }));
          });
        }
        return S;
      });
    },
    makeCar3D: function (type, color, forceFerrari) {
      if (!S.ready) return null;
      if (type === 'sport') return forceFerrari ? buildFerrari(color) : buildSingleCar(type, color, 'car_sport_traffic');
      if (!SINGLE_CAR_KEY[type] || !S.tpl[SINGLE_CAR_KEY[type]]) return null;
      return buildSingleCar(type, color);
    },
    makeFerrari: function (color) { return S.ready ? buildFerrari(color) : null; },
    upgradeSport: function (car) {
      if (!car || car.type !== 'sport' || (car.mesh.userData && car.mesh.userData.ferrari) || !S.ready) return false;
      const old = car.mesh, parent = old.parent;
      const fm = buildFerrari(car.mesh.userData.paint && car.mesh.userData.paint.color ? car.mesh.userData.paint.color.getHex() : 0xd83a32);
      if (!fm) return false;
      fm.position.copy(old.position); fm.rotation.copy(old.rotation);
      if (parent) { parent.add(fm); parent.remove(old); } else fm.position.set(car.x, 0, car.z);
      car.mesh = fm;
      if (car.upg && car.upg.color && fm.userData.paint) fm.userData.paint.color.set(car.upg.color);
      // 保留已买改装的可视部件（重新挂接）
      const mp = old.userData && old.userData.modParts;
      if (mp && mp.root && parent) {
        const upg = car.upg || {};
        mp.spoiler.visible = !!(upg.nitro); mp.bull.visible = !!(upg.armor); mp.under.visible = !!(upg.paint);
        fm.userData.modParts = mp; fm.add(mp.root);
        if (upg.color && fm.userData.paint) fm.userData.paint.color.set(upg.color);
      }
      car.spec = fm.userData.spec;
      return true;
    },
    buildGun3D: function (kind) { return buildGun3D(kind); },
    makeGrenadeModel: function () {
      if (!S.ready || !S.tpl.gun_grenade) return null;
      const m = S.tpl.gun_grenade.clone(true);
      m.traverse(function (o) { if (o.isMesh) { o.castShadow = true; } });
      m.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(m), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
      m.position.sub(c);
      const wrap = new THREE.Group(); wrap.add(m);
      wrap.scale.setScalar(0.30 / (sz.y || 0.38));
      return wrap;
    },
    propAsset: function (key) { return propAsset(key); },
    isReady: function () { return S.ready; },
  };
})(window.NC = window.NC || {});

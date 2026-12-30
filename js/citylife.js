/* 星城长沙 3D — 本土植被、实拍街道道具、夜宵外摆与湘江船只（三期）
 *  - 香樟 / 大香樟 / 银杏秋色：树皮实拍贴图分叉树干 + CC0 叶片 alpha 簇卡片（顶点色自带树冠自遮蔽层次），树池石框。
 *  - 实拍道具（Poly Haven CC0）：人行道配电箱、混凝土隔离墩；夜宵摊外摆折叠餐桌 + 红蓝白绿彩色塑料椅 + 折叠木凳。
 *  - 湘江：自动扫描河道最宽连续水面（避开橘子洲/江心洲），Catmull-Rom 航道，货驳船与双层观光游轮往返巡航。
 * 性能：树木按 500m 分块 InstancedMesh + 视锥/距离裁剪；街道小件按 160m 分块；船只单船合并材质网格。
 */
(function (NC) {
  'use strict';
  const S = { scene: null, W: null, treeChunks: [], propCells: [], foodGroups: [], boats: [], riverCurve: null, riverLen: 1, treeDist: 1250 };
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4();
  const tmpSphere = new THREE.Sphere();
  const ROADW = [16, 14, 12, 10, 8, 6, 4, 5.5, 2.6, 6];
  const SW = [5.5, 5, 4.2, 3.6, 3, 2.2, 1.6, 0, 0, 2];

  function hash(a, b) { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }

  // ---------------- 几何小工具 ----------------
  function GB() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  GB.prototype.quad = function (p0, p1, p2, p3, n, uv, col) {
    const k = this.p.length / 3;
    const pts = [p0, p1, p2, p3], uvs = uv || [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (let j = 0; j < 4; j++) { this.p.push(pts[j][0], pts[j][1], pts[j][2]); this.n.push(n[0], n[1], n[2]); this.uv.push(uvs[j][0], uvs[j][1]); this.c.push(col[0], col[1], col[2]); }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  GB.prototype.cyl = function (x0, y0, z0, x1, y1, z1, r0, r1, sides, col0, col1) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.hypot(dx, dy, dz) || 1;
    let ux = dx / L, uy = dy / L, uz = dz / L;
    // 找一个正交基
    let ax = 0, ay = 1, az = 0; if (Math.abs(uy) > 0.9) { ax = 1; ay = 0; az = 0; }
    let bx = uy * az - uz * ay, by = uz * ax - ux * az, bz = ux * ay - uy * ax;
    const bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
    const cx = uy * bz - uz * by, cy = uz * bx - ux * bz, cz = ux * by - uy * bx;
    for (let i = 0; i < sides; i++) {
      const a0 = i / sides * Math.PI * 2, a1 = (i + 1) / sides * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const r0x = bx * c0 + cx * s0, r0y = by * c0 + cy * s0, r0z = bz * c0 + cz * s0;
      const r1x = bx * c1 + cx * s1, r1y = by * c1 + cy * s1, r1z = bz * c1 + cz * s1;
      this.quad(
        [x0 + r0x * r0, y0 + r0y * r0, z0 + r0z * r0], [x0 + r1x * r0, y0 + r1y * r0, z0 + r1z * r0],
        [x1 + r1x * r1, y1 + r1y * r1, z1 + r1z * r1], [x1 + r0x * r1, y1 + r0y * r1, z1 + r0z * r1],
        [(r0x + r1x) * 0.5, (r0y + r1y) * 0.5, (r0z + r1z) * 0.5],
        [[i / sides, 0], [(i + 1) / sides, 0], [(i + 1) / sides, L * 0.45], [i / sides, L * 0.45]],
        col0
      );
    }
  };
  GB.prototype.box = function (x0, y0, z0, x1, y1, z1, col, colBottom) {
    const cb = colBottom || [col[0] * 0.6, col[1] * 0.6, col[2] * 0.6];
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], null, col);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], null, col);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], null, col);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], null, col);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], null, col);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], null, cb);
  };
  GB.prototype.toGeo = function () {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i); g.computeBoundingSphere();
    return g;
  };

  // 生成一棵树的树干与叶簇几何（真实尺度、分叉树干 + 60~95 片树叶簇卡片）
  function makeTreePrototypes(leafMat) {
    const S3 = NC.Assets3D.S;
    const specs = [
      { fork: 2.65, crownY: 5.7, rx: 3.5, ry: 2.5, cards: 60, cardS: 2.35, trunkR: 0.22 }, // 0 行道香樟
      { fork: 2.25, crownY: 6.6, rx: 4.6, ry: 3.2, cards: 74, cardS: 2.95, trunkR: 0.29 }, // 1 大香樟
      { fork: 2.5, crownY: 5.3, rx: 2.8, ry: 2.4, cards: 50, cardS: 2.1, trunkR: 0.19 },  // 2 银杏（秋色）
    ];
    const out = [];
    specs.forEach(function (sp, si) {
      const tb = new GB(), lb = new GB(), rnd = NC.mulberry32(7100 + si * 97);
      // 主树干（根部略膨大 + 自然弯曲两节 + 底部苔藓色差）
      const midX = (rnd() - 0.5) * 0.22, midZ = (rnd() - 0.5) * 0.22;
      tb.cyl(0, -0.06, 0, 0, 0.34, 0, sp.trunkR * 1.48, sp.trunkR * 1.22, 8, [0.42, 0.43, 0.37], [0.48, 0.46, 0.42]);
      tb.cyl(0, 0.32, 0, midX, sp.fork * 0.55, midZ, sp.trunkR * 1.22, sp.trunkR * 1.02, 8, [0.50, 0.48, 0.44], [0.57, 0.55, 0.51]);
      tb.cyl(midX, sp.fork * 0.55 - 0.05, midZ, midX * 1.2, sp.fork, midZ * 1.2, sp.trunkR * 1.05, sp.trunkR * 0.86, 8, [0.64, 0.62, 0.59]);
      // 4~5 条主枝向上撑开伞冠
      const nB = 5;
      for (let b = 0; b < nB; b++) {
        const ang = (b / nB) * Math.PI * 2 + rnd() * 0.55, rOut = sp.rx * (0.42 + rnd() * 0.2);
        const bx = Math.cos(ang) * rOut, bz = Math.sin(ang) * rOut, by = sp.crownY - 0.35 + (rnd() - 0.5) * 0.9;
        tb.cyl(midX * 1.2, sp.fork - 0.12, midZ * 1.2, bx, by, bz, sp.trunkR * 0.55, 0.045, 6, [0.60, 0.58, 0.55]);
        // 细分小枝伸进叶簇
        tb.cyl(bx, by, bz, bx * 1.32, by + 0.85, bz * 1.32, 0.045, 0.02, 4, [0.55, 0.53, 0.50]);
      }
      // 树池土面 + 花岗岩围边（合并到树干材质几何，UV 映射到树皮纹理上以顶点色着色）
      tb.quad([-0.85, 0.06, -0.85], [0.85, 0.06, -0.85], [0.85, 0.06, 0.85], [-0.85, 0.06, 0.85], [0, 1, 0], [[0.2, 0.2], [0.4, 0.2], [0.4, 0.4], [0.2, 0.4]], [0.22, 0.17, 0.12]);
      const bw = 0.14, ext = 0.92;
      for (const s of [-1, 1]) {
        tb.box(-ext, 0.0, s * (ext - bw) - bw * 0.5, ext, 0.15, s * (ext - bw) + bw * 0.5, [0.55, 0.54, 0.52]);
        tb.box(s * (ext - bw) - bw * 0.5, 0.0, -ext + bw, s * (ext - bw) + bw * 0.5, 0.15, ext - bw, [0.52, 0.51, 0.49]);
      }

      // 树冠：每簇 2 片十字交叉的大羽叶卡（裁剪贴图中上方最饱满的一片复叶，UV 利用率高、透光通透）
      // UV 区域：贴图上方主羽叶（x 0.20~0.96，canvas y 0.04~0.50 → v 0.50~0.96）
      const UV1 = [0.2, 0.50, 0.96, 0.96];
      for (let c = 0; c < Math.floor(sp.cards * 0.72); c++) {
        const theta = rnd() * Math.PI * 2, phi = Math.acos(2 * rnd() - 1), rad = Math.pow(rnd(), 0.42);
        const cx = Math.sin(phi) * Math.cos(theta) * sp.rx * rad;
        const cy = Math.cos(phi) * sp.ry * rad + sp.crownY;
        const cz = Math.sin(phi) * Math.sin(theta) * sp.rx * rad;
        const cs = sp.cardS * (0.82 + rnd() * 0.4);
        // 树冠外亮内暗 + 单簇色温/明度扰动，消除「一团绿」的塑料感
        const hFac = Math.min(1, Math.max(0, (cy - (sp.crownY - sp.ry)) / (sp.ry * 2)));
        const ao = (0.60 + 0.48 * hFac) * (0.62 + 0.38 * rad) * (0.90 + rnd() * 0.20);
        const warm = (rnd() - 0.5) * 0.10;
        const col = [ao * (1 + warm), ao * (1 + warm * 0.35), ao * (1 - warm * 0.5)];
        const n = [cx / sp.rx, 0.85, cz / sp.rx]; const nl = Math.hypot(n[0], n[1], n[2]) || 1;
        // 两片成 ~70° 交叉的倾斜叶卡
        const baseYaw = rnd() * Math.PI * 2;
        for (let q = 0; q < 2; q++) {
          const yaw = baseYaw + q * 1.22, tilt = 0.20 + rnd() * 0.55;
          const dx = Math.cos(yaw), dz = Math.sin(yaw), px = -dz * Math.sin(tilt), pz = dx * Math.sin(tilt), py = Math.cos(tilt);
          const hx = dx * cs * 0.5, hz = dz * cs * 0.5, vx = px * cs * 0.42, vy = py * cs * 0.42, vz = pz * cs * 0.42;
          const P0 = [cx - hx - vx, cy - vy, cz - hz - vz], P1 = [cx + hx - vx, cy - vy, cz + hz - vz], P2 = [cx + hx + vx, cy + vy, cz + hz + vz], P3 = [cx - hx + vx, cy + vy, cz - hz + vz];
          const k = 0.9 + rnd() * 0.18;
          lb.quad(P0, P1, P2, P3, [n[0] / nl, n[1] / nl, n[2] / nl], [[UV1[0], UV1[1]], [UV1[2], UV1[1]], [UV1[2], UV1[3]], [UV1[0], UV1[3]]], [col[0] * k, col[1] * k, col[2] * k]);
        }
      }
      out.push({ trunk: tb.toGeo(), leaf: lb.toGeo(), leafMat: leafMat });
    });
    return out;
  }

  // ---------------- 树种：行道香樟 + 大树 + 银杏 ----------------
  function buildTrees(scene, W) {
    S.scene = scene; S.W = W;
    const S3 = NC.Assets3D.S;
    const barkMat = new THREE.MeshStandardMaterial({ map: S3.barkTex || null, vertexColors: true, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.15 });
    const leafBase = { map: S3.leafTex || null, alphaTest: 0.36, transparent: false, side: THREE.DoubleSide, roughness: 0.82, metalness: 0.0, vertexColors: true, envMapIntensity: 0.2, emissive: 0x16290f, emissiveIntensity: 0.14 };
    const leafCamphor = new THREE.MeshStandardMaterial(Object.assign({ color: 0xc6e3b6 }, leafBase));
    const leafGinkgo = new THREE.MeshStandardMaterial(Object.assign({ color: 0xffd955 }, leafBase, { emissive: 0x4a3a08, emissiveIntensity: 0.30 }));
    // 叶片逆光半透：太阳从背后穿过叶簇时提亮暖绿边缘，白天与黄昏层次更自然
    const sunView = new THREE.Vector3(0.4, 0.6, 0.7), leafDay = { value: 0.8 };
    S.leafSunView = sunView; S.leafDay = leafDay;
    [leafCamphor, leafGinkgo].forEach(function (lm) {
      lm.onBeforeCompile = function (shader) {
        shader.uniforms.uSunView = { value: sunView };
        shader.uniforms.uLeafDay = leafDay;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uSunView;\nuniform float uLeafDay;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  float leafBack = pow(clamp(dot(-normalize(normal), normalize(uSunView)), 0.0, 1.0), 1.7);\n  totalEmissiveRadiance += diffuseColor.rgb * vec3(0.32, 0.46, 0.12) * leafBack * 0.55 * uLeafDay;');
      };
      lm.customProgramCacheKey = function () { return 'nc-leaf-backlit'; };
    });
    if (NC.Env) { NC.Env.reg(leafCamphor, 0.55, 0.06); NC.Env.reg(leafGinkgo, 0.55, 0.10); }
    const protos = makeTreePrototypes(leafCamphor);
    protos[2].leafMat = leafGinkgo;

    // 汇总位置：原有 W.trees（棕榈也全部改为本土阔叶树）+ 人行道行道树加密
    const items = [], occ = new Map();
    function keyOcc(x, z) { return Math.floor(x / 16) * 100003 + Math.floor(z / 16); }
    function nearTree(x, z, minD) {
      for (let gx = -1; gx <= 1; gx++) for (let gz = -1; gz <= 1; gz++) {
        const a = occ.get(Math.floor(x / 16 + gx) * 100003 + Math.floor(z / 16 + gz));
        if (!a) continue;
        for (let i = 0; i < a.length; i++) if (Math.hypot(a[i][0] - x, a[i][1] - z) < minD) return true;
      }
      return false;
    }
    function pushTree(x, z, vHint) {
      const h = hash(x * 0.13, z * 0.17);
      const v = vHint !== undefined ? vHint : (h < 0.11 ? 2 : (h < 0.40 ? 1 : 0));
      items.push({ x: x, z: z, s: 0.88 + h * 0.28, ry: h * 6.283, v: v });
      const k = keyOcc(x, z); let a = occ.get(k); if (!a) { a = []; occ.set(k, a); } a.push([x, z]);
    }
    (W.trees || []).forEach(function (t) { if (!nearTree(t.x, t.z, 5.5)) pushTree(t.x, t.z); });

    // 沿车行道人行道补种行道香樟（长沙街头浓荫大道）
    const C = window.NC_CITY;
    if (C && C.r) {
      for (let ri = 0; ri < C.r.length; ri++) {
        const r = C.r[ri], cls = r[0], sw = SW[cls] || 0, hw = ROADW[cls] * 0.5;
        if (cls > 5 || sw < 2.4 || (r[1] & 1)) continue;
        for (let k = 2; k < r.length - 2; k += 2) {
          const ax = r[k], az = r[k + 1], bx = r[k + 2], bz = r[k + 3];
          const L = Math.hypot(bx - ax, bz - az); if (L < 22) continue;
          const ux = (bx - ax) / L, uz = (bz - ax) / L, nx = -uz, nz = ux;
          const off = hw + Math.min(sw * 0.62, 3.2);
          for (let d = 8; d < L - 6; d += 15.5) {
            const j = (hash(ri * 3.1 + d, ax) - 0.5) * 2.4;
            for (const s of [-1, 1]) {
              if (hash(ri + d * 0.7, s * 11) < 0.16) continue;
              const x = ax + ux * (d + j) + nx * off * s, z = az + uz * (d + j) + nz * off * s;
              if (NC.inWater(x, z) || NC.hitAABB(x, z, 1.2) || nearTree(x, z, 7.5)) continue;
              pushTree(x, z, 0);
            }
          }
        }
      }
    }

    // 按 500m 分块 + 变体分组建 InstancedMesh
    const chunks = new Map();
    items.forEach(function (it) {
      const gx = Math.floor(it.x / 500), gz = Math.floor(it.z / 500), key = gx + ',' + gz;
      let c = chunks.get(key);
      if (!c) { c = { gx: gx, gz: gz, cx: (gx + 0.5) * 500, cz: (gz + 0.5) * 500, lists: [[], [], []], group: new THREE.Group(), sphere: new THREE.Sphere(new THREE.Vector3((gx + 0.5) * 500, 8, (gz + 0.5) * 500), 365) }; chunks.set(key, c); }
      c.lists[it.v].push(it);
    });
    const dummy = new THREE.Object3D();
    chunks.forEach(function (c) {
      for (let v = 0; v < 3; v++) {
        const list = c.lists[v]; if (!list.length) continue;
        const p = protos[v];
        const imT = new THREE.InstancedMesh(p.trunk, barkMat, list.length), imL = new THREE.InstancedMesh(p.leaf, p.leafMat, list.length);
        list.forEach(function (it, i) {
          dummy.position.set(it.x, 0.03, it.z); dummy.rotation.set(0, it.ry, 0); dummy.scale.set(it.s, it.s * (0.95 + (it.ry % 0.2)), it.s);
          dummy.updateMatrix(); imT.setMatrixAt(i, dummy.matrix); imL.setMatrixAt(i, dummy.matrix);
        });
        imT.instanceMatrix.needsUpdate = true; imL.instanceMatrix.needsUpdate = true;
        imT.castShadow = false; imT.receiveShadow = true; imL.castShadow = false; imL.receiveShadow = true;
        imT.frustumCulled = false; imL.frustumCulled = false;
        imT.layers.set(2); imL.layers.set(2);
        c.group.add(imT, imL);
      }
      c.group.visible = false; scene.add(c.group);
      S.treeChunks.push(c);
    });
  }

  // ---------------- 实拍道具与夜宵外摆 ----------------
  function buildProps(scene, W) {
    const A = NC.Assets3D;
    const boxes = [], barriers = [], tables = [], chairs = [], stools = [];
    const dummy = new THREE.Object3D();

    // 1) 人行道配电箱 + 隔离墩
    const C = window.NC_CITY;
    const rGrid = new Map();
    function rKey(x, z) { return Math.floor(x / 48) * 100003 + Math.floor(z / 48); }
    const segs = [];
    if (C && C.r) for (let ri = 0; ri < C.r.length; ri++) {
      const r = C.r[ri]; if (r[0] > 6) continue;
      for (let k = 2; k < r.length - 2; k += 2) {
        const id = segs.length, s = [r[k], r[k + 1], r[k + 2], r[k + 3], ROADW[r[0]] * 0.5, r[0]];
        segs.push(s);
        const pad = s[4] + 8;
        for (let gx = Math.floor((Math.min(s[0], s[2]) - pad) / 48); gx <= Math.floor((Math.max(s[0], s[2]) + pad) / 48); gx++)
          for (let gz = Math.floor((Math.min(s[1], s[3]) - pad) / 48); gz <= Math.floor((Math.max(s[1], s[3]) + pad) / 48); gz++) {
            const kk = gx * 100003 + gz; let a = rGrid.get(kk); if (!a) { a = []; rGrid.set(kk, a); } a.push(id);
          }
      }
    }
    function roadClr(x, z) {
      const a = rGrid.get(rKey(x, z)); if (!a) return 99;
      let best = 99;
      for (let i = 0; i < a.length; i++) {
        const s = segs[a[i]], dx = s[2] - s[0], dz = s[3] - s[1], L2 = dx * dx + dz * dz || 1;
        let t = ((x - s[0]) * dx + (z - s[1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(x - (s[0] + dx * t), z - (s[1] + dz * t)) - s[4];
        if (d < best) best = d;
      }
      return best;
    }
    if (C && C.r) {
      for (let ri = 0; ri < C.r.length; ri++) {
        const r = C.r[ri], cls = r[0], sw = SW[cls] || 0, hw = ROADW[cls] * 0.5;
        if (cls > 5 || sw < 2.4 || (r[1] & 1)) continue;
        for (let k = 2; k < r.length - 2; k += 2) {
          const ax = r[k], az = r[k + 1], bx = r[k + 2], bz = r[k + 3], L = Math.hypot(bx - ax, bz - az);
          if (L < 35) continue;
          const ux = (bx - ax) / L, uz = (bz - ax) / L, nx = -uz, nz = ux;
          // 配电箱：人行道外沿（路缘外 2.2~3.2m），朝向马路
          for (let d = 14; d < L - 10; d += 86) {
            if (hash(ri * 1.7 + d, k) > 0.38) continue;
            const side = hash(d, ri) < 0.5 ? 1 : -1, off = hw + 2.55;
            const x = ax + ux * d + nx * off * side, z = az + uz * d + nz * off * side;
            if (NC.hitAABB(x, z, 0.9) || NC.inWater(x, z)) continue;
            boxes.push({ x: x, z: z, ry: Math.atan2(-nx * side, -nz * side) });
          }
          // 隔离墩：次干道外车道边缘小施工段（3~4 个连成一排，顺路向）
          if (cls >= 3) {
            for (let d = 22; d < L - 20; d += 120) {
              if (hash(ri * 4.1 + d, 77) > 0.22) continue;
              const side = hash(d, ri * 2) < 0.5 ? 1 : -1;
              const nB = 3 + Math.floor(hash(d, k) * 2);
              for (let b = 0; b < nB; b++) {
                const bx0 = ax + ux * (d + b * 1.85) + nx * (hw - 0.55) * side, bz0 = az + uz * (d + b * 1.85) + nz * (hw - 0.55) * side;
                if (NC.hitAABB(bx0, bz0, 0.6) || NC.inWater(bx0, bz0)) continue;
                barriers.push({ x: bx0, z: bz0, ry: Math.atan2(ux, uz) });
              }
            }
          }
        }
      }
    }

    // 2) 夜宵大排档外摆餐桌 + 彩色塑料椅 + 木折叠凳（太平街 / 坡子街 / 四方坪 / 冬瓜山 / 解放西周边）
    const hotNames = ['太平街', '坡子街', '四方坪', '冬瓜山', '黄兴路', '渔人码头', '解放西'];
    const hots = [];
    (W.labels || []).forEach(function (l) { if (l.t && hotNames.some(function (n) { return l.t.indexOf(n) >= 0; })) hots.push([l.x, l.z]); });
    [[-552, 388], [-488, 206]].forEach(function (p) { hots.push(p); });
    const tableGeo = (function () {
      const g = new GB();
      g.box(-0.42, 0.70, -0.42, 0.42, 0.74, 0.42, [0.78, 0.8, 0.82], [0.5, 0.5, 0.5]);
      for (const sx of [-0.34, 0.34]) for (const sz of [-0.34, 0.34]) g.box(sx - 0.02, 0, sz - 0.02, sx + 0.02, 0.70, sz + 0.02, [0.38, 0.4, 0.42]);
      return g.toGeo();
    })();
    const tableMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.55, envMapIntensity: 0.8 });
    // instanceColor 在线性空间工作：把经典塑料凳的 sRGB 色值做近似 gamma 2.2 转换，避免在强光/ACES 下洗成粉彩色
    const chairCols = [[0.72, 0.022, 0.015], [0.018, 0.09, 0.72], [0.78, 0.78, 0.75], [0.04, 0.34, 0.08]];
    const chairAsset = A.propAsset('prop_chair'), stoolAsset = A.propAsset('prop_stool'), boxAsset = A.propAsset('prop_box'), barAsset = A.propAsset('prop_barrier');

    // 每个夜宵热点一个小 Group，按距离显隐
    hots.forEach(function (hp, hi) {
      const tList = [], cList = [], sList = [];
      // 沿人行道前缘/广场紧凑外摆成 2~3 片桌群（集中在 12~42m 半径内，避免散落一整片空地）
      for (let n = 0; n < 260 && tList.length < 18; n++) {
        const clusterA = (hi * 1.7) % 6.28, sub = n % 3;
        const ang = clusterA + sub * 0.75 + (hash(n, hi) - 0.5) * 0.8, rad = 10 + sub * 9 + hash(n * 3.1, hi) * 10;
        const tx = hp[0] + Math.cos(ang) * rad, tz = hp[1] + Math.sin(ang) * rad;
        const rClr = roadClr(tx, tz);
        if (rClr < 0.6 || rClr > 14 || NC.inWater(tx, tz) || NC.hitAABB(tx, tz, 1.1)) continue;
        // 桌与桌保持 2.3m 间距，成排但不重叠
        let tooClose = false;
        for (const q of tList) if (Math.hypot(q.x - tx, q.z - tz) < 2.35) { tooClose = true; break; }
        if (tooClose) continue;
        tList.push({ x: tx, z: tz, ry: hash(tx, tz) * 0.6 });
        // 4 张塑料椅（约 70% 桌）+ 2 个木凳
        for (let side = 0; side < 4; side++) {
          if (side >= 2 && hash(tx + side, tz) < 0.3) continue;
          const a = side * Math.PI * 0.5 + 0.3, px = tx + Math.sin(a) * 0.78, pz = tz + Math.cos(a) * 0.78;
          const col = chairCols[Math.floor(hash(px, pz) * 4)];
          cList.push({ x: px, z: pz, ry: a + Math.PI + (hash(pz, px) - 0.5) * 0.5, col: col });
        }
        for (let st = 0; st < 2; st++) {
          const a = st * Math.PI + 0.9, px = tx + Math.sin(a) * 0.72, pz = tz + Math.cos(a) * 0.72;
          if (NC.hitAABB(px, pz, 0.35)) continue;
          sList.push({ x: px, z: pz, ry: a });
        }
      }
      if (!tList.length) return;
      const grp = new THREE.Group();
      const mkInst = function (geo, mat, list, useCol) {
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach(function (it, i) {
          dummy.position.set(it.x, 0.06, it.z); dummy.rotation.set(0, it.ry, 0); dummy.scale.set(1.18, 1.12, 1.18); dummy.updateMatrix();
          im.setMatrixAt(i, dummy.matrix);
          if (useCol) im.setColorAt(i, new THREE.Color(it.col[0], it.col[1], it.col[2]));
        });
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true;
        im.layers.set(2);
        grp.add(im);
      };
      mkInst(tableGeo, tableMat, tList, false);
      if (chairAsset) {
        const cm = chairAsset.mat.clone(); cm.map = null; cm.color.setRGB(1, 1, 1); cm.roughness = 0.48; cm.metalness = 0.0; cm.envMapIntensity = 0.4;
        mkInst(chairAsset.geo, cm, cList, true);
      }
      if (stoolAsset) mkInst(stoolAsset.geo, stoolAsset.mat, sList, false);
      grp.visible = false; scene.add(grp);
      let ax = 0, az = 0;
      for (const t of tList) { ax += t.x; az += t.z; }
      ax /= tList.length; az /= tList.length;
      S.foodGroups.push({ group: grp, x: ax, z: az, tables: tList.length });
    });

    // 3) 配电箱与隔离墩按 160m 分块 InstancedMesh
    function buildPropCells(list, asset) {
      if (!asset || !list.length) return;
      const cells = new Map();
      list.forEach(function (it) {
        const gx = Math.floor(it.x / 160), gz = Math.floor(it.z / 160), key = gx + ',' + gz;
        let c = cells.get(key); if (!c) { c = { gx: gx, gz: gz, cx: (gx + 0.5) * 160, cz: (gz + 0.5) * 160, items: [], group: new THREE.Group() }; cells.set(key, c); }
        c.items.push(it);
      });
      const mat = asset.mat;
      cells.forEach(function (c) {
        const im = new THREE.InstancedMesh(asset.geo, mat, c.items.length);
        c.items.forEach(function (it, i) { dummy.position.set(it.x, 0.06, it.z); dummy.rotation.set(0, it.ry, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
        im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true;
        im.layers.set(2);
        c.group.add(im); c.group.visible = false; scene.add(c.group);
        S.propCells.push(c);
      });
    }
    buildPropCells(boxes, boxAsset);
    buildPropCells(barriers, barAsset);

    // 4) 街道家具精模（路灯 / 公交站台 / 护栏 / 垃圾桶 / 共享单车），160m 分块实例化
    buildStreetFurniture(scene, C, roadClr, dummy);
  }

  function buildStreetFurniture(scene, C, roadClr, dummy) {
    const M = {
      metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.58, envMapIntensity: 0.85 }),
      glass: new THREE.MeshPhysicalMaterial({ color: 0x9fc2d8, roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.34, envMapIntensity: 1.6, depthWrite: false, side: THREE.FrontSide }),
      glow: new THREE.MeshStandardMaterial({ color: 0xfff2d0, emissive: 0xffdc9a, emissiveIntensity: 1.0, roughness: 0.2 }),
    };
    if (NC.Env) NC.Env.reg(M.glow, 0.04, 1.8);
    const G = [0.72, 0.74, 0.76], D = [0.22, 0.25, 0.29], WHT = [0.88, 0.89, 0.87];

    // 路灯：锥杆 + 悬臂 + 灯头 + 夜间发光面板（灯臂伸向 +Z，即朝马路）
    const lampB = new GB(), lampGlow = new GB();
    lampB.cyl(0, 0, 0, 0, 0.42, 0, 0.14, 0.11, 10, D, D);
    lampB.cyl(0, 0.40, 0, 0, 6.5, 0, 0.10, 0.055, 10, G, G);
    lampB.cyl(0, 6.42, 0, 0, 6.68, 1.25, 0.045, 0.038, 8, G, G);
    lampB.cyl(0, 6.68, 1.25, 0, 6.62, 1.72, 0.038, 0.032, 8, G, G);
    lampB.box(-0.19, 6.54, 1.42, 0.19, 6.63, 1.98, D);
    lampGlow.box(-0.15, 6.525, 1.48, 0.15, 6.545, 1.92, [1, 0.92, 0.74]);

    // 公交站台：4 柱 + 挑檐 + 长凳 + 侧灯箱广告牌 + 背板玻璃
    const stopB = new GB(), stopGlass = new GB();
    for (const sx of [-1.95, 1.95]) for (const sz of [-0.62, 0.62]) stopB.box(sx - 0.055, 0, sz - 0.055, sx + 0.055, 2.55, sz + 0.055, D);
    stopB.box(-2.2, 2.52, -0.78, 2.2, 2.64, 0.78, G);
    stopB.box(-2.2, 2.42, -0.82, 2.2, 2.52, -0.72, D);
    stopB.box(-1.55, 0.44, -0.45, 1.55, 0.50, -0.18, [0.68, 0.52, 0.36]);
    for (const sx of [-1.3, 1.3]) stopB.box(sx - 0.04, 0, -0.36, sx + 0.04, 0.44, -0.28, D);
    stopB.box(1.55, 0.35, -0.62, 2.02, 2.25, -0.52, [0.16, 0.42, 0.72]);
    stopB.box(1.58, 0.42, -0.51, 1.99, 2.18, -0.49, [0.86, 0.90, 0.94]);
    stopGlass.quad([-1.92, 0.12, -0.62], [1.92, 0.12, -0.62], [1.92, 2.42, -0.62], [-1.92, 2.42, -0.62], [0, 0, 1], null, [1, 1, 1]);

    // 垃圾桶：桶身 + 顶盖 + 投口 + 底座
    const binB = new GB();
    binB.cyl(0, 0, 0, 0, 0.82, 0, 0.22, 0.25, 12, [0.18, 0.34, 0.26], [0.18, 0.34, 0.26]);
    binB.cyl(0, 0.82, 0, 0, 0.90, 0, 0.27, 0.25, 12, D, D);
    binB.box(-0.13, 0.60, 0.23, 0.13, 0.76, 0.26, [0.08, 0.10, 0.11]);
    binB.cyl(0, 0, 0, 0, 0.08, 0, 0.24, 0.22, 10, D, D);

    // 人行道护栏：3m 一段，双横杆 + 立柱 + 反光条
    const railB = new GB();
    railB.box(-1.5, 0.88, -0.03, 1.5, 0.95, 0.03, WHT);
    railB.box(-1.5, 0.48, -0.025, 1.5, 0.53, 0.025, WHT);
    for (let i = -1; i <= 1; i++) railB.box(i * 1.5 - 0.035, 0, -0.035, i * 1.5 + 0.035, 0.95, 0.035, G);
    railB.box(-0.06, 0.86, 0.031, 0.06, 0.94, 0.042, [0.92, 0.62, 0.14]);

    // 共享单车：双轮 + 车架 + 车把 + 座垫 + 车筐（颜色由 instanceColor 决定）
    const bikeB = new GB();
    for (const z of [-0.52, 0.52]) {
      bikeB.cyl(-0.035, 0.32, z, 0.035, 0.32, z, 0.30, 0.30, 14, [0.10, 0.11, 0.12], [0.10, 0.11, 0.12]);
      bikeB.cyl(-0.045, 0.32, z, 0.045, 0.32, z, 0.19, 0.19, 12, [0.72, 0.74, 0.76], [0.72, 0.74, 0.76]);
    }
    bikeB.cyl(-0.02, 0.32, -0.52, -0.02, 0.72, 0.02, 0.022, 0.022, 6, [1, 1, 1], [1, 1, 1]);
    bikeB.cyl(-0.02, 0.72, 0.02, -0.02, 0.38, 0.52, 0.022, 0.022, 6, [1, 1, 1], [1, 1, 1]);
    bikeB.cyl(-0.02, 0.32, -0.52, -0.02, 0.88, -0.36, 0.022, 0.022, 6, [1, 1, 1], [1, 1, 1]);
    bikeB.cyl(-0.02, 0.88, -0.36, -0.02, 1.02, -0.30, 0.020, 0.020, 6, [1, 1, 1], [1, 1, 1]);
    bikeB.cyl(-0.28, 1.02, -0.30, 0.28, 1.02, -0.30, 0.018, 0.018, 6, D, D);
    bikeB.box(-0.10, 0.84, -0.48, 0.10, 0.88, -0.26, D);
    bikeB.box(-0.14, 0.74, -0.34, 0.14, 0.94, -0.10, [0.86, 0.88, 0.90]);

    const lists = { lamp: [], lampGlow: [], stop: [], stopGlass: [], bin: [], rail: [], bike: [] };
    if (C && C.r) {
      for (let ri = 0; ri < C.r.length; ri++) {
        const r = C.r[ri], cls = r[0], sw = SW[cls] || 0, hw = ROADW[cls] * 0.5;
        if (cls > 3 || sw < 2.4 || (r[1] & 1)) continue;
        for (let k = 2; k < r.length - 2; k += 2) {
          const ax = r[k], az = r[k + 1], bx = r[k + 2], bz = r[k + 3], L = Math.hypot(bx - ax, bz - az);
          if (L < 36) continue;
          const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux;
          const faceRoad = function (side) { return Math.atan2(-nx * side, -nz * side); };
          const ok = function (x, z, r0) { return !NC.hitAABB(x, z, r0) && !NC.inWater(x, z) && roadClr(x, z) > 0.35; };
          // 路灯：沿主次干道外缘交错布置
          for (let d = 14; d < L - 10; d += 52) {
            const side = (Math.floor(d / 52) + ri) % 2 ? 1 : -1;
            const x = ax + ux * d + nx * (hw + 0.72) * side, z = az + uz * d + nz * (hw + 0.72) * side;
            if (!ok(x, z, 0.6)) continue;
            const ry = faceRoad(side);
            lists.lamp.push({ x: x, z: z, ry: ry }); lists.lampGlow.push({ x: x, z: z, ry: ry });
          }
          // 垃圾桶
          if (cls <= 2) for (let d = 30; d < L - 12; d += 46) {
            if (hash(ri * 2.3 + d, 19) > 0.55) continue;
            const side = hash(d, ri) < 0.5 ? 1 : -1, off = hw + 1.65;
            const x = ax + ux * d + nx * off * side, z = az + uz * d + nz * off * side;
            if (ok(x, z, 0.5)) lists.bin.push({ x: x, z: z, ry: hash(x, z) * 6.28 });
          }
          // 人行道金属护栏（主干道）
          if (cls <= 1 && L > 65) for (let d = 24; d < L - 14; d += 26) {
            if (hash(ri * 3.1 + d, 41) > 0.55) continue;
            const side = hash(d, ri * 1.7) < 0.5 ? 1 : -1, off = hw + 0.38;
            for (let s = 0; s < 3; s++) {
              const x = ax + ux * (d + s * 3.05) + nx * off * side, z = az + uz * (d + s * 3.05) + nz * off * side;
              if (ok(x, z, 0.45)) lists.rail.push({ x: x, z: z, ry: Math.atan2(ux, uz) });
            }
          }
          // 公交站台
          if (cls <= 2 && sw >= 3.6) for (let d = 64; d < L - 32; d += 240) {
            if (hash(ri * 5.7 + d, 83) > 0.42) continue;
            const side = hash(d, ri * 2.9) < 0.5 ? 1 : -1, off = hw + 2.35;
            const x = ax + ux * d + nx * off * side, z = az + uz * d + nz * off * side;
            if (!ok(x, z, 2.3)) continue;
            const ry = faceRoad(side);
            lists.stop.push({ x: x, z: z, ry: ry }); lists.stopGlass.push({ x: x, z: z, ry: ry });
          }
          // 共享单车（1~2 辆，沿路排开）
          if (cls <= 3) for (let d = 42; d < L - 14; d += 108) {
            if (hash(ri * 1.9 + d, 57) > 0.34) continue;
            const side = hash(d, ri * 4.1) < 0.5 ? 1 : -1, off = hw + 1.35;
            const n = hash(d * 0.7, ri) < 0.4 ? 2 : 1;
            const tint = hash(d, ri) < 0.5 ? [0.10, 0.58, 0.96] : [0.98, 0.74, 0.12];
            for (let b = 0; b < n; b++) {
              const x = ax + ux * (d + b * 0.85) + nx * off * side, z = az + uz * (d + b * 0.85) + nz * off * side;
              if (ok(x, z, 0.5)) lists.bike.push({ x: x, z: z, ry: Math.atan2(ux, uz) + (hash(x, z) - 0.5) * 0.25, col: tint });
            }
          }
        }
      }
    }
    const pairs = [
      ['lamp', lampB.toGeo(), M.metal, false],
      ['lampGlow', lampGlow.toGeo(), M.glow, false],
      ['stop', stopB.toGeo(), M.metal, false],
      ['stopGlass', stopGlass.toGeo(), M.glass, false],
      ['bin', binB.toGeo(), M.metal, false],
      ['rail', railB.toGeo(), M.metal, false],
      ['bike', bikeB.toGeo(), M.metal, true],
    ];
    pairs.forEach(function (p) {
      const key = p[0], list = lists[key]; if (!list.length) return;
      const cells = new Map();
      list.forEach(function (it) {
        const gx = Math.floor(it.x / 160), gz = Math.floor(it.z / 160), ck = gx + ',' + gz;
        let c = cells.get(ck); if (!c) { c = { gx: gx, gz: gz, cx: (gx + 0.5) * 160, cz: (gz + 0.5) * 160, items: [], group: new THREE.Group() }; cells.set(ck, c); }
        c.items.push(it);
      });
      cells.forEach(function (c) {
        const im = new THREE.InstancedMesh(p[1], p[2], c.items.length);
        c.items.forEach(function (it, i) {
          dummy.position.set(it.x, 0.04, it.z); dummy.rotation.set(0, it.ry, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
          im.setMatrixAt(i, dummy.matrix);
          if (p[3]) im.setColorAt(i, new THREE.Color(it.col[0], it.col[1], it.col[2]));
        });
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.frustumCulled = false; im.castShadow = false; im.receiveShadow = key !== 'lampGlow';
        im.layers.set(2);
        c.group.add(im); c.group.visible = false; scene.add(c.group);
        S.propCells.push(c);
      });
    });
  }

  // ---------------- 湘江货驳船与观光游轮 ----------------
  function buildBoatMesh(kind) {
    const g = new THREE.Group();
    const hullCol = kind === 'cruise' ? [0.88, 0.89, 0.91] : [0.28, 0.24, 0.22];
    const trimCol = kind === 'cruise' ? [0.78, 0.2, 0.16] : [0.5, 0.18, 0.12];
    const b = new GB(), darkB = new GB(), glowB = new GB();
    const L = kind === 'cruise' ? 26 : 36, W = kind === 'cruise' ? 6.4 : 9.2;
    // 船体：多截面放样船壳（连续内收的舭部折角 + 流线尖船首，替代三段阶梯方块）
    (function loftHull(gb, col) {
      const st = kind === 'cruise'
        ? [[-0.46, 0.45], [-0.2, 0.5], [0.18, 0.5], [0.34, 0.44], [0.46, 0.28], [0.54, 0.05]]
        : [[-0.46, 0.46], [0.24, 0.5], [0.36, 0.47], [0.47, 0.28], [0.54, 0.06]];
      const topY = 1.5, keelY = -0.75;
      const ring = function (zf, wf) {
        const hw = wf * W, zb = zf * L;
        return [[-hw * 0.78, keelY, zb], [hw * 0.78, keelY, zb], [hw, topY, zb], [-hw, topY, zb]]; // 底左、底右、舷右、舷左
      };
      const face = function (a, c, d, e, col) {
        const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
        gb.quad(a, c, d, e, n, [[0, 0], [1, 0], [1, 1], [0, 1]], col);
      };
      for (let i = 0; i < st.length - 1; i++) {
        const r0 = ring(st[i][0], st[i][1]), r1 = ring(st[i + 1][0], st[i + 1][1]);
        face(r0[0], r1[0], r1[1], r0[1], [col[0] * 0.75, col[1] * 0.75, col[2] * 0.75]); // 船底
        face(r0[1], r1[1], r1[2], r0[2], col);   // 右舷
        face(r0[3], r1[3], r1[0], r0[0], col);   // 左舷
        face(r0[3], r0[2], r1[2], r1[3], col);   // 甲板顶面
      }
      const rA = ring(st[0][0], st[0][1]);
      face(rA[1], rA[0], rA[3], rA[2], col);
    })(b, hullCol);
    // 舷侧色带（红色腰线，贴合平直舷段）
    b.box(-W * 0.502, 1.05, -L * 0.43, W * 0.502, 1.3, L * 0.3, trimCol);
    if (kind === 'barge') {
      // 货舱盖（灰绿防雨帆布顶）+ 集装箱堆或散货堆
      b.box(-W * 0.4, 1.5, -L * 0.18, W * 0.4, 2.6, L * 0.26, [0.24, 0.34, 0.28]);
      const cCols = [[0.65, 0.2, 0.16], [0.16, 0.35, 0.62], [0.72, 0.52, 0.16], [0.28, 0.42, 0.3]];
      for (let r = 0; r < 3; r++) for (let layer = 0; layer < (r === 1 ? 2 : 1); layer++) {
        b.box(-W * 0.34, 2.6 + layer * 1.25, -L * 0.12 + r * 3.5, W * 0.34, 3.8 + layer * 1.25, -L * 0.12 + r * 3.5 + 3.1, cCols[(r + layer) % 4]);
      }
      // 船尾驾驶楼（2 层白色舱室 + 深色玻璃窗带 + 雷达桅杆）
      b.box(-W * 0.34, 1.5, -L * 0.40, W * 0.34, 4.6, -L * 0.24, [0.86, 0.87, 0.88]);
      b.box(-W * 0.35, 4.5, -L * 0.41, W * 0.35, 4.68, -L * 0.23, [0.3, 0.32, 0.35]);
      b.box(-0.08, 4.65, -L * 0.32, 0.08, 6.4, -L * 0.32, [0.8, 0.82, 0.84]);
      darkB.box(-W * 0.32, 3.3, -L * 0.24 - 0.01, W * 0.32, 4.1, -L * 0.24 + 0.04, [0.06, 0.1, 0.15]);
      darkB.box(-W * 0.31, 2.1, -L * 0.40, W * 0.31, 2.85, -L * 0.24, [0.08, 0.12, 0.18]);
    } else {
      // 观光游轮：主客舱 + 二层观景舱 + 顶蓬甲板 + 通透观景玻璃带 + 暖色 LED 轮廓灯带
      b.box(-W * 0.45, 1.5, -L * 0.40, W * 0.45, 3.5, L * 0.30, [0.92, 0.93, 0.94]);
      b.box(-W * 0.40, 3.5, -L * 0.38, W * 0.40, 5.0, L * 0.18, [0.95, 0.95, 0.96]);
      b.box(-W * 0.42, 5.0, -L * 0.40, W * 0.42, 5.25, L * 0.24, [0.2, 0.36, 0.55]); // 蓝顶蓬
      // 两侧观景玻璃带（深色玻璃材质）
      darkB.box(-W * 0.455, 1.85, -L * 0.36, -W * 0.445, 3.15, L * 0.26, [0.06, 0.12, 0.2]);
      darkB.box(W * 0.445, 1.85, -L * 0.36, W * 0.455, 3.15, L * 0.26, [0.06, 0.12, 0.2]);
      darkB.box(-W * 0.405, 3.85, -L * 0.35, W * 0.405, 4.85, L * 0.16, [0.07, 0.13, 0.22]);
      // 桅杆与船顶灯
      b.box(-0.1, 5.2, L * 0.05, 0.1, 6.8, L * 0.05, [0.85, 0.85, 0.88]);
      glowB.box(-W * 0.455, 1.65, -L * 0.4, W * 0.455, 1.76, L * 0.33, [2.2, 1.5, 0.6]);
      glowB.box(-W * 0.43, 5.2, -L * 0.41, W * 0.43, 5.32, L * 0.25, [0.5, 1.6, 2.4]);
    }
    // 船尾白色尾流贴片（贴在船底略上方水面，跟随船体朝向）
    const wakeM = makeWakeMesh(kind === 'cruise' ? 9 : 12, kind === 'cruise' ? 24 : 20, L * 0.5);
    g.add(wakeM);
    g.userData.wake = wakeM;

    const hullM = new THREE.Mesh(b.toGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25, envMapIntensity: 0.7, side: THREE.DoubleSide }));
    hullM.castShadow = false; hullM.receiveShadow = true; g.add(hullM);
    if (darkB.p.length) { const dm = new THREE.Mesh(darkB.toGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.5, envMapIntensity: 1.6 })); g.add(dm); }
    if (glowB.p.length) { const gm = new THREE.Mesh(glowB.toGeo(), new THREE.MeshBasicMaterial({ vertexColors: true })); g.add(gm); g.userData.glow = gm; }
    return g;
  }

  let wakeTex = null;
  function makeWakeMesh(w, len, halfL) {
    if (!wakeTex) {
      const c = document.createElement('canvas'); c.width = 64; c.height = 256;
      const ctx = c.getContext('2d');
      // 柔碎泡沫团簇（无直线笔画，避免出现硬白线条），近船尾处密、远端渐稀
      let seed = 19;
      const rnd = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
      for (let i = 0; i < 320; i++) {
        const y = Math.pow(rnd(), 0.75) * 256, spread = 6 + (1 - y / 256) * 22, x = 32 + (rnd() - 0.5) * 2 * spread, rad = 3 + rnd() * 9;
        const rg = ctx.createRadialGradient(x, y, 0, x, y, rad);
        const al = (0.10 + rnd() * 0.16) * (1 - (1 - y / 256) * 0.65);
        rg.addColorStop(0, 'rgba(245,252,255,' + al.toFixed(3) + ')'); rg.addColorStop(1, 'rgba(240,250,255,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.283); ctx.fill();
      }
      // 横向两侧羽化 + 远端/近端柔化，彻底消除硬边矩形
      ctx.globalCompositeOperation = 'destination-in';
      const gh = ctx.createLinearGradient(0, 0, 64, 0);
      gh.addColorStop(0, 'rgba(0,0,0,0)'); gh.addColorStop(0.22, 'rgba(0,0,0,1)'); gh.addColorStop(0.78, 'rgba(0,0,0,1)'); gh.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gh; ctx.fillRect(0, 0, 64, 256);
      const gv = ctx.createLinearGradient(0, 0, 0, 256);
      gv.addColorStop(0, 'rgba(0,0,0,0)'); gv.addColorStop(0.25, 'rgba(0,0,0,1)'); gv.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.fillStyle = gv; ctx.fillRect(0, 0, 64, 256);
      ctx.globalCompositeOperation = 'source-over';
      wakeTex = new THREE.CanvasTexture(c);
    }
    const geo = new THREE.PlaneGeometry(w, len);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: wakeTex, transparent: true, depthWrite: false, opacity: 0.7 }));
    m.position.set(0, -0.002, -halfL - len * 0.5 + 1.5);
    m.renderOrder = 1;
    return m;
  }

  function buildRiverBoats(scene) {
    if (!NC.inWater) return;
    // 1) 每 50m 扫描横向全部连续水面段（NC.inWater 已排除橘子洲等江心洲与桥面铺装带）
    const rows = [];
    for (let z = -3000; z <= 3000; z += 50) {
      const ivs = [];
      let st = null;
      for (let x = -3250; x <= -450; x += 15) {
        const wet = NC.inWater(x, z);
        if (wet && st === null) st = x;
        if (st !== null && (!wet || x >= -450)) {
          const endX = wet && x >= -450 ? x : x - 15;
          if (endX - st >= 85) ivs.push([(st + endX) * 0.5, (endX - st) * 0.5]);
          st = null;
        }
      }
      rows.push({ z: z, ivs: ivs });
    }
    // 从靠近 z=200 的种子行出发，用「最近中心追踪」沿单一水道向南北分别延伸（不会在橘子洲两侧水道间跳变，允许跨桥间断最多 5 行并线性插值）
    let seedIdx = 0, bestSeedScore = 1e9;
    rows.forEach(function (r, i) { if (!r.ivs.length) return; const w = r.ivs.reduce(function (a, b) { return a[1] > b[1] ? a : b; })[1]; const sc = Math.abs(r.z - 200) - w * 0.5; if (sc < bestSeedScore) { bestSeedScore = sc; seedIdx = i; } });
    if (!rows.length || !rows[seedIdx].ivs.length) return;
    function track(dir) {
      const out = [];
      let curI = seedIdx, curX = rows[seedIdx].ivs.reduce(function (a, b) { return a[1] > b[1] ? a : b; })[0], curZ = rows[seedIdx].z;
      out.push({ x: curX, z: curZ });
      for (let step = 1; step <= 60; step++) {
        let found = null, foundI = -1, bestCost = 1e9;
        for (let k = 1; k <= 5; k++) {
          const ri = curI + dir * k;
          if (ri < 0 || ri >= rows.length) break;
          const rr = rows[ri];
          for (const iv of rr.ivs) {
            const dx = Math.abs(iv[0] - curX), dz = Math.abs(rr.z - curZ);
            if (dx > dz * 0.55 + 32) continue;
            const cost = dx + (k - 1) * 22 - iv[1] * 0.15;
            if (cost < bestCost) { bestCost = cost; found = iv; foundI = ri; }
          }
        }
        if (found === null) break;
        const rz = rows[foundI].z, fx = found[0];
        for (let s = 1; s <= (Math.abs(foundI - curI)); s++) {
          const t = s / Math.abs(foundI - curI), pz = curZ + (rz - curZ) * t;
          out.push({ x: curX + (fx - curX) * t, z: pz });
        }
        curX = fx; curZ = rz; curI = foundI;
      }
      return out;
    }
    const south = track(-1), north = track(1);   // dir=-1 为 z 减小方向，dir=+1 为 z 增大方向
    south.reverse();
    const spine = south.concat(north.slice(1)).sort(function (a, b) { return a.z - b.z; });
    S.spineLen = spine.length;
    if (spine.length < 12) return;
    const pts = spine.map(function (p) { return new THREE.Vector3(p.x, 0.02, p.z); });
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const totalLen = curve.getLength();

    // 2) 预计算航道中心左右 ±18m 均无桥/洲遮挡的布尔序列
    const NS = 900, flags = new Uint8Array(NS + 1), lanes = [-18, 0, 18];
    for (let i = 0; i <= NS; i++) {
      const u = i / NS, p = curve.getPointAt(u), t = curve.getTangentAt(u);
      const nx = -t.z, nz = t.x;
      let ok = true;
      for (const l of lanes) if (!NC.inWater(p.x + nx * l, p.z + nz * l)) { ok = false; break; }
      flags[i] = ok ? 1 : 0;
    }
    function longestRun(uMin, uMax) {
      let runS = -1, bestS = 0, bestE = -1;
      const i0 = Math.max(0, Math.floor(uMin * NS)), i1 = Math.min(NS, Math.ceil(uMax * NS));
      for (let i = i0; i <= i1; i++) {
        if (flags[i] && runS < 0) runS = i;
        if ((!flags[i] || i === i1) && runS >= 0) { if (i - runS > bestE - bestS) { bestS = runS; bestE = i; } runS = -1; }
      }
      return bestE > bestS ? [bestS / NS, bestE / NS] : null;
    }
    // 优先核心江段（z ∈ [-800, 1500]，湘江中路/杜甫江阁/橘子洲段）内的连续走廊 ≥360m；不足再退到全河道最长走廊
    let uCore0 = 0, uCore1 = 1, got0 = false;
    for (let i = 0; i <= NS; i++) {
      const z = curve.getPointAt(i / NS).z;
      if (z >= -800 && !got0) { uCore0 = i / NS; got0 = true; }
      if (z <= 1500) uCore1 = i / NS;
    }
    let spanU = got0 && uCore1 > uCore0 ? longestRun(uCore0, uCore1) : null;
    if (!spanU || (spanU[1] - spanU[0]) * totalLen < 360) spanU = longestRun(0.01, 0.99);
    if (!spanU) return;
    const pad = Math.min(0.012, 24 / Math.max(1, (spanU[1] - spanU[0]) * totalLen));
    const uA = Math.min(0.95, Math.max(0.01, spanU[0] + pad)), uB = Math.max(uA + 0.03, Math.min(0.99, spanU[1] - pad));
    S.riverCurve = curve; S.riverLen = totalLen; S.uRange = [uA, uB];

    const span = uB - uA;
    const defs = [
      { kind: 'barge', f: 0.12, lane: 14, speed: 3.8, dir: 1 },
      { kind: 'barge', f: 0.42, lane: -16, speed: 3.3, dir: -1 },
      { kind: 'barge', f: 0.76, lane: 12, speed: 4.1, dir: 1 },
      { kind: 'cruise', f: 0.28, lane: -5, speed: 6.0, dir: 1 },
      { kind: 'cruise', f: 0.62, lane: 6, speed: 5.6, dir: -1 },
    ];
    defs.forEach(function (d) {
      const mesh = buildBoatMesh(d.kind);
      mesh.userData.kind = d.kind;
      mesh.visible = false; scene.add(mesh);
      const u0 = uA + span * d.f, p0 = curve.getPointAt(u0), t0 = curve.getTangentAt(u0);
      mesh.position.set(p0.x + t0.z * d.lane, 0.02, p0.z - t0.x * d.lane);
      mesh.rotation.y = Math.atan2(t0.x * d.dir, t0.z * d.dir);
      S.boats.push({ mesh: mesh, kind: d.kind, u: u0, lane: d.lane, speed: d.speed, dir: d.dir, yaw: mesh.rotation.y, yawInit: true });
    });
  }

  // ---------------- 对外接口 ----------------
  NC.CityLife = {
    buildTrees: buildTrees, propCells: S.propCells, treeChunks: S.treeChunks,
    get leafDay() { return S.leafDay; },
    init: function (scene, W) {
      if (S.propsBuilt) return NC.CityLife;
      S.scene = scene; S.W = W || NC.WORLD; S.propsBuilt = true;
      try { buildProps(scene, S.W); } catch (e) { console.error('citylife props error', e); }
      try { buildRiverBoats(scene); } catch (e) { console.error('citylife boats error', e); }
      return NC.CityLife;
    },
    // 江景开阔区：远处的树被水面/雾遮住或极小，收紧裁剪半径可显著减少叶卡 overdraw
    setZone: function (on) { S.treeDist = on ? 620 : 1250; },
    update: function (dt, px, pz, camera) {
      if (!S.scene) return;
      if (NC._waterNormal) { NC._waterNormal.offset.x += dt * 0.012; NC._waterNormal.offset.y += dt * 0.007; }
      if (camera) { pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv); }
      if (S.leafSunView) {
        S.leafSunView.copy(NC.Env && NC.Env.S ? NC.Env.S.sunDir : new THREE.Vector3(-0.5, 0.34, -0.8)).transformDirection(camera ? camera.matrixWorldInverse : new THREE.Matrix4());
        if (S.leafDay) S.leafDay.value = Math.max(0, 1 - (NC.Env ? NC.Env.night : 0));
      }

      for (let i = 0; i < S.treeChunks.length; i++) {
        const c = S.treeChunks[i], d = Math.hypot(px - c.cx, pz - c.cz);
        const vis = d < S.treeDist && (!camera || frustum.intersectsSphere(c.sphere));
        if (c.group.visible !== vis) c.group.visible = vis;
      }
      for (let i = 0; i < S.propCells.length; i++) {
        const c = S.propCells[i], dx = Math.max(Math.abs(px - c.cx) - 80, 0), dz = Math.max(Math.abs(pz - c.cz) - 80, 0);
        c.group.visible = Math.hypot(dx, dz) < 185;
      }
      for (let i = 0; i < S.foodGroups.length; i++) {
        const f = S.foodGroups[i];
        f.group.visible = Math.hypot(px - f.x, pz - f.z) < 230;
      }
      // 船只移动：在避开桥面的连续航道区间 [uA, uB] 内往返巡航，端点平滑掉头
      if (S.riverCurve) {
        const uA = S.uRange[0], uB = S.uRange[1];
        for (let i = 0; i < S.boats.length; i++) {
          const b = S.boats[i];
          b.u += (b.dir * b.speed * dt) / S.riverLen;
          if (b.u > uB) { b.u = uB; b.dir = -1; }
          else if (b.u < uA) { b.u = uA; b.dir = 1; }
          const p = S.riverCurve.getPointAt(b.u), t = S.riverCurve.getTangentAt(b.u);
          // 法线偏移航道（右舷方向 = (-t.z, t.x) 的反向：令正 lane 落在 +X 侧，统一按 (-nz, nx) 约定）
          const nx = t.z, nz = -t.x;
          const x = p.x + nx * b.lane, z = p.z + nz * b.lane;
          const targetYaw = Math.atan2(t.x * b.dir, t.z * b.dir);
          if (!b.yawInit) { b.yaw = targetYaw; b.yawInit = true; }
          else {
            let dy = targetYaw - b.yaw;
            while (dy > Math.PI) dy -= Math.PI * 2;
            while (dy < -Math.PI) dy += Math.PI * 2;
            b.yaw += dy * Math.min(1, dt * 0.9);
          }
          const near = Math.hypot(px - x, pz - z) < 2100;
          b.mesh.visible = near;
          b.mesh.position.set(x, 0.02, z);
          b.mesh.rotation.y = b.yaw;
          if (!near) continue;
          if (b.mesh.userData.wake) b.mesh.userData.wake.material.opacity = 0.42 + 0.12 * Math.sin(performance.now() * 0.001 + i);
        }
      }
    },
    stats: function () {
      let treeVis = 0;
      for (const c of S.treeChunks) if (c.group.visible) treeVis++;
      return { treeChunks: S.treeChunks.length, treeChunksVisible: treeVis, propCells: S.propCells.length, foodHotspots: S.foodGroups.length, foodCenters: S.foodGroups.map(f => [Math.round(f.x), Math.round(f.z), f.tables]), boats: S.boats.length, boatsVisible: S.boats.filter(b => b.mesh.visible).length, spineLen: S.spineLen || 0, uRange: S.uRange, boatPos: S.boats.map(b => ({ kind: b.kind, u: +b.u.toFixed(3), dir: b.dir, x: +b.mesh.position.x.toFixed(1), z: +b.mesh.position.z.toFixed(1) })) };
    },
  };
})(window.NC = window.NC || {});

/* 星城长沙 3D — 近景建筑底商精细建模（一期）
 * 核心：Interior Mapping 视差室内橱窗（Shader 模拟 6.5m 进深房间 / 吊顶灯 / 货架 / 海报 / 玻璃菲涅尔反射）
 * 真 3D 构件：石材立柱、踢脚与门槛台阶、立体灯箱招牌（32 款图集）、条纹遮阳雨棚（16 款图集）、门框与拉手、
 *            卷帘门、空调外机、落水管、A 字菜单牌、外摆餐桌椅与遮阳伞、立式灯箱、店前夜间暖光溢出。
 * 性能：按 160m 网格预分桶；运行时按需构建（每帧最多 1 格且限时 7ms），远离自动卸载几何体。
 */
(function (NC) {
  'use strict';

  const CS = 160;                 // 网格边长（米）
  const SHOW_IN = 165, SHOW_OUT = 205; // 显示阈值（带迟滞防闪烁）
  const KEEP_DIST = 430;          // 超出此距离释放几何体
  let scene = null, W = null;
  const cells = new Map();        // key -> { key, bays: [...] }
  const active = new Map();       // key -> { group, geos, vis, cx, cz }
  let queue = [];
  let M = null;                   // 共享材质
  let builtTotal = 0;
  const DOORS = [];
  const EXCL = [];                // 传统地标排除点

  // ---------------- 工具 ----------------
  function hash(a, b) { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123; return s - Math.floor(s); }
  function ckey(gx, gz) { return gx + ',' + gz; }

  // 道路空间索引（判断立面是否临街 + 外摆是否压车行道）
  const R = { segs: [], grid: new Map(), cell: 48 };
  function buildRoadIndex() {
    const C = window.NC_CITY;
    R.segs.length = 0; R.grid.clear();
    if (!C || !C.r) return;
    const W = [8, 7, 6, 5, 4, 3, 2, 2.75, 1.3, 3];
    for (let ri = 0; ri < C.r.length; ri++) {
      const r = C.r[ri], hw = (W[r[0]] || 4) ;
      for (let k = 2; k < r.length - 2; k += 2) {
        const ax = r[k], az = r[k + 1], bx = r[k + 2], bz = r[k + 3];
        const id = R.segs.length;
        R.segs.push([ax, az, bx, bz, hw]);
        const pad = hw + 18, c = R.cell;
        const x0 = Math.floor((Math.min(ax, bx) - pad) / c), x1 = Math.floor((Math.max(ax, bx) + pad) / c);
        const z0 = Math.floor((Math.min(az, bz) - pad) / c), z1 = Math.floor((Math.max(az, bz) + pad) / c);
        for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
          const key = gx * 100003 + gz; let arr = R.grid.get(key);
          if (!arr) { arr = []; R.grid.set(key, arr); }
          arr.push(id);
        }
      }
    }
  }
  function roadInfo(x, z) {
    const arr = R.grid.get(Math.floor(x / R.cell) * 100003 + Math.floor(z / R.cell));
    if (!arr) return { centerD: 999, clr: 999 };
    let cd = 999, clr = 999;
    for (let i = 0; i < arr.length; i++) {
      const s = R.segs[arr[i]], dx = s[2] - s[0], dz = s[3] - s[1], L2 = dx * dx + dz * dz || 1;
      let t = ((x - s[0]) * dx + (z - s[1]) * dz) / L2; if (t < 0) t = 0; else if (t > 1) t = 1;
      const ex = x - (s[0] + dx * t), ez = z - (s[1] + dz * t), d = Math.hypot(ex, ez);
      if (d < cd) cd = d;
      const c = d - s[4]; if (c < clr) clr = c;
    }
    return { centerD: cd, clr: clr };
  }

  // ---------------- 合并几何构建器 ----------------
  function Builder(extraAttrs) {
    this.p = []; this.n = []; this.uv = []; this.c = []; this.i = [];
    this.extra = extraAttrs || null; // { aTan:3, aDim:2, aMeta:2 } for window
    if (this.extra) { this.aTan = []; this.aDim = []; this.aMeta = []; }
  }
  Builder.prototype.quad = function (p0, p1, p2, p3, n, uvs, r, g, b) {
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
    const bx = p3[0] - p0[0], by = p3[1] - p0[1], bz = p3[2] - p0[2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    const flip = (cx * n[0] + cy * n[1] + cz * n[2]) < 0;
    const k = this.p.length / 3;
    const put = function (s, self, u, v) {
      self.p.push(s[0], s[1], s[2]); self.n.push(n[0], n[1], n[2]); self.uv.push(u, v); self.c.push(r, g, b);
    };
    if (!flip) {
      put(p0, this, uvs[0], uvs[1]); put(p1, this, uvs[2], uvs[3]); put(p2, this, uvs[4], uvs[5]); put(p3, this, uvs[6], uvs[7]);
      this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    } else {
      put(p0, this, uvs[0], uvs[1]); put(p3, this, uvs[6], uvs[7]); put(p2, this, uvs[4], uvs[5]); put(p1, this, uvs[2], uvs[3]);
      this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  };
  // 在局部基 { ox,oz, tx,tz, nx,nz } 中放置盒子；原点为地面/墙根，本地 +z 朝外
  function wp(o, lx, ly, lz) { return [o.ox + o.tx * lx + o.nx * lz, ly, o.oz + o.tz * lx + o.nz * lz]; }
  Builder.prototype.box = function (o, lx, cy, lz, hx, hy, hz, col, backFace) {
    const r = col[0], g = col[1], b = col[2], n = [o.nx, 0, o.nz];
    const P = function (x, y, z) { return wp(o, x, y, z); };
    // +Z front
    this.quad(P(lx - hx, cy - hy, lz + hz), P(lx + hx, cy - hy, lz + hz), P(lx + hx, cy + hy, lz + hz), P(lx - hx, cy + hy, lz + hz), n, [0, 0, hx * 2, 0, hx * 2, hy * 2, 0, hy * 2], r, g, b);
    // +X side
    const tx = o.tx, tz = o.tz;
    this.quad(P(lx + hx, cy - hy, lz + hz), P(lx + hx, cy - hy, lz - hz), P(lx + hx, cy + hy, lz - hz), P(lx + hx, cy + hy, lz + hz), [tx, 0, tz], [0, 0, hz * 2, 0, hz * 2, hy * 2, 0, hy * 2], r * 0.88, g * 0.88, b * 0.88);
    // -X side
    this.quad(P(lx - hx, cy - hy, lz - hz), P(lx - hx, cy - hy, lz + hz), P(lx - hx, cy + hy, lz + hz), P(lx - hx, cy + hy, lz - hz), [-tx, 0, -tz], [0, 0, hz * 2, 0, hz * 2, hy * 2, 0, hy * 2], r * 0.88, g * 0.88, b * 0.88);
    // +Y top
    this.quad(P(lx - hx, cy + hy, lz + hz), P(lx + hx, cy + hy, lz + hz), P(lx + hx, cy + hy, lz - hz), P(lx - hx, cy + hy, lz - hz), [0, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1], r * 1.06, g * 1.06, b * 1.06);
    // -Y bottom
    this.quad(P(lx - hx, cy - hy, lz - hz), P(lx + hx, cy - hy, lz - hz), P(lx + hx, cy - hy, lz + hz), P(lx - hx, cy - hy, lz + hz), [0, -1, 0], [0, 0, 1, 0, 1, 1, 0, 1], r * 0.7, g * 0.7, b * 0.7);
    if (backFace) {
      this.quad(P(lx + hx, cy - hy, lz - hz), P(lx - hx, cy - hy, lz - hz), P(lx - hx, cy + hy, lz - hz), P(lx + hx, cy + hy, lz - hz), [-n[0], 0, -n[2]], [0, 0, 1, 0, 1, 1, 0, 1], r * 0.85, g * 0.85, b * 0.85);
    }
  };
  // 窗户面片（附加视差室内属性）
  Builder.prototype.winQuad = function (o, lx0, lx1, y0, y1, lz, style, seed) {
    const k = this.p.length / 3;
    const ww = lx1 - lx0, hh = y1 - y0, n = [o.nx, 0, o.nz], t = [o.tx, 0, o.tz];
    const coords = [[lx0, y0], [lx1, y0], [lx1, y1], [lx0, y1]];
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (let j = 0; j < 4; j++) {
      const p = wp(o, coords[j][0], coords[j][1], lz);
      this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(uvs[j][0], uvs[j][1]); this.c.push(1, 1, 1);
      this.aTan.push(t[0], t[1], t[2]); this.aDim.push(ww, hh); this.aMeta.push(style, seed);
    }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  Builder.prototype.toGeo = function () {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.extra) {
      g.setAttribute('aTan', new THREE.Float32BufferAttribute(this.aTan, 3));
      g.setAttribute('aDim', new THREE.Float32BufferAttribute(this.aDim, 2));
      g.setAttribute('aMeta', new THREE.Float32BufferAttribute(this.aMeta, 2));
    }
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  };

  // ---------------- 纹理与材质 ----------------
  function graniteTex() {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), r = NC.mulberry32(9951);
    g.fillStyle = '#dad9d5'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) {
      const p = r();
      g.fillStyle = p < 0.4 ? 'rgba(90,88,84,0.22)' : (p < 0.75 ? 'rgba(255,255,250,0.35)' : 'rgba(145,135,120,0.2)');
      g.fillRect(r() * S, r() * S, 1.3, 1.3);
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
  }

  // 32 款店招图集（2048×1024，4×8 格，每格 512×128）+ 对应自发光遮罩
  const SIGN_DEFS = [
    ['老长沙米粉', 'CHANGSHA RICE NOODLES', 0, '#f2ead8', '#a82323'],
    ['茶颜悦色', '新式中国茶', 0, '#b8322a', '#fff5e4'],
    ['黑色经典臭豆腐', '长沙臭豆腐 · 糖油粑粑', 0, '#22252a', '#f5cf52'],
    ['湘菜馆', '正宗湘味 · 现炒现卖', 0, '#9e2224', '#ffe9b8'],
    ['益丰大药房', 'YIFENG PHARMACY', 3, '#1c6e4a', '#ffffff'],
    ['便利店 24H', '便利超市 · 全天营业', 1, '#1b5da8', '#ffffff'],
    ['美宜佳', '社区便利店', 1, '#c92a28', '#fff3cf'],
    ['蜜雪冰城', '冰淇淋与茶', 2, '#d92b2b', '#ffffff'],
    ['书亦烧仙草', '半杯都是料', 2, '#f3ede2', '#2c6348'],
    ['口味虾 · 夜宵', '油焖大虾 / 烧烤啤酒', 0, '#20242b', '#ffbe3b'],
    ['水果工坊', '新鲜水果 · 现切果捞', 1, '#2e8a52', '#fffbe8'],
    ['惠民超市', '生鲜 / 日用 / 粮油', 1, '#e7b72c', '#3a1e10'],
    ['名创优品', '生活好物集合店', 4, '#e8332a', '#ffffff'],
    ['百果园', '好吃水果在身边', 1, '#236b3e', '#ffe08a'],
    ['兰州拉面', '清真牛肉拉面', 0, '#e9e2d2', '#1f5b3a'],
    ['沙县小吃', '蒸饺 / 拌面 / 炖罐', 0, '#b62b26', '#ffe9a8'],
    ['绝味鸭脖', '鲜香麻辣 · 越啃越香', 0, '#cf2a25', '#ffe76a'],
    ['手机快修', '换屏 / 电池 / 贴膜', 5, '#243244', '#6ee7ff'],
    ['中国移动', '5G 营业厅', 5, '#1887c8', '#ffffff'],
    ['老百姓大药房', '诚信药店 · 医保定点', 3, '#2a78b8', '#ffffff'],
    ['芙蓉兴盛', '便利超市 · 烟酒槟榔', 1, '#b92824', '#ffe082'],
    ['理发造型', 'HAIR SALON', 5, '#282b33', '#f2cf86'],
    ['洗衣店', '干洗 · 水洗 · 皮具护理', 5, '#1f6fa8', '#ffffff'],
    ['菜鸟驿站', '快递代收 · 寄件', 1, '#e8932c', '#20242c'],
    ['零食很忙', '零食量贩 · 便宜好吃', 1, '#f2c230', '#c92520'],
    ['糖油粑粑', '老长沙传统小吃', 0, '#f3ead7', '#9c2b20'],
    ['咖啡小馆', 'COFFEE & BAKERY', 2, '#3b2c24', '#f1dcc0'],
    ['盖码饭专家', '一碗好饭 · 现炒浇头', 0, '#c84026', '#fff2d4'],
    ['五金建材', '水暖 / 电工 / 工具', 1, '#365a78', '#f4f1ea'],
    ['鲜花生活', 'FLOWERS & GIFTS', 4, '#efe2e6', '#8c2c48'],
    ['蛋糕烘焙', 'BIRTHDAY CAKE', 2, '#b8783c', '#fff6e4'],
    ['眼镜·钟表', '专业验光配镜', 5, '#1e354d', '#dfeaf5'],
  ];
  // 自发光亮度偏柔和、有层次的灯布 + 明亮发光字
  function makeSignAtlas() {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1024;
    const ce = document.createElement('canvas'); ce.width = 2048; ce.height = 1024;
    const g = c.getContext('2d'), ge = ce.getContext('2d');
    for (let i = 0; i < 32; i++) {
      const d = SIGN_DEFS[i], x = (i % 4) * 512, y = Math.floor(i / 4) * 128;
      g.fillStyle = d[3]; g.fillRect(x, y, 512, 128);
      // 柔和灯箱内发光渐变
      const gr = g.createLinearGradient(x, y, x, y + 128);
      gr.addColorStop(0, 'rgba(255,255,255,0.16)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.02)'); gr.addColorStop(1, 'rgba(0,0,0,0.16)');
      g.fillStyle = gr; g.fillRect(x, y, 512, 128);
      g.strokeStyle = 'rgba(30,28,24,0.25)'; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, 502, 118);

      ge.fillStyle = d[3]; ge.fillRect(x, y, 512, 128);
      const geGr = ge.createLinearGradient(x, y, x, y + 128);
      geGr.addColorStop(0, 'rgba(255,255,255,0.22)'); geGr.addColorStop(1, 'rgba(0,0,0,0.12)');
      ge.fillStyle = geGr; ge.fillRect(x, y, 512, 128);

      g.fillStyle = d[4]; g.textAlign = 'center'; g.textBaseline = 'middle';
      let fs = d[0].length <= 4 ? 62 : (d[0].length <= 6 ? 52 : 44);
      if (d[1] === '半杯都是料' || d[1].indexOf('·') > 0 && d[0].length > 6) fs = Math.min(fs, 46);
      g.font = '800 ' + fs + 'px "Microsoft YaHei","SimHei",sans-serif';
      // 自适应宽度
      while (g.measureText(d[0]).width > 456 && fs > 24) { fs -= 2; g.font = '800 ' + fs + 'px "Microsoft YaHei","SimHei",sans-serif'; }
      const ty = d[1] ? y + 50 : y + 64;
      g.fillText(d[0], x + 256, ty);
      ge.font = g.font; ge.textAlign = 'center'; ge.textBaseline = 'middle';
      // 字稍微提亮以模拟发光字
      ge.fillStyle = d[4]; ge.globalAlpha = 1; ge.fillText(d[0], x + 256, ty);

      if (d[1]) {
        g.font = '600 21px "Arial","Microsoft YaHei",sans-serif';
        g.globalAlpha = 0.88; g.fillText(d[1], x + 256, y + 98); g.globalAlpha = 1;
        ge.font = g.font; ge.globalAlpha = 0.85; ge.fillText(d[1], x + 256, y + 98); ge.globalAlpha = 1;
      }
      // 两侧小装饰点
      g.fillStyle = d[4]; g.globalAlpha = 0.55;
      g.beginPath(); g.arc(x + 36, ty, 6, 0, 6.283); g.fill();
      g.beginPath(); g.arc(x + 476, ty, 6, 0, 6.283); g.fill();
      g.globalAlpha = 1;
    }
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    const te = new THREE.CanvasTexture(ce); te.encoding = THREE.sRGBEncoding; te.anisotropy = 8;
    return { map: t, em: te };
  }

  // 16 款条纹遮阳雨棚图集（512×512，4×4 格，每格 128×128，含 8 组条纹）
  function makeAwningAtlas() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512;
    const g = c.getContext('2d');
    const cols = ['#b3312b', '#265f96', '#2a7d52', '#c78322', '#703c85', '#3d464e', '#a84e2a', '#1f7478',
      '#b3312b', '#d9d4c8', '#2a7d52', '#265f96', '#b86b24', '#8b2c30', '#3d464e', '#2f6b4b'];
    for (let i = 0; i < 16; i++) {
      const x0 = (i % 4) * 128, y0 = Math.floor(i / 4) * 128, bw = 128 / 8;
      for (let k = 0; k < 8; k++) { g.fillStyle = (k % 2 === 0) ? cols[i] : '#efe9dc'; g.fillRect(x0 + k * bw, y0, bw + 0.5, 128); }
      const gr = g.createLinearGradient(0, y0, 0, y0 + 128);
      gr.addColorStop(0, 'rgba(0,0,0,0.16)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.04)'); gr.addColorStop(1, 'rgba(0,0,0,0.08)');
      g.fillStyle = gr; g.fillRect(x0, y0, 128, 128);
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
  }

  // 空调外机正面贴图（风扇网罩 + 百叶）
  function makeAcTex() {
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    g.fillStyle = '#e4e3de'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#d2d1cb'; g.fillRect(4, 4, S - 8, S - 8);
    // 风扇圆
    const cx = S * 0.64, cy = S * 0.5, r = S * 0.34;
    g.fillStyle = '#3a3e44'; g.beginPath(); g.arc(cx, cy, r, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(205,208,212,0.55)'; g.lineWidth = 1.5;
    for (let rr = r * 0.25; rr < r; rr += r * 0.16) { g.beginPath(); g.arc(cx, cy, rr, 0, 6.283); g.stroke(); }
    for (let a = 0; a < 12; a++) { const an = a * Math.PI / 6; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(an) * r, cy + Math.sin(an) * r); g.stroke(); }
    g.fillStyle = '#8b8f94'; g.beginPath(); g.arc(cx, cy, r * 0.24, 0, 6.283); g.fill();
    // 左侧散热百叶
    g.fillStyle = '#a4a6a3';
    for (let y = 18; y < 110; y += 6) g.fillRect(12, y, 34, 2.5);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return t;
  }

  // 竖向侧招灯箱图集（1024×1024，4×2 格，每格 256×512，竖排店名）
  function makeBladeAtlas() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
    const ce = document.createElement('canvas'); ce.width = 1024; ce.height = 1024;
    const g = c.getContext('2d'), ge = ce.getContext('2d');
    const defs = [
      ['长沙米粉', '#b32624', '#fff4dc', '#b32624'],
      ['湘菜', '#f2e6ce', '#9e2220', '#d4b888'],
      ['烧烤夜宵', '#20252d', '#ffbe3d', '#20252d'],
      ['茶铺', '#1e6a4a', '#f4f0e2', '#1e6a4a'],
      ['麻辣烫', '#c83420', '#ffe79c', '#c83420'],
      ['咖啡', '#3b2b22', '#f0d9b8', '#3b2b22'],
      ['网咖', '#1b3d6e', '#7ce8ff', '#1b3d6e'],
      ['长沙特产', '#efe4ca', '#a12222', '#cbb890'],
    ];
    for (let i = 0; i < 8; i++) {
      const d = defs[i], x = (i % 4) * 256, y = Math.floor(i / 4) * 512;
      g.fillStyle = d[1]; g.fillRect(x, y, 256, 512);
      g.strokeStyle = 'rgba(40,32,20,0.4)'; g.lineWidth = 8; g.strokeRect(x + 8, y + 8, 240, 496);
      ge.fillStyle = d[1]; ge.fillRect(x, y, 256, 512);
      ge.strokeStyle = 'rgba(0,0,0,0.25)'; ge.lineWidth = 8; ge.strokeRect(x + 8, y + 8, 240, 496);
      const txt = d[0], n = txt.length, fs = n <= 2 ? 104 : (n === 3 ? 88 : 76), step = n <= 2 ? 128 : (n === 3 ? 118 : 106);
      const yStart = y + 256 - (n - 1) * step * 0.5;
      g.fillStyle = d[2]; ge.fillStyle = d[2];
      g.font = '900 ' + fs + 'px "Microsoft YaHei","SimHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      ge.font = g.font; ge.textAlign = 'center'; ge.textBaseline = 'middle';
      for (let k = 0; k < n; k++) { g.fillText(txt[k], x + 128, yStart + k * step); ge.fillText(txt[k], x + 128, yStart + k * step); }
    }
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    const te = new THREE.CanvasTexture(ce); te.encoding = THREE.sRGBEncoding; te.anisotropy = 8;
    return { map: t, em: te };
  }

  // 卷帘门贴图（波纹金属 + 底梁）
  function makeShutterTex() {
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    g.fillStyle = '#9aa1a8'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 8) {
      g.fillStyle = '#6c737b'; g.fillRect(0, y, S, 2.5);
      g.fillStyle = '#c2c8ce'; g.fillRect(0, y + 2.5, S, 2);
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
  }

  // 立式灯箱海报图集（1024×512，4 列，每格 256×512）—— 用于 A 字牌与立式灯箱
  function makePosterAtlas() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const ce = document.createElement('canvas'); ce.width = 1024; ce.height = 512;
    const g = c.getContext('2d'), ge = ce.getContext('2d');
    const defs = [
      ['今日特价', '招牌米粉', '¥ 12', '#f4e7c8', '#b32622'],
      ['新品推荐', '手打柠檬茶', '第二杯半价', '#e6f2ea', '#1c7a4c'],
      ['营业中', 'WELCOME', '24 小时服务', '#222833', '#6ef0a4'],
      ['会员日', '全场 8.8 折', '充值更优惠', '#fde6ea', '#b82d4c'],
    ];
    for (let i = 0; i < 4; i++) {
      const x = i * 256, d = defs[i];
      g.fillStyle = d[3]; g.fillRect(x, 0, 256, 512);
      ge.fillStyle = d[3]; ge.globalAlpha = 0.7; ge.fillRect(x, 0, 256, 512); ge.globalAlpha = 1;
      g.fillStyle = d[4]; g.fillRect(x, 0, 256, 96);
      ge.fillStyle = d[4]; ge.globalAlpha = 0.85; ge.fillRect(x, 0, 256, 96); ge.globalAlpha = 1;
      g.fillStyle = '#ffffff'; g.font = '800 46px "Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(d[0], x + 128, 50);
      g.fillStyle = d[4]; g.font = '700 34px "Microsoft YaHei",sans-serif';
      g.fillText(d[1], x + 128, 195);
      // 简单食物/图形插画色块
      g.globalAlpha = 0.22; g.beginPath(); g.arc(x + 128, 320, 62, 0, 6.283); g.fill(); g.globalAlpha = 1;
      g.font = '800 30px "Microsoft YaHei",sans-serif';
      g.fillText(d[2], x + 128, 456);
      ge.fillStyle = d[4]; ge.font = '800 34px "Microsoft YaHei",sans-serif'; ge.textAlign = 'center'; ge.textBaseline = 'middle';
      ge.fillText(d[1], x + 128, 195);
    }
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    const te = new THREE.CanvasTexture(ce); te.encoding = THREE.sRGBEncoding;
    return { map: t, em: te };
  }

  function glowTex() {
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), rg = g.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
    rg.addColorStop(0, 'rgba(255,220,160,0.85)'); rg.addColorStop(0.45, 'rgba(255,195,115,0.36)'); rg.addColorStop(1, 'rgba(255,180,90,0)');
    g.fillStyle = rg; g.fillRect(0, 0, S, S);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
    return t;
  }

  // ---------------- Interior Mapping 视差橱窗 Shader ----------------
  function makeWindowMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: {
        uNight: { value: 0 },
        uSkyTop: { value: new THREE.Color(0.32, 0.54, 0.95) },
        uSkyHor: { value: new THREE.Color(0.72, 0.82, 0.94) },
      },
      vertexShader: [
        'attribute vec3 aTan;',
        'attribute vec2 aDim;',
        'attribute vec2 aMeta;',
        'varying vec2 vUv; varying vec3 vWorld; varying vec3 vN; varying vec3 vT; varying vec3 vU;',
        'varying vec2 vDim; varying vec2 vMeta;',
        'void main(){',
        '  vUv = uv; vDim = aDim; vMeta = aMeta;',
        '  vN = normalize(mat3(modelMatrix) * normal);',
        '  vT = normalize(mat3(modelMatrix) * aTan);',
        '  vU = normalize(cross(vN, vT));',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vWorld = wp.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}',
      ].join('\n'),
      fragmentShader: [
        'uniform float uNight; uniform vec3 uSkyTop; uniform vec3 uSkyHor;',
        'varying vec2 vUv; varying vec3 vWorld; varying vec3 vN; varying vec3 vT; varying vec3 vU;',
        'varying vec2 vDim; varying vec2 vMeta;',
        'float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }',
        'vec3 prodCol(float r){',
        '  if (r < 0.16) return vec3(0.62,0.16,0.12);',
        '  if (r < 0.32) return vec3(0.78,0.52,0.12);',
        '  if (r < 0.48) return vec3(0.16,0.46,0.62);',
        '  if (r < 0.64) return vec3(0.20,0.55,0.28);',
        '  if (r < 0.80) return vec3(0.75,0.68,0.50);',
        '  return vec3(0.58,0.24,0.46);',
        '}',
        'void main(){',
        '  float w = vDim.x, h = vDim.y, D = 6.5;',
        '  float st = floor(vMeta.x + 0.5), seed = vMeta.y;',
        '  vec3 N = normalize(vN), T = normalize(vT), U = normalize(vU);',
        '  vec3 Vw = normalize(vWorld - cameraPosition);',
        '  vec3 rd = vec3(dot(Vw,T), dot(Vw,U), dot(Vw,N));',
        '  vec3 lp = vec3((vUv.x-0.5)*w, vUv.y*h, 0.0);',
        '  float tx = abs(rd.x) > 1e-4 ? ((rd.x > 0.0 ? w*0.5 : -w*0.5) - lp.x)/rd.x : 1e6;',
        '  float ty = abs(rd.y) > 1e-4 ? ((rd.y > 0.0 ? h : 0.0) - lp.y)/rd.y : 1e6;',
        '  float tz = rd.z < -1e-4 ? (-D - lp.z)/rd.z : 1e6;',
        '  float t = min(min(tx, ty), tz); if (t < 0.0) t = 0.0;',
        '  int hitKind = (abs(t-tx)<0.004 && tx<=ty && tx<=tz) ? 1 : ((abs(t-ty)<0.004 && ty<=tz) ? 2 : 3);',
        // 室内三维收银台/展示台（位于窗边 1.3~2.3m 深处一侧，真实遮挡后面的货架）
        '  float sideS = seed < 0.5 ? -1.0 : 1.0;',
        '  vec3 bMin = vec3(sideS > 0.0 ? 0.0 : -w*0.48, 0.0, -2.35);',
        '  vec3 bMax = vec3(sideS > 0.0 ? w*0.48 : 0.0, 0.96, -1.45);',
        '  float tc0 = 0.0, tc1 = 1e6; int cAxis = 1; bool cPos = false;',
        '  if (abs(rd.x) > 1e-4) { float ta=(bMin.x-lp.x)/rd.x, tb=(bMax.x-lp.x)/rd.x; if (ta>tb) { float tmp=ta; ta=tb; tb=tmp; } if (ta>tc0) { tc0=ta; cAxis=1; cPos=(rd.x<0.0); } tc1=min(tc1,tb); } else if (lp.x<bMin.x || lp.x>bMax.x) tc1=-1.0;',
        '  if (abs(rd.y) > 1e-4) { float ta=(bMin.y-lp.y)/rd.y, tb=(bMax.y-lp.y)/rd.y; if (ta>tb) { float tmp=ta; ta=tb; tb=tmp; } if (ta>tc0) { tc0=ta; cAxis=2; cPos=(rd.y<0.0); } tc1=min(tc1,tb); } else if (lp.y<bMin.y || lp.y>bMax.y) tc1=-1.0;',
        '  if (abs(rd.z) > 1e-4) { float ta=(bMin.z-lp.z)/rd.z, tb=(bMax.z-lp.z)/rd.z; if (ta>tb) { float tmp=ta; ta=tb; tb=tmp; } if (ta>tc0) { tc0=ta; cAxis=3; cPos=(rd.z<0.0); } tc1=min(tc1,tb); } else if (lp.z<bMin.z || lp.z>bMax.z) tc1=-1.0;',
        '  bool onCounter = (tc1 > tc0 && tc0 > 0.01 && tc0 < t);',
        '  if (onCounter) t = tc0;',
        '  vec3 q = lp + rd*t; q.x = clamp(q.x, -w*0.5, w*0.5); q.y = clamp(q.y, 0.0, h); q.z = clamp(q.z, -D, 0.0);',
        // 室内墙面基色（线性空间）
        '  vec3 wallC = vec3(0.46,0.38,0.27);',
        '  if (st == 1.0) wallC = vec3(0.55,0.55,0.53);',
        '  else if (st == 2.0) wallC = vec3(0.44,0.28,0.26);',
        '  else if (st == 3.0) wallC = vec3(0.42,0.56,0.49);',
        '  else if (st == 4.0) wallC = vec3(0.32,0.31,0.30);',
        '  else if (st == 5.0) wallC = vec3(0.24,0.32,0.43);',
        '  vec3 col = wallC;',
        '  if (onCounter) {',
        '    if (cAxis == 2) { col = vec3(0.70,0.68,0.62); }', // 台面
        '    else {', // 立面木格栅 + 台沿亮边
        '      col = vec3(0.30,0.20,0.12) * (0.85 + 0.15*sin(q.x*55.0));',
        '      if (q.y > 0.91) col = vec3(0.66,0.64,0.58);',
        '    }',
        '  } else if (hitKind == 3) {',
        // 背墙：上方发光菜单灯箱 + 中层密排货架 + 下部地柜 + 射灯光池
        '    if (q.y > h*0.64 && q.y < h*0.86) {',
        '      float panel = fract((q.x + w*0.5) / (w/3.0));',
        '      col = mix(vec3(1.25,1.15,0.92), prodCol(fract(seed+st*0.17)) * 0.95, step(panel, 0.24));',
        '      if (abs(q.y - h*0.78) < h*0.02) col *= 0.45;',
        '    } else if (q.y > 0.52 && q.y < 2.15) {',
        '      float rowY = fract(q.y / 0.40);',
        '      float px = q.x / 0.13, colX = fract(px);',
        '      float idx = floor(px) + floor(q.y/0.40)*23.0 + floor(seed*97.0);',
        '      if (rowY < 0.11) { col = (rowY < 0.06) ? vec3(0.85,0.75,0.52) : vec3(0.20,0.15,0.10); }',
        '      else if (colX < 0.80) { col = prodCol(h21(vec2(floor(idx), floor(idx*0.37)))) * (0.55 + 0.35*step(0.55, fract(colX*2.5))); }',
        '      else col = wallC * 0.55;',
        '    } else if (q.y <= 0.52) {',
        '      col = vec3(0.22,0.16,0.11); if (abs(q.y-0.51) < 0.018) col = vec3(0.60,0.52,0.38);',
        '    }',
        '  } else if (hitKind == 1) {',
        // 侧墙：海报 + 侧货架
        '    col = wallC * 0.72;',
        '    float rack = fract(q.z / 1.15);',
        '    if (q.z < -2.2 && q.y > 0.45 && q.y < 2.2 && rack < 0.80) {',
        '      if (fract(q.y/0.36) < 0.11) col = vec3(0.24,0.18,0.12);',
        '      else col = prodCol(h21(vec2(floor(q.z/0.16), floor(q.y/0.36)+seed*53.0))) * 0.55;',
        '    } else if (q.z > -2.8 && q.y > 1.05 && q.y < 2.25) {',
        '      col = prodCol(fract(seed + (q.x>0.0 ? 0.3 : 0.6))) * 0.85;',
        '      if (q.y > 1.95) col = vec3(0.95,0.9,0.78);',
        '    }',
        '  } else if (hitKind == 2) {',
        '    if (rd.y > 0.0) {',
        // 吊顶：深一档顶板 + 明亮格栅 LED 灯盘（强对比突出灯盘纵深）
        '      col = vec3(0.42,0.41,0.38);',
        '      vec2 c = fract(vec2(q.x / 0.95, q.z / 1.15));',
        '      if (c.x > 0.26 && c.x < 0.74 && c.y > 0.22 && c.y < 0.78) col = vec3(2.8,2.55,2.1);',
        '    } else {',
        // 地砖 + 缝
        '      col = vec3(0.38,0.37,0.33);',
        '      float g = step(0.955, fract(q.x/0.6)) + step(0.955, fract(q.z/0.6));',
        '      if (g > 0.5) col *= 0.68;',
        '    }',
        '  }',
        // 射灯光池调制 + 角落接触 AO
        '  float pool = 0.76 + 0.24*cos((q.x - seed*0.5) / 1.25 * 6.283);',
        '  float edgeD = min(w*0.5 - abs(q.x), min(q.y, h-q.y));',
        '  float ao = (0.62 + 0.38*clamp(edgeD/0.28, 0.0, 1.0)) * pool;',
        '  col *= ao * (1.0 + uNight * 0.45);',
        // 玻璃菲涅尔反射（天空渐变 + 对面街道楼影 + 亮灯窗点）
        '  float ndv = max(dot(-Vw, N), 0.0);',
        '  float fres = 0.04 + 0.96*pow(1.0 - ndv, 4.5);',
        '  vec3 R = reflect(Vw, N);',
        '  vec3 sky = mix(uSkyHor, uSkyTop, clamp(R.y*1.8, 0.0, 1.0));',
        '  float az = atan(R.x, R.z);',
        '  float bH = 0.10 + 0.16*h21(vec2(floor(az*9.0), 3.0));',
        '  if (R.y < bH && R.y > -0.12) {',
        '    float win = step(0.62, h21(vec2(floor(az*120.0), floor(R.y*90.0))));',
        '    sky = mix(vec3(0.10,0.14,0.19), vec3(0.95,0.78,0.45), win*uNight*0.85);',
        '  }',
        '  float reflK = clamp(fres*1.08 + 0.03, 0.02, 0.78) * (1.0 - uNight*0.32);',
        '  col = mix(col*vec3(0.94,0.98,0.97), sky, reflK);',
        // 玻璃边缘胶条细线（抗锯齿）
        '  vec2 fw = fwidth(vUv * vDim);',
        '  float edge = min(min(vUv.x*vDim.x, (1.0-vUv.x)*vDim.x), min(vUv.y*vDim.y, (1.0-vUv.y)*vDim.y));',
        '  if (edge < 0.016) col = vec3(0.045,0.048,0.052);',
        '  gl_FragColor = vec4(col, 1.0);',
        '  #include <tonemapping_fragment>',
        '  #include <encodings_fragment>',
        '}',
      ].join('\n'),
    });
  }

  function initMaterials() {
    const sa = makeSignAtlas(), pa = makePosterAtlas(), ba = makeBladeAtlas();
    M = {
      stone: new THREE.MeshStandardMaterial({ vertexColors: true, map: graniteTex(), roughness: 0.74, metalness: 0.02, envMapIntensity: 0.4 }),
      metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.32, envMapIntensity: 0.85 }),
      sign: new THREE.MeshStandardMaterial({ map: sa.map, emissive: 0xffffff, emissiveMap: sa.em, emissiveIntensity: 1.0, vertexColors: true, roughness: 0.42, metalness: 0.04, envMapIntensity: 0.5 }),
      awn: new THREE.MeshStandardMaterial({ map: makeAwningAtlas(), vertexColors: true, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.25, side: THREE.DoubleSide }),
      ac: new THREE.MeshStandardMaterial({ map: makeAcTex(), roughness: 0.62, metalness: 0.15, vertexColors: true, envMapIntensity: 0.4 }),
      shut: new THREE.MeshStandardMaterial({ map: makeShutterTex(), roughness: 0.48, metalness: 0.38, vertexColors: true, envMapIntensity: 0.7 }),
      poster: new THREE.MeshStandardMaterial({ map: pa.map, emissive: 0xffffff, emissiveMap: pa.em, emissiveIntensity: 0.9, vertexColors: true, roughness: 0.42, metalness: 0.05, envMapIntensity: 0.4 }),
      blade: new THREE.MeshStandardMaterial({ map: ba.map, emissive: 0xffffff, emissiveMap: ba.em, emissiveIntensity: 1.0, vertexColors: true, roughness: 0.42, metalness: 0.05, envMapIntensity: 0.4 }),
      strip: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.70, 0.48) }),
      glow: new THREE.MeshBasicMaterial({ map: glowTex(), transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, vertexColors: true }),
      win: makeWindowMaterial(),
    };
    if (NC.Env && NC.Env.reg) {
      NC.Env.reg(M.sign, 0.30, 1.18);
      NC.Env.reg(M.poster, 0.24, 1.05);
      NC.Env.reg(M.blade, 0.30, 1.22);
    }
  }

  // ---------------- 选址预计算（只算一次） ----------------
  function precompute() {
    buildRoadIndex();
    DOORS.length = 0;
    if (NC.Interiors && NC.Interiors.doors) for (let i = 0; i < NC.Interiors.doors.length; i++) DOORS.push(NC.Interiors.doors[i]);
    EXCL.length = 0;
    const C = window.NC_CITY;
    const bad = ['岳麓书院', '爱晚亭', '岳麓山', '杜甫江阁', '天心阁', '开福寺', '橘子洲头'];
    if (C && C.p) for (let i = 0; i < C.p.length; i++) { if (bad.some(function (n) { return C.p[i][2].indexOf(n) >= 0; })) EXCL.push([C.p[i][0], C.p[i][1]]); }

    let totalBays = 0;
    for (let bi = 0; bi < W.aabbs.length; bi++) {
      const b = W.aabbs[bi], pts = b.poly;
      if (!pts || pts.length < 6 || b.h < 8.5) continue;
      const n = pts.length >> 1;
      // 排除传统地标半径
      const cx = (b.x0 + b.x1) * 0.5, cz = (b.z0 + b.z1) * 0.5;
      let excl = false;
      for (let e = 0; e < EXCL.length; e++) { if (Math.hypot(cx - EXCL[e][0], cz - EXCL[e][1]) < 55) { excl = true; break; } }
      if (excl) continue;

      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[j * 2], bz = pts[j * 2 + 1];
        const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
        if (L < 5.2 || L > 260) continue;
        const tx = dx / L, tz = dz / L, nx = -dz / L, nz = dx / L;
        const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
        // 立面朝街与净宽检查
        const p1x = mx + nx * 2.0, p1z = mz + nz * 2.0, p2x = mx + nx * 5.2, p2z = mz + nz * 5.2;
        if (NC.inWater(p1x, p1z) || NC.inWater(p2x, p2z)) continue;
        if (NC.hitAABB(p1x, p1z, 0.45) || NC.hitAABB(p2x, p2z, 0.95)) continue;
        const ri = roadInfo(mx + nx * 3.5, mz + nz * 3.5);
        if (ri.centerD > 46) continue;

        const usable = L - 0.6;
        let nb = Math.max(1, Math.round(usable / 5.0));
        while (usable / nb > 6.0) nb++;
        const bw = usable / nb;
        let prevSign = -1, prev2 = -1;
        for (let k = 0; k < nb; k++) {
          const s = 0.3 + (k + 0.5) * bw;
          const px = ax + tx * s, pz = az + tz * s;
          // 检查该开间外侧净宽（凹形转角处可能撞到邻楼）
          const ox = px + nx * 1.9, oz = pz + nz * 1.9;
          if (NC.inWater(ox, oz)) continue;
          let nearDoor = false;
          for (let d = 0; d < DOORS.length; d++) {
            const dx0 = DOORS[d].x - px, dz0 = DOORS[d].z - pz;
            if (dx0 * dx0 + dz0 * dz0 < 36) {
              const dn = dx0 * nx + dz0 * nz, dt = Math.abs(dx0 * tx + dz0 * tz);
              if (Math.abs(dn) < 2.4 && dt < 3.2) { nearDoor = true; break; }
            }
          }
          if (nearDoor) continue;
          // 凹边外扩 1.9m 撞到另一栋楼则跳过
          if (NC.hitAABB(ox, oz, 0.7)) continue;

          const h1 = hash(bi * 1.31 + i * 7.7, k * 3.1), h2 = hash(bi * 2.17 + k, i * 5.3), h3 = hash(k * 9.1 + i, bi * 1.7);
          let signIdx = Math.floor(h1 * 32) % 32;
          let tries = 0;
          while ((signIdx === prevSign || signIdx === prev2 || Math.abs(signIdx - prevSign) < 3) && tries < 8) { signIdx = (signIdx + 11) % 32; tries++; }
          prev2 = prevSign; prevSign = signIdx;
          const style = SIGN_DEFS[signIdx][2];
          const bay = {
            x: px, z: pz, tx: tx, tz: tz, nx: nx, nz: nz, bw: bw,
            seed: hash(px * 0.17, pz * 0.13), sign: signIdx, style: style,
            awn: h2 < 0.46 ? Math.floor(h2 * 33) % 16 : -1,
            shut: h3 < 0.09,
            step: hash(h1 * 53.0, k + bi) < 0.55,
            ac: h1 < 0.30,
            pipe: (k % 3 === 0),
            blade: h3 > 0.58 && k % 2 === 0 ? Math.floor(h1 * 8) % 8 : -1,
            tint: [0.58 + h1 * 0.18, 0.56 + h1 * 0.17, 0.52 + h1 * 0.16],
          };
          // 店外小件（0 无 / 1 A 字牌 / 2 桌椅 / 3 立式灯箱）
          bay.extra = 0;
          const hx = px + nx * 1.85, hz = pz + nz * 1.85;
          const rClr = roadInfo(hx, hz).clr;
          if (rClr > 1.5 && !NC.inWater(hx, hz) && !NC.hitAABB(hx, hz, 0.85)) {
            const eh = hash(px * 0.31 + k, pz * 0.29);
            if (eh < 0.07) bay.extra = 1;
            else if (eh < 0.12 && rClr > 2.1 && bw > 4.6) bay.extra = 2;
            else if (eh < 0.17) bay.extra = 3;
            bay.parasol = bay.extra === 2 && eh < 0.07 && rClr > 2.8;
          }
          const gx = Math.floor(px / CS), gz = Math.floor(pz / CS), key = ckey(gx, gz);
          let cell = cells.get(key);
          if (!cell) { cell = { key: key, gx: gx, gz: gz, cx: (gx + 0.5) * CS, cz: (gz + 0.5) * CS, bays: [] }; cells.set(key, cell); }
          cell.bays.push(bay);
          totalBays++;
        }
      }
    }
    NC.Detail.totalBays = totalBays;
  }

  // ---------------- 单个网格构建 ----------------
  function buildCell(cell) {
    const B = {
      stone: new Builder(), metal: new Builder(), sign: new Builder(), blade: new Builder(), awn: new Builder(),
      ac: new Builder(), shut: new Builder(), poster: new Builder(), strip: new Builder(),
      glow: new Builder(), win: new Builder(true),
    };
    for (let bi = 0; bi < cell.bays.length; bi++) {
      const b = cell.bays[bi];
      const o = { ox: b.x, oz: b.z, tx: b.tx, tz: b.tz, nx: b.nx, nz: b.nz };
      const hw = b.bw * 0.5, lxC = -0.25;             // 橱窗与招牌中心 x
      const x0 = -hw + 0.50, x1 = hw, ww = x1 - x0;    // 橱窗范围
      const xC = (x0 + x1) * 0.5;
      const sw = b.bw - 0.42;                          // 招牌宽

      // 1) 石材立柱（占据本开间左侧 [-hw, -hw+0.5]，与相邻开间无缝拼接）
      B.stone.box(o, -hw + 0.25, 2.2, 0.075, 0.25, 2.22, 0.09, b.tint);
      // 立柱底座深色线脚
      B.stone.box(o, -hw + 0.25, 0.07, 0.085, 0.258, 0.09, 0.105, [b.tint[0] * 0.62, b.tint[1] * 0.62, b.tint[2] * 0.62]);
      // 檐下通长横梁（覆盖旧贴图，统一为石材/深灰层间线）
      B.stone.box(o, lxC + 0.25, 4.14, 0.05, b.bw * 0.5, 0.26, 0.07, [b.tint[0] * 0.85, b.tint[1] * 0.85, b.tint[2] * 0.85]);
      // 门窗区上方填板（2.95~3.06 与招牌后 2.95~4.4）
      B.metal.box(o, xC, 2.99, 0.04, ww * 0.5, 0.06, 0.06, [0.14, 0.145, 0.15]);
      B.stone.box(o, lxC, 3.68, 0.02, sw * 0.5 + 0.08, 0.72, 0.035, [b.tint[0] * 0.78, b.tint[1] * 0.78, b.tint[2] * 0.78]);

      // 2) 踢脚 / 台阶
      B.stone.box(o, xC, 0.08, 0.03, ww * 0.5, 0.09, 0.04, [0.26, 0.26, 0.27]);
      if (b.step) B.stone.box(o, xC, 0.045, 0.25, ww * 0.5 + 0.08, 0.085, 0.26, [0.66, 0.65, 0.62]);

      // 3) 橱窗（视差室内）或卷帘门
      if (b.shut) {
        // 卷帘门板 + 卷轴箱 + 导轨
        const sq = B.shut, k = sq.p.length / 3, uS = ww / 1.5, vS = 2.75 / 1.5;
        const p0 = wp(o, x0, 0.12, 0.05), p1 = wp(o, x1, 0.12, 0.05), p2 = wp(o, x1, 2.87, 0.05), p3 = wp(o, x0, 2.87, 0.05);
        const pushS = function (p, u, v) { sq.p.push(p[0], p[1], p[2]); sq.n.push(o.nx, 0, o.nz); sq.uv.push(u, v); sq.c.push(0.92, 0.94, 0.96); };
        pushS(p0, 0, 0); pushS(p1, uS, 0); pushS(p2, uS, vS); pushS(p3, 0, vS);
        sq.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
        B.metal.box(o, xC, 2.94, 0.13, ww * 0.5 + 0.06, 0.16, 0.14, [0.32, 0.34, 0.36]); // 卷轴罩
        B.metal.box(o, xC, 0.14, 0.065, ww * 0.5, 0.03, 0.03, [0.25, 0.27, 0.29]);       // 底梁
      } else {
        B.win.winQuad(o, x0, x1, 0.14, 2.93, 0.042, b.style, b.seed);
        // 3D 铝合金外框：左右立框、顶框、上横档（亮子分隔 y=2.45）
        const fm = [0.16, 0.17, 0.19];
        B.metal.box(o, x0 + 0.03, 1.535, 0.055, 0.03, 1.40, 0.045, fm);
        B.metal.box(o, x1 - 0.03, 1.535, 0.055, 0.03, 1.40, 0.045, fm);
        B.metal.box(o, xC, 2.90, 0.055, ww * 0.5, 0.03, 0.045, fm);
        B.metal.box(o, xC, 2.44, 0.055, ww * 0.5, 0.025, 0.04, fm); // 亮子横档
        // 右侧 1.3m 宽玻璃门：门框 + 拉手横杆
        const dw = Math.min(1.28, ww * 0.36), dx0 = x1 - dw;
        B.metal.box(o, dx0, 1.24, 0.06, 0.032, 1.20, 0.045, fm);
        B.metal.box(o, (dx0 + x1) * 0.5, 2.42, 0.065, dw * 0.5, 0.025, 0.04, fm);
        // 中分竖梃（左半橱窗）
        const midX = (x0 + dx0) * 0.5;
        B.metal.box(o, midX, 1.28, 0.055, 0.025, 1.14, 0.04, fm);
        // 不锈钢拉手（竖握把 ×2）
        const hm = [0.72, 0.70, 0.64];
        B.metal.box(o, dx0 + 0.16, 1.12, 0.095, 0.016, 0.28, 0.02, hm);
        B.metal.box(o, x1 - 0.12, 1.12, 0.095, 0.016, 0.28, 0.02, hm);
      }

      // 4) 立体灯箱招牌（灯箱背框 + 独立高清招牌面 + 底部暖光灯带）
      const sh = 0.88, sy = 3.50;
      B.metal.box(o, lxC, sy, 0.19, sw * 0.5 + 0.05, sh * 0.5 + 0.05, 0.16, [0.12, 0.125, 0.135]);
      const col = b.sign % 4, row = Math.floor(b.sign / 4);
      const u0 = col * 0.25 + 0.0012, u1 = (col + 1) * 0.25 - 0.0012;
      const vTop = 1 - row * 0.125 - 0.0018, vBot = vTop - 0.125 + 0.0036;
      B.sign.quad(
        wp(o, lxC - sw * 0.5, sy - sh * 0.5, 0.352), wp(o, lxC + sw * 0.5, sy - sh * 0.5, 0.352),
        wp(o, lxC + sw * 0.5, sy + sh * 0.5, 0.352), wp(o, lxC - sw * 0.5, sy + sh * 0.5, 0.352),
        [o.nx, 0, o.nz], [u0, vBot, u1, vBot, u1, vTop, u0, vTop], 1, 1, 1
      );
      // 招牌下沿暖色灯带（贴于灯箱下唇前侧，夜间更亮）
      const ly0 = sy - sh * 0.5 - 0.015, ly1 = ly0 + 0.032;
      B.strip.quad(
        wp(o, lxC - sw * 0.5, ly0, 0.356), wp(o, lxC + sw * 0.5, ly0, 0.356),
        wp(o, lxC + sw * 0.5, ly1, 0.356), wp(o, lxC - sw * 0.5, ly1, 0.356),
        [o.nx, 0, o.nz], [0, 0, 1, 0, 1, 1, 0, 1], 1, 1, 1
      );

      // 4b) 竖向挑出式侧招灯箱（垂直于墙面伸出 0.85m，上下安装横臂，双面竖排店名）
      if (b.blade >= 0) {
        const blx = hw - 0.62, bw0 = 0.82, bh = 1.52, by = 4.55;
        // 箱体（本地 z 从墙外 0.35 到 1.17，厚度沿 x 为 0.18）
        B.metal.box(o, blx, by, 0.35 + bw0 * 0.5, 0.09, bh * 0.5 + 0.04, bw0 * 0.5 + 0.03, [0.15, 0.16, 0.18]);
        // 安装横臂（与墙相连）
        for (const ay of [by - bh * 0.38, by + bh * 0.38]) B.metal.box(o, blx, ay, 0.18, 0.03, 0.03, 0.18, [0.2, 0.2, 0.22]);
        const bi = b.blade, bu0 = (bi % 4) * 0.25, bu1 = bu0 + 0.25, bv1 = 1 - Math.floor(bi / 4) * 0.5, bv0 = bv1 - 0.5;
        // +X 侧面（沿街向东/北看）与 -X 侧面
        // +X 侧面与 -X 侧面（各自按观察者从左到右排布顶点，保证竖排字不镜像）
        B.blade.quad(
          wp(o, blx + 0.092, by - bh * 0.5, 0.35 + bw0), wp(o, blx + 0.092, by - bh * 0.5, 0.35),
          wp(o, blx + 0.092, by + bh * 0.5, 0.35), wp(o, blx + 0.092, by + bh * 0.5, 0.35 + bw0),
          [o.tx, 0, o.tz], [bu0, bv0, bu1, bv0, bu1, bv1, bu0, bv1], 1, 1, 1
        );
        B.blade.quad(
          wp(o, blx - 0.092, by - bh * 0.5, 0.35), wp(o, blx - 0.092, by - bh * 0.5, 0.35 + bw0),
          wp(o, blx - 0.092, by + bh * 0.5, 0.35 + bw0), wp(o, blx - 0.092, by + bh * 0.5, 0.35),
          [-o.tx, 0, -o.tz], [bu0, bv0, bu1, bv0, bu1, bv1, bu0, bv1], 1, 1, 1
        );
      }

      // 5) 遮阳雨棚（倾斜棚面 + 前垂边 + 侧三角封边）
      if (b.awn >= 0) {
        const aw = b.bw - 0.16, ax0 = lxC - aw * 0.5, ax1 = lxC + aw * 0.5;
        const ai = b.awn, acol = ai % 4, arow = Math.floor(ai / 4);
        const au0 = acol * 0.25, au1 = (acol + 1) * 0.25, av1 = 1 - arow * 0.25, av0 = av1 - 0.25;
        const P0 = wp(o, ax0, 2.97, 0.03), P1 = wp(o, ax1, 2.97, 0.03), P2 = wp(o, ax1, 2.66, 1.30), P3 = wp(o, ax0, 2.66, 1.30);
        B.awn.quad(P0, P1, P2, P3, [0, 1, 0], [au0, av0, au1, av0, au1, av1, au0, av1], 1, 1, 1);
        // 前垂边（带圆角视觉的竖边条）
        const V0 = wp(o, ax0, 2.47, 1.30), V1 = wp(o, ax1, 2.47, 1.30);
        B.awn.quad(V0, V1, P2, P3, [o.nx, 0, o.nz], [au0, av0, au1, av0, au1, (av0 * 0.85 + av1 * 0.15), au0, (av0 * 0.85 + av1 * 0.15)], 0.94, 0.94, 0.94);
        // 雨棚两侧斜拉细杆
        for (const sx of [ax0 + 0.04, ax1 - 0.04]) {
          B.metal.box(o, sx, 2.80, 0.62, 0.016, 0.02, 0.62, [0.28, 0.29, 0.30]);
        }
      }

      // 6) 空调外机 + 落水管
      if (b.ac) {
        const ax = -hw + 0.25;
        B.metal.box(o, ax, 2.05, 0.32, 0.225, 0.175, 0.14, [0.80, 0.79, 0.76]); // 外机壳
        B.metal.box(o, ax - 0.14, 1.86, 0.26, 0.018, 0.02, 0.12, [0.28, 0.28, 0.28]); // 支架
        B.metal.box(o, ax + 0.14, 1.86, 0.26, 0.018, 0.02, 0.12, [0.28, 0.28, 0.28]);
        B.ac.quad(
          wp(o, ax - 0.205, 1.895, 0.462), wp(o, ax + 0.205, 1.895, 0.462),
          wp(o, ax + 0.205, 2.205, 0.462), wp(o, ax - 0.205, 2.205, 0.462),
          [o.nx, 0, o.nz], [0, 0, 1, 0, 1, 1, 0, 1], 1, 1, 1
        );
      }
      if (b.pipe) B.metal.box(o, -hw + 0.58, 2.2, 0.07, 0.042, 2.2, 0.042, [0.62, 0.60, 0.56]);

      // 7) 门口地面暖光溢出光斑
      const G = B.glow, gk = G.p.length / 3;
      const gp0 = wp(o, lxC - 2.4, 0.118, -0.1), gp1 = wp(o, lxC + 2.4, 0.118, -0.1), gp2 = wp(o, lxC + 2.4, 0.118, 3.4), gp3 = wp(o, lxC - 2.4, 0.118, 3.4);
      G.p.push(gp0[0], gp0[1], gp0[2], gp1[0], gp1[1], gp1[2], gp2[0], gp2[1], gp2[2], gp3[0], gp3[1], gp3[2]);
      for (let z = 0; z < 4; z++) { G.n.push(0, 1, 0); G.c.push(1, 1, 1); }
      G.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      G.i.push(gk, gk + 1, gk + 2, gk, gk + 2, gk + 3);

      // 8) 店前外摆小件（旋转角度的小独立基）
      if (b.extra) {
        const ang = (b.seed - 0.5) * 0.7, ca = Math.cos(ang), sa = Math.sin(ang);
        const bx0 = b.x + o.nx * 1.85, bz0 = b.z + o.nz * 1.85;
        const eo = {
          ox: bx0, oz: bz0,
          tx: b.tx * ca + b.nx * sa, tz: b.tz * ca + b.nz * sa,
          nx: b.nx * ca - b.tx * sa, nz: b.nz * ca - b.tz * sa,
        };
        if (b.extra === 1) {
          // A 字菜单牌：外框 + 双面海报（略向后仰）
          B.metal.box(eo, 0, 0.55, 0, 0.31, 0.55, 0.055, [0.20, 0.16, 0.12], true);
          B.poster.quad(wp(eo, -0.27, 0.10, 0.056), wp(eo, 0.27, 0.10, 0.056), wp(eo, 0.27, 1.0, 0.056), wp(eo, -0.27, 1.0, 0.056), [eo.nx, 0, eo.nz], [0, 0, 0.25, 0, 0.25, 1, 0, 1], 1, 1, 1);
        } else if (b.extra === 2) {
          // 餐桌 + 两把椅子（+ 可选遮阳伞）
          B.metal.box(eo, 0, 0.35, 0, 0.045, 0.35, 0.045, [0.18, 0.18, 0.19]);
          B.metal.box(eo, 0, 0.03, 0, 0.22, 0.025, 0.22, [0.18, 0.18, 0.19]);
          B.stone.box(eo, 0, 0.73, 0, 0.38, 0.03, 0.38, [0.84, 0.82, 0.78], true);
          for (const s of [-0.78, 0.78]) {
            B.metal.box(eo, s, 0.23, 0, 0.03, 0.23, 0.03, [0.2, 0.2, 0.21]);
            B.stone.box(eo, s, 0.46, 0, 0.19, 0.03, 0.19, [0.52, 0.30, 0.18], true);
          }
          if (b.parasol) {
            B.metal.box(eo, 0, 1.25, 0, 0.025, 1.2, 0.025, [0.30, 0.28, 0.26]);
            const pr = 1.15, py0 = 2.45, pyT = 2.95, pb = wp(eo, 0, pyT, 0);
            for (let k = 0; k < 4; k++) {
              const a0 = k * Math.PI * 0.5 + Math.PI * 0.25, a1 = a0 + Math.PI * 0.5;
              const q0 = wp(eo, Math.cos(a0) * pr, py0, Math.sin(a0) * pr), q1 = wp(eo, Math.cos(a1) * pr, py0, Math.sin(a1) * pr);
              // 以四边形展开成伞面四片（每片用三角形 + 退化点兼容 quad 容器）
              B.awn.quad(q0, q1, pb, pb, [Math.cos(a0 + 0.78), 0.8, Math.sin(a0 + 0.78)], [0, 0, 0.25, 0, 0.125, 0.25, 0.125, 0.25], 1, 1, 1);
            }
          }
        } else if (b.extra === 3) {
          // 立式落地灯箱（前后双面发光海报）
          B.metal.box(eo, 0, 0.78, 0, 0.30, 0.78, 0.18, [0.14, 0.15, 0.17], true);
          const pi = Math.floor(b.seed * 4) % 4, u0 = pi * 0.25, u1 = (pi + 1) * 0.25;
          B.poster.quad(wp(eo, -0.26, 0.16, 0.182), wp(eo, 0.26, 0.16, 0.182), wp(eo, 0.26, 1.42, 0.182), wp(eo, -0.26, 1.42, 0.182), [eo.nx, 0, eo.nz], [u0, 0, u1, 0, u1, 1, u0, 1], 1, 1, 1);
          B.poster.quad(wp(eo, 0.26, 0.16, -0.182), wp(eo, -0.26, 0.16, -0.182), wp(eo, -0.26, 1.42, -0.182), wp(eo, 0.26, 1.42, -0.182), [-eo.nx, 0, -eo.nz], [u0, 0, u1, 0, u1, 1, u0, 1], 1, 1, 1);
        }
      }
    }

    const group = new THREE.Group();
    const geos = [];
    for (const key in B) {
      const b = B[key];
      if (!b.p.length) continue;
      const geo = b.toGeo();
      geos.push(geo);
      const mesh = new THREE.Mesh(geo, M[key]);
      mesh.receiveShadow = (key !== 'glow' && key !== 'win');
      mesh.castShadow = false;
      if (key === 'glow') mesh.renderOrder = 2;
      mesh.layers.set(2);
      group.add(mesh);
    }
    group.matrixAutoUpdate = false;
    scene.add(group);
    return { group: group, geos: geos };
  }

  function disposeCell(key, entry) {
    scene.remove(entry.group);
    for (let i = 0; i < entry.geos.length; i++) entry.geos[i].dispose();
    active.delete(key);
  }

  // ---------------- 对外接口 ----------------
  let checkT = 0;
  NC.Detail = {
    totalBays: 0,
    build: function (sc, w) {
      scene = sc; W = w || NC.WORLD;
      if (!scene || !W || M) return NC.Detail;
      initMaterials();
      precompute();
      return NC.Detail;
    },
    update: function (dt, camX, camZ) {
      if (!scene || !M) return;
      // 昼夜材质联动
      const S = NC.Env && NC.Env.S;
      const night = S ? (S.night || 0) : 0;
      M.win.uniforms.uNight.value = night;
      // 天空反射色（白天偏蓝天光、傍晚偏暖、夜晚深蓝）
      const dayK = Math.max(0, Math.min(1, 1 - night * 1.15));
      M.win.uniforms.uSkyTop.value.setRGB(0.02 + 0.30 * dayK, 0.035 + 0.50 * dayK, 0.08 + 0.86 * dayK);
      M.win.uniforms.uSkyHor.value.setRGB(0.05 + 0.68 * dayK, 0.06 + 0.75 * dayK, 0.10 + 0.85 * dayK);
      M.strip.color.setRGB(0.65 + night * 2.2, 0.52 + night * 1.6, 0.34 + night * 0.95);
      M.glow.opacity = 0.03 + night * 0.34;

      // 玩家或观察相机位置
      const fx = (NC.playerPos && NC.playerPos().x !== undefined) ? camX : camX, fz = camZ;
      const px = (typeof fx === 'number' && isFinite(fx)) ? fx : 0, pz = (typeof fz === 'number' && isFinite(fz)) ? fz : 0;

      checkT -= dt;
      if (checkT <= 0) {
        checkT = 0.2;
        // 收集需要显示的格子入队，卸载过远格子
        queue.length = 0;
        for (const [key, cell] of cells) {
          const dx = Math.max(Math.abs(px - cell.cx) - CS * 0.5, 0), dz = Math.max(Math.abs(pz - cell.cz) - CS * 0.5, 0);
          const d = Math.hypot(dx, dz);
          const a = active.get(key);
          if (d > KEEP_DIST) { if (a) disposeCell(key, a); continue; }
          if (d < SHOW_IN + CS * 0.35) {
            if (!a) queue.push({ cell: cell, d: d });
          }
        }
        queue.sort(function (x, y) { return x.d - y.d; });
      }

      // 更新已加载格子的可见性（带迟滞）
      for (const [key, a] of active) {
        const dx = Math.max(Math.abs(px - a.cx) - CS * 0.5, 0), dz = Math.max(Math.abs(pz - a.cz) - CS * 0.5, 0);
        const d = Math.hypot(dx, dz);
        if (d > SHOW_OUT) a.group.visible = false;
        else a.group.visible = true;
      }

      // 惰性构建队列：每次最多构建 1 格，且限制在 7ms 内
      if (queue.length) {
        const t0 = performance.now();
        let n = 0;
        while (queue.length && n < 1 && performance.now() - t0 < 7) {
          const item = queue.shift(), cell = item.cell;
          if (active.has(cell.key)) continue;
          const r = buildCell(cell);
          const rec = { group: r.group, geos: r.geos, vis: true, cx: cell.cx, cz: cell.cz };
          rec.group.visible = true;
          active.set(cell.key, rec);
          builtTotal++;
          n++;
        }
      }
    },
    // 测试辅助：立即构建指定位置周边格子（截图对比用）
    buildNear: function (x, z, radius) {
      if (!scene || !M) return 0;
      let n = 0;
      for (const [key, cell] of cells) {
        const dx = Math.max(Math.abs(x - cell.cx) - CS * 0.5, 0), dz = Math.max(Math.abs(z - cell.cz) - CS * 0.5, 0);
        if (Math.hypot(dx, dz) <= (radius || 180) && !active.has(key)) {
          const r = buildCell(cell);
          active.set(key, { group: r.group, geos: r.geos, vis: true, cx: cell.cx, cz: cell.cz });
          n++;
        }
      }
      return n;
    },
    stats: function () {
      let visCells = 0, meshes = 0, tris = 0;
      for (const [k, a] of active) {
        if (a.group.visible) { visCells++; meshes += a.group.children.length; for (const m of a.group.children) tris += m.geometry.index.count / 3; }
      }
      return { totalBays: NC.Detail.totalBays, builtTotal: builtTotal, loadedCells: active.size, visibleCells: visCells, visibleMeshes: meshes, visibleTris: tris };
    },
    enabled: function (v) { for (const [k, a] of active) a.group.visible = v; },
  };
})(window.NC = window.NC || {});

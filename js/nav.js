/* NEON CITY 3D — 任务导航：基于 OSM 道路路线构建路网图并做 A* 路径规划 */
(function (NC) {
  'use strict';

  const STEP = 26;          // 每条路线上的节点间隔（m）
  const CROSS_R = 30;       // 不同道路节点之间可连通的半径（m）
  const CROSS_R2 = CROSS_R * CROSS_R;
  const CELL = 44;          // 空间哈希格边长（m）
  const MAX_CROSS = 8;      // 每个节点最多连到其他道路的节点数
  const MAX_POPS = 60000;   // A* 最多弹出节点数（防止极端情况下卡帧）

  const S = {
    built: false, buildMs: 0, nodes: null, adj: null, grid: null,
    g: null, f: null, from: null, via: null, mark: null, closed: null, stamp: 0,
  };
  const heap = [];
  const cellKey = (i, j) => i * 100003 + j;

  // 以 W.routes（每条道路的往返闭环线）为基础建图：
  // 同一条路线上的采样点按顺序相连，不同路线在交叉口附近按距离互相连通
  function build() {
    if (S.built) return true;
    const W = NC.WORLD;
    if (!W || !W.routes || !W.routes.length || !NC.routePoint) return false;
    const t0 = performance.now();
    const nodes = [], adj = [], grid = new Map();
    for (let ri = 0; ri < W.routes.length; ri++) {
      const r = W.routes[ri];
      if (!r || !(r.total > 30) || !r.pts || r.pts.length < 4) continue;
      const n = Math.max(2, Math.round(r.total / STEP));
      const step = r.total / n;
      const base = nodes.length;
      for (let i = 0; i < n; i++) {
        const d = i * step;
        const p = NC.routePoint(r, d);
        const id = nodes.length;
        nodes.push({ x: p.x, z: p.z, r: ri, d: d });
        adj.push([]);
        const k = cellKey(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
        let arr = grid.get(k); if (!arr) { arr = []; grid.set(k, arr); } arr.push(id);
      }
      // 同一路线上的相邻节点（环路首尾相接）
      for (let i = 0; i < n; i++) {
        const a = base + i, b = base + ((i + 1) % n);
        adj[a].push({ to: b, w: step, dir: 1 });
        adj[b].push({ to: a, w: step, dir: -1 });
      }
    }
    const N = nodes.length;
    // 不同道路在交叉口附近互相连通
    if (N) {
      const cand = [];
      for (let i = 0; i < N; i++) {
        const a = nodes[i];
        const ci = Math.floor(a.x / CELL), cj = Math.floor(a.z / CELL);
        cand.length = 0;
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
          const arr = grid.get(cellKey(ci + di, cj + dj)); if (!arr) continue;
          for (let t = 0; t < arr.length; t++) {
            const j = arr[t]; if (j <= i) continue;
            const b = nodes[j]; if (b.r === a.r) continue;
            const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz;
            if (d2 <= CROSS_R2) cand.push({ j: j, d2: d2 });
          }
        }
        if (!cand.length) continue;
        cand.sort((p, q) => p.d2 - q.d2);
        const m = Math.min(MAX_CROSS, cand.length);
        for (let t = 0; t < m; t++) {
          const j = cand[t].j, w = Math.sqrt(cand[t].d2);
          adj[i].push({ to: j, w: w, dir: 0 });
          adj[j].push({ to: i, w: w, dir: 0 });
        }
      }
    }
    S.nodes = nodes; S.adj = adj; S.grid = grid;
    S.g = new Float32Array(N); S.f = new Float32Array(N);
    S.from = new Int32Array(N); S.via = new Array(N);
    S.mark = new Int32Array(N); S.closed = new Int32Array(N); S.stamp = 0;
    S.buildMs = performance.now() - t0;
    S.built = true;
    return true;
  }

  function nearest(x, z, maxR) {
    const nodes = S.nodes, grid = S.grid;
    const i0 = Math.floor((x - maxR) / CELL), i1 = Math.floor((x + maxR) / CELL);
    const j0 = Math.floor((z - maxR) / CELL), j1 = Math.floor((z + maxR) / CELL);
    let best = -1, bd = maxR * maxR;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const arr = grid.get(cellKey(i, j)); if (!arr) continue;
      for (let t = 0; t < arr.length; t++) {
        const id = arr[t], nd = nodes[id];
        const dx = nd.x - x, dz = nd.z - z, d2 = dx * dx + dz * dz;
        if (d2 < bd) { bd = d2; best = id; }
      }
    }
    return best;
  }

  function heapPush(id) {
    const f = S.f; let i = heap.length; heap.push(id);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (f[heap[p]] <= f[heap[i]]) break;
      const t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p;
    }
  }
  function heapPop() {
    const f = S.f, top = heap[0], last = heap.pop();
    const n = heap.length;
    if (n > 0) {
      heap[0] = last; let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1; let m = i;
        if (l < n && f[heap[l]] < f[heap[m]]) m = l;
        if (r < n && f[heap[r]] < f[heap[m]]) m = r;
        if (m === i) break;
        const t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m;
      }
    }
    return top;
  }

  // A*：欧氏距离启发（边权 ≥ 直线距离，可采纳）
  // 返回 { goal, best, bestH }：goal=-1 表示目标节点不可达，best 为已探索区域内离终点最近的可达节点
  function findPath(startId, goalId, tx, tz) {
    const nodes = S.nodes, adj = S.adj;
    const stamp = ++S.stamp;
    const g = S.g, f = S.f, from = S.from, via = S.via, mark = S.mark, closed = S.closed;
    heap.length = 0;
    const gx = nodes[goalId].x, gz = nodes[goalId].z;
    g[startId] = 0; from[startId] = -1; via[startId] = null; mark[startId] = stamp;
    f[startId] = Math.hypot(nodes[startId].x - gx, nodes[startId].z - gz);
    heapPush(startId);
    let pops = 0, best = startId, bestH = Math.hypot(nodes[startId].x - tx, nodes[startId].z - tz);
    while (heap.length) {
      const cur = heapPop();
      if (closed[cur] === stamp) continue;
      closed[cur] = stamp;
      if (cur === goalId) return { goal: cur, best: cur, bestH: 0 };
      const hc = Math.hypot(nodes[cur].x - tx, nodes[cur].z - tz);
      if (hc < bestH) { bestH = hc; best = cur; }
      if (++pops > MAX_POPS) return { goal: -1, best: best, bestH: bestH };
      const cg = g[cur], es = adj[cur];
      for (let i = 0; i < es.length; i++) {
        const e = es[i], to = e.to;
        if (closed[to] === stamp) continue;
        const ng = cg + e.w;
        if (mark[to] !== stamp || ng < g[to]) {
          g[to] = ng; from[to] = cur; via[to] = e; mark[to] = stamp;
          f[to] = ng + Math.hypot(nodes[to].x - gx, nodes[to].z - gz);
          heapPush(to);
        }
      }
    }
    return { goal: -1, best: best, bestH: bestH };
  }

  // 规划从 (sx,sz) 到 (tx,tz) 的路线：返回 { pts:[{x,z}...], dist, ok, partial, nodes }
  // partial=true：目标不在路网可达范围内（如江心洲 / 山上），路线沿道路开到离目标最近的可达点，再直线前往
  // ok=false：连起点附近都找不到道路，退化为直线（地图上以虚线显示）
  function route(sx, sz, tx, tz) {
    const straight = Math.hypot(tx - sx, tz - sz);
    const fail = { pts: [{ x: sx, z: sz }, { x: tx, z: tz }], dist: straight, ok: false, partial: false, nodes: 0 };
    if (!build()) return fail;
    if (straight < 30) return { pts: fail.pts, dist: straight, ok: true, partial: false, nodes: 0 };
    const nodes = S.nodes, W = NC.WORLD;
    let a = nearest(sx, sz, 60); if (a < 0) a = nearest(sx, sz, 160); if (a < 0) a = nearest(sx, sz, 420);
    if (a < 0) return fail;
    let b = nearest(tx, tz, 60); if (b < 0) b = nearest(tx, tz, 160); if (b < 0) b = nearest(tx, tz, 420);
    if (b < 0) b = nearest(tx, tz, 1200); if (b < 0) b = nearest(tx, tz, 2400);
    if (b < 0) return fail;
    const na = nodes[a], nb = nodes[b];
    const legA = Math.hypot(na.x - sx, na.z - sz);
    if (a === b) {
      const legB0 = Math.hypot(tx - nb.x, tz - nb.z);
      return { pts: [{ x: sx, z: sz }, { x: na.x, z: na.z }, { x: tx, z: tz }], dist: legA + legB0, ok: true, partial: legB0 > 120, nodes: 1 };
    }
    const res = findPath(a, b, tx, tz);
    const goal = res.goal >= 0 ? res.goal : res.best;
    const partial = res.goal < 0;
    if (goal < 0) return fail;
    // 回溯节点链
    const chain = [];
    let cur = goal, guard = 0;
    while (cur !== a && cur >= 0 && guard++ < 20000) { chain.push({ id: cur, e: S.via[cur] }); cur = S.from[cur]; }
    chain.reverse();
    const pts = [{ x: sx, z: sz }];
    let prev = a, dist = legA;
    for (let i = 0; i < chain.length; i++) {
      const nd = nodes[chain[i].id], e = chain[i].e;
      // 同一路线上的连续节点：沿路线弧线细分，得到贴合车道走向的平滑折线
      if (e && e.dir !== 0) {
        const r = W.routes[nodes[prev].r];
        const steps = Math.max(1, Math.ceil(e.w / 9));
        for (let s = 1; s < steps; s++) {
          const p = NC.routePoint(r, nodes[prev].d + e.dir * e.w * (s / steps));
          const last = pts[pts.length - 1];
          if (Math.hypot(p.x - last.x, p.z - last.z) > 1.2) pts.push({ x: p.x, z: p.z });
        }
      }
      const last = pts[pts.length - 1];
      if (Math.hypot(nd.x - last.x, nd.z - last.z) > 0.6) pts.push({ x: nd.x, z: nd.z });
      dist += e ? e.w : 0;
      prev = chain[i].id;
    }
    const legEnd = Math.hypot(tx - nodes[goal].x, tz - nodes[goal].z);
    dist += legEnd;
    const lastP = pts[pts.length - 1];
    if (Math.hypot(tx - lastP.x, tz - lastP.z) > 0.6) pts.push({ x: tx, z: tz });
    return { pts: pts, dist: dist, ok: true, partial: partial, nodes: chain.length };
  }

  NC.Nav = {
    build: build,
    route: route,
    stats: function () {
      if (!S.built) return { built: false };
      let edges = 0;
      for (let i = 0; i < S.adj.length; i++) edges += S.adj[i].length;
      return { built: true, nodes: S.nodes.length, edges: edges, buildMs: Math.round(S.buildMs) };
    },
  };
})(window.NC = window.NC || {});

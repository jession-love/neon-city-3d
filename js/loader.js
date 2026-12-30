/* 星城长沙 3D — 二进制资源加载器
 * 独立二进制包（gzip 流，.bin 命名避免服务器二次编码）+ manifest，
 * 多源竞速（GitHub Pages / raw / jsDelivr）、按字节进度、停滞超时与失败回退；
 * file:// 下自动走内联包，保证双击可用。 */
(function (NC) {
  'use strict';

  const binDir = 'assets/bin/';
  const MIRRORS = [
    '', // 同源
    'https://raw.githubusercontent.com/jession-love/neon-city-3d/main/',
    'https://fastly.jsdelivr.net/gh/jession-love/neon-city-3d@main/',
    'https://gcore.jsdelivr.net/gh/jession-love/neon-city-3d@main/',
  ];
  const LEGACY = [
    'assets/cc0-data.js', 'assets/hdri-data.js', 'assets/models3d-data.js',
    'assets/rb-data.js', 'assets/rpm-data.js', 'assets/props-data.js',
  ];
  const L = NC.Loader = {
    ready: false, legacy: false, manifest: null, meta: null,
    buffers: {}, uris: {}, loadedBytes: 0, totalBytes: 0, restDone: false,
    _inflight: {}, sfDone: false, onSF: null,
    load: loadAll, loadRest: loadRest, loadFallback: loadFallback,
    loadCity: loadCity, loadDraco: loadDraco,
    buf: getBuf, uri: getUri,
  };
  const byVar = {};

  function b64ToBuf(s) {
    const bin = atob(s), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function bufToUri(buf, mime) { return URL.createObjectURL(new Blob([buf], { type: mime || 'application/octet-stream' })); }
  function setPath(root, keys, val) {
    let o = root;
    for (let i = 0; i < keys.length - 1; i++) { const k = keys[i]; if (!o[k]) o[k] = {}; o = o[k]; }
    o[keys[keys.length - 1]] = val;
  }
  function getPath(root, keys) {
    let o = root;
    for (let i = 0; i < keys.length && o; i++) o = o[keys[i]];
    return o;
  }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = function () { rej(new Error('load ' + src)); };
      document.head.appendChild(s);
    });
  }
  function ungzip(gz) {
    return new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }

  // 单源流式下载：连续 25 秒无新数据才中止（慢网络持续下载不被固定时长误杀）
  function fetchFrom(mirror, rel, isJson, onBytes, outerSignal) {
    return new Promise(function (res, rej) {
      const ctl = new AbortController();
      let settled = false;
      const clear = function () { clearTimeout(timer); };
      const done = function (v) { if (!settled) { settled = true; clear(); res(v); } };
      const fail = function (e) { if (!settled) { settled = true; clear(); try { ctl.abort(); } catch (x) {} rej(e); } };
      let timer = null;
      const touch = function () { clearTimeout(timer); timer = setTimeout(function () { fail(new Error('stall timeout')); }, 25000); };
      if (outerSignal) {
        if (outerSignal.aborted) { fail(new Error('aborted')); return; }
        outerSignal.addEventListener('abort', function () { fail(new Error('aborted by race')); });
      }
      touch();
      fetch(mirror + rel, { signal: ctl.signal })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          if (isJson) return r.json().then(done);
          if (!r.body) return r.arrayBuffer().then(done);
          const reader = r.body.getReader(), parts = [];
          function pump() {
            if (settled) return;
            reader.read().then(function (d) {
              if (d.done) {
                let len = 0; for (let i = 0; i < parts.length; i++) len += parts[i].length;
                const out = new Uint8Array(len); let off = 0;
                for (let i = 0; i < parts.length; i++) { out.set(parts[i], off); off += parts[i].length; }
                done(out.buffer);
                return;
              }
              parts.push(d.value);
              touch();
              if (onBytes) onBytes(d.value.length);
              pump();
            }).catch(fail);
          }
          pump();
        }).catch(fail);
    });
  }

  function mirrorRace(rel, track, ok, outer, fail) {
    let anyOk = false;
    const ps = MIRRORS.slice(1).map(function (m) {
      return fetchFrom(m, rel, false, track, outer.signal).then(function (b) { return ungzip(b); });
    });
    Promise.any(ps).then(function (u) { if (!anyOk) { anyOk = true; ok(u); } }).catch(function () { if (!anyOk && fail) fail(); });
  }

  // 单包智能下载：先走同源；8 秒内进度 < 45% 自动开多源竞速（先到先用，其余中止）；同源失败立即多源竞速
  function loadPkgSmart(pkgFile, expectedBytes, track) {
    const rel = binDir + pkgFile;
    const outer = new AbortController();
    let done = false, got = 0;
    const onBytes = function (n) { got += n; if (track) track(n); };
    return new Promise(function (res, rej) {
      setTimeout(function () {
        if (done || !expectedBytes || got >= expectedBytes * 0.45) return;
        mirrorRace(rel, onBytes, function (u) { if (!done) { done = true; res(u); } }, outer, null);
      }, 8000);
      fetchFrom('', rel, false, onBytes, outer.signal).then(function (buf) {
        return ungzip(buf);
      }).then(function (u) {
        if (!done) { done = true; outer.abort(); res(u); }
      }).catch(function (e) {
        if (done) return;
        mirrorRace(rel, onBytes, function (u) { if (!done) { done = true; res(u); } }, outer, function () { if (!done) rej(e); });
      });
    });
  }

  function fetchJSONSmart(name) {
    return new Promise(function (res, rej) {
      let i = 0, done = false;
      function next() {
        if (i >= MIRRORS.length) { if (!done) rej(new Error('fetch ' + name + ' failed')); return; }
        fetchFrom(MIRRORS[i++], binDir + name, true, null).then(function (j) { if (!done) { done = true; res(j); } }).catch(next);
      }
      next();
    });
  }

  function fetchPkgs(tier, onProgress) {
    const pkgs = L.manifest.pkgs || {};
    const names = Object.keys(pkgs).filter(function (p) { return (pkgs[p].tier || 0) === tier && !L.buffers[p] && !L._inflight[p]; });
    L.totalBytes = 0;
    for (const n of names) L.totalBytes += pkgs[n].bytes;
    L.loadedBytes = 0; L._pkgLoaded = {};
    if (onProgress) L.onProgress = onProgress;
    let finishedCount = 0;
    const report = function () {
      if (L.onProgress && L.totalBytes) L.onProgress(Math.min(1, (finishedCount / Math.max(1, names.length)) * 0.4 + (L.loadedBytes / L.totalBytes) * 0.6));
    };
    return Promise.all(names.map(function (pkg) {
      L._inflight[pkg] = 1;
      return loadPkgSmart(pkgs[pkg].file.split('/').pop(), pkgs[pkg].bytes, function (n) {
        L._pkgLoaded[pkg] = (L._pkgLoaded[pkg] || 0) + n;
        L.loadedBytes = 0;
        for (const k in L._pkgLoaded) L.loadedBytes += L._pkgLoaded[k];
        report();
      }).then(function (buf) {
        if (buf) L.buffers[pkg] = buf;
        delete L._inflight[pkg];
        finishedCount++;
        report();
      }, function (e) { delete L._inflight[pkg]; throw e; });
    }));
  }

  // 新角色包（sfGirls）与首屏核心包并行下载：不阻塞进游戏，下载完立即并入资源并通知角色系统优先解析
  function startSf(manifest) {
    const pkgs = (manifest && manifest.pkgs) || {};
    const names = Object.keys(pkgs).filter(function (p) { return p === 'sfGirls' && !L.buffers[p] && !L._inflight[p]; });
    if (!names.length) { L.sfDone = true; return Promise.resolve(); }
    for (const n of names) L._inflight[n] = 1;
    return Promise.all(names.map(function (p) {
      return loadPkgSmart(pkgs[p].file.split('/').pop(), pkgs[p].bytes).then(function (buf) {
        if (buf) L.buffers[p] = buf;
        delete L._inflight[p];
      }, function (e) { delete L._inflight[p]; console.warn('sf pkg failed', p, e); });
    })).then(function () {
      if (L.buffers.sfGirls) {
        L.sfDone = true;
        if (L.ready) assemble();
        if (L.onSF) L.onSF();
      } else {
        L.sfDone = false;
      }
    });
  }

  // file:// 双击运行时 fetch .bin 会被浏览器拦截，改用内联脚本补齐新角色包（仅 file:// 加载）
  // legacy 模式下 NC_RPM.chars 里存的是 base64 或 ArrayBuffer，这里直接写入解压后的切片，
  // 不经过 assemble()（assemble 会把 legacy 数据整体重建为空对象）。
  function loadSfLegacy() {
    return loadScript('assets/sfGirls-data.js').then(function () {
      const d = window.NC_SF_PKG || {};
      const gz = window.NC_SF_GZ;
      if (!gz) return;
      return ungzip(b64ToBuf(gz)).then(function (raw) {
        const items = d.items || {};
        let added = 0;
        for (const k in items) {
          const it = items[k];
          const id = it.path && it.path[it.path.length - 1];
          if (!id) continue;
          const root = window[it.var] = window[it.var] || {};
          const bag = root[it.path[0]] = root[it.path[0]] || {};
          bag[id] = raw.slice(it.off, it.off + it.len);
          added++;
        }
        if (!added) return;
        L.sfDone = true;
        if (L.onSF) L.onSF();
      });
    }).catch(function (e) { console.warn('sf legacy pkg failed', e); });
  }

  function assemble() {
    function buildObj(node, keys, varName) {
      if (!node || typeof node !== 'object') return null;
      if (node.off !== undefined) {
        const isUri = node.kind === 'datauri' || varName === 'NC_HDRI_ENV' || varName === 'NC_CC0' || varName === 'NC_TREE_TEX';
        return isUri ? getUri(varName, keys.join('/')) : getBuf(varName, keys.join('/'));
      }
      const out = {};
      for (const k in node) { const v = buildObj(node[k], keys.concat(k), varName); if (v !== undefined && v !== null) out[k] = v; }
      return out;
    }
    for (const varName in byVar) {
      const root = buildObj(byVar[varName], [], varName) || {};
      if (L.meta && L.meta[varName + '/anims']) root.anims = L.meta[varName + '/anims'];
      else if (window[varName] && window[varName].anims) root.anims = window[varName].anims;
      window[varName] = root;
    }
  }

  function loadLegacy(onProgress) {
    L.legacy = true;
    let done = 0;
    return Promise.all(LEGACY.map(function (src) {
      return loadScript(src).catch(function () {}).then(function () { done++; if (onProgress) onProgress(done / (LEGACY.length + 1)); });
    })).then(function () {
      assembleLegacy();
      L.ready = true; L.restDone = true;
      // 内联新角色包在核心数据之后注入（避免被 rpm-data.js 覆盖 window.NC_RPM），
      // 解压完成后通过 onSF / Chars.preload 通知角色系统解析
      return loadSfLegacy().then(function () { if (onProgress) onProgress(1); return L; });
    });
  }
  function assembleLegacy() {
    ['NC_RB', 'NC_RPM', 'NC_M3D', 'NC_CC0', 'NC_HDRI_ENV', 'NC_PROPS', 'NC_TREE_TEX'].forEach(function (k) { if (window[k]) byVar[k] = window[k]; });
  }
  function legacyBuf(varName, key) {
    const v = getPath(byVar[varName] || window[varName], key ? key.split('/') : []);
    if (typeof v !== 'string') return v || null;
    if (v.indexOf('data:') === 0) return b64ToBuf(v.split(',', 1)[1]);
    return b64ToBuf(v);
  }
  function loadFallback(onProgress) { return loadLegacy(onProgress); }

  // 城市数据异步加载：与二进制包并行，不阻塞首屏解析。
  // 模块顶层已捕获 window.NC_CITY 占位对象的引用，这里原地填充各键，保证引用一致。
  function loadCity(onProgress) {
    const ph = window.NC_CITY = window.NC_CITY || {};
    const finish = function (obj) {
      for (const k in obj) ph[k] = obj[k];
      NC.CITY = ph;
      if (onProgress) onProgress(1);
      return ph;
    };
    const parse = function (text) {
      const i = text.indexOf('{'), j = text.lastIndexOf('}');
      if (i < 0 || j < 0) throw new Error('citydata format');
      return finish((new Function('return (' + text.slice(i, j + 1) + ');'))());
    };
    const viaScript = function () {
      // file:// 或 fetch 全部失败：脚本注入后把新对象原地并入占位对象
      return new Promise(function (res, rej) {
        const s = document.createElement('script'); s.src = 'js/citydata.js';
        s.onload = function () {
          const fresh = window.NC_CITY;
          window.NC_CITY = ph;
          try { res(finish(fresh && fresh !== ph ? fresh : {})); } catch (e) { rej(e); }
        };
        s.onerror = function () { window.NC_CITY = ph; rej(new Error('citydata load failed')); };
        document.head.appendChild(s);
      });
    };
    if (location.protocol === 'file:') return viaScript();
    let got = 0;
    const onBytes = function (n) { got += n; if (onProgress) onProgress(Math.min(0.95, got / 1600000)); };
    const tryMirror = function (i) {
      if (i >= MIRRORS.length) return viaScript();
      return fetchFrom(MIRRORS[i], 'js/citydata.js', false, onBytes).then(function (buf) {
        return parse(new TextDecoder().decode(buf));
      }).catch(function () { return tryMirror(i + 1); });
    };
    return tryMirror(0);
  }

  // Draco 解码器源码延后动态注入：不阻塞 HTML 解析，与二进制包并行下载
  function loadDraco(onProgress) {
    if (window.NC_DRACO_SRC) { if (onProgress) onProgress(1); return Promise.resolve(true); }
    return loadScript('assets/draco-src.js').then(function () { if (onProgress) onProgress(1); return true; });
  }

  function loadAll(onProgress) {
    if (L.ready) return Promise.resolve(L);
    L.onProgress = onProgress || null;
    if (location.protocol === 'file:' || typeof DecompressionStream === 'undefined') return loadLegacy(onProgress);
    return Promise.all([fetchJSONSmart('manifest.json'), fetchJSONSmart('meta.json')])
      .then(function (r) {
        L.manifest = r[0]; L.meta = r[1];
        const items = r[0].items || {};
        for (const k in items) { const it = items[k]; if (!byVar[it.var]) byVar[it.var] = {}; setPath(byVar[it.var], it.path, it); }
        startSf(r[0]);
        return fetchPkgs(0, onProgress);
      })
      .then(function () {
        const need = ['m3d', 'cc0', 'props'];
        for (const n of need) if (!L.buffers[n]) throw new Error('missing core pkg ' + n);
        assemble();
        L.ready = true;
        if (L.onProgress) L.onProgress(1);
        return L;
      });
  }
  function loadRest(onProgress) {
    if (L.legacy || !L.manifest) { if (L.onRest) L.onRest(); return Promise.resolve(L); }
    if (L._restPromise) return L._restPromise;
    // 首轮 sfGirls 若因网络抖动失败，第二阶段资源加载时再补一次
    if (!L.buffers.sfGirls && !L._inflight.sfGirls) startSf(L.manifest);
    L._restPromise = fetchPkgs(1, onProgress).then(function () {
      assemble(); L.restDone = true; if (L.onRest) L.onRest(); return L;
    }).catch(function (e) { console.warn('rest packages failed', e); L.restDone = true; if (L.onRest) L.onRest(); return L; });
    return L._restPromise;
  }

  function findItem(varName, key) {
    if (L.legacy) return null;
    const obj = getPath(byVar[varName], key ? key.split('/') : []);
    return obj && obj.off !== undefined ? obj : null;
  }
  function getBuf(varName, key) {
    if (L.legacy) return legacyBuf(varName, key);
    const it = findItem(varName, key);
    if (!it) return null;
    const ck = varName + '/' + (key || '');
    if (!L._bufCache) L._bufCache = {};
    if (L._bufCache[ck]) return L._bufCache[ck];
    const src = L.buffers[it.pkg];
    if (!src) return null;
    const out = src.slice(it.off, it.off + it.len);
    L._bufCache[ck] = out;
    return out;
  }
  function getUri(varName, key) {
    if (L.legacy) {
      const v = getPath(byVar[varName] || window[varName], key ? key.split('/') : []);
      if (typeof v === 'string' && v.indexOf('data:') === 0) return v;
      const buf = legacyBuf(varName, key);
      return buf ? bufToUri(buf) : null;
    }
    const it = findItem(varName, key);
    if (!it) return null;
    const ck = varName + '/' + (key || '');
    if (L.uris[ck]) return L.uris[ck];
    const buf = getBuf(varName, key);
    if (!buf) return null;
    const uri = bufToUri(buf, it.mime && it.mime.indexOf('image/') === 0 ? it.mime : 'application/octet-stream');
    L.uris[ck] = uri;
    return uri;
  }
})(window.NC = window.NC || {});

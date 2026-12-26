/* 星城长沙 3D — 二进制资源加载器
 * 把原先内联在 JS 里的 base64 模型/贴图改为独立 .bin 包 + manifest，
 * 并发下载、按字节进度、超时重试；file:// 下自动回退旧内联包，保证双击可用。 */
(function (NC) {
  'use strict';

  const binDir = 'assets/bin/';
  const LEGACY = [
    'assets/cc0-data.js', 'assets/hdri-data.js', 'assets/models3d-data.js',
    'assets/rb-data.js', 'assets/rpm-data.js', 'assets/props-data.js',
  ];
  const L = NC.Loader = {
    ready: false, legacy: false, manifest: null, meta: null,
    buffers: {}, uris: {}, loadedBytes: 0, totalBytes: 0,
    load: loadAll, buf: getBuf, uri: getUri,
  };
  const byVar = {};   // varName -> { pathKey: item }

  function b64ToBuf(s) {
    const bin = atob(s), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function bufToUri(buf, mime) {
    return URL.createObjectURL(new Blob([buf], { type: mime || 'application/octet-stream' }));
  }
  function setPath(root, keys, val) {
    let o = root;
    for (let i = 0; i < keys.length - 1; i++) {
      const k = keys[i];
      if (!o[k]) o[k] = {};
      o = o[k];
    }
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
  function fetchJSON(url) {
    return fetchRetry(url, 'json', 3);
  }
  function fetchRetry(url, mode, tries) {
    return new Promise(function (res, rej) {
      let left = tries || 3;
      function attempt() {
        const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctl ? setTimeout(function () { ctl.abort(); }, 30000) : null;
        fetch(url, ctl ? { signal: ctl.signal } : undefined)
          .then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
            if (mode === 'json') return r.json();
            if (!r.body) return r.arrayBuffer();
            // 按流读取，实时回报下载字节
            const total = +(r.headers.get('content-length') || 0);
            const reader = r.body.getReader();
            const parts = [];
            function pump() {
              return reader.read().then(function (d) {
                if (d.done) {
                  let len = 0;
                  for (let i = 0; i < parts.length; i++) len += parts[i].length;
                  const out = new Uint8Array(len);
                  let off = 0;
                  for (let i = 0; i < parts.length; i++) { out.set(parts[i], off); off += parts[i].length; }
                  return out.buffer;
                }
                parts.push(d.value);
                if (!L._pkgLoaded) L._pkgLoaded = {};
                L._pkgLoaded[url] = (L._pkgLoaded[url] || 0) + d.value.length;
                L.loadedBytes = 0;
                for (const k in L._pkgLoaded) L.loadedBytes += L._pkgLoaded[k];
                if (L.totalBytes) L.emit(L.loadedBytes / L.totalBytes);
                return pump();
              });
            }
            const raw = pump();
            if (mode === 'bin') {
              return raw.then(function (gz) {
                return new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
              });
            }
            return raw;
          })
          .then(function (data) { if (timer) clearTimeout(timer); res(data); })
          .catch(function (e) {
            if (timer) clearTimeout(timer);
            if (--left > 0) { attempt(); return; }
            rej(e);
          });
      }
      attempt();
    });
  }

  L.emit = function (p) {
    if (L.onProgress) {
      try { L.onProgress(Math.max(0, Math.min(1, p))); } catch (e) {}
    }
  };

  function loadLegacy(onProgress) {
    L.legacy = true;
    let done = 0;
    return Promise.all(LEGACY.map(function (src) {
      return loadScript(src).catch(function () {}).then(function () {
        done++;
        if (onProgress) onProgress(done / LEGACY.length);
      });
    })).then(function () {
      assembleLegacy();
      L.ready = true;
      return L;
    });
  }
  function assembleLegacy() {
    const map = {
      NC_RB: 'window.NC_RB', NC_RPM: 'window.NC_RPM', NC_M3D: 'window.NC_M3D',
      NC_CC0: 'window.NC_CC0', NC_HDRI_ENV: 'window.NC_HDRI_ENV',
      NC_PROPS: 'window.NC_PROPS', NC_TREE_TEX: 'window.NC_TREE_TEX',
    };
    for (const k in map) {
      const v = window[k];
      if (!v) continue;
      byVar[k] = v;
    }
  }
  function legacyBuf(varName, key) {
    const v = getPath(byVar[varName] || window[varName], key ? key.split('/') : []);
    if (typeof v !== 'string') return v || null;
    if (v.indexOf('data:') === 0) return b64ToBuf(v.split(',', 1)[1]);
    return b64ToBuf(v);
  }

  function assemble() {
    // 组装为原 window.NC_* 结构：GLB 值为 ArrayBuffer，贴图/HDRI 值为 blob URL；未下载的条目跳过
    function buildObj(node, keys, varName) {
      if (!node || typeof node !== 'object') return null;
      if (node.off !== undefined) {
        const isUri = node.kind === 'datauri' || varName === 'NC_HDRI_ENV' || varName === 'NC_CC0' || varName === 'NC_TREE_TEX';
        return isUri ? getUri(varName, keys.join('/')) : getBuf(varName, keys.join('/'));
      }
      const out = {};
      for (const k in node) {
        const v = buildObj(node[k], keys.concat(k), varName);
        if (v !== undefined && v !== null) out[k] = v;
      }
      return out;
    }
    for (const varName in byVar) {
      const root = buildObj(byVar[varName], [], varName) || {};
      if (L.meta && L.meta[varName + '/anims']) root.anims = L.meta[varName + '/anims'];
      // 保留已有 anims（避免组装覆盖）
      if (!root.anims && window[varName] && window[varName].anims) root.anims = window[varName].anims;
      window[varName] = root;
    }
  }
  function fetchPkgs(tier, onProgress) {
    const pkgs = L.manifest.pkgs || {};
    const names = Object.keys(pkgs).filter(function (p) { return (pkgs[p].tier || 0) === tier && !L.buffers[p]; });
    L.totalBytes = 0;
    for (const n of names) L.totalBytes += pkgs[n].bytes;
    L.loadedBytes = 0;
    L._pkgLoaded = {};
    if (onProgress) L.onProgress = onProgress;
    return Promise.all(names.map(function (pkg) {
      return fetchRetry(pkgs[pkg].file, 'bin', 3).then(function (buf) {
        L.buffers[pkg] = buf;
        L.emit(1);
      });
    }));
  }
  function loadAll(onProgress) {
    if (L.ready) return Promise.resolve(L);
    L.onProgress = onProgress || null;
    if (location.protocol === 'file:' || typeof DecompressionStream === 'undefined') return loadLegacy(onProgress);
    return Promise.all([fetchJSON(binDir + 'manifest.json'), fetchJSON(binDir + 'meta.json')])
      .then(function (r) {
        L.manifest = r[0]; L.meta = r[1];
        const items = r[0].items || {};
        for (const k in items) {
          const it = items[k];
          if (!byVar[it.var]) byVar[it.var] = {};
          setPath(byVar[it.var], it.path, it);
        }
        return fetchPkgs(0, onProgress);
      })
      .then(function () {
        assemble();
        L.ready = true;
        if (L.onProgress) L.onProgress(1);
        return L;
      });
  }
  // 第二阶段：进游戏后后台拉取其余角色与 HDRI，就绪后回调 onRest
  L.loadRest = function (onProgress) {
    if (L.legacy || !L.manifest) { if (L.onRest) L.onRest(); return Promise.resolve(L); }
    if (L._restPromise) return L._restPromise;
    L._restPromise = fetchPkgs(1, onProgress).then(function () {
      assemble();
      L.restDone = true;
      if (L.onRest) L.onRest();
      return L;
    }).catch(function (e) { console.warn('rest packages failed', e); return L; });
    return L._restPromise;
  };

  function findItem(varName, key) {
    if (L.legacy) return null;
    const obj = getPath(byVar[varName], key ? key.split('/') : []);
    return obj && obj.off !== undefined ? obj : null;
  }
  function getBuf(varName, key) {
    if (L.legacy) return legacyBuf(varName, key);
    const it = findItem(varName, key);
    if (!it) return null;
    const cacheKey = varName + '/' + (key || '');
    if (!L._bufCache) L._bufCache = {};
    if (L._bufCache[cacheKey]) return L._bufCache[cacheKey];
    const src = L.buffers[it.pkg];
    if (!src) return null;
    const out = src.slice(it.off, it.off + it.len);
    L._bufCache[cacheKey] = out;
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
    const cacheKey = varName + '/' + (key || '');
    if (L.uris[cacheKey]) return L.uris[cacheKey];
    const buf = getBuf(varName, key);
    if (!buf) return null;
    const uri = bufToUri(buf, it.mime && it.mime.indexOf('image/') === 0 ? it.mime : 'application/octet-stream');
    L.uris[cacheKey] = uri;
    return uri;
  }
})(window.NC = window.NC || {});

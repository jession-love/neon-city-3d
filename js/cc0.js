/* 星城 3D — CC0 写实材质加载（Poly Haven / ambientCG，公有领域）
 * 贴图内联在 assets/cc0-data.js 的 data URI 中，兼容 file:// 与 https://，无跨域问题。 */
(function (NC) {
  'use strict';
  const C = NC.CC0 = { ready: false, tex: {} };
  const loader = new THREE.TextureLoader();

  function loadOne(uri, isColor, repeat) {
    return new Promise(function (res) {
      loader.load(uri, function (t) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.encoding = isColor ? THREE.sRGBEncoding : THREE.LinearEncoding;
        t.anisotropy = 16;
        if (repeat) t.repeat.set(repeat, repeat);
        res(t);
      }, undefined, function () { res(null); });
    });
  }

  C.load = function () {
    const D = window.NC_CC0;
    if (!D) { C.ready = true; return Promise.resolve(C); }
    const jobs = [];
    const isColor = function (k) { return /_diff$/.test(k); };
    for (const k in D) jobs.push(loadOne(D[k], isColor(k), 1).then(function (t) { C.tex[k] = t; }));
    return Promise.all(jobs).then(function () { C.ready = true; return C; });
  };

  C.get = function (k) { return C.tex[k] || null; };
})(window.NC = window.NC || {});

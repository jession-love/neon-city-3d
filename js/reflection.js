/* 星城 3D — 湿路面 / 广场 / 江面平面镜面反射（雨天雨后 + 夜间江景）
 * 镜像相机把场景渲染到半分辨率 RT，路面与水面着色器按世界坐标投影采样，
 * 依菲涅尔 + 湿度/夜色 + 波纹扰动混合，倒映建筑、车与霓虹。
 * 晴天白天不触发镜像渲染，避免额外全场景绘制开销。 */
(function (NC) {
  'use strict';
  const R = NC.Reflection = { enabled: false, strength: 0, waterK: 0 };
  let renderer, scene, camera, mirrorCam, rt;
  let W = 2, H = 2, scale = 0.5, baseScale = 0.5, lastWet = 0, time = 0;
  let riverZone = false, frame = 0;
  const hideMeshes = [];
  const injected = new Set();
  const uniforms = {
    uRefl: { value: null },
    uTexMat: { value: new THREE.Matrix4() },
    uWet: { value: 0 },
    uWaterK: { value: 0 },
    uDistort: { value: 0.004 },
    uFade: { value: 260 },
    uTime: { value: 0 },
    uCloudSh: { value: 0 },
  };
  const normal = new THREE.Vector3(0, 1, 0);
  const plane = new THREE.Vector3(0, 0.05, 0);
  const bias = new THREE.Matrix4().set(
    0.5, 0, 0, 0.5,
    0, 0.5, 0, 0.5,
    0, 0, 0.5, 0.5,
    0, 0, 0, 1
  );
  const _view = new THREE.Vector3(), _rot = new THREE.Matrix4(), _look = new THREE.Vector3(), _tgt = new THREE.Vector3();

  function makeRT(w, h) {
    if (rt) rt.dispose();
    rt = new THREE.WebGLRenderTarget(Math.max(2, Math.floor(w * scale)), Math.max(2, Math.floor(h * scale)), {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat,
      type: THREE.HalfFloatType, stencilBuffer: false, depthBuffer: true,
    });
    rt.texture.encoding = THREE.LinearEncoding;
    uniforms.uRefl.value = rt.texture;
  }

  // opts: { k: 反射强度系数, water: 是否为水面 }
  function inject(mat, opts) {
    if (!mat || injected.has(mat)) return;
    injected.add(mat);
    const o = opts || {};
    const k = (typeof o.k === 'number') ? o.k : 1.0;
    const water = !!o.water;
    const waveAmp = water ? '2.1' : '0.9';
    const kExpr = water ? 'uWaterK' : 'uWet';
    const fresBase = water ? '0.52' : '0.30';
    const fresRange = water ? '0.48' : '0.55';
    const gain = water ? '1.30' : '1.15';
    mat.userData._reflInjected = true;
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.uRefl = uniforms.uRefl;
      sh.uniforms.uTexMat = uniforms.uTexMat;
      sh.uniforms.uWet = uniforms.uWet;
      sh.uniforms.uWaterK = uniforms.uWaterK;
      sh.uniforms.uDistort = uniforms.uDistort;
      sh.uniforms.uFade = uniforms.uFade;
      sh.uniforms.uTime = uniforms.uTime;
      sh.uniforms.uCloudSh = uniforms.uCloudSh;
      sh.vertexShader = sh.vertexShader
        .replace('void main() {', 'varying vec3 vReflW;\nvoid main() {')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vReflW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'uniform sampler2D uRefl; uniform mat4 uTexMat; uniform float uWet, uWaterK, uDistort, uFade, uTime, uCloudSh;\nvarying vec3 vReflW;\nvoid main() {')
        .replace('#include <output_fragment>', [
          '{',
          '  float baseK = ' + kExpr + ' * ' + k.toFixed(3) + ';',
          '  if (baseK > 0.01) {',
          '    vec4 pr = uTexMat * vec4(vReflW, 1.0);',
          '    vec2 suv = pr.xy / max(0.0001, pr.w);',
          '    // 世界坐标双频正弦扰动：把倒影打碎成波光，水面幅度大、湿路面幅度小',
          '    vec2 rip = vec2(',
          '      sin(vReflW.x * 0.72 + uTime * 1.6) + 0.6 * sin(vReflW.z * 1.37 - uTime * 2.1),',
          '      cos(vReflW.z * 0.68 + uTime * 1.3) + 0.6 * cos(vReflW.x * 1.19 + uTime * 1.8)',
          '    ) * uDistort * ' + waveAmp + ' * (0.45 + 0.55 * baseK);',
          '    suv += rip;',
          '    if (suv.x > 0.002 && suv.x < 0.998 && suv.y > 0.002 && suv.y < 0.998) {',
          '      vec3 refl = texture2D(uRefl, suv).rgb;',
          '      float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);',
          '      float dist = -vViewPosition.z;',
          '      float fade = 1.0 - smoothstep(40.0, ' + (water ? '520.0' : 'uFade') + ', dist);',
          '      float kk = baseK * (' + fresBase + ' + ' + fresRange + ' * fres) * fade;',
          '      // 镜面反射只叠加比底材更亮的成分（霓虹、亮窗、天光），保留原有纹理',
          '      vec3 add = max(refl * 0.88 - outgoingLight, vec3(0.0));',
          '      outgoingLight += add * clamp(kk, 0.0, 0.85) * ' + gain + ';',
          '    }',
          '  }',
          '}',
          '// 地面云影：世界坐标双频云噪声随时间缓慢漂移，压暗地面/铺装/水面',
          'if (uCloudSh > 0.001) {',
          '  vec2 cp = vReflW.xz * 0.0052 + vec2(uTime * 0.045, uTime * 0.022);',
          '  float c1 = sin(cp.x * 2.1 + sin(cp.y * 1.7) * 1.3) * 0.5 + 0.5;',
          '  float c2 = sin(cp.y * 2.7 - cp.x * 0.9 + 1.3) * 0.5 + 0.5;',
          '  float cn = smoothstep(0.30, 0.86, c1 * 0.6 + c2 * 0.4);',
          '  outgoingLight *= 1.0 - uCloudSh * cn;',
          '}',
          '#include <output_fragment>',
        ].join('\n'));
    };
    mat.needsUpdate = true;
  }

  R.attach = function (r, s, c, WORLD) {
    renderer = r; scene = s; camera = c;
    hideMeshes.length = 0;
    injected.clear();
    if (NC._waterMat) inject(NC._waterMat, { k: 1.0, water: true });
    if (NC._puddleMat) inject(NC._puddleMat, { k: 1.4 });
    const addMesh = function (m, k, skipInject) {
      if (!m) return;
      hideMeshes.push(m);
      if (!skipInject) inject(m.material, { k: k });
    };
    if (WORLD) {
      addMesh(WORLD.roadMesh, 1.0);
      const list = WORLD.wetReflectMeshes || [];
      for (let i = 0; i < list.length; i++) addMesh(list[i], 0.62);
      addMesh(WORLD.waterMesh, 1.0, true);
    }
    makeRT(innerWidth, innerHeight);
    R.enabled = true;
    R.setSize(innerWidth, innerHeight);
  };

  R.setSize = function (w, h) {
    W = Math.max(2, w); H = Math.max(2, h);
    if (!rt) return;
    rt.setSize(Math.max(2, Math.floor(W * scale)), Math.max(2, Math.floor(H * scale)));
  };

  function applyScale() {
    const s = riverZone ? Math.min(baseScale, 0.34) : baseScale;
    if (Math.abs(s - scale) < 0.001) return;
    scale = s;
    if (scale > 0) R.setSize(W, H);
  }
  R.setQuality = function (q) {
    baseScale = q === 'low' ? 0 : q === 'mid' ? 0.38 : 0.5;
    scale = baseScale;
    R.enabled = scale > 0;
    if (R.enabled) applyScale();
  };
  // 江景开阔区：镜像 RT 降采样 + 隔帧更新，倒影带波纹扰动，肉眼几乎无差异
  R.setZone = function (on) {
    riverZone = !!on;
    if (R.enabled) applyScale();
  };
  // 白天云量 → 地面云影强度（0 关闭；夜间由 Env 传 0）
  R.setCloud = function (k) { uniforms.uCloudSh.value = k || 0; };

  R.update = function (wet) {
    lastWet = wet || 0;
    uniforms.uWet.value = lastWet;
    uniforms.uDistort.value = 0.0025 + 0.005 * lastWet;
    time += 0.016;
    uniforms.uTime.value = time;
    // 江面夜景倒影：夜间渐强，雨天叠加；白天晴天为 0，不额外渲染
    const night = NC.Env ? NC.Env.night : 0;
    R.waterK = night > 0.15 ? Math.min(0.62, 0.12 + 0.40 * night + 0.14 * lastWet) : 0;
    uniforms.uWaterK.value = R.waterK;
    R.strength = Math.max(lastWet, R.waterK);
    if (!R.enabled || (lastWet < 0.02 && R.waterK < 0.02) || !renderer || !camera || !scene) return;
    if (riverZone && (++frame & 1)) return;
    const cw = camera.matrixWorld;
    _view.setFromMatrixPosition(cw);
    _rot.extractRotation(cw);
    _look.set(0, 0, -1).applyMatrix4(_rot).add(_view);
    _view.subVectors(plane, _view).reflect(normal).negate().add(plane);
    _tgt.subVectors(plane, _look).reflect(normal).negate().add(plane);
    mirrorCam = mirrorCam || new THREE.PerspectiveCamera();
    mirrorCam.position.copy(_view);
    mirrorCam.up.set(0, 1, 0).applyMatrix4(_rot).reflect(normal);
    mirrorCam.lookAt(_tgt);
    mirrorCam.fov = camera.fov; mirrorCam.aspect = camera.aspect;
    mirrorCam.near = camera.near; mirrorCam.far = camera.far;
    mirrorCam.updateProjectionMatrix();
    mirrorCam.updateMatrixWorld(true);
    uniforms.uTexMat.value.copy(bias).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);
    const vis = [];
    for (let i = 0; i < hideMeshes.length; i++) { vis.push(hideMeshes[i].visible); hideMeshes[i].visible = false; }
    const prevTarget = renderer.getRenderTarget();
    // 只关闭阴影贴图重绘，不改 shadowMap.enabled：否则每帧主/镜像相机交替会触发两套着色器程序反复编译
    const prevAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, mirrorCam);
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevAuto;
    for (let i = 0; i < hideMeshes.length; i++) hideMeshes[i].visible = vis[i];
  };
})(window.NC = window.NC || {});

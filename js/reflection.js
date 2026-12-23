/* 星城 3D — 湿路面平面镜面反射（雨天/雨后）
 * 镜像相机把场景渲染到半分辨率 RT，路面着色器按世界坐标投影采样，
 * 依菲涅尔 + 湿度 + 法线扰动混合，倒映建筑、车与霓虹。 */
(function (NC) {
  'use strict';
  const R = NC.Reflection = { enabled: false, strength: 0 };
  let renderer, scene, camera, mirrorCam, rt, roadMesh;
  let W = 2, H = 2, scale = 0.5, lastWet = 0;
  const uniforms = {
    uRefl: { value: null },
    uTexMat: { value: new THREE.Matrix4() },
    uWet: { value: 0 },
    uDistort: { value: 0.004 },
    uFade: { value: 260 },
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

  function inject(mat) {
    if (!mat || mat.userData._reflInjected) return;
    mat.userData._reflInjected = true;
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.uRefl = uniforms.uRefl;
      sh.uniforms.uTexMat = uniforms.uTexMat;
      sh.uniforms.uWet = uniforms.uWet;
      sh.uniforms.uDistort = uniforms.uDistort;
      sh.uniforms.uFade = uniforms.uFade;
      sh.vertexShader = sh.vertexShader
        .replace('void main() {', 'varying vec3 vReflW;\nvoid main() {')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vReflW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'uniform sampler2D uRefl; uniform mat4 uTexMat; uniform float uWet, uDistort, uFade;\nvarying vec3 vReflW;\nvoid main() {')
        .replace('#include <output_fragment>', [
          'if (uWet > 0.01) {',
          '  vec4 pr = uTexMat * vec4(vReflW, 1.0);',
          '  vec2 suv = pr.xy / max(0.0001, pr.w);',
          '  vec2 rip = vec2(normal.x, normal.z) * uDistort * uWet;',
          '  suv += rip;',
          '  if (suv.x > 0.002 && suv.x < 0.998 && suv.y > 0.002 && suv.y < 0.998) {',
          '    vec3 refl = texture2D(uRefl, suv).rgb;',
          '    float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);',
          '    float dist = -vViewPosition.z;',
          '    float fade = 1.0 - smoothstep(40.0, uFade, dist);',
          '    float k = uWet * (0.30 + 0.55 * fres) * fade;',
          '    // 镜面反射只叠加比湿路面更亮的成分（霓虹、亮窗、天光），保留沥青本色与纹理',
          '    vec3 add = max(refl * 0.88 - outgoingLight, vec3(0.0));',
          '    outgoingLight += add * clamp(k, 0.0, 0.85) * 1.15;',
          '  }',
          '}',
          '#include <output_fragment>',
        ].join('\n'));
    };
    mat.needsUpdate = true;
  }

  R.attach = function (r, s, c, WORLD) {
    renderer = r; scene = s; camera = c;
    roadMesh = WORLD && WORLD.roadMesh;
    makeRT(innerWidth, innerHeight);
    inject(roadMesh && roadMesh.material);
    R.enabled = true;
    R.setSize(innerWidth, innerHeight);
  };

  R.setSize = function (w, h) {
    W = Math.max(2, w); H = Math.max(2, h);
    if (!rt) return;
    rt.setSize(Math.max(2, Math.floor(W * scale)), Math.max(2, Math.floor(H * scale)));
  };

  R.setQuality = function (q) {
    scale = q === 'low' ? 0 : q === 'mid' ? 0.38 : 0.5;
    R.enabled = scale > 0;
    if (scale > 0) R.setSize(W, H);
  };

  R.update = function (wet) {
    lastWet = wet || 0;
    uniforms.uWet.value = lastWet;
    uniforms.uDistort.value = 0.0025 + 0.005 * lastWet;
    R.strength = lastWet;
    if (!R.enabled || lastWet < 0.02 || !renderer || !camera || !scene) return;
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
    const vis = roadMesh ? roadMesh.visible : false;
    if (roadMesh) roadMesh.visible = false;
    const prevTarget = renderer.getRenderTarget();
    const prevShadow = renderer.shadowMap.enabled;
    renderer.shadowMap.enabled = false;
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, mirrorCam);
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.enabled = prevShadow;
    if (roadMesh) roadMesh.visible = vis;
  };
})(window.NC = window.NC || {});

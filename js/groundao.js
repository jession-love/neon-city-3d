/* 星城长沙 3D — 建筑墙根接触 AO（四期）
 * 给每栋建筑外轮廓铺设一圈软接地暗部（单次 InstancedBufferGeometry 绘制调用），
 * 消除“建筑浮在光亮人行道贴图上”的割裂感，增强墙根与地面的接触体积感。
 */
(function (NC) {
  'use strict';
  let mesh = null, count = 0;

  function build(scene, W) {
    if (mesh || !scene || !W || !W.aabbs) return null;
    const list = [];
    const A = W.aabbs;
    for (let i = 0; i < A.length && list.length < 32000; i++) {
      const a = A[i];
      const w = a.x1 - a.x0, d = a.z1 - a.z0;
      if (w < 2.5 || d < 2.5 || w > 95 || d > 95 || (a.h !== undefined && a.h < 3)) continue;
      const cx = (a.x0 + a.x1) * 0.5, cz = (a.z0 + a.z1) * 0.5;
      if (NC.inWater && NC.inWater(cx, cz)) continue;
      list.push([cx, cz, w * 0.5, d * 0.5]);
    }
    if (!list.length) return null;

    const base = new THREE.PlaneGeometry(2, 2, 1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute('position', base.attributes.position);
    const rects = new Float32Array(list.length * 4);
    for (let i = 0; i < list.length; i++) {
      rects[i * 4] = list[i][0]; rects[i * 4 + 1] = list[i][1]; rects[i * 4 + 2] = list[i][2]; rects[i * 4 + 3] = list[i][3];
    }
    geo.setAttribute('aRect', new THREE.InstancedBufferAttribute(rects, 4));
    geo.instanceCount = list.length;

    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      uniforms: { uY: { value: 0.084 } },
      vertexShader: [
        'attribute vec4 aRect;',
        'uniform float uY;',
        'varying vec2 vLocal; varying vec2 vHalf;',
        'void main(){',
        '  vLocal = position.xy;',
        '  vHalf = aRect.zw;',
        '  vec3 wp = vec3(aRect.x + position.x * (aRect.z + 3.0), uY, aRect.y + position.y * (aRect.w + 3.0));',
        '  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);',
        '}',
      ].join('\n'),
      fragmentShader: [
        'varying vec2 vLocal; varying vec2 vHalf;',
        'void main(){',
        '  vec2 p = abs(vLocal) * (vHalf + 3.0);',
        '  vec2 d2 = max(p - vHalf, 0.0);',
        '  float d = length(d2);',
        '  float soft = exp(-d * 1.15) * 0.52;',
        '  float core = exp(-d * 3.6) * 0.22;',
        '  float a = (soft + core) * (1.0 - smoothstep(1.6, 2.8, d));',
        '  a = min(a, 0.72);',
        '  if (a < 0.004) discard;',
        '  gl_FragColor = vec4(0.015, 0.02, 0.035, a);',
        '}',
      ].join('\n'),
    });
    mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 2;
    mesh.layers.set(2);
    scene.add(mesh);
    count = list.length;
    return mesh;
  }

  NC.GroundAO = { build: build, stats: function () { return { quads: count }; } };
})(window.NC = window.NC || {});

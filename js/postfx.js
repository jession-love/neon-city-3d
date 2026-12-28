/* NEON CITY 3D — 后处理管线：线性 HDR 渲染 + 泛光 + 电影调色 + 暗角/颗粒/色散 + FXAA */
(function (NC) {
  'use strict';

  const GradeShader = {
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uExp: { value: 0.98 },
      uVig: { value: 0.26 },
      uGrain: { value: 0.005 },
      uCA: { value: 0.0005 },
      uSat: { value: 1.08 },
      uCon: { value: 1.06 },
      uSharp: { value: 0.42 },
      uTexel: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'uniform sampler2D tDiffuse; uniform float uTime, uExp, uVig, uGrain, uCA, uSat, uCon, uSharp; uniform vec2 uTexel;',
      'varying vec2 vUv;',
      'vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }',
      'vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }',
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
      'void main(){',
      '  vec2 d = vUv - 0.5;',
      '  float r2 = dot(d, d);',
      '  vec2 off = d * r2 * uCA;',
      '  vec3 c;',
      '  c.r = texture2D(tDiffuse, vUv + off).r;',
      '  c.g = texture2D(tDiffuse, vUv).g;',
      '  c.b = texture2D(tDiffuse, vUv - off).b;',
      '  c *= uExp;',
      '  // 轻量 5 点锐化（unsharp mask）：增强招牌、路牌、砖纹与窗框边缘清晰度，抑制过冲',
      '  if (uSharp > 0.001) {',
      '    vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb * uExp;',
      '    vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb * uExp;',
      '    vec3 e = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb * uExp;',
      '    vec3 w = texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb * uExp;',
      '    vec3 blur = (n + s + e + w) * 0.25;',
      '    c += clamp((c - blur) * uSharp, vec3(-0.18), vec3(0.18));',
      '    c = max(c, vec3(0.0));',
      '  }',
      '  c = aces(c);',
      '  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));',
      '  vec3 shadowTint = vec3(0.96, 1.00, 1.05);',
      '  vec3 highTint = vec3(1.04, 1.00, 0.96);',
      '  c *= mix(shadowTint, highTint, smoothstep(0.05, 0.75, l));',
      '  c = mix(vec3(l), c, uSat);',
      '  c = (c - 0.5) * uCon + 0.5;',
      '  // 轻量局部对比增强（clarity）：强化建筑边缘与接触立体感，无额外渲染开销',
      '  vec3 bx = (texture2D(tDiffuse, vUv + vec2(uTexel.x * 2.0, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(uTexel.x * 2.0, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y * 2.0)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y * 2.0)).rgb) * 0.25;',
      '  c += clamp((c - bx) * 0.14, vec3(-0.06), vec3(0.06));',
      '  float v = smoothstep(0.35, 0.95, length(d * vec2(1.0, 0.82)) * 1.25);',
      '  c *= 1.0 - uVig * v;',
      '  float g = hash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 97.0) - 0.5;',
      '  c += g * uGrain * (0.25 + 0.75 * (1.0 - l));',
      '  gl_FragColor = vec4(toSRGB(clamp(c, 0.0, 1.0)), 1.0);',
      '}',
    ].join('\n'),
  };

  const Q = {
    bloom: true, bloomStrength: 0.30, bloomRadius: 0.42, bloomThreshold: 0.98,
    fxaa: true, smaa: true, exposure: 0.98, vignette: 0.26, grain: 0.005, ca: 0.0005, sat: 1.08, con: 1.06,
    sharp: 0.42, pixelCap: 2.0,
  };

  let renderer, scene, camera, composer, bloomPass, gradePass, fxaaPass, smaaPass, rt;
  let ready = false, time = 0, W = 2, H = 2;

  function init(r, s, c) {
    renderer = r; scene = s; camera = c;
    if (!THREE.EffectComposer || !THREE.RenderPass || !THREE.ShaderPass || !THREE.UnrealBloomPass || !THREE.FXAAShader) {
      console.warn('PostFX: composer scripts missing, fallback to direct render');
      return;
    }
    try {
      W = Math.max(2, innerWidth); H = Math.max(2, innerHeight);
      const pr = Math.min(renderer.getPixelRatio(), Q.pixelCap);
      rt = new THREE.WebGLRenderTarget(Math.floor(W * pr), Math.floor(H * pr), {
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat,
        type: THREE.HalfFloatType, stencilBuffer: false,
      });
      rt.texture.encoding = THREE.LinearEncoding;
      composer = new THREE.EffectComposer(renderer, rt);
      composer.setPixelRatio(pr);
      composer.setSize(W, H);
      composer.addPass(new THREE.RenderPass(scene, camera));
      bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(W * pr * 0.55, H * pr * 0.55), Q.bloomStrength, Q.bloomRadius, Q.bloomThreshold);
      bloomPass.enabled = Q.bloom;
      composer.addPass(bloomPass);
      gradePass = new THREE.ShaderPass(GradeShader);
      gradePass.uniforms.uExp.value = Q.exposure;
      gradePass.uniforms.uVig.value = Q.vignette;
      gradePass.uniforms.uGrain.value = Q.grain;
      gradePass.uniforms.uCA.value = Q.ca;
      gradePass.uniforms.uSat.value = Q.sat;
      gradePass.uniforms.uCon.value = Q.con;
      gradePass.uniforms.uSharp.value = Q.sharp;
      gradePass.uniforms.uTexel.value.set(1 / Math.floor(W * pr), 1 / Math.floor(H * pr));
      composer.addPass(gradePass);
      if (THREE.SMAAPass) {
        smaaPass = new THREE.SMAAPass(Math.floor(W * pr), Math.floor(H * pr));
        smaaPass.enabled = Q.smaa;
        composer.addPass(smaaPass);
      }
      fxaaPass = new THREE.ShaderPass(THREE.FXAAShader);
      fxaaPass.material.uniforms.resolution.value.set(1 / Math.floor(W * pr), 1 / Math.floor(H * pr));
      fxaaPass.enabled = Q.fxaa && !smaaPass;
      composer.addPass(fxaaPass);
      // 线性 HDR 管线：材质不做色调映射和编码，统一由 GradePass 做 ACES + sRGB
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.outputEncoding = THREE.LinearEncoding;
      ready = true;
      NC.PostFX.enabled = true;
    } catch (e) {
      console.warn('PostFX init failed', e);
      ready = false; NC.PostFX.enabled = false;
      try { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputEncoding = THREE.sRGBEncoding; } catch (e2) {}
    }
  }

  function setSize(w, h) {
    W = Math.max(2, w); H = Math.max(2, h);
    if (!ready) return;
    const pr = Math.min(renderer.getPixelRatio(), Q.pixelCap);
    composer.setPixelRatio(pr);
    composer.setSize(W, H);
    if (gradePass) gradePass.uniforms.uTexel.value.set(1 / Math.floor(W * pr), 1 / Math.floor(H * pr));
    if (fxaaPass) fxaaPass.material.uniforms.resolution.value.set(1 / Math.floor(W * pr), 1 / Math.floor(H * pr));
    if (smaaPass) smaaPass.setSize(Math.floor(W * pr), Math.floor(H * pr));
    if (bloomPass) bloomPass.setSize(Math.floor(W * pr * 0.55), Math.floor(H * pr * 0.55));
  }

  function render(dt) {
    if (!ready) { renderer.render(scene, camera); return; }
    time += (dt || 0.016);
    gradePass.uniforms.uTime.value = time;
    composer.render(dt || 0.016);
  }

  function setQuality(q) {
    if (!ready) return;
    if (q === 'low') {
      bloomPass.enabled = false; if (smaaPass) smaaPass.enabled = false;
      // 低画质档保留轻量 FXAA，原生 MSAA 已关闭，避免完全无抗锯齿
      if (fxaaPass) fxaaPass.enabled = true;
      gradePass.uniforms.uSharp.value = 0; composer.setPixelRatio(Math.min(renderer.getPixelRatio(), 1));
    } else if (q === 'mid') {
      bloomPass.enabled = true; if (smaaPass) smaaPass.enabled = true; if (fxaaPass) fxaaPass.enabled = !smaaPass;
      gradePass.uniforms.uSharp.value = Q.sharp * 0.7; composer.setPixelRatio(Math.min(renderer.getPixelRatio(), 1.35));
      bloomPass.strength = Q.bloomStrength * 0.85;
    } else {
      bloomPass.enabled = true; if (smaaPass) smaaPass.enabled = true; if (fxaaPass) fxaaPass.enabled = !smaaPass;
      gradePass.uniforms.uSharp.value = Q.sharp; composer.setPixelRatio(Math.min(renderer.getPixelRatio(), Q.pixelCap));
      bloomPass.strength = Q.bloomStrength;
    }
    setSize(W, H);
  }

  function setExposure(v) {
    Q.exposure = v;
    if (gradePass) gradePass.uniforms.uExp.value = v;
    if (renderer) renderer.toneMappingExposure = v;
  }
  function setSat(v) {
    Q.sat = v;
    if (gradePass) gradePass.uniforms.uSat.value = v;
  }
  NC.PostFX = { enabled: false, Q: Q, init: init, render: render, setSize: setSize, setQuality: setQuality, setExposure: setExposure, setSat: setSat, get bloomPass() { return bloomPass; } };
})(window.NC = window.NC || {});

/* 星城 3D — 街景生态模块（雨天雨伞 / 夜间烟花） */
(function (NC) {
  'use strict';
  let G, NCref, notify;
  let umbT = 0, fwT = 35;
  function syncUmbrellas() {
    const wet = NCref.Env && NCref.Env.S && NCref.Env.S.cur && NCref.Env.S.cur.wet > 0.4;
    for (const p of G.peds) {
      if (p.dead || !p.setUmbrella) continue;
      const want = wet && p.umbWant && !p.isCop && !p.mil && !p.gang && !p.homie && !p.story;
      p.setUmbrella(want);
    }
  }
  function updateStreetLife(dt) {
    umbT -= dt;
    if (umbT <= 0) { umbT = 2.0; syncUmbrellas(); }
    if (G.state === 'play' && NCref.Env && NCref.Env.night > 0.55 && NCref.Fireworks) {
      fwT -= dt;
      if (fwT <= 0) {
        fwT = 110 + Math.random() * 60;
        if (NCref.Fireworks.trigger(42, false)) notify('橘子洲夜空绽放烟花！', '#ffe08a');
      }
    }
  }
  NC.StreetLife = {
    init: function (api) { G = api.G; NCref = api.NC; notify = api.notify; },
    syncUmbrellas: syncUmbrellas, update: updateStreetLife,
  };
})(window.NC);

// ============================================================
//  sprites.js — the people and creatures of Resonance, painted as
//  jointed paper puppets and animated procedurally.
//
//  Every figure is drawn from tapered painted limbs, cloth, hair and
//  steel. Walk, run, guard, strike, cast, stagger and die are poses
//  computed here, blended by the actor's state, so nothing depends on
//  a sprite sheet and every traveller can wear their own colours.
// ============================================================
'use strict';

RES.SPRITES = (function () {
  const P = RES.PAINT;
  const { lerp, clamp, shade, rgba } = P;
  // rgba() takes a hex string; shade() returns rgb(), so shading inside rgba()
  // silently paints black. tint() keeps the shade and the alpha.
  const tint = (hex, amt, a) => {
    const c = shade(hex, amt).match(/\d+/g);
    return c ? 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')' : hex;
  };
  const TAU = Math.PI * 2;
  const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const easeOut = t => 1 - Math.pow(1 - t, 3);

  function limb(g, x1, y1, x2, y2, w1, w2, col, outline) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    g.beginPath();
    g.moveTo(x1 + nx * w1, y1 + ny * w1);
    g.quadraticCurveTo(x1 + dx * .45 + nx * (w1 + w2) * .62, y1 + dy * .45 + ny * (w1 + w2) * .62, x2 + nx * w2, y2 + ny * w2);
    g.lineTo(x2 - nx * w2, y2 - ny * w2);
    g.quadraticCurveTo(x1 + dx * .45 - nx * (w1 + w2) * .62, y1 + dy * .45 - ny * (w1 + w2) * .62, x1 - nx * w1, y1 - ny * w1);
    g.closePath();
    const grd = g.createLinearGradient(x1 + nx * w1, y1 + ny * w1, x1 - nx * w1, y1 - ny * w1);
    grd.addColorStop(0, shade(col, .13)); grd.addColorStop(.55, col); grd.addColorStop(1, shade(col, -.2));
    g.fillStyle = grd; g.fill();
    if (outline !== false) { g.strokeStyle = 'rgba(22,16,12,.55)'; g.lineWidth = 1.2; g.stroke(); }
  }
  function ellipseShape(g, x, y, rx, ry, fill, rot) {
    g.save(); g.translate(x, y); g.rotate(rot || 0);
    g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU);
    g.fillStyle = fill; g.fill(); g.restore();
  }
  function poly(g, pts, fill, stroke) {
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath(); g.fillStyle = fill; g.fill();
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.2; g.stroke(); }
  }

  // ---------------------------------------------------------------- rig
  function basePose(st) {
    const moving = st.speed > 12;
    const ph = st.phase || 0;
    // Walking speed is 172; only the step skill and a dodge go faster, and only
    // those should get the long run stride. (Before, every walk was drawn as a run.)
    const run = st.speed > 235;
    const sw = Math.sin(ph), cw = Math.cos(ph);
    const breathe = Math.sin(st.time * 1.6) * (moving ? .25 : 1.2);
    const lean = moving ? (run ? .30 : .15) : .02 + breathe * .006;
    // The hips ride highest at the passing pose and lowest at contact.
    const bob = moving ? -cw * (run ? 2.4 : 1.4) : breathe * .7;
    const torso = 34, legLen = 40;
    const hipY = -legLen + bob;
    const chestY = hipY - torso;
    const headY = chestY - 15 + (moving ? Math.sin(ph * 2 + .5) * .6 : breathe * .5);
    const stride = moving ? (run ? 17 : 10) : 0;
    const lift = moving ? (run ? 9 : 5) : 0;
    const fx = st.fx || 0, fy = st.fy || 1;
    const side = Math.abs(fx) > .4 ? Math.sign(fx) : 0;
    const front = clamp(fy, -1, 1);
    const shoulderW = 11 - Math.abs(front) * 2.5;
    const armSwing = moving ? sw * (run ? 15 : 9) : 0;
    return {
      moving, run, ph, sw, bob, lean, torso, legLen, hipY, chestY, headY,
      stride, lift, fx, fy, side, front, shoulderW, armSwing, breathe,
      twist: moving ? sw * .035 : 0,
      footL: [-stride * sw, -Math.max(0, -sw) * lift],
      footR: [stride * sw, -Math.max(0, sw) * lift],
      kneeL: [-stride * sw * .5, -legLen * .48 - Math.max(0, -sw) * lift * .55],
      kneeR: [stride * sw * .5, -legLen * .48 - Math.max(0, sw) * lift * .55],
      // Arms counter the legs.
      handL: [-shoulderW - 4 + armSwing, chestY + 27 + breathe],
      handR: [shoulderW + 4 - armSwing, chestY + 27 + breathe],
      elbowL: [-shoulderW - 6 + armSwing * .45, chestY + 13],
      elbowR: [shoulderW + 6 - armSwing * .45, chestY + 13],
      headTilt: moving ? sw * .03 : Math.sin(st.time * .7) * .03,
      shoulderY: chestY + 4,
    };
  }

  // an arm pose for combat / casting; pointing local +x is forward for the facing side
  function combatPose(p, st) {
    const kind = st.action || '';
    const at = clamp(st.actionT || 0, 0, 1);
    const dir = st.fx < -.15 ? -1 : 1;
    const s = dir;
    if (kind === 'cast') {
      const up = Math.sin(clamp(at * 1.15, 0, 1) * Math.PI);
      p.handR = [6 * s, p.chestY - 14 - up * 12];
      p.elbowR = [14 * s, p.chestY + 4 - up * 4];
      p.handL = [-6 * s, p.chestY - 14 - up * 12];
      p.elbowL = [-14 * s, p.chestY + 4 - up * 4];
      p.lean = -.08 * up; p.headTilt = -.12 * up;
      return p;
    }
    if (kind === 'guard') {
      p.handR = [13 * s, p.chestY + 8]; p.elbowR = [11 * s, p.chestY + 18];
      p.handL = [8 * s, p.chestY + 12]; p.elbowL = [14 * s, p.chestY + 20];
      p.lean = -.06; return p;
    }
    if (!kind || kind === 'hit' || kind === 'dodge' || kind === 'thrust') return p;
    // light / heavy combos: wind back, then sweep through
    const wind = at < .32 ? at / .32 : 1;
    const strike = at < .32 ? 0 : Math.min(1, (at - .32) / .34);
    const follow = at > .66 ? (at - .66) / .34 : 0;
    let ang;
    if (kind === 'heavy') {
      p.handR = [lerp(-8, 30, ease(strike)) * s, p.chestY - 6 + lerp(-16, 26, ease(strike))];
      p.elbowR = [lerp(-14, 12, ease(strike)) * s, p.chestY + 8];
      p.lean = lerp(-.12, .22, ease(strike)) - follow * .1;
      p.handL = [lerp(-16, 14, ease(strike)) * s, p.chestY + 16];
      p.headTilt = lerp(-.1, .14, ease(strike));
    } else if (kind === 'light2') {
      ang = lerp(-1.1, 1.2, easeOut(strike));
      p.handR = [Math.cos(ang) * 30 * s, p.chestY + 6 + Math.sin(ang) * 14];
      p.elbowR = [Math.cos(ang * .6) * 16 * s, p.chestY + 14];
      p.lean = lerp(-.08, .14, ease(strike));
      p.handL = [-14 * s, p.chestY + 16];
    } else {
      ang = lerp(.7, -1.1, easeOut(strike));
      p.handR = [Math.cos(ang) * 32 * s, p.chestY + 8 + Math.sin(ang) * 12];
      p.elbowR = [Math.cos(ang * .6) * 18 * s, p.chestY + 14];
      p.lean = lerp(-.06, .16, ease(strike));
      p.handL = [-12 * s, p.chestY + 18];
    }
    if (follow) { p.lean *= (1 - follow); p.headTilt += follow * .05; }
    // a little wind-up compression
    if (wind && strike === 0) { p.bob += 1.5; }
    return p;
  }

  // ---------------------------------------------------------------- character
  // st: { x,y, fx,fy, speed, phase, action, actionT, time, dead, hurt, glow }
  function drawCharacter(g, look, st) {
    const s = (st.scale || 1) * (look.tall || 1);
    const facingX = st.fx == null ? 0 : st.fx;
    const flip = facingX < -.15 ? -1 : 1;
    g.save();
    g.translate(st.x, st.y);
    g.scale(s * flip, s);
    if (st.dead) { g.globalAlpha = .55; g.rotate(-.9); g.translate(0, 6); }
    else if (st.dodge) { g.rotate((st.dodgeT || 0) * TAU * (flip > 0 ? 1 : -1)); g.translate(0, -8 * Math.sin((st.dodgeT || 0) * Math.PI)); }

    const p = basePose(st);
    combatPose(p, st);
    const fx = flip * Math.abs(facingX || 0), fy = st.fy == null ? 1 : st.fy;
    const back = fy < -.25;
    const profile = Math.abs(fx) > .5;

    const skin = look.skin || '#c79a74';
    const hair = look.hair || '#3a2c22';
    const coat = look.coat || '#4a3a2c';
    const trim = look.trim || shade(coat, .25);
    const cloak = look.cloak || shade(coat, -.2);
    const accent = look.accent || '#d9a441';
    const female = !!look.female;
    const glassArm = !!look.glassArm;

    const hipX = 0, hipY = p.hipY;
    const chestX = fx * 2, chestY = p.chestY;
    const shY = p.shoulderY;
    const headX = p.headTilt * 10 + fx * 3, headY = p.headY;

    // ---- cape / cloak, behind everything
    if (look.cloak !== false) {
      const wind = Math.sin(st.time * 1.3 + (st.seed || 0)) * 4 + (st.speed || 0) * .03;
      const sway = Math.sin(st.time * 2.1 + (st.seed || 0) * 2) * 2;
      const cx = -fx * 8;
      poly(g, [
        [cx - 10, shY + 2], [cx + 10, shY + 2],
        [cx + 17 + wind * .6, hipY + 18 + sway], [cx + 8, hipY + 30 + sway * .5],
        [cx - 4, hipY + 26], [cx - 15 + wind * .4, hipY + 22 + sway],
      ], cloak, 'rgba(15,12,10,.45)');
      g.strokeStyle = tint(cloak, .35, .28); g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(cx - 7, shY + 4); g.quadraticCurveTo(cx - 12, hipY + 6, cx - 9 + wind, hipY + 20); g.stroke();
    }

    // ---- back leg
    drawLeg(g, p.kneeR, p.footR, coat, trim, fy, true);
    // ---- back arm
    if (!glassArm) drawArm(g, [p.shoulderW * .7, shY], p.elbowR, p.handR, coat, skin, true);

    // ---- torso
    g.save();
    g.rotate(p.lean + (p.twist || 0));
    const torsoW = female ? 11 : 13;
    const torso = [
      [-torsoW + fx * 1.5, shY - 2], [torsoW + fx * 1.5, shY - 2],
      [torsoW * .9, hipY + 6], [-torsoW * .9, hipY + 6],
    ];
    const tg = g.createLinearGradient(-torsoW, shY, torsoW, hipY);
    tg.addColorStop(0, shade(coat, .16)); tg.addColorStop(.55, coat); tg.addColorStop(1, shade(coat, -.2));
    poly(g, torso, tg, 'rgba(20,14,10,.5)');
    // coat opening / lapels
    if (look.coatOpen !== false) {
      g.strokeStyle = rgba(trim, .85); g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(fx * 2, shY + 1); g.quadraticCurveTo(fx * 4 + 2, (shY + hipY) / 2, fx * 1, hipY + 4); g.stroke();
      if (female) { g.beginPath(); g.moveTo(fx * 2, shY + 4); g.quadraticCurveTo(-6, shY + 12, -torsoW + 2, shY + 6); g.stroke(); }
    }
    // belt
    g.fillStyle = look.belt || '#3a2a1c'; g.fillRect(-torsoW - 1, hipY - 2, torsoW * 2 + 2, 5);
    g.fillStyle = accent; g.fillRect(-3, hipY - 2, 6, 5);
    // a gate-horn at the left hip
    if (look.horn) {
      g.save(); g.translate(-9, hipY + 2); g.rotate(-.3);
      g.fillStyle = look.horn;
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(8, 1, 11, 7); g.quadraticCurveTo(5, 4, 0, 4); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = .8; g.stroke();
      g.restore();
    }
    // apron / dress / robe
    if (look.apron) {
      poly(g, [[-12, shY + 10], [12, shY + 10], [15, hipY + 22], [-14, hipY + 22]], look.apron, 'rgba(40,30,20,.25)');
      g.strokeStyle = 'rgba(120,100,70,.3)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(-10, shY + 20); g.lineTo(-10, hipY + 18); g.moveTo(8, shY + 24); g.lineTo(9, hipY + 19); g.stroke();
    }
    if (look.dress) {
      poly(g, [[-12, hipY - 4], [12, hipY - 4], [19 + Math.sin(st.time * 3 + (st.seed || 0)) * 2, hipY + 28], [-18, hipY + 28]], look.dress, 'rgba(20,15,10,.3)');
      g.strokeStyle = tint(look.dress, .3, .4); g.lineWidth = 1;
      g.beginPath(); g.moveTo(-10, hipY + 4); g.quadraticCurveTo(-4, hipY + 16, -2, hipY + 26); g.stroke();
    }
    // a shoulder mantle, so a cloak reads from the front too
    if (look.cloakFront) {
      poly(g, [[-torsoW - 3, shY - 1], [torsoW + 3, shY - 1], [torsoW - 1, shY + 12], [0, shY + 8], [-torsoW + 1, shY + 12]], cloak, 'rgba(20,14,10,.42)');
      g.strokeStyle = tint(cloak, .35, .55); g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(-torsoW + 2, shY + 3); g.quadraticCurveTo(0, shY + 9, torsoW - 2, shY + 3); g.stroke();
    }
    // shawl
    if (look.shawl) {
      g.save(); g.globalAlpha = .9;
      poly(g, [[-torsoW - 2, shY + 1], [torsoW + 2, shY + 1], [torsoW - 1, shY + 12], [0, shY + 18], [-torsoW + 1, shY + 12]], look.shawl, 'rgba(20,15,10,.3)');
      g.strokeStyle = tint(look.shawl, .35, .35); g.lineWidth = 1;
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 4, shY + 3); g.lineTo(i * 5, shY + 15); g.stroke(); }
      g.restore();
    }
    g.restore();

    // ---- front leg
    drawLeg(g, p.kneeL, p.footL, coat, trim, fy, false);

    // ---- arms
    if (glassArm) {
      // the arm of living glass: a slim lit limb with a hand, not a glow blob
      const sh = [p.shoulderW * .85, shY], el = [p.elbowL[0] * .95, p.elbowL[1]], hd = [p.handL[0] * .95, p.handL[1]];
      limb(g, sh[0], sh[1], el[0], el[1], 5.4, 4.2, '#263a39', 'rgba(30,60,56,.55)');
      g.save();
      g.globalAlpha = .8;
      limb(g, el[0], el[1], hd[0], hd[1], 4.2, 2.8, '#63e0cb', 'rgba(200,255,244,.7)');
      ellipseShape(g, hd[0], hd[1] + 1, 3.1, 2.6, 'rgba(140,255,236,.85)');
      g.strokeStyle = 'rgba(220,255,248,.8)'; g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(hd[0] - 2.4, hd[1] - 1.6); g.lineTo(hd[0] + 2.4, hd[1] - 1.6); g.stroke();
      g.globalAlpha = .22;
      ellipseShape(g, (el[0] + hd[0]) / 2, (el[1] + hd[1]) / 2, 4.4, 5.2, '#9ff5e4');
      g.restore();
      // the dark sleeve stub where the glass begins
      g.fillStyle = 'rgba(30,42,38,.9)';
      g.beginPath(); g.ellipse(sh[0] - 1, sh[1] + 3, 3.6, 2.6, .4, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(200,255,244,.5)'; g.lineWidth = .9;
      g.beginPath(); g.moveTo(el[0] - .8, el[1] + 1); g.lineTo(hd[0] - 1.6, hd[1] - 2.2); g.stroke();
    } else {
      drawArm(g, [p.shoulderW * .9 + fx * 2, shY], p.elbowL, p.handL, coat, skin, false);
    }

    // ---- worn kit, over the coat so it is not lost behind an arm
    if (look.stole) {
      g.fillStyle = look.stole;
      g.fillRect(-7, shY + 1, 5, hipY - shY + 2);
      g.fillRect(2, shY + 1, 5, hipY - shY + 2);
      g.fillStyle = look.accent || '#d9a441';
      for (let i = 0; i < 3; i++) { g.fillRect(-7, shY + 8 + i * 12, 5, 2); g.fillRect(2, shY + 8 + i * 12, 5, 2); }
    }
    if (look.chain) {
      g.strokeStyle = look.chain; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(-torsoW + 2, shY + 2); g.quadraticCurveTo(0, shY + 13, torsoW - 2, shY + 2); g.stroke();
      g.fillStyle = look.chain;
      g.beginPath(); g.arc(0, shY + 12.5, 3.2, 0, TAU); g.fill();
      g.fillStyle = 'rgba(30,24,16,.55)'; g.beginPath(); g.arc(0, shY + 12.5, 1.4, 0, TAU); g.fill();
    }
    if (look.satchel) {
      g.strokeStyle = shade(look.satchel, -.3); g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(-torsoW + 2, shY + 1); g.lineTo(torsoW - 5, hipY - 5); g.stroke();
      g.fillStyle = look.satchel;
      g.beginPath(); g.ellipse(-12, hipY + 3, 6.5, 7, -.15, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(20,14,10,.45)'; g.lineWidth = 1; g.stroke();
      g.fillStyle = 'rgba(20,14,10,.5)'; g.fillRect(-15, hipY - 1, 6, 1.6);
    }
    if (look.saw) {
      // a surgeon's saw hanging blade-down, teeth out
      g.save(); g.translate(12, hipY + 5); g.rotate(.16);
      g.strokeStyle = '#6b4a2f'; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(1, -3); g.lineTo(2, 2); g.stroke();
      g.fillStyle = '#c6c3b8';
      g.beginPath(); g.moveTo(0, 1.5); g.lineTo(5.5, 1); g.lineTo(6.5, 14); g.lineTo(1, 14); g.closePath(); g.fill();
      g.strokeStyle = '#5b5d58'; g.lineWidth = .9; g.stroke();
      for (let i = 0; i < 5; i++) {
        g.beginPath(); g.moveTo(2.2 + i * .1, 3.4 + i * 2.1); g.lineTo(6.4, 2.2 + i * 2.1); g.stroke();
      }
      g.restore();
    }
    if (look.spanner) {
      g.save(); g.translate(12, hipY + 5); g.rotate(.3);
      g.strokeStyle = '#8f948f'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, -6); g.lineTo(2, 10); g.stroke();
      g.beginPath(); g.arc(0, -8, 3.4, .6, TAU - .6); g.stroke();
      g.restore();
    }
    if (look.tankard && !st.weapon) {
      // A tankard has to read by its loop and foam at 1:1, not as a brown chip.
      const h = p.handR;
      g.save(); g.translate(h[0], h[1]);
      g.strokeStyle = shade(look.tankard, -.4); g.lineWidth = 1.9;
      g.beginPath(); g.arc(4.7, 0, 3.3, -1.35, 1.35); g.stroke();
      const tg = g.createLinearGradient(-4, 0, 4, 0);
      tg.addColorStop(0, shade(look.tankard, .24)); tg.addColorStop(.55, look.tankard); tg.addColorStop(1, shade(look.tankard, -.3));
      g.fillStyle = tg;
      g.beginPath();
      g.moveTo(-4.2, -5.2); g.lineTo(4.2, -5.2); g.lineTo(3.7, 6.2); g.lineTo(-3.7, 6.2);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(30,20,12,.55)'; g.lineWidth = 1; g.stroke();
      g.fillStyle = shade(look.tankard, -.42); g.fillRect(-4, 1.9, 8, 1.4);
      g.fillStyle = shade(look.tankard, -.24); g.fillRect(-4.2, -5.2, 8.4, 1.5);
      g.fillStyle = '#efe3c4';
      g.beginPath(); g.ellipse(0, -6, 4.6, 2, 0, 0, TAU); g.fill();
      g.fillStyle = '#fff7e3';
      g.beginPath(); g.arc(-2.2, -7.1, 1.7, 0, TAU); g.fill();
      g.beginPath(); g.arc(.7, -7.3, 1.4, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,240,200,.42)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(-2.6, -4); g.lineTo(-2.2, 4.5); g.stroke();
      g.restore();
    }
    if (look.ledger) {
      const h = p.handL;
      g.save(); g.translate(h[0] - 1, h[1] + 1); g.rotate(-.14);
      g.fillStyle = '#5a3f2c'; g.fillRect(-6.5, -5.5, 13, 9.5);
      g.fillStyle = '#d9cbaa'; g.fillRect(-5, -4.4, 10, 7.2);
      g.strokeStyle = 'rgba(80,60,40,.5)'; g.lineWidth = .6;
      g.beginPath(); g.moveTo(0, -4.4); g.lineTo(0, 2.8); g.stroke();
      g.restore();
    }
    if (look.bandage) {
      // A pale wrapped bundle with seams, a wrist cuff and a hanging tail.
      // Two soft blobs the colour of Pim's skin read as mittens at play scale.
      g.save(); g.lineCap = 'round';
      for (const [h, el, side] of [[p.handL, p.elbowL, -1], [p.handR, p.elbowR, 1]]) {
        ellipseShape(g, h[0], h[1] + 1, 4.0, 3.6, skin);
        // two wraps climbing the forearm, so it is not just a pale glove
        for (const t of [.2, .42]) {
          const wx = h[0] + (el[0] - h[0]) * t, wy = h[1] + (el[1] - h[1]) * t;
          const w = 6.2 - t * 4.2;
          g.save(); g.translate(wx, wy); g.rotate(Math.atan2(el[1] - h[1], el[0] - h[0]));
          g.fillStyle = tint(look.bandage, -.3, .8); g.fillRect(-w / 2 - .5, -1.8, w + 1, 3.6);
          g.fillStyle = tint(look.bandage, .1, .97); g.fillRect(-w / 2, -1.55, w, 3.1);
          g.strokeStyle = 'rgba(80,62,42,.6)'; g.lineWidth = .9;
          g.beginPath(); g.moveTo(-w / 2, -.2); g.lineTo(w / 2, -.2); g.stroke();
          g.restore();
        }
        // three pale passes with dark gaps: a wrap, not a mitten
        g.save(); g.translate(h[0], h[1] + 1); g.rotate(side * -.26);
        g.fillStyle = tint(look.bandage, -.34, .8); g.fillRect(-4.4, -3.5, 8.8, 7.1);
        for (const yy of [-3.4, -.7, 2.0]) {
          g.fillStyle = tint(look.bandage, yy === -.7 ? .14 : .02, .98);
          g.fillRect(-4.4, yy, 8.8, 1.65);
        }
        g.strokeStyle = 'rgba(75,58,40,.55)'; g.lineWidth = .8;
        g.strokeRect(-4.4, -3.5, 8.8, 7.1);
        g.restore();
        g.fillStyle = tint(look.bandage, .18, .98);
        g.beginPath(); g.arc(h[0] + side * 3.5, h[1] - 1.6, 1.5, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(75,60,40,.55)'; g.lineWidth = .8; g.stroke();
        // loose end on the outside, outlined so it survives the dark coat
        const tail = new Path2D();
        tail.moveTo(h[0] + side * 3.1, h[1] - 1.4);
        tail.quadraticCurveTo(h[0] + side * 5.6, h[1] + 2.2, h[0] + side * 4.9, h[1] + 8.8);
        g.strokeStyle = 'rgba(70,55,38,.65)'; g.lineWidth = 3.8; g.stroke(tail);
        g.strokeStyle = look.bandage; g.lineWidth = 2.2; g.stroke(tail);
      }
      g.restore();
    }
    if (look.bareHand && !look.bandage) {
      ellipseShape(g, p.handR[0], p.handR[1] + 1, 3.2, 3, skin);
    }
    if (look.soot) {
      g.fillStyle = look.soot;
      ellipseShape(g, -6, shY + 16, 3.6, 2.2, look.soot, .3);
      ellipseShape(g, 5, hipY - 3, 2.8, 1.8, look.soot, -.2);
    }
    if (look.rooted) {
      // a skirt of bark, and roots breaking the ground around the feet
      g.fillStyle = '#5a4630';
      g.beginPath();
      g.moveTo(-16, -14); g.quadraticCurveTo(-21, -3, -14, 2);
      g.quadraticCurveTo(-6, 5, 0, 3); g.quadraticCurveTo(6, 5, 14, 2);
      g.quadraticCurveTo(21, -3, 16, -14); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(30,22,14,.45)'; g.lineWidth = 1;
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 6, -13); g.lineTo(i * 6.6, 1); g.stroke(); }
      g.strokeStyle = '#4c3a26'; g.lineWidth = 2.6; g.lineCap = 'round';
      for (const [dx, len] of [[-19, 13], [-8, 17], [5, 15], [17, 11]]) {
        g.beginPath(); g.moveTo(dx * .5, -2); g.quadraticCurveTo(dx * .8, 3, dx + (dx < 0 ? -len : len) * .4, 7); g.stroke();
      }
      g.strokeStyle = 'rgba(120,150,90,.45)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(-10, -9); g.quadraticCurveTo(-4, -6, -2, -2); g.stroke();
    }

    // ---- head
    drawHead(g, look, headX, headY, profile, back, st, p, skin, hair, female);

    // ---- the boarding axe, worn over the coat so it is not lost behind an arm
    if (look.beltAxe) {
      g.save(); g.translate(13, hipY + 3); g.rotate(.32);
      g.strokeStyle = '#6b4a2f'; g.lineWidth = 2.8;
      g.beginPath(); g.moveTo(-1, -8); g.lineTo(2, 13); g.stroke();
      g.fillStyle = '#c3cacb';
      g.beginPath(); g.moveTo(-6, -12); g.quadraticCurveTo(5, -13, 8, -6); g.quadraticCurveTo(3, -3, -3, -5.5); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(20,20,20,.4)'; g.lineWidth = .8; g.stroke();
      g.restore();
    }
    // ---- weapon in the right hand
    if (st.weapon && !st.dead) drawWeapon(g, st.weapon, p.handR[0], p.handR[1], st, p, look);
    if (st.weaponOff && !st.dead) drawOffhand(g, st.weaponOff, p.handL[0], p.handL[1], p);
    g.restore();

    // rim light (drawn in screen space for a crisp edge)
    if (!st.dead) {
      g.save(); g.globalAlpha = .22 * (st.rim == null ? 1 : st.rim);
      g.strokeStyle = '#ffe6b8'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(st.x - 12 * s, st.y - 62 * s); g.quadraticCurveTo(st.x - 18 * s, st.y - 40 * s, st.x - 12 * s, st.y - 12 * s); g.stroke();
      g.restore();
    }
  }

  function drawLeg(g, knee, foot, col, trim, fy, back) {
    const hip = [back ? 4.5 : -4.5, -40];
    const k = [knee[0] + hip[0] * .4, knee[1]];
    const f = [foot[0] + hip[0] * .3, foot[1]];
    const c = back ? shade(col, -.16) : shade(col, -.05);
    limb(g, hip[0], hip[1], k[0], k[1], 7, 5.2, c);
    limb(g, k[0], k[1], f[0], f[1] - 2, 5.2, 4, c);
    // boot
    g.save(); g.translate(f[0], f[1] - 2);
    g.fillStyle = back ? '#2a2018' : '#3a2a1e';
    g.beginPath(); g.ellipse(1.5, 0, 7, 3.4, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(200,170,120,.16)'; g.fillRect(-4, -3, 7, 1.2);
    g.restore();
  }

  function drawArm(g, sh, elbow, hand, col, skin, back) {
    const c = back ? shade(col, -.14) : col;
    limb(g, sh[0], sh[1], elbow[0], elbow[1], 5.8, 4.6, c);
    limb(g, elbow[0], elbow[1], hand[0], hand[1], 4.6, 3.4, c);
    // hand
    ellipseShape(g, hand[0], hand[1] + 1, 3.4, 3.1, skin);
    // cuff
    g.strokeStyle = tint(c, .28, .7); g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(hand[0] - 3, hand[1] - 2); g.lineTo(hand[0] + 3, hand[1] - 1); g.stroke();
  }

  function drawHead(g, look, x, y, profile, back, st, p, skin, hair, female) {
    g.save();
    g.translate(x, y);
    g.rotate((p.headTilt || 0) + (st.hurt ? .12 : 0));
    // neck
    limb(g, 0, 8, 0, 0, 4, 4.5, shade(skin, -.12), false);
    const hw = female ? 11 : 11.8, hh = 13.5;
    // hair behind
    if (back) {
      ellipseShape(g, 0, 0, hw + 2, hh + 1, hair);
    } else {
      g.save(); g.scale(1, .95);
      ellipseShape(g, 0, -1, hw + 3, hh + 1.5, hair);
      g.restore();
    }
    // face
    if (!back) {
      const fg = g.createLinearGradient(-hw, -hh, hw, hh);
      fg.addColorStop(0, shade(skin, .18)); fg.addColorStop(.6, skin); fg.addColorStop(1, shade(skin, -.22));
      ellipseShape(g, profile ? 1.5 : 0, 1, hw, hh * .94, fg);
      // jaw
      if (!female) { g.fillStyle = shade(skin, -.06); g.beginPath(); g.ellipse(profile ? 2 : 0, 7, hw * .78, 4.4, 0, 0, TAU); g.fill(); }
      // ears
      g.fillStyle = shade(skin, -.1);
      g.beginPath(); g.ellipse(-hw + 1, 2, 2.4, 3.4, 0, 0, TAU); g.fill();
      if (!profile) { g.beginPath(); g.ellipse(hw - 1, 2, 2.4, 3.4, 0, 0, TAU); g.fill(); }
      // eye socket, then sclera, iris, pupil and catchlight — at this size a single
      // dark dot reads as nothing, so the pale eye has to carry the face.
      const ex = profile ? hw * .42 : hw * .40;
      const eyeCol = st.hurt ? '#8a3a2a' : (look.eye || '#2a2019');
      const eyeR = profile ? 2.5 : 2.8;
      const eyeH = look.eyeSquint ? 1.1 : 1.5;
      g.fillStyle = 'rgba(60,34,26,.16)';
      if (!profile) {
        g.beginPath(); g.ellipse(-ex, -1.2, eyeR + 1.6, eyeH + 1.5, 0, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(ex, -1.2, eyeR + 1.6, eyeH + 1.5, 0, 0, TAU); g.fill();
      } else { g.beginPath(); g.ellipse(ex, -1.2, eyeR + 1.3, eyeH + 1.5, 0, 0, TAU); g.fill(); }
      g.fillStyle = '#e4d5bd';
      if (profile) { g.beginPath(); g.ellipse(ex, -1.2, eyeR + .45, eyeH + .55, 0, 0, TAU); g.fill(); }
      else {
        g.beginPath(); g.ellipse(-ex, -1.2, eyeR + .5, eyeH + .55, 0, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(ex, -1.2, eyeR + .5, eyeH + .55, 0, 0, TAU); g.fill();
      }
      for (const ox of (profile ? [ex] : [-ex, ex])) {
        g.fillStyle = eyeCol;
        g.beginPath(); g.arc(ox, -1.2, eyeR, 0, TAU); g.fill();
        g.fillStyle = 'rgba(18,12,9,.8)';
        g.beginPath(); g.arc(ox + .2, -1.2, eyeR * .52, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,250,236,.9)';
        g.beginPath(); g.arc(ox - .8, -2.1, .62, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(40,22,16,.55)'; g.lineWidth = 1.05;
        g.beginPath(); g.arc(ox, -1.2, eyeR + .7, Math.PI * 1.04, Math.PI * 1.96); g.stroke();
      }
      // spectacles sit over the eyes so a scholar reads as one at a glance
      if (look.spectacles) {
        g.strokeStyle = look.spectacles; g.lineWidth = 1.35;
        g.beginPath(); g.arc(profile ? ex : -ex, -1.2, eyeR + 1.3, 0, TAU); g.stroke();
        if (!profile) {
          g.beginPath(); g.arc(ex, -1.2, eyeR + 1.3, 0, TAU); g.stroke();
          g.beginPath(); g.moveTo(-ex + eyeR + 1.3, -1.2); g.lineTo(ex - eyeR - 1.3, -1.2); g.stroke();
          g.beginPath(); g.moveTo(ex + eyeR + 1.3, -1.2); g.lineTo(hw + 1.5, -2.4); g.stroke();
        } else {
          g.beginPath(); g.moveTo(ex + eyeR + 1.3, -1.2); g.lineTo(hw + 1.5, -2.4); g.stroke();
        }
      }
      // brows, heavier with age
      g.strokeStyle = tint(hair, -.18, .88); g.lineWidth = (look.age || 0) > .55 ? 1.7 : 1.5;
      const browY = -4.9 - (st.angry ? 1 : 0);
      if (profile) { g.beginPath(); g.moveTo(ex - 2.2, browY); g.lineTo(ex + 2.5, browY + .3); g.stroke(); }
      else {
        g.beginPath(); g.moveTo(-ex - 3, browY + .2); g.lineTo(-ex + 2.2, browY - .35); g.stroke();
        g.beginPath(); g.moveTo(ex + 3, browY + .2); g.lineTo(ex - 2.2, browY - .35); g.stroke();
      }
      // nose: lit bridge, shadowed side, a nostril
      g.strokeStyle = tint(skin, .32, .45); g.lineWidth = 1;
      g.beginPath(); g.moveTo(profile ? hw * .55 : -.4, -2.6); g.lineTo(profile ? hw * .72 : .4, 3); g.stroke();
      g.strokeStyle = tint(skin, -.34, .55); g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(profile ? hw * .86 : 1.8, -1); g.lineTo(profile ? hw * .92 : 2.3, 3.4); g.lineTo(profile ? hw * .6 : .4, 4.1); g.stroke();
      g.fillStyle = tint(skin, -.5, .4);
      if (!profile) { g.beginPath(); g.ellipse(2.5, 3.9, .7, .5, 0, 0, TAU); g.fill(); }
      // mouth: a drawn lip line with a lit lower lip
      g.strokeStyle = look.lip || 'rgba(120,60,52,.75)'; g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(-3.2, 7.4); g.quadraticCurveTo(0, 8.6, 3.2, 7.2); g.stroke();
      g.strokeStyle = tint(skin, .42, .3); g.lineWidth = 1;
      g.beginPath(); g.moveTo(-2, 8.9); g.quadraticCurveTo(0, 9.5, 2.2, 8.8); g.stroke();
      // age: forehead and nasolabial lines, in proportion to how old the face is
      if (look.age) {
        g.strokeStyle = tint(skin, -.42, .3 * look.age); g.lineWidth = 1;
        for (let i = 0; i < 2; i++) {
          g.beginPath(); g.moveTo(-hw * .55, -7.4 + i * 2.1); g.quadraticCurveTo(0, -8.2 + i * 2.2, hw * .55, -7.4 + i * 2.1); g.stroke();
        }
        g.beginPath(); g.moveTo(-4.6, 5.4); g.quadraticCurveTo(-5.2, 7.2, -4.1, 8.2); g.stroke();
        g.beginPath(); g.moveTo(4.6, 5.4); g.quadraticCurveTo(5.2, 7.2, 4.1, 8.2); g.stroke();
      }
      // beard: a solid silhouette under the jaw, not a wash over the chin
      if (look.beard) {
        // a grey beard has to keep its edge against pale skin, so it is filled
        // with a light tone and outlined rather than darkened into the face
        g.fillStyle = tint(hair, .04, .92);
        g.strokeStyle = 'rgba(40,30,24,.4)'; g.lineWidth = 1;
        g.beginPath();
        g.moveTo(-hw * .86, 3.2);
        g.quadraticCurveTo(-hw * .95, 11.5, -hw * .5, 15);
        g.quadraticCurveTo(0, 18.5, hw * .5, 15);
        g.quadraticCurveTo(hw * .95, 11.5, hw * .86, 3.2);
        g.quadraticCurveTo(hw * .5, 8.4, 0, 9);
        g.quadraticCurveTo(-hw * .5, 8.4, -hw * .86, 3.2);
        g.fill(); g.stroke();
        // moustache
        g.beginPath(); g.moveTo(-5.2, 6.2); g.quadraticCurveTo(0, 8.2, 5.2, 6.2); g.quadraticCurveTo(0, 10, -5.2, 6.2); g.fill(); g.stroke();
        g.strokeStyle = tint(hair, -.38, .22); g.lineWidth = .9;
        g.beginPath(); g.moveTo(-hw * .48, 10.6); g.quadraticCurveTo(0, 14.6, hw * .48, 10.6); g.stroke();
      }
      // cheek warm
      g.fillStyle = 'rgba(170,80,60,.08)'; g.beginPath(); g.ellipse(-ex + 1, 3, 3.2, 2, 0, 0, TAU); g.fill();
    }
    // hair front shapes
    g.fillStyle = hair;
    const style = look.hairStyle || 'short';
    if (style === 'braid') {
      g.beginPath(); g.ellipse(0, -7, hw + 1, 7, 0, Math.PI, TAU); g.fill();
      if (!back) { g.beginPath(); g.moveTo(-hw, -2); g.quadraticCurveTo(-hw - 2, 6, -hw + 2, 10); g.lineTo(-hw + 6, 2); g.closePath(); g.fill(); }
      // braid
      g.save(); g.translate(-(profile ? 2 : hw * .6), 5); g.rotate(.18);
      for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? shade(hair, .1) : hair; g.beginPath(); g.ellipse(0, i * 4.4, 3.1 - i * .15, 2.8, .2, 0, TAU); g.fill(); }
      g.strokeStyle = look.hairRibbon || '#b9a684'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-3, 25); g.lineTo(3, 25); g.stroke();
      g.restore();
    } else if (style === 'bun') {
      g.beginPath(); g.ellipse(0, -7, hw + 1, 7, 0, Math.PI, TAU); g.fill();
      g.beginPath(); g.arc(0, -13, 5.4, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = 1; g.beginPath(); g.arc(0, -13, 4, .2, 4.5); g.stroke();
    } else if (style === 'long') {
      g.beginPath(); g.ellipse(0, -6, hw + 2, 8, 0, Math.PI, TAU); g.fill();
      g.beginPath(); g.moveTo(-hw - 1, -4); g.quadraticCurveTo(-hw - 4, 14, -hw + 1, 22); g.lineTo(-hw + 5, 2); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(hw + 1, -4); g.quadraticCurveTo(hw + 4, 14, hw - 1, 22); g.lineTo(hw - 5, 2); g.closePath(); g.fill();
    } else if (style === 'mess') {
      for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(-hw + i * 4, -8); g.lineTo(-hw + 1 + i * 4 + Math.sin(i) * 3, -18 - (i % 3) * 2); g.lineTo(-hw + 4 + i * 4, -8); g.fill(); }
      g.beginPath(); g.ellipse(0, -8, hw + 1, 6, 0, Math.PI, TAU); g.fill();
    } else if (style === 'sleek') {
      g.beginPath(); g.ellipse(0, -7, hw + 1, 7.5, 0, Math.PI, TAU); g.fill();
      g.beginPath(); g.moveTo(-hw + 1, -8); g.quadraticCurveTo(0, -20, hw - 1, -8); g.quadraticCurveTo(0, -13, -hw + 1, -8); g.fill();
    } else {
      g.beginPath(); g.ellipse(0, -8, hw + 1, 5.5, 0, Math.PI, TAU); g.fill();
      if (back) { g.beginPath(); g.ellipse(0, -2, hw, 9, 0, 0, TAU); g.fill(); }
    }
    // mill dust caught in the hair
    if (look.dust) {
      g.fillStyle = look.dust;
      for (let i = 0; i < 7; i++) {
        const a = -2.7 + i * .52;
        g.beginPath(); g.arc(Math.cos(a) * (hw - 1), -6.5 + Math.sin(a) * 5, .9, 0, TAU); g.fill();
      }
    }
    // hood
    if (look.hood) {
      g.fillStyle = look.hood;
      g.beginPath(); g.moveTo(-hw - 4, 6); g.quadraticCurveTo(-hw - 5, -hh - 4, 0, -hh - 5); g.quadraticCurveTo(hw + 5, -hh - 4, hw + 4, 6); g.quadraticCurveTo(hw - 2, 2, 0, 2); g.quadraticCurveTo(-hw + 2, 2, -hw - 4, 6); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1; g.stroke();
    }
    if (look.hat) {
      g.fillStyle = look.hat;
      g.beginPath(); g.ellipse(0, -hh + 2, hw + 9, 4, -.05, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(-9, -hh + 1); g.quadraticCurveTo(0, -hh - 13, 9, -hh + 1); g.closePath(); g.fill();
      g.fillStyle = rgba(look.accent || '#d9a441', .5); g.fillRect(-8, -hh - 2, 16, 2);
    }
    if (look.cap) {
      // a carter's flat cap: a low soft crown with a short peak, not a brim
      const cg = g.createLinearGradient(0, -hh - 10, 0, -hh + 4);
      cg.addColorStop(0, shade(look.cap, .16)); cg.addColorStop(1, shade(look.cap, -.22));
      g.fillStyle = cg;
      g.beginPath();
      g.moveTo(-hw - 3, -hh + 3);
      g.quadraticCurveTo(-hw - 2, -hh - 9, 1, -hh - 10);
      g.quadraticCurveTo(hw + 3, -hh - 9, hw + 3, -hh + 2.5);
      g.quadraticCurveTo(0, -hh + 5, -hw - 3, -hh + 3);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(20,14,10,.4)'; g.lineWidth = 1; g.stroke();
      // the short peak is what separates a cap from a wide-brim hat at 1:1
      g.fillStyle = shade(look.cap, -.3);
      g.beginPath();
      g.moveTo(hw - 2, -hh + 2.2);
      g.quadraticCurveTo(hw + 8, -hh + 3.5, hw + 7, -hh + 7);
      g.quadraticCurveTo(hw + 2, -hh + 5.6, hw - 2, -hh + 5);
      g.closePath(); g.fill();
      g.fillStyle = look.accent || shade(look.cap, .35);
      g.beginPath(); g.arc(1, -hh - 8, 1.5, 0, TAU); g.fill();
      g.strokeStyle = tint(look.cap, .25, .5); g.lineWidth = 1;
      g.beginPath(); g.moveTo(-hw + 1, -hh - 1); g.quadraticCurveTo(0, -hh + 2, hw - 1, -hh - 1); g.stroke();
    }
    if (look.helm) {
      // a gate-warden's kettle helm: low steel dome, broad brim, one rivet
      g.fillStyle = shade(look.helm, -.18);
      g.beginPath(); g.ellipse(0, -hh + 3, hw + 7.5, 3.6, 0, 0, TAU); g.fill();
      const hg = g.createLinearGradient(-hw, -hh - 8, hw, -hh + 3);
      hg.addColorStop(0, shade(look.helm, .28)); hg.addColorStop(.55, look.helm); hg.addColorStop(1, shade(look.helm, -.32));
      g.fillStyle = hg;
      g.beginPath();
      g.moveTo(-hw - 1, -hh + 3.5);
      g.quadraticCurveTo(-hw * .55, -hh - 12, 0, -hh - 12);
      g.quadraticCurveTo(hw * .55, -hh - 12, hw + 1, -hh + 3.5);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,.18)';
      g.beginPath(); g.ellipse(-hw * .35, -hh - 4, hw * .45, 2, -.5, 0, TAU); g.fill();
      g.fillStyle = shade(look.helm, -.42);
      g.beginPath(); g.arc(0, -hh + 1, 1.1, 0, TAU); g.fill();
    }
    if (look.kettle) {
      // a parish kettle-helm: broad drooping brim under a low riveted dome.
      // Kept separate from look.helm because Harrow's gate-warden helm is named kit.
      g.fillStyle = shade(look.kettle, -.28);
      g.beginPath();
      g.moveTo(-hw - 11, -hh + 1.5);
      g.quadraticCurveTo(-hw - 5, -hh + 6.5, 0, -hh + 6);
      g.quadraticCurveTo(hw + 5, -hh + 6.5, hw + 11, -hh + 1.5);
      g.quadraticCurveTo(hw + 4, -hh + 3.5, 0, -hh + 3.5);
      g.quadraticCurveTo(-hw - 4, -hh + 3.5, -hw - 11, -hh + 1.5);
      g.closePath(); g.fill();
      const kg = g.createLinearGradient(-hw, -hh - 8, hw, -hh + 4);
      kg.addColorStop(0, shade(look.kettle, .3)); kg.addColorStop(.55, look.kettle); kg.addColorStop(1, shade(look.kettle, -.34));
      g.fillStyle = kg;
      g.beginPath();
      g.moveTo(-hw - 1, -hh + 4);
      g.quadraticCurveTo(-hw * .8, -hh - 6, 0, -hh - 7.5);
      g.quadraticCurveTo(hw * .8, -hh - 6, hw + 1, -hh + 4);
      g.closePath(); g.fill();
      g.strokeStyle = shade(look.kettle, .5); g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(-hw * .55, -hh - 3.5); g.quadraticCurveTo(0, -hh - 8, hw * .55, -hh - 3.5); g.stroke();
      // a short nasal bar reads as a helmet rather than a sun hat at 1:1
      g.fillStyle = shade(look.kettle, -.08);
      g.fillRect(-1.3, -hh + 4.5, 2.6, 5.5);
      g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(-1.1, -hh + 5, .8, 4.6);
      g.fillStyle = shade(look.kettle, -.45);
      for (const rx of [-hw - 5, hw + 5, 0]) { g.beginPath(); g.arc(rx, -hh + (rx ? 2.8 : 4.6), .9, 0, TAU); g.fill(); }
      g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(-hw - 9, -hh + 2); g.quadraticCurveTo(0, -hh + 5.5, hw + 9, -hh + 2); g.stroke();
    }
    if (look.tricorn) {
      // a three-cornered sea hat: the points at the sides are what reads at
      // this size, so the brim reaches past the shoulders
      g.fillStyle = look.tricorn;
      g.beginPath();
      g.moveTo(-hw - 16, -hh + 2);
      g.quadraticCurveTo(-hw - 4, -hh - 9, 0, -hh - 8);
      g.quadraticCurveTo(hw + 4, -hh - 9, hw + 16, -hh + 2);
      g.quadraticCurveTo(hw * .35, -hh + 5.5, 0, -hh + 4.5);
      g.quadraticCurveTo(-hw * .35, -hh + 5.5, -hw - 16, -hh + 2);
      g.closePath(); g.fill();
      g.fillStyle = shade(look.tricorn, .18);
      g.beginPath(); g.ellipse(0, -hh - 2, hw * .72, 3.4, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(-hw - 13, -hh + 1); g.quadraticCurveTo(-hw - 2, -hh - 7, 0, -hh - 7); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(-hw - 13, -hh + 2.4); g.quadraticCurveTo(0, -hh + 6, hw + 13, -hh + 2.4); g.stroke();
      if (look.accent) { g.fillStyle = look.accent; g.beginPath(); g.arc(hw * .5, -hh - 1, 1.6, 0, TAU); g.fill(); }
    }
    g.restore();
  }

  function drawWeapon(g, kind, hx, hy, st, p, look) {
    const dir = st.fx < -.15 ? -1 : 1;
    let ang;
    if (st.action && st.action !== 'guard' && st.action !== 'cast') {
      const at = clamp(st.actionT || 0, 0, 1);
      const strike = at < .32 ? 0 : Math.min(1, (at - .32) / .4);
      ang = st.action === 'light2' ? lerp(-1.2, 1.0, easeOut(strike)) : st.action === 'heavy' ? lerp(-1.6, 1.3, easeOut(strike)) : lerp(1.2, -1.1, easeOut(strike));
    } else if (st.action === 'guard') ang = -.5;
    else ang = .55 + (p.moving ? Math.sin(p.ph) * .12 : 0);

    g.save(); g.translate(hx, hy); g.rotate(ang); g.scale(dir, 1);
    const steel = look.steel || '#c9c3b2', hilt = look.hilt || '#3a2a1c', gold = '#a8863f';
    if (kind === 'sword' || kind === 'longsword' || kind === 'glassblade') {
      const len = kind === 'knife' ? 18 : kind === 'longsword' ? 40 : kind === 'glassblade' ? 44 : 34;
      g.fillStyle = hilt; g.fillRect(-6, -2, 10, 4);
      g.fillStyle = gold; g.fillRect(2, -5, 3, 10);
      poly(g, [[5, -3], [5 + len, -2], [5 + len + 4, 0], [5 + len, 2], [5, 2]], kind === 'glassblade' ? '#8ee6d2' : steel, 'rgba(20,20,18,.5)');
      g.strokeStyle = 'rgba(255,250,230,.65)'; g.lineWidth = .8; g.beginPath(); g.moveTo(6, -1.6); g.lineTo(5 + len, -.8); g.stroke();
      if (kind === 'glassblade') { g.fillStyle = 'rgba(142,230,210,.25)'; g.beginPath(); g.ellipse(20, 0, 16, 4, 0, 0, TAU); g.fill(); }
    } else if (kind === 'knife') {
      g.fillStyle = hilt; g.fillRect(-5, -1.6, 7, 3.2);
      poly(g, [[2, -2], [22, -1], [24, 0], [22, 1.2], [2, 1.6]], steel, 'rgba(20,20,18,.4)');
    } else if (kind === 'maul') {
      g.fillStyle = hilt; g.fillRect(-8, -2, 34, 4);
      g.fillStyle = '#6a6358'; g.fillRect(22, -9, 14, 18);
      g.fillStyle = gold; g.fillRect(24, -7, 3, 14);
      g.strokeStyle = 'rgba(255,230,170,.3)'; g.lineWidth = 1; g.strokeRect(22, -9, 14, 18);
    } else if (kind === 'mace') {
      g.fillStyle = hilt; g.fillRect(-8, -1.8, 30, 3.6);
      g.fillStyle = gold; g.beginPath(); g.arc(26, 0, 7, 0, TAU); g.fill();
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.fillStyle = '#c9a55a'; g.beginPath(); g.arc(26 + Math.cos(a) * 7, Math.sin(a) * 7, 1.8, 0, TAU); g.fill(); }
    } else if (kind === 'spear') {
      g.fillStyle = hilt; g.fillRect(-14, -1.6, 70, 3.2);
      poly(g, [[56, -4], [74, 0], [56, 4]], steel, 'rgba(20,20,18,.5)');
      g.fillStyle = gold; g.fillRect(52, -3, 4, 6);
    } else if (kind === 'pistol') {
      g.fillStyle = hilt; g.fillRect(-2, -2, 12, 4);
      g.fillStyle = '#4a4a48'; g.fillRect(8, -2.4, 16, 3.4);
      g.fillStyle = '#8ee6d2'; g.fillRect(22, -1.4, 3, 1.6);
      g.fillStyle = '#3a2a1c'; g.beginPath(); g.moveTo(2, 2); g.lineTo(10, 2); g.lineTo(7, 9); g.lineTo(1, 7); g.closePath(); g.fill();
    } else {
      g.fillStyle = hilt; g.fillRect(-4, -1.4, 20, 2.8);
    }
    g.restore();
  }
  function drawOffhand(g, kind, hx, hy, p) {
    if (kind !== 'buckler') return;
    g.save(); g.translate(hx + 5, hy - 2);
    g.fillStyle = '#5a4029'; g.beginPath(); g.ellipse(0, 0, 9, 12, 0, 0, TAU); g.fill();
    g.strokeStyle = '#a8863f'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#a8863f'; g.beginPath(); g.arc(0, 0, 3.4, 0, TAU); g.fill();
    g.restore();
  }

  // ---------------------------------------------------------------- enemies
  function drawEnemy(g, type, e, st) {
    const def = RES.CONTENT.ENEMIES[type] || RES.CONTENT.ENEMIES.hound;
    const s = (e.scale || 1) * (st.scale || 1);
    const flip = (st.fx || 0) < -.15 ? -1 : 1;
    const humanoid = def.kind === 'humanoid' || def.kind === 'caster';
    g.save();
    // drawCharacter places humanoids in world space itself; the other kinds are
    // painted locally. Applying both transforms put the legionnaires and
    // proctors off-canvas and left only their helms and masks behind.
    if (!humanoid) { g.translate(st.x, st.y); g.scale(s * flip, s); }
    if (st.dead && !humanoid) { g.globalAlpha = .45; g.rotate(-1.1); g.translate(0, -4); }
    const look = def.look || {};
    const bob = Math.sin((st.time || 0) * 3 + (e.seed || 0)) * (st.speed > 12 ? 2 : .8);
    const lean = (st.fx || 0) * .1;
    if (st.hitFlash) g.globalAlpha = .85;

    if (def.kind === 'hound') {
      g.translate(0, -6 + bob);
      const legSwing = Math.sin((st.phase || 0));
      const body = look.body || '#2b2522';
      // legs
      for (const [lx, dir] of [[-20, 1], [-13, -1], [16, 1], [23, -1]]) {
        limb(g, lx, -16, lx + legSwing * 5 * dir, -2, 3.4, 2.4, shade(body, -.1));
      }
      // tail
      g.strokeStyle = shade(body, -.2); g.lineWidth = 3;
      g.beginPath(); g.moveTo(-24, -24); g.quadraticCurveTo(-38, -30 + Math.sin(st.time * 3) * 4, -40, -36); g.stroke();
      // body
      const grd = g.createLinearGradient(0, -38, 0, -12);
      grd.addColorStop(0, shade(body, .18)); grd.addColorStop(.6, body); grd.addColorStop(1, shade(body, -.3));
      g.fillStyle = grd; g.beginPath(); g.ellipse(0, -26, 28, 14, -.05, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(15,12,10,.5)'; g.lineWidth = 1.2; g.stroke();
      // mane of static
      for (let i = 0; i < 14; i++) {
        const a = -2.4 + i * .18;
        g.strokeStyle = rgba(look.ember || '#ff8a4a', .3 + Math.sin(st.time * 8 + i) * .2);
        g.lineWidth = 1.6; g.beginPath(); g.moveTo(Math.cos(a) * 14, -34 + Math.sin(a) * 8); g.lineTo(Math.cos(a) * 24, -40 + Math.sin(a) * 12); g.stroke();
      }
      // head
      g.save(); g.translate(27, -30); g.rotate(.12 + (st.attackT || 0) * .4);
      const hg = g.createLinearGradient(-8, -10, 8, 10); hg.addColorStop(0, shade(body, .2)); hg.addColorStop(1, shade(body, -.2));
      g.fillStyle = hg; g.beginPath(); g.ellipse(0, 0, 15, 9, 0, 0, TAU); g.fill();
      g.fillStyle = shade(body, -.25); g.beginPath(); g.moveTo(6, 2); g.lineTo(18, 4); g.lineTo(6, 7); g.closePath(); g.fill();
      g.fillStyle = look.eye || '#ffd27a'; g.beginPath(); g.ellipse(4, -2, 2.2, 1.6, 0, 0, TAU); g.fill();
      g.fillStyle = '#ffe9b0'; g.fillRect(4.5, -2.6, .8, .8);
      g.fillStyle = 'rgba(255,90,50,.5)'; g.beginPath(); g.ellipse(14, 3, 4, 2, 0, 0, TAU); g.fill();
      g.restore();
      // ember breath
      if (st.attackT > .1) {
        g.globalAlpha = .4 * Math.sin(st.attackT * Math.PI);
        g.fillStyle = look.ember || '#ff8a4a'; g.beginPath(); g.ellipse(40, -28, 16, 6, .1, 0, TAU); g.fill(); g.globalAlpha = 1;
      }
    } else if (def.kind === 'swarm') {
      g.translate(0, -18);
      for (let i = 0; i < 12; i++) {
        const a = st.time * 3 + i * .5, r = 10 + (i % 4) * 4;
        g.fillStyle = i % 3 ? '#2a211e' : '#ff9a5a';
        g.beginPath(); g.ellipse(Math.cos(a) * r, Math.sin(a * 1.3) * r * .6, 2 + (i % 3), 1.6, a, 0, TAU); g.fill();
      }
    } else if (def.kind === 'quiet') {
      g.translate(0, -8 + Math.sin(st.time * 1.6) * 3);
      // ragged void
      const grad = g.createRadialGradient(0, -46, 4, 0, -46, 42);
      grad.addColorStop(0, 'rgba(20,19,24,.98)'); grad.addColorStop(.6, 'rgba(20,19,24,.85)'); grad.addColorStop(1, 'rgba(20,19,24,0)');
      g.fillStyle = grad;
      g.beginPath(); g.ellipse(0, -46, 24, 40, 0, 0, TAU); g.fill();
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU + st.time * .2, len = 22 + Math.sin(st.time * 2 + i) * 8;
        g.strokeStyle = 'rgba(18,17,22,.8)'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(0, -50); g.quadraticCurveTo(Math.cos(a) * 20, -50 + Math.sin(a) * 22, Math.cos(a) * len, -20 + Math.sin(a) * len); g.stroke();
      }
      // pale mask
      g.save(); g.translate(0, -62); g.rotate(-.05);
      g.fillStyle = look.pale || '#cfc8bd'; g.beginPath(); g.ellipse(0, 0, 11, 15, 0, 0, TAU); g.fill();
      g.fillStyle = '#1a1a20'; g.beginPath(); g.ellipse(-4, -2, 2.4, 3.2, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(4, -2, 2.4, 3.2, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(120,110,150,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-4, 7); g.quadraticCurveTo(0, 9, 4, 7); g.stroke();
      g.restore();
      // silence aura
      g.strokeStyle = 'rgba(140,130,190,' + (.1 + Math.sin(st.time * 2) * .04) + ')'; g.lineWidth = 1;
      for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(0, -40, 44 + i * 12 + Math.sin(st.time + i) * 4, 0, TAU); g.stroke(); }
    } else if (def.kind === 'boss') {
      drawWearer(g, look, st, e, bob);
    } else if (def.kind === 'golem') {
      g.translate(0, -4 + bob);
      const iron = look.iron || '#5a5650', brass = look.brass || '#a8863f';
      // legs
      limb(g, -12, -28, -16, -2, 8, 6, shade(iron, -.2));
      limb(g, 12, -28, 16, -2, 8, 6, shade(iron, -.2));
      // body boiler
      g.fillStyle = iron; g.beginPath(); g.roundRect(-24, -78, 48, 52, 12); g.fill();
      g.strokeStyle = 'rgba(20,18,16,.6)'; g.lineWidth = 1.6; g.stroke();
      g.fillStyle = brass; g.fillRect(-22, -58, 44, 4); g.fillRect(-22, -38, 44, 3);
      g.fillStyle = 'rgba(255,160,80,.5)'; g.beginPath(); g.arc(0, -54, 6, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(160,150,130,.4)'; g.lineWidth = 1; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-20 + i * 12, -76); g.lineTo(-18 + i * 12, -58); g.stroke(); }
      // arms
      limb(g, -24, -72, -34, -46, 8, 6, shade(iron, .06));
      limb(g, -34, -46, -30, -24, 6, 5, shade(iron, -.1));
      limb(g, 24, -72, 34, -52, 8, 6, shade(iron, .06));
      limb(g, 34, -52, 30, -28, 6, 5, shade(iron, -.1));
      // piston fist
      g.fillStyle = brass; g.beginPath(); g.roundRect(-38, -28, 18, 16, 4); g.fill();
      // head
      g.fillStyle = iron; g.beginPath(); g.roundRect(-10, -96, 20, 18, 5); g.fill();
      g.fillStyle = 'rgba(255,170,90,.8)'; g.fillRect(-6, -90, 12, 3);
      // steam
      if (st.attackT > .1) {
        g.globalAlpha = .5 * (1 - st.attackT);
        for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(220,215,200,.5)'; g.beginPath(); g.arc(-14 + i * 8, -84 - i * 6, 5 + i * 2, 0, TAU); g.fill(); }
        g.globalAlpha = 1;
      }
    } else {
      // humanoid enemies: legionnaire / proctor
      const human = { skin: '#b58d72', hair: '#2a2520', coat: look.armor || look.robe || '#4a3a2c', trim: look.bell || look.silver || '#a8863f', cloak: look.cloth || '#3a2420', tall: def.kind === 'caster' ? 1.0 : 1.04 };
      if (def.kind === 'caster') {
        human.coat = look.robe || '#4e4b48'; human.trim = look.silver || '#b7c0c5'; human.hood = shade(human.coat, -.15); human.dress = shade(human.coat, -.05);
      } else {
        human.coat = look.armor || '#8f8a7e'; human.trim = look.bell || '#a8863f'; human.cloak = look.cloth || '#4a2e28';
      }
      human.steel = '#d6d0c0';
      drawCharacter(g, human, Object.assign({}, st, {
        weapon: def.kind === 'caster' ? null : (look.weapon || 'spear'),
        scale: 1,
        rim: .6,
        angry: true,
        weaponOff: null,
      }));
      // the bell helm / silver mask, in the same world frame as the body
      g.save();
      g.translate(st.x, st.y); g.scale(s * (human.tall || 1) * flip, s * (human.tall || 1));
      if (st.dead) { g.globalAlpha = .55; g.rotate(-.9); g.translate(0, 6); }
      if (def.kind !== 'caster') {
        g.fillStyle = look.bell || '#a8863f';
        g.beginPath(); g.ellipse(0, -77, 14, 17, 0, Math.PI, TAU); g.fill();
        g.fillStyle = 'rgba(30,24,16,.5)'; g.fillRect(-10, -78, 20, 3);
        g.fillStyle = 'rgba(142,230,210,.55)'; g.beginPath(); g.arc(0, -84, 2.4, 0, TAU); g.fill();
      } else {
        g.fillStyle = look.mask || '#c9c6bd';
        g.beginPath(); g.ellipse(0, -73, 9, 13, 0, 0, TAU); g.fill();
        g.fillStyle = '#22242a'; g.fillRect(-6, -78, 4, 2); g.fillRect(2, -78, 4, 2);
        g.strokeStyle = 'rgba(60,60,60,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-8, -68); g.lineTo(8, -68); g.stroke();
        // press in the off hand
        g.fillStyle = look.press || '#8ee6d2'; g.fillRect(-26, -46, 8, 8);
      }
      g.restore();
    }
    g.restore();
  }

  function drawWearer(g, look, st, e, bob) {
    g.translate(0, -10 + bob);
    // a tall, wrong silhouette: a coat full of voices
    const coat = look.coat || '#3f3a34';
    for (let i = 0; i < 7; i++) {
      const a = -2.6 + i * .28 + Math.sin(st.time * .6 + i) * .03;
      g.strokeStyle = 'rgba(30,28,26,' + (.25 + i * .03) + ')'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(-6 + i * 2, -34); g.quadraticCurveTo(Math.cos(a) * 26, -64, Math.cos(a) * 40, -6 + Math.sin(a) * 10); g.stroke();
    }
    // body
    const grd = g.createLinearGradient(0, -140, 0, -20);
    grd.addColorStop(0, shade(coat, .2)); grd.addColorStop(.5, coat); grd.addColorStop(1, shade(coat, -.35));
    g.fillStyle = grd; g.beginPath(); g.moveTo(-20, -34); g.quadraticCurveTo(-30, -98, -16, -132); g.quadraticCurveTo(0, -146, 16, -132); g.quadraticCurveTo(30, -98, 20, -34); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(15,12,10,.6)'; g.lineWidth = 1.6; g.stroke();
    // glass arm on the left
    limb(g, -22, -120, -40, -92, 7, 5, '#2b3a3a');
    limb(g, -40, -92, -44, -64, 5, 3.6, '#77e4d2');
    g.fillStyle = 'rgba(119,228,210,.25)'; g.beginPath(); g.arc(-44, -64, 12, 0, TAU); g.fill();
    // right arm
    limb(g, 22, -120, 40, -96, 7, 5, shade(coat, -.05));
    limb(g, 40, -96, 46, -70, 5, 3.4, shade(coat, -.2));
    // heads — many, small, pressed into the shoulders
    for (let i = 0; i < 5; i++) {
      const hx = -18 + i * 9, hy = -128 - (i % 2) * 8;
      g.fillStyle = look.mask || '#cfc8bd'; g.beginPath(); g.ellipse(hx, hy, 5.5, 7, 0, 0, TAU); g.fill();
      g.fillStyle = '#1a1a20'; g.fillRect(hx - 3, hy - 1, 2, 1.6); g.fillRect(hx + 1, hy - 1, 2, 1.6);
    }
    // main mask
    g.fillStyle = look.mask || '#cfc8bd'; g.beginPath(); g.ellipse(8, -140, 12, 16, 0, 0, TAU); g.fill();
    g.fillStyle = '#1a1a20'; g.beginPath(); g.ellipse(4, -142, 2.4, 3.4, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(12, -142, 2.4, 3.4, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(120,80,140,.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(3, -133); g.quadraticCurveTo(8, -130, 13, -133); g.stroke();
    // glass core in the chest
    const pulse = .6 + Math.sin(st.time * 2.2) * .2;
    g.fillStyle = 'rgba(192,166,255,' + pulse + ')'; g.beginPath(); g.arc(2, -104, 7, 0, TAU); g.fill();
    for (let i = 0; i < 6; i++) { const a = st.time + i; g.strokeStyle = 'rgba(192,166,255,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(2, -104); g.lineTo(2 + Math.cos(a) * 22, -104 + Math.sin(a) * 22); g.stroke(); }
    // floating voices
    for (let i = 0; i < 5; i++) {
      const a = st.time * .7 + i * 1.3, r = 34 + (i % 2) * 12;
      g.fillStyle = 'rgba(230,220,250,' + (.12 + (i % 3) * .05) + ')';
      g.beginPath(); g.arc(Math.cos(a) * r, -110 + Math.sin(a * 1.4) * 26, 1.6 + (i % 2), 0, TAU); g.fill();
    }
  }

  // ---------------------------------------------------------------- preview
  function drawPreview(canvas, calling, look, time) {
    const g = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    g.clearRect(0, 0, W, H);
    const grd = g.createRadialGradient(W * .5, H * .38, 10, W * .5, H * .55, W * .7);
    grd.addColorStop(0, 'rgba(224,168,78,.12)'); grd.addColorStop(.6, 'rgba(30,24,18,.35)'); grd.addColorStop(1, 'rgba(10,8,6,0)');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    const s = H / 150;
    drawCharacter(g, Object.assign({ tall: 1 }, look), {
      x: W * .5, y: H * .92, fx: .25, fy: 1, speed: 0, phase: 0, time: time,
      weapon: calling.weapon, weaponOff: calling.armor === 'buckler' ? 'buckler' : null, scale: s, rim: 1,
    });
  }

  return { drawCharacter, drawEnemy, drawPreview, drawWeapon };
})();

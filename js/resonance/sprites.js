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
      g.strokeStyle = rgba(shade(cloak, .35), .28); g.lineWidth = 1.4;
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
    // apron / dress / robe
    if (look.apron) {
      poly(g, [[-12, shY + 10], [12, shY + 10], [15, hipY + 22], [-14, hipY + 22]], look.apron, 'rgba(40,30,20,.25)');
      g.strokeStyle = 'rgba(120,100,70,.3)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(-10, shY + 20); g.lineTo(-10, hipY + 18); g.moveTo(8, shY + 24); g.lineTo(9, hipY + 19); g.stroke();
    }
    if (look.dress) {
      poly(g, [[-12, hipY - 4], [12, hipY - 4], [19 + Math.sin(st.time * 3 + (st.seed || 0)) * 2, hipY + 28], [-18, hipY + 28]], look.dress, 'rgba(20,15,10,.3)');
      g.strokeStyle = rgba(shade(look.dress, .3), .4); g.lineWidth = 1;
      g.beginPath(); g.moveTo(-10, hipY + 4); g.quadraticCurveTo(-4, hipY + 16, -2, hipY + 26); g.stroke();
    }
    // shawl
    if (look.shawl) {
      g.save(); g.globalAlpha = .9;
      poly(g, [[-torsoW - 2, shY + 1], [torsoW + 2, shY + 1], [torsoW - 1, shY + 12], [0, shY + 18], [-torsoW + 1, shY + 12]], look.shawl, 'rgba(20,15,10,.3)');
      g.strokeStyle = rgba(shade(look.shawl, .35), .35); g.lineWidth = 1;
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 4, shY + 3); g.lineTo(i * 5, shY + 15); g.stroke(); }
      g.restore();
    }
    g.restore();

    // ---- front leg
    drawLeg(g, p.kneeL, p.footL, coat, trim, fy, false);

    // ---- arms
    if (glassArm) {
      // the arm of living glass: translucent, lit from inside
      const sh = [p.shoulderW * .9, shY], el = [p.elbowL[0] * .8, p.elbowL[1]], hd = [p.handL[0] * .9, p.handL[1]];
      limb(g, sh[0], sh[1], el[0], el[1], 6.5, 5, '#2b3a3a', 'rgba(30,50,48,.6)');
      g.save(); g.globalAlpha = .72;
      limb(g, el[0], el[1], hd[0], hd[1], 5, 3.4, '#5ad8c4', 'rgba(180,255,240,.6)');
      g.globalAlpha = .3; ellipseShape(g, (el[0] + hd[0]) / 2, (el[1] + hd[1]) / 2, 10, 10, '#9ff5e4');
      g.restore();
      g.strokeStyle = 'rgba(200,255,244,.55)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(el[0] - 1, el[1]); g.lineTo(hd[0] - 2, hd[1] - 2); g.stroke();
    } else {
      drawArm(g, [p.shoulderW * .9 + fx * 2, shY], p.elbowL, p.handL, coat, skin, false);
    }

    // ---- head
    drawHead(g, look, headX, headY, profile, back, st, p, skin, hair, female);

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
    g.strokeStyle = rgba(shade(c, .28), .7); g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(hand[0] - 3, hand[1] - 2); g.lineTo(hand[0] + 3, hand[1] - 1); g.stroke();
  }

  function drawHead(g, look, x, y, profile, back, st, p, skin, hair, female) {
    g.save();
    g.translate(x, y);
    g.rotate((p.headTilt || 0) + (st.hurt ? .12 : 0));
    // neck
    limb(g, 0, 8, 0, 0, 4, 4.5, shade(skin, -.12), false);
    const hw = female ? 10.5 : 11.5, hh = 13;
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
      // eyes
      const ex = profile ? hw * .42 : hw * .38;
      const eyeCol = st.hurt ? '#8a3a2a' : (look.eye || '#2a2019');
      g.fillStyle = eyeCol;
      if (profile) { g.beginPath(); g.ellipse(ex, -1, 1.9, 1.5, 0, 0, TAU); g.fill(); }
      else {
        g.beginPath(); g.ellipse(-ex, -1.5, 2.1, 1.6, -.06, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(ex, -1.5, 2.1, 1.6, .06, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,248,232,.8)'; g.fillRect(-ex + .3, -2.2, .8, .8); g.fillRect(ex - 1.1, -2.2, .8, .8);
      }
      // brows
      g.strokeStyle = rgba(shade(hair, -.15), .85); g.lineWidth = 1.3;
      if (profile) { g.beginPath(); g.moveTo(ex - 2, -5); g.lineTo(ex + 2, -4.6); g.stroke(); }
      else {
        g.beginPath(); g.moveTo(-ex - 2.4, -4.6 - (st.angry ? 1 : 0)); g.lineTo(-ex + 2, -5.1); g.stroke();
        g.beginPath(); g.moveTo(ex + 2.4, -4.6 - (st.angry ? 1 : 0)); g.lineTo(ex - 2, -5.1); g.stroke();
      }
      // nose
      g.strokeStyle = rgba(shade(skin, -.28), .6); g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(profile ? hw * .72 : .8, -1); g.lineTo(profile ? hw * .8 : 1.6, 3.4); g.lineTo(profile ? hw * .55 : .2, 4); g.stroke();
      // mouth
      g.strokeStyle = look.lip || 'rgba(120,60,52,.75)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(-3, 7.4); g.quadraticCurveTo(0, 8.6, 3, 7.2); g.stroke();
      // stubble / beard
      if (look.beard) {
        g.fillStyle = rgba(hair, .7);
        g.beginPath(); g.moveTo(-hw * .75, 5); g.quadraticCurveTo(0, 17, hw * .75, 5); g.quadraticCurveTo(hw * .5, 12, 0, 13); g.quadraticCurveTo(-hw * .5, 12, -hw * .75, 5); g.fill();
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
    g.save(); g.translate(st.x, st.y); g.scale(s * flip, s);
    if (st.dead) { g.globalAlpha = .45; g.rotate(-1.1); g.translate(0, -4); }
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
      // the bell helm / silver mask
      if (def.kind !== 'caster') {
        g.save(); g.translate(st.x * 0, 0); // local space already
        g.fillStyle = look.bell || '#a8863f';
        g.beginPath(); g.ellipse(0, -77, 14, 17, 0, Math.PI, TAU); g.fill();
        g.fillStyle = 'rgba(30,24,16,.5)'; g.fillRect(-10, -78, 20, 3);
        g.fillStyle = 'rgba(142,230,210,.55)'; g.beginPath(); g.arc(0, -84, 2.4, 0, TAU); g.fill();
        g.restore();
      } else {
        g.fillStyle = look.mask || '#c9c6bd';
        g.beginPath(); g.ellipse(0, -73, 9, 13, 0, 0, TAU); g.fill();
        g.fillStyle = '#22242a'; g.fillRect(-6, -78, 4, 2); g.fillRect(2, -78, 4, 2);
        g.strokeStyle = 'rgba(60,60,60,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-8, -68); g.lineTo(8, -68); g.stroke();
        // press in the off hand
        g.fillStyle = look.press || '#8ee6d2'; g.fillRect(-26, -46, 8, 8);
      }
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

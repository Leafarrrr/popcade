// His hand, drawn in code to look like the grey hands on the user's reference sheet (art-sheets/59.webp):
// a lilac-grey cartoon glove with a thick navy outline, a white shine on the fingertips and knuckles, and a
// navy cuff. Drawn in code, not painted, so it can take any pose: curl round a block, slap the glass, wave.
// It only draws: demo.js moves it. Units are CSS pixels at scale 1, around the grip point: the middle of the
// knuckles, fingers up. Every shape here is the skin itself; the outline goes around the outside.

export const SKIN = { light: '#d6d5e2', base: '#b5b5c5', shade: '#9b9ab1', crease: '#77768f' };
export const LINE_INK = '#120e30';
export const CUFF = { base: '#2b2b56', light: '#41406f', dark: '#1e1d42' };
/** How thick the outline is. */
export const LINE = 3.6;
/** How thick the lines between the fingers are: thinner than the outline, and they fade into the hand. */
const SEAM = 2.5;

// Each finger, from the index to the little one, as seen from the back: [x of the middle of its base, width,
// length, turn when spread wide, turn at rest, how much lower it starts]. Side by side, they touch.
const FINGERS = [[-20, 13.4, 36, -0.42, -0.07, 1.5], [-6.6, 13.8, 41, -0.04, -0.05, 0], [6.8, 13.4, 38, 0.25, -0.03, 1], [19.3, 11.8, 28, 0.95, 0, 4.5]];
const THUMB = { x: -19, y: 23, rest: -0.95, open: -0.4, curl: 0.75, len: 28, w: 13.5 };
/** Where the back of the hand begins: the fingers' lines and shading fade out about here. */
const KNUCKLES = -3;

/**
 * Where each finger and the thumb are: [x, y, turn, length, width, bend], the thumb last. `m` is -1 when the palm
 * faces out. A curling finger bends at its middle knuckle, its tip hooking toward the thumb, like a claw.
 */
export function digits(curl, spread, m) {
  // Curling, the fingers also lean toward the thumb, the way a hand closes.
  const bend = -Math.min(1.3, 3.2 * curl) * m;
  const fingers = FINGERS.map(([x, w, len, open, rest, drop], i) => [x * m, drop, ((rest + open * spread) * (1 - 0.35 * curl) - 0.22 * curl) * m, len * (1 - 0.32 * curl), w, bend * (1 - 0.12 * i)]);
  const { x, y, rest, open, len, w } = THUMB;
  return [...fingers, [x * m, y, (rest + open * spread + THUMB.curl * curl) * m, len * (1 - 0.25 * curl), w, 0]];
}

/** A finger from its base (0, 0) to its tip at -len, `w` wide, with a round tip and a round bottom inside the palm. */
const capsule = (len, w) => { const p = new Path2D(); p.roundRect(-w / 2, -len, w, len + w / 2, w / 2); return p; };
const placed = (p, x, y, turn) => { const q = new Path2D(); q.addPath(p, new DOMMatrix().translate(x, y).rotate((turn * 180) / Math.PI)); return q; };

/** The palm and the wrist: as wide as the four fingers at the knuckles, narrowing to the wrist. */
function palmPath() {
  const p = new Path2D();
  p.moveTo(-22.5, KNUCKLES);
  p.lineTo(22.5, KNUCKLES);
  p.bezierCurveTo(26, KNUCKLES, 27, 1, 27, 7);
  p.bezierCurveTo(27, 22, 21, 32, 15, 40);
  p.lineTo(14.6, 50);
  p.lineTo(-14.6, 50);
  p.lineTo(-15, 40);
  p.bezierCurveTo(-21, 32, -27, 22, -27, 7);
  p.bezierCurveTo(-27, 1, -26, KNUCKLES, -22.5, KNUCKLES);
  p.closePath();
  return p;
}
const PALM = typeof Path2D === 'undefined' ? null : palmPath();

/** The sprite's box in units, and where the grip point is in it. */
export const SPRITE = { w: 124, h: 140, x: 62, y: 64 };

/** A canvas for one sprite layer, its drawing already moved to the grip point. */
function layer(k) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(SPRITE.w * k);
  c.height = Math.ceil(SPRITE.h * k);
  const g = c.getContext('2d');
  g.setTransform(k, 0, 0, k, SPRITE.x * k, SPRITE.y * k);
  return [c, g];
}
/** Runs `draw` on a layer with no transform: to clear it or to copy another layer onto it. */
const flat = (g, draw) => { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); draw(); g.restore(); };
const wipe = ([c, g]) => { flat(g, () => g.clearRect(0, 0, c.width, c.height)); g.globalCompositeOperation = 'source-over'; };

/**
 * Fades out what is on a layer toward the palm, along a finger: whole until 5 units above where the finger
 * meets the back of the hand, gone 3 units below it. `reach` is how far that is from the finger's base.
 */
function fade(g, x, y, turn, reach) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  const ramp = g.createLinearGradient(0, -reach - 5, 0, -reach + 3);
  ramp.addColorStop(0, '#000');
  ramp.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = ramp;
  g.fillRect(-SPRITE.w, -SPRITE.h * 2, SPRITE.w * 2, SPRITE.h * 4);
  g.restore();
}

/**
 * The hand in one pose, drawn into a canvas SPRITE.w × SPRITE.h units at `k` pixels a unit. curl: 0 open, 1 a fist.
 * spread: 0 fingers together, 1 spread wide. palm: true when the palm faces out.
 */
export function paintHand(curl, spread, palm, k) {
  const m = palm ? -1 : 1;
  const parts = digits(curl, spread, m);
  const [tx, ty, tturn, tlen, tw] = parts.pop();
  const fingers = parts.map(([x, y, turn, len, w, bend]) => {
    // The first bone, then the tip, turned by the bend.
    const a = bend ? len * 0.56 : len;
    const jx = x + a * Math.sin(turn);
    const jy = y - a * Math.cos(turn);
    const path = placed(capsule(a, w), x, y, turn);
    if (bend) path.addPath(placed(capsule(len - a, w), jx, jy, turn + bend));
    // How far up the finger, from its base, the back of the hand ends.
    const reach = (y - KNUCKLES) / Math.max(0.5, Math.cos(turn));
    return { x, y, turn, len, w, a, jx, jy, bend, reach, path };
  });
  const hand = placed(capsule(tlen, tw), tx, ty, tturn);
  hand.addPath(PALM);

  const [sprite, g] = layer(k);
  const skin = layer(k);
  const rim = layer(k);
  const temp = layer(k);
  const s = skin[1];
  const r = rim[1];
  const t = temp[1];

  // The outline all round the hand, under everything.
  g.fillStyle = LINE_INK;
  g.strokeStyle = LINE_INK;
  g.lineWidth = LINE * 2;
  g.lineJoin = 'round';
  for (const p of [hand, ...fingers.map((f) => f.path)]) { g.fill(p); g.stroke(p); }

  const light = s.createRadialGradient(-12, -8, 6, -6, 2, 62);
  light.addColorStop(0, SKIN.light);
  light.addColorStop(0.5, SKIN.base);
  light.addColorStop(1, SKIN.shade);

  // A finger (or the thumb) is round: lighter down its left side, darker down its right, fading out where it
  // meets the back of the hand; a white shine near its tip. A bent finger's two bones each shade their own side
  // of the line that halves the bend (`cut`), so the shading does not double up at the knuckle.
  const round = (x, y, turn, len, w, reach, shine, cut) => {
    wipe(temp);
    t.save();
    if (cut) {
      const frame = t.getTransform();
      t.translate(cut.x, cut.y);
      t.rotate(cut.turn);
      t.beginPath();
      t.rect(-SPRITE.w, cut.tip ? -SPRITE.h : 0, SPRITE.w * 2, SPRITE.h);
      t.clip();
      t.setTransform(frame);
    }
    t.translate(x, y);
    t.rotate(turn);
    const side = t.createLinearGradient(-w / 2, 0, w / 2, 0);
    side.addColorStop(0, 'rgba(255, 255, 255, .24)');
    side.addColorStop(0.38, 'rgba(255, 255, 255, 0)');
    side.addColorStop(0.6, 'rgba(90, 88, 122, 0)');
    side.addColorStop(1, 'rgba(90, 88, 122, .45)');
    t.fillStyle = side;
    t.fillRect(-w / 2, -len, w, len + w / 2);
    t.restore();
    if (reach !== null) fade(t, x, y, turn, reach);
    flat(s, () => s.drawImage(temp[0], 0, 0));
    if (shine && len > w * 0.9) {
      s.save();
      s.translate(x, y);
      s.rotate(turn);
      s.fillStyle = 'rgba(255, 255, 255, .92)';
      s.beginPath(); s.ellipse(-w * 0.18, -len + w * 0.46, w * 0.12, w * 0.23, -0.3, 0, 7); s.fill();
      s.restore();
    }
  };

  // One part at a time, from the back to the front: the palm and thumb, then the little finger to the index,
  // so a bent fingertip lies over the next finger, with a line between them.
  const part = (path, details, f) => {
    // The skin: flat, lit from the top left like the whole hand, then this part's own shading.
    wipe(skin);
    s.fillStyle = SKIN.base;
    s.fill(path);
    s.globalCompositeOperation = 'source-atop';
    s.fillStyle = light;
    s.fillRect(-SPRITE.x, -SPRITE.y, SPRITE.w, SPRITE.h);
    details();
    // A soft shadow inside the outline, along its bottom right.
    wipe(rim);
    r.fillStyle = 'rgba(64, 62, 98, .32)';
    r.fillRect(-SPRITE.x, -SPRITE.y, SPRITE.w, SPRITE.h);
    r.globalCompositeOperation = 'destination-out';
    r.fillStyle = '#000';
    r.save(); r.translate(-2.4, -2.6); r.fill(path); r.restore();
    if (f) fade(r, f.x, f.y, f.turn, f.reach);
    flat(s, () => s.drawImage(rim[0], 0, 0));
    // Faint scanlines, like a figure on an old tape.
    s.fillStyle = 'rgba(24, 22, 56, .03)';
    for (let y = -SPRITE.y; y < SPRITE.h - SPRITE.y; y += 3) s.fillRect(-SPRITE.x, y, SPRITE.w, 1.1);
    flat(g, () => g.drawImage(skin[0], 0, 0));
    if (!f) return;
    // The line around this finger, over the finger behind it, fading into the back of the hand.
    wipe(temp);
    t.strokeStyle = LINE_INK;
    t.lineWidth = SEAM * 2;
    t.lineJoin = 'round';
    t.stroke(path);
    t.globalCompositeOperation = 'destination-out';
    t.fill(path);
    fade(t, f.x, f.y, f.turn, f.reach);
    flat(g, () => g.drawImage(temp[0], 0, 0));
  };

  part(hand, () => {
    round(tx, ty, tturn, tlen, tw, 10, true); // the thumb, fading where it joins the hand
    s.lineCap = 'round';
    if (palm) {
      // The lines of the palm.
      s.strokeStyle = SKIN.crease;
      s.lineWidth = 1.7;
      s.beginPath(); s.moveTo(-17, 15); s.quadraticCurveTo(-5.5, 7, 6.5, 6); s.stroke();
      s.beginPath(); s.moveTo(-2, 26.5); s.quadraticCurveTo(3, 17.5, 11.5, 14.5); s.stroke();
    } else {
      // The back of the hand: a shine on the knuckles and three faint tendons.
      s.fillStyle = 'rgba(255, 255, 255, .85)';
      s.beginPath(); s.ellipse(-9, 13, 2.5, 6, 0.55, 0, 7); s.fill();
      s.strokeStyle = 'rgba(119, 118, 143, .8)';
      s.lineWidth = 1.5;
      for (const [x0, y0, x1, y1] of [[3, 12, 6.5, 22.5], [8.5, 12, 12, 23.5], [14, 11, 16.5, 20.5]]) { s.beginPath(); s.moveTo(x0, y0); s.lineTo(x1, y1); s.stroke(); }
    }
  });
  for (const f of [...fingers].reverse()) {
    part(f.path, () => {
      if (!f.bend) return round(f.x, f.y, f.turn, f.len, f.w, f.reach, true);
      const knuckle = { x: f.jx, y: f.jy, turn: f.turn + f.bend / 2 };
      round(f.x, f.y, f.turn, f.a + f.w, f.w, f.reach, false, { ...knuckle, tip: false });
      round(f.jx, f.jy, f.turn + f.bend, f.len - f.a, f.w, null, true, { ...knuckle, tip: true });
      // A gripping hand, seen from behind: a crease where each finger folds over at the knuckle.
      if (!palm && curl > 0.3) {
        s.strokeStyle = `rgba(110, 108, 140, ${Math.min(0.8, (curl - 0.3) * 2.4)})`;
        s.lineWidth = 1.5;
        s.lineCap = 'round';
        s.save(); s.translate(f.x, f.y); s.rotate(f.turn);
        s.beginPath(); s.arc(0, -f.a, f.w * 0.3, Math.PI * 0.2, Math.PI * 0.8); s.stroke();
        s.restore();
      }
    }, f);
  }
  return sprite;
}

/**
 * The sleeve and its cuff, around the same grip point: the sleeve goes on far below, off the screen.
 * `front` false draws the sleeve (behind the hand), true the cuff (over the wrist). A shadow set on `g` falls
 * once, from the outline.
 */
export function paintCuff(g, front) {
  const [x, y, w, h, r] = front ? [-17, 46, 34, 12.5, 4] : [-14.5, 54, 29, 2600, 5];
  const shadow = g.shadowColor;
  g.fillStyle = LINE_INK;
  g.beginPath(); g.roundRect(x - LINE, y - LINE, w + LINE * 2, h + LINE * 2, r + LINE); g.fill();
  g.shadowColor = 'transparent';
  if (front) {
    g.fillStyle = CUFF.base;
    g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
    g.fillStyle = CUFF.light;
    g.beginPath(); g.roundRect(x + 2.5, y + 1.8, w - 5, 2.8, 1.4); g.fill();
  } else {
    const cloth = g.createLinearGradient(x, 0, x + w, 0);
    cloth.addColorStop(0, CUFF.dark);
    cloth.addColorStop(0.4, CUFF.base);
    cloth.addColorStop(1, CUFF.dark);
    g.fillStyle = cloth;
    g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
  }
  g.shadowColor = shadow;
}

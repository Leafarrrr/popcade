// His hand: the grey glove the user painted, in 36 poses (sheets 68–72), packed a sheet to a picture in
// img/scenery/hands-<n>.webp and drawn as painted, a pose at a time, like the frames of a cartoon. His arm is drawn in
// code, in the colours of the painted sleeve (pose 33): it comes up from below the bottom of the screen, or down from
// the top, and bends to the cuff. And his handprint, which is the slapping hand's own outline in the fog on the glass.

/**
 * The poses, by their numbers on the sheets: [picture, x, y, w, h, and the middle of the cuff's bottom edge, x and y],
 * where the arm goes in. Every pose is painted with its cuff at the bottom and the arm leaving it straight down, so the
 * poses line up by the cuff: going from one to the next keeps the cuff, and the arm, where they are.
 *   1–8    picking up a block, seen from above: reaching in, about to grab, closing, gripping, gripping lifted and
 *          tilted left, and right, letting go, leaving
 *   9–16   slapping the board: raised, winding up, coming down, the slap, holding it down, peeling off, lifting
 *          away; 16 the palm pressed on the glass (painted as a left hand, so mirrored)
 *   17–20  sweeping: on its edge, sweeping, sweeping hard, the follow-through
 *   21–24  a big grab: open, closing, holding, pulling
 *   25–29  a sticker: pinching it, pinching it lifted, pressing it down; waving tilted left, and upright
 *   31–32  knocking on the glass: pulled back, the knock
 *   34–40  pointing, wagging "no" to the left and to the right, thumbs up, ready to flick
 * Not here: 30 came out as a left hand (the wave turns 29 instead), 33 is the sleeve (drawn in code), and the user
 * doesn't want 37 or 39 (a thumbs down is 38 upside down, the arm coming down from the top).
 */
export const POSES = {
  1: [1, 0, 0, 305, 433, 180, 428],
  2: [1, 311, 0, 321, 409, 183, 404],
  3: [1, 638, 0, 331, 381, 190, 376],
  4: [1, 975, 0, 296, 344, 169.5, 339],
  5: [1, 1277, 0, 318, 383, 189.5, 376],
  6: [1, 1601, 0, 318, 376, 152.5, 371],
  7: [1, 1925, 0, 370, 429, 197, 424],
  8: [1, 2301, 0, 325, 404, 195.5, 399],
  9: [2, 0, 0, 296, 439, 170, 434],
  10: [2, 302, 0, 315, 411, 178.5, 406],
  11: [2, 623, 0, 371, 420, 195, 414],
  12: [2, 1000, 0, 440, 317, 222, 312],
  13: [2, 1446, 0, 356, 384, 194.5, 379],
  14: [2, 1808, 0, 330, 374, 187.5, 369],
  15: [2, 2144, 0, 332, 365, 194, 360],
  16: [2, 2482, 0, 382, 420, 199, 415],
  17: [3, 0, 0, 176, 421, 101.5, 416],
  18: [3, 182, 0, 225, 419, 149, 414],
  19: [3, 413, 0, 283, 392, 206.5, 387],
  20: [3, 702, 0, 364, 405, 284, 400],
  21: [3, 1072, 0, 376, 423, 210.5, 417],
  22: [3, 1454, 0, 350, 406, 203.5, 402],
  23: [3, 1810, 0, 334, 383, 189.5, 379],
  24: [3, 2150, 0, 333, 333, 186, 329],
  25: [4, 0, 0, 291, 353, 150.5, 348],
  26: [4, 297, 0, 325, 414, 181.5, 409],
  27: [4, 628, 0, 271, 414, 134, 409],
  28: [4, 905, 0, 365, 419, 206, 414],
  29: [4, 1276, 0, 312, 424, 133, 420],
  31: [4, 1594, 0, 301, 338, 162, 334],
  32: [4, 1901, 0, 389, 336, 214.5, 332],
  34: [5, 0, 0, 280, 422, 141.5, 417],
  35: [5, 286, 0, 304, 388, 180, 383],
  36: [5, 596, 0, 283, 384, 119.5, 379],
  38: [5, 885, 0, 275, 413, 155.5, 408],
  40: [5, 1166, 0, 305, 385, 172.5, 380],
};

/**
 * Points of some poses, in the pose's own picture pixels:
 *   hold  where something held has its near edge: the top of a fist, where the pinching fingertips meet
 *   out   which way something held sticks out of the fingers, as a direction; straight up where not given
 *   palm  the middle of the hand held flat, which is the middle of its print
 *   tip   the two fingertips that press a sticker down
 *   mid   the middle of the glove
 */
const POINTS = {
  4: { hold: [150, 47] },
  5: { hold: [148, 46] },
  6: { hold: [184, 47] },
  13: { palm: [178.5, 166] },
  17: { mid: [94, 203] },
  23: { hold: [175, 172] },
  24: { hold: [170, 150] },
  25: { hold: [32, 98], out: [-1, -0.1] },
  26: { hold: [36, 80], out: [-1, -0.15] },
  27: { tip: [124, 40] },
  31: { mid: [153.5, 140] },
  32: { mid: [202, 140] },
  38: { mid: [142, 211] },
};

/** The later sheets were painted a little bigger than the first: this brings each picture to its size. */
const SHEET_SCALE = [0, 1, 0.968, 0.974, 0.949, 0.915];
/** One picture pixel of the first sheet in the units the hand is moved in: pose 1 is about 100 × 143 of them. */
export const UNIT = 0.33;
/** How wide the cuff is, in picture pixels of the first sheet. */
export const CUFF = 150;

const pics = {};
/** Starts loading the five pictures. */
export function loadHands() {
  if (pics[1]) return;
  for (let n = 1; n <= 5; n++) {
    const img = new Image();
    img.decoding = 'async';
    img.src = `img/scenery/hands-${n}.webp`;
    pics[n] = img;
  }
}

/** A pose, once its picture has loaded: the picture, where the pose is in it, its cuff, and its size. Or null. */
export function handPose(n) {
  loadHands();
  const p = POSES[n];
  const img = p && pics[p[0]];
  if (!img?.complete || !img.naturalWidth) return null;
  return { img, x: p[1], y: p[2], w: p[3], h: p[4], cuff: [p[5], p[6]], k: SHEET_SCALE[p[0]] };
}

/** Resolves once the picture with pose `n` has loaded, or could not be had. */
export function handReady(n) {
  loadHands();
  return pics[POSES[n][0]].decode().catch(() => {});
}

/** A point of a pose (see POINTS) from the middle of its cuff's bottom edge, in hand units; null if it has none. */
export function handPoint(n, name) {
  const at = POINTS[n]?.[name];
  const p = POSES[n];
  if (!at || !p) return null;
  const k = SHEET_SCALE[p[0]];
  return [(at[0] - p[5]) * k, (at[1] - p[6]) * k];
}

/** Which way something held sticks out of a pose's fingers (see POINTS), as a length-1 direction in the picture. */
export function handOut(n) {
  const [x, y] = POINTS[n]?.out || [0, -1];
  const l = Math.hypot(x, y);
  return [x / l, y / l];
}

/**
 * His arm, in CSS pixels: a sleeve from (cx, cy), under the cuff, to the shoulder (rx, ry), off the screen. It
 * leaves the cuff along (dx, dy) and bends round to the shoulder, `w0` wide at the cuff and wider, `w1`, at the
 * shoulder, as it is nearer. `line` is the width of its outline. Flat, like the painted sleeve. Drawn under the
 * pose, which hides where it starts; whatever shadow is set falls under the sleeve only.
 */
export function paintArm(g, cx, cy, dx, dy, rx, ry, w0, w1, line) {
  const far = Math.hypot(rx - cx, ry - cy);
  const [qx, qy] = [cx + dx * far * 0.45, cy + dy * far * 0.45];
  const [left, right] = [[], []];
  const N = 20;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const u = 1 - t;
    const [x, y] = [u * u * cx + 2 * u * t * qx + t * t * rx, u * u * cy + 2 * u * t * qy + t * t * ry];
    let [tx, ty] = [u * (qx - cx) + t * (rx - qx), u * (qy - cy) + t * (ry - qy)];
    const n = Math.hypot(tx, ty) || 1;
    [tx, ty] = [tx / n, ty / n];
    const half = (w0 + (w1 - w0) * t) / 2;
    left.push([x + ty * half, y - tx * half]);
    right.push([x - ty * half, y + tx * half]);
  }
  g.save();
  g.beginPath();
  for (const [x, y] of left) g.lineTo(x, y);
  for (const [x, y] of right.reverse()) g.lineTo(x, y);
  g.closePath();
  g.fillStyle = '#323559'; // the painted sleeve
  g.fill();
  g.shadowColor = 'transparent';
  g.strokeStyle = '#07061f'; // the outline of the cuffs
  g.lineWidth = line;
  g.lineJoin = 'round';
  g.stroke();
  g.restore();
}

// ================================================================ his handprint

/** The print is the outline of pose 13, the hand held flat on the board, down to its wrist: so tall, down to here. */
const PRINT = { pose: 13, wrist: 306, tall: 290 };
const arts = new Map();

/**
 * His handprint, `size` wide, upright, `k` pixels to a unit: a patch of fog, and in it the hand's outline, where
 * the fog is wiped away and the dark behind the glass shows through, with a bright edge where the water gathered
 * and a few drips. The canvas is 1.3 × `size` square, the print in its middle. `seed` keeps each one the same.
 * Its middle is pose 13's palm point and its glove is 0.9 × `size` tall, so the hand that left it fits it.
 */
export function printArt(size, seed, k) {
  const key = `${Math.round(size * k)}|${seed}`;
  if (arts.has(key)) return arts.get(key);
  const u = Math.max(8, size * k);
  const S = Math.ceil(u * 1.3);
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  let n = (seed * 9301 + 49297) % 233280;
  const next = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };

  // The fog: a soft, thick square that hides every square under it, billows all round its edge, some patches
  // thinner and some thicker, and a frosty grain.
  g.save();
  g.shadowColor = 'rgba(210, 217, 234, .95)';
  g.shadowBlur = u * 0.06;
  g.shadowOffsetX = S * 4;
  g.fillStyle = '#000';
  g.beginPath(); g.roundRect(S / 2 - u * 0.54 - S * 4, S / 2 - u * 0.54, u * 1.08, u * 1.08, u * 0.2); g.fill();
  g.restore();
  g.translate(S / 2, S / 2);
  for (let i = 0; i < 26; i++) {
    const [turn, far, r] = [(i / 26) * Math.PI * 2 + next() * 0.3, u * (0.38 + next() * 0.12), u * (0.09 + next() * 0.09)];
    const [bx, by] = [Math.cos(turn) * far, Math.sin(turn) * far];
    const f = g.createRadialGradient(bx, by, 0, bx, by, r);
    f.addColorStop(0, 'rgba(226, 231, 244, .62)');
    f.addColorStop(1, 'rgba(226, 231, 244, 0)');
    g.fillStyle = f;
    g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill();
  }
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 9; i++) {
    const [bx, by, r] = [(next() - 0.5) * u * 0.7, (next() - 0.5) * u * 0.7, u * (0.12 + next() * 0.16)];
    const f = g.createRadialGradient(bx, by, 0, bx, by, r);
    f.addColorStop(0, i % 2 ? 'rgba(246, 248, 255, .28)' : 'rgba(170, 180, 208, .2)');
    f.addColorStop(1, 'rgba(200, 208, 228, 0)');
    g.fillStyle = f;
    g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  const grain = Math.max(1, u / 160);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = next() < 0.55 ? 'rgba(255, 255, 255, .26)' : 'rgba(140, 150, 184, .2)';
    const r = grain * (0.6 + next() * 1.4);
    g.fillRect(next() * S, next() * S, r, r);
  }
  g.globalCompositeOperation = 'source-over';

  const P = handPose(PRINT.pose);
  if (!P) return c; // only the fog until the hand has loaded, and not kept
  const scale = (u * 0.9) / PRINT.tall;
  const [ax, ay] = POINTS[PRINT.pose].palm;
  /** The glove, down to the wrist, drawn where it goes. */
  const glove = (mg) => mg.drawImage(P.img, P.x, P.y, P.w, PRINT.wrist, 0, 0, P.w, PRINT.wrist);
  /** The hand's outline filled with `fill`. Below the palm it ends in a rounded heel, the wrist left out. */
  const palm = (fill) => {
    const m = document.createElement('canvas');
    m.width = m.height = S;
    const mg = m.getContext('2d');
    mg.translate(S / 2, S / 2);
    mg.scale(scale, scale);
    mg.translate(-ax, -ay);
    glove(mg);
    mg.setTransform(1, 0, 0, 1, 0, 0);
    mg.globalCompositeOperation = 'source-in';
    mg.fillStyle = fill(mg);
    mg.fillRect(0, 0, S, S);
    // A wide oval fade from the middle of the palm: the thumb and the little finger stay, the wrist goes.
    mg.globalCompositeOperation = 'destination-out';
    mg.translate(S / 2, S / 2);
    mg.scale(scale * 1.9, scale);
    const fade = mg.createRadialGradient(0, 0, 92, 0, 0, 124);
    fade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 1)');
    mg.fillStyle = fade;
    mg.fillRect(-400, 0, 800, 600);
    return m;
  };

  // A bright edge all round, where the water gathered: the outline a little bigger, in white, under the dark.
  const rim = palm(() => 'rgba(246, 249, 255, .92)');
  const r = Math.max(1, u * 0.013);
  g.save();
  g.shadowColor = 'rgba(255, 255, 255, .7)';
  g.shadowBlur = u * 0.035;
  for (let i = 0; i < 8; i++) g.drawImage(rim, Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r);
  g.restore();

  // The print: dark, darkest at the fingertips, with the painted glove's own shading showing faintly in it.
  const dark = palm((mg) => {
    const f = mg.createLinearGradient(0, S / 2 - u * 0.46, 0, S / 2 + u * 0.4);
    f.addColorStop(0, 'rgba(20, 22, 46, .94)');
    f.addColorStop(1, 'rgba(36, 40, 74, .9)');
    return f;
  });
  const dg = dark.getContext('2d');
  dg.globalCompositeOperation = 'source-atop';
  dg.globalAlpha = 0.2;
  dg.translate(S / 2, S / 2);
  dg.scale(scale, scale);
  dg.translate(-ax, -ay);
  glove(dg);

  // Drips run down from the low edges of the print: the heel, the thumb and the little finger.
  const px = dg.getImageData(0, 0, S, S).data;
  const drips = [];
  const lowest = (x) => { for (let y = S - 1; y > S * 0.3; y--) if (px[(y * S + x) * 4 + 3] > 170) return y; return -1; };
  for (const [from, to] of [[0.17, 0.23], [0.77, 0.83]]) {
    const x = Math.round(S * (from + next() * (to - from)));
    const y = lowest(x);
    if (y > 0) drips.push([x, y - u * 0.03, u * (0.07 + next() * 0.07), u * (0.034 + next() * 0.01)]);
  }
  /** A drip: a teardrop, thin where it leaves the print and swelling into a drop at the end of its run. */
  const drip = (color, grow) => {
    g.fillStyle = color;
    for (const [x, y, len, w] of drips) {
      const [bulb, low] = [w * 0.62 + grow, y + len - w * 0.35];
      g.beginPath();
      g.moveTo(x - w * 0.42 - grow, y);
      g.bezierCurveTo(x - w * 0.24 - grow, y + len * 0.5, x - bulb, low - w * 0.7, x - bulb, low);
      g.arc(x, low, bulb, Math.PI, 0, true);
      g.bezierCurveTo(x + bulb, low - w * 0.7, x + w * 0.24 + grow, y + len * 0.5, x + w * 0.42 + grow, y);
      g.closePath();
      g.fill();
    }
  };
  drip('rgba(246, 249, 255, .8)', r);
  drip('rgba(30, 33, 64, .9)', 0);
  g.drawImage(dark, 0, 0);

  if (arts.size > 12) arts.clear();
  arts.set(key, c);
  return c;
}

/** The size, `s`, that a hand in pose 13 is drawn at to fit a print `size` CSS pixels wide (see printArt). */
export function printScale(size) {
  return (size * 0.9) / PRINT.tall / (UNIT * SHEET_SCALE[POSES[PRINT.pose][0]]);
}

/** The print, `size` wide, with its middle at (x, y), on a canvas with `k` pixels to a unit. */
export function paintPrint(g, x, y, size, turn, alpha, seed, k = Math.min(3, window.devicePixelRatio || 1)) {
  if (alpha <= 0.01) return;
  const art = printArt(size, seed, k);
  const w = art.width / k;
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.globalAlpha *= alpha;
  g.drawImage(art, -w / 2, -w / 2, w, w);
  g.restore();
}

/**
 * A pose by itself, without his arm: the middle of its cuff's bottom edge goes to (x, y), `k` is how big a hand unit
 * is, `a` turns it, and `flip` makes it his left hand. False while its picture is still loading.
 */
export function paintPose(g, n, x, y, k, a = 0, flip = false) {
  const P = handPose(n);
  if (!P) return false;
  const s = k * P.k;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(flip ? -s : s, s);
  g.drawImage(P.img, P.x, P.y, P.w, P.h, -P.cuff[0], -P.cuff[1], P.w, P.h);
  g.restore();
  return true;
}

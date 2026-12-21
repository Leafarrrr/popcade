// His hand: the four grey gloves the user painted (sheet 59), cut out into img/scenery/hand-<pose>.webp and drawn
// exactly as painted. Only the sleeve behind the cuff is drawn in code, off the edge of the screen. And his
// handprint, which is the painted palm pressed into the fog on the glass.

/**
 * The poses, measured on the pictures in their own pixels: the size; `at`, the point the hand is placed by
 * (what it holds, or the middle of the palm); the middle of the cuff; which way the arm leaves the cuff, as
 * painted (radians: 0 is to the right, π/2 straight down); and how wide the cuff is.
 *   reach  the back of the hand, fingers a little curled, coming up from below
 *   grip   from the side, fingers curled down around what it holds, the arm up to the right
 *   slap   the palm, fingers spread
 *   wave   the palm, fingers together, tilted; placed by the wrist, so it waves from there
 */
export const HANDS = {
  reach: { w: 377, h: 558, at: [212, 250], cuff: [218, 496], arm: 1.571, wide: 167 },
  grip: { w: 470, h: 416, at: [255, 335], cuff: [379, 83], arm: 5.445, wide: 172 },
  slap: { w: 509, h: 569, at: [254, 238], cuff: [245, 512], arm: 1.567, wide: 168 },
  wave: { w: 425, h: 528, at: [240, 424], cuff: [257, 466], arm: 1.352, wide: 165 },
};
/** One picture pixel in the units the hand is moved in: the reach pose is 94 × 140 units. */
export const UNIT = 0.25;

const pics = {};
/** The picture of a pose once it has loaded, or null. The first call starts loading all four. */
export function handPic(pose) {
  if (!pics.reach) {
    for (const name of Object.keys(HANDS)) {
      const img = new Image();
      img.decoding = 'async';
      img.src = `img/scenery/hand-${name}.webp`;
      pics[name] = img;
    }
  }
  const img = pics[pose];
  return img?.complete && img.naturalWidth ? img : null;
}
export const loadHands = () => void handPic('reach');
/** Resolves once the picture of a pose has loaded, or could not be had. */
export function handReady(pose) {
  handPic(pose);
  return pics[pose].decode().catch(() => {});
}

/** The sleeve, from the middle of the cuff off the edge of the screen, in picture pixels: drawn under the picture. */
export function paintSleeve(g, pose) {
  const p = HANDS[pose];
  const half = p.wide * 0.4;
  g.save();
  g.translate(p.cuff[0], p.cuff[1]);
  g.rotate(p.arm);
  g.fillStyle = '#25254d'; // a shade darker than the painted cuff
  g.strokeStyle = '#120e30'; // the outline of the pictures
  g.lineWidth = 11;
  g.beginPath();
  g.rect(0, -half, 12000, half * 2);
  g.fill();
  g.stroke();
  g.fillStyle = 'rgba(96, 96, 156, .32)';
  g.fillRect(0, -half * 0.64, 12000, half * 0.3);
  g.restore();
}

// ================================================================ his handprint

/** In the slap picture the glove ends here; the print stops there. */
const WRIST = 452;
const arts = new Map();

/**
 * His handprint, `size` wide, upright, `k` pixels to a unit: a patch of fog, and in it the painted palm, where
 * the fog is wiped away and the dark behind the glass shows through, with a bright edge where the water gathered
 * and a few drips. The canvas is 1.3 × `size` square, the print in its middle. `seed` keeps each one the same.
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

  const img = handPic('slap');
  if (!img) return c; // only the fog until the palm has loaded, and not kept
  const P = HANDS.slap;
  const scale = (u * 0.9) / WRIST;
  const [ax, ay] = P.at;
  /** The palm's outline filled with `fill`. Below the palm it ends in a rounded heel, the wrist left out. */
  const palm = (fill) => {
    const m = document.createElement('canvas');
    m.width = m.height = S;
    const mg = m.getContext('2d');
    mg.translate(S / 2, S / 2);
    mg.scale(scale, scale);
    mg.translate(-ax, -ay);
    mg.drawImage(img, 0, 0, P.w, WRIST, 0, 0, P.w, WRIST);
    mg.setTransform(1, 0, 0, 1, 0, 0);
    mg.globalCompositeOperation = 'source-in';
    mg.fillStyle = fill(mg);
    mg.fillRect(0, 0, S, S);
    // A wide oval fade from the middle of the palm: the thumb and the little finger stay, the wrist goes.
    mg.globalCompositeOperation = 'destination-out';
    mg.translate(S / 2, S / 2);
    mg.scale(scale * 1.9, scale);
    const fade = mg.createRadialGradient(0, 0, 150, 0, 0, 196);
    fade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 1)');
    mg.fillStyle = fade;
    mg.fillRect(-400, 0, 800, 600);
    return m;
  };

  // A bright edge all round, where the water gathered: the palm a little bigger, in white, under the dark.
  const rim = palm(() => 'rgba(246, 249, 255, .92)');
  const r = Math.max(1, u * 0.013);
  g.save();
  g.shadowColor = 'rgba(255, 255, 255, .7)';
  g.shadowBlur = u * 0.035;
  for (let i = 0; i < 8; i++) g.drawImage(rim, Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r);
  g.restore();

  // The print: dark, darkest at the fingertips, with the painted palm's own shading showing faintly in it.
  const dark = palm((mg) => {
    const f = mg.createLinearGradient(0, S / 2 - u * 0.46, 0, S / 2 + u * 0.4);
    f.addColorStop(0, 'rgba(20, 22, 46, .94)');
    f.addColorStop(1, 'rgba(36, 40, 74, .9)');
    return f;
  });
  const dg = dark.getContext('2d');
  dg.globalCompositeOperation = 'source-atop';
  dg.globalAlpha = 0.24;
  dg.translate(S / 2, S / 2);
  dg.scale(scale, scale);
  dg.translate(-ax, -ay);
  dg.drawImage(img, 0, 0, P.w, WRIST, 0, 0, P.w, WRIST);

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

// What twelve runs had when they got to the last fight, 6-3, with the Gold Token: for the test panel, so that a boss
// fight started there is as hard as in a run. Bots that play like people made them. giveKit in engine.js hands one
// out, and less of it before 6-3.
//
//   crowns    and how far each that grows has grown      patterns  their levels, above 1
//   prints    the blockprints bought                     blocks    the special blocks in the bag, by effect
export const KITS = [
  {
    crowns: { yolk: 0, shades: 18, vault: 0, bowling: 0, claw: 0, domino: 0 },
    patterns: {}, prints: { shelf: 1, keeper: 1 },
    blocks: {}, boosters: ['spare'], coins: 26,
  },
  {
    crowns: { top: 0, boomerang: 0, disco: 0, pickaxe: 0, wrecker: 0, skeletonkey: 0 },
    patterns: { single: 3, double: 4, cross: 3, triple: 3, quad: 2, megapop: 2 }, prints: { payday: 1, turbo: 1, shelf: 1, extratray: 1, allup: 1 },
    blocks: { lucky: 3, glitter: 1, zap: 4, gem: 2, jelly: 1 }, boosters: ['patch', 'coinflip'], coins: 3,
  },
  {
    crowns: { brush: 0, colorbomb: 0, spraycan: 0, bowling: 0, gluepot: 0 },
    patterns: { single: 6, double: 4, cross: 2, triple: 2, quad: 2, megapop: 2 }, prints: { allup: 1, payday: 2 },
    blocks: { zap: 2, jelly: 2, lucky: 4, glitter: 1 }, boosters: ['spare', 'eraser'], coins: 7,
  },
  {
    crowns: { earthquake: 0, chest: 0, meteor: 0, domino: 0, wrecker: 0 },
    patterns: { single: 3, double: 4, quad: 2 }, prints: {},
    blocks: { glitter: 3, zap: 2, gem: 1, lucky: 1 }, boosters: ['paint', 'spare'], coins: 3,
  },
  {
    crowns: { album: 4, pictureframe: 0, buzzer: 0, fireworks: 0, avalanche: 0 },
    patterns: { single: 3, double: 2, cross: 2, triple: 2, quad: 2, megapop: 2 }, prints: { extratray: 1, allup: 1, payday: 1 },
    blocks: { zap: 4, lucky: 1, gem: 4, glitter: 3, jelly: 1 }, boosters: ['paint', 'doubleup'], coins: 3,
  },
  {
    crowns: { yolk: 0, slimejar: 18, parachute: 0, jackbox: 0, rocket: 0 },
    patterns: { single: 3, double: 4, cross: 4 }, prints: { extratray: 2, turbo: 1 },
    blocks: { lucky: 2, zap: 3, rainbow: 2, gem: 2, jelly: 1 }, boosters: [], coins: 0,
  },
  {
    crowns: { glowstick: 0, kaleido: 0, gluepot: 0, racecar: 0, cuckoo: 0 },
    patterns: { single: 5, double: 3, cross: 4, triple: 2, quad: 2, megapop: 2 }, prints: { payday: 1, allup: 1 },
    blocks: { rainbow: 1, zap: 2, gem: 2, lucky: 4, jelly: 1 }, boosters: ['patch', 'hammer'], coins: 3,
  },
  {
    crowns: { pictureframe: 0, sequins: 0, slingshot: 0, shuffler: 0, buzzer: 0 },
    patterns: { single: 6, double: 4, cross: 3, triple: 4, quad: 3, megapop: 3 }, prints: { allup: 2 },
    blocks: { gem: 7, rainbow: 2, lucky: 2, zap: 7, jelly: 3, glitter: 1 }, boosters: ['spare', 'paint'], coins: 4,
  },
  {
    crowns: { chemistry: 0, wateringcan: 0, pickaxe: 0, cat: 0, skeletonkey: 0 },
    patterns: { single: 2, double: 2, cross: 2, triple: 3, quad: 2 }, prints: { payday: 1, heavy: 2, turbo: 1 },
    blocks: { jelly: 1, zap: 2, glitter: 1, gem: 2, lucky: 1 }, boosters: ['sacrifice', 'sacrifice'], coins: 10,
  },
  {
    crowns: { lunchbox: 0, colorbomb: 0, pickaxe: 0, champ: 0, fireworks: 0 },
    patterns: { double: 2, cross: 3, triple: 2 }, prints: { extratray: 1, heavy: 1 },
    blocks: { gem: 6, glitter: 1, zap: 3, lucky: 1 }, boosters: ['spare', 'spare'], coins: 1,
  },
  {
    crowns: { shoes: 0, lootbag: 0, pickaxe: 0, tightrope: 0, sardines: 0 },
    patterns: { single: 7, double: 5, cross: 3, triple: 4, quad: 2, megapop: 3 }, prints: { heavy: 1, allup: 1, keeper: 1 },
    blocks: { glitter: 4, zap: 6, gem: 1, jelly: 1 }, boosters: ['spare', 'doubleup'], coins: 0,
  },
  {
    crowns: { yolk: 0, tophat: 20, colorbomb: 0, earthquake: 0, spraycan: 0 },
    patterns: { double: 3 }, prints: {},
    blocks: { jelly: 1, gem: 2, zap: 1, glitter: 1 }, boosters: ['spare'], coins: 9,
  },
];

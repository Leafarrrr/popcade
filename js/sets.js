// What crowns of one build do together. Two of them switch on the trick of their build, and a third and a fourth make it
// better: that is what makes a build play in its own way. A trick changes what can happen on the board or in the player's
// hands. It isn't there to pay points, so a fight still takes as long as it should.
//
// In a text, [p:…] are points and [k:…] the words that matter most.
import { CROWNS, here } from './crowns.js';

/** With this many crowns of a build its trick is on, and with this many it is as good as it gets. */
export const SET = { from: 2, top: 4 };

/** The numbers of the tricks, with 2, 3 and 4 crowns of the build. `boom`: the points for a square that a stone takes along. */
export const T = { bonus: [5, 4, 3], waits: [2, 3, 4], boom: 20, brim: [2, 2, 3], tint: [1, 2, 99], pockets: [1, 2, 3] };

const blocks = (n) => `[k:${n} block${n === 1 ? '' : 's'}]`;
export const SETS = {
  streak: {
    name: 'Bonus Blocks',
    says: [`Every [k:${T.bonus[0]}th pop] of a combo gives you a [k:1-square block]. Keep it until you need it.`, `Every [k:${T.bonus[1]}th pop].`, `Every [k:${T.bonus[2]}rd pop].`],
  },
  bigpop: {
    name: 'Lines Wait',
    says: [`A full line [k:waits] for your next ${blocks(T.waits[0])}. Fill another line, and they pop [k:together].`, `It waits for ${blocks(T.waits[1])}.`, `It waits for ${blocks(T.waits[2])}.`],
  },
  smash: {
    name: 'Stones Are Bombs',
    says: [`A stone you break [k:blows up]: the squares beside it pop too, for [p:${T.boom} points] each.`, 'It takes [k:all squares around it].', 'It sets off [k:other stones] too.'],
  },
  brink: {
    name: 'Steady Hands',
    says: ['While your board is [k:half full], your combo can’t run out.', 'And once a tray, if nothing fits, a block [k:shrinks] until it does.', 'All this from [k:a third full] on.'],
  },
  paint: {
    name: 'Your Color',
    says: [`Pick a [k:color] before each fight: ${blocks(T.tint[0])} of every tray has it.`, `${blocks(T.tint[1])} of every tray.`, '[k:All your blocks].'],
  },
  juggle: {
    name: 'Pockets',
    says: [`Put ${blocks(T.pockets[0])} in your pocket, and use it when you like.`, `Pockets for ${blocks(T.pockets[1])}.`, `Pockets for ${blocks(T.pockets[2])}.`],
  },
};

/** How many crowns of a build are on the shelf. One that somebody has put on the board doesn't count. */
export const manyOf = (run, build) => run.crowns.filter((me) => here(me) && CROWNS[me.id].build === build).length;
/** How good the trick of a build is in this run: 0 if it is off, and 1, 2 or 3 with 2, 3 or 4 crowns. Wild crowns have none. */
export const gradeOf = (run, build) => (SETS[build] ? Math.max(0, Math.min(SET.top, manyOf(run, build)) - SET.from + 1) : 0);
/** One of the numbers above, as this run has it. 0 without the trick. */
export const setOf = (run, build, numbers) => { const grade = gradeOf(run, build); return grade ? numbers[grade - 1] : 0; };
/** The builds of a run that have two crowns or more, the best one first: `[{ build, many, grade }]`. */
export function setsOf(run) {
  return Object.keys(SETS).map((build) => ({ build, many: manyOf(run, build), grade: gradeOf(run, build) })).filter((s) => s.grade)
    .sort((a, b) => b.many - a.many || run.crowns.findIndex((me) => CROWNS[me.id].build === a.build) - run.crowns.findIndex((me) => CROWNS[me.id].build === b.build));
}

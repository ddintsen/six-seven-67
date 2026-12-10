// Picks the games the walkthrough shows on the chain stand-in: Polymarket's
// open games as the listing robot would take them today (the robot's own
// rules, ops/robot/robot.ts), priced as the robot would quote them.
//   node --experimental-strip-types reel/walk/pick.ts
// Writes reel/walk/games.json. The first game is the film's match: the
// team-against-team game that closes last, so the film stays current longest.
import { writeFileSync } from 'node:fs';
import { findCandidates, twoSided } from '../../ops/robot/robot.ts';
import { idFrom } from '../../src/live/listing.ts';

const now = Math.floor(Date.now() / 1000);
const report = { errors: [] as string[] };
// The busiest open events, plus the games of the next ten days (a game days away is not among the busiest yet).
const candidates = await findCandidates(fetch, now, new Set(), report, true, [{ from: now, to: now + 10 * 86_400 }]);
if (report.errors.length) console.log(`errors: ${report.errors.join('; ')}`);
const taken = new Set<string>();
const games = candidates
  // At least a day of trading left, so "closes" on screen is still ahead when the film is watched tomorrow.
  .filter(c => c.close.at >= now + 86_400)
  .sort((a, b) => (b.m.volumeNum ?? 0) - (a.m.volumeNum ?? 0))
  .flatMap(c => {
    const quote = twoSided(Math.round(c.mid * 1000) * 1000, 0);
    let tokens: string[] = [];
    try { tokens = JSON.parse(c.m.clobTokenIds) as string[]; } catch { /* not listable */ }
    if (!quote || tokens.length !== 2) return [];
    return [{
      id: idFrom(c.m.slug, taken), question: c.m.question, rules: c.m.description, conditionId: c.m.conditionId,
      yesTokenId: tokens[0], noTokenId: tokens[1], yesLabel: c.outcomes[0], noLabel: c.outcomes[1], topic: c.topic,
      tradingEndsAt: c.close.at, yesPricePpm: quote.yes, noPricePpm: quote.no, polymarketVolume: Math.round(c.m.volumeNum ?? 0),
    }];
  })
  .slice(0, 8);
const versus = games.filter(g => g.yesLabel !== 'Yes' && / vs\.? /.test(g.question) && g.question.length <= 28);
const match = versus.sort((a, b) => b.tradingEndsAt - a.tradingEndsAt)[0];
if (!match) throw new Error('no team-against-team game is open on Polymarket for more than a day');
const ordered = [match, ...games.filter(g => g !== match)];
writeFileSync('reel/walk/games.json', `${JSON.stringify({ pickedAt: now, games: ordered }, null, 1)}\n`);
for (const g of ordered) console.log(`${new Date(g.tradingEndsAt * 1000).toISOString().slice(0, 16)}  ${(g.yesPricePpm / 1e6).toFixed(3)}  ${g.question}  (${g.yesLabel} / ${g.noLabel})  ${g.id}`);

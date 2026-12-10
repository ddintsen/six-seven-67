// The walkthrough film's timeline, shared by the recorder (record.spec.ts),
// the type layer (overlay.ts) and, through cues.json, the score (music.py).
// 120 BPM: a beat is 0.5 s, a bar 2 s. Times are seconds of film time.

export const FPS = 30;
export const FRAME = { width: 1920, height: 1080 };
// The live interface plays in a window on the right; the captions own the column on the left.
export const WINDOW = { x: 600, y: 48, width: 1272, height: 984, radius: 18 };
export const DURATION = 52;

// Where each part of the film starts (the recorder logs the exact cut frames).
export const PARTS = [
  { name: 'markets', from: 0 },
  { name: 'sports', from: 6 },
  { name: 'match', from: 10 },
  { name: 'trade', from: 14 },
  { name: 'claim', from: 26 },
  { name: 'status', from: 30 },
  { name: 'gnoweb', from: 36 },
  { name: 'contract', from: 42 },
  { name: 'end', from: 47 },
] as const;

// One caption at a time in the left column: a display line or two, and a short note under it.
export interface Caption { from: number; to: number; lines: string[]; note: string }
// Each caption leaves (0.35 s) before the next one rises in the same place.
const gap = (list: Caption[]) => list.map((c, i) => (i + 1 < list.length ? { ...c, to: Math.min(c.to, list[i + 1].from - 0.35) } : c));
export const CAPTIONS: Caption[] = gap([
  { from: 0.2, to: 2.9, lines: ['Real', 'questions'], note: 'From Polymarket, word for word: the question and its rules.' },
  { from: 3.0, to: 5.9, lines: ['Every open', 'market, live'], note: 'Polymarket’s other markets, mirrored below ours.' },
  { from: 6.0, to: 9.9, lines: ['Pick', 'a match'], note: 'In a match, the teams are the outcomes.' },
  { from: 10.0, to: 13.9, lines: ['Our price,', 'their line'], note: 'Green is 67’s quote. Grey is Polymarket’s price.' },
  { from: 14.0, to: 16.4, lines: ['Connect', 'Adena'], note: 'The Gno.land wallet, on the Onyx testnet.' },
  { from: 16.5, to: 18.4, lines: ['Pick a side'], note: 'The buy button takes the side’s colour.' },
  { from: 18.5, to: 20.4, lines: ['See the fee', 'first'], note: 'Shares, fee and payout follow the amount.' },
  { from: 20.5, to: 23.4, lines: ['Sign once'], note: 'One call to the contract, signed in Adena.' },
  { from: 23.5, to: 25.9, lines: ['Confirmed'], note: 'The app reads the position back from the contract before it says so.' },
  { from: 26.0, to: 29.9, lines: ['Winners', 'claim 1 GNOT', 'a share'], note: 'Once the result is final. The stand-in ends this game early to show it.' },
  { from: 30.0, to: 32.9, lines: ['Results', 'from Polygon'], note: 'The oracle proposes what Polymarket settled on chain.' },
  { from: 33.0, to: 35.9, lines: ['Final after', '24 hours'], note: 'A guardian can cancel in the window. Then anyone makes it final.' },
  { from: 36.0, to: 41.6, lines: ['Public on', 'gno.land'], note: 'A finished game on the live realm: rules, result and quotes, rendered by the contract.' },
  { from: 42.0, to: 46.6, lines: ['Every rule,', 'one page'], note: 'Each call and each refusal, held to the Gno source by a test.' },
]);

// What the window shows, said at the foot of the column for the whole film.
// The interface parts run on the chain stand-in of the project's tests, fed
// with Polymarket's open games (reel/walk/pick.ts); the last two parts are live.
// RECORDED is the day the games were picked: change it when recording again.
export const RECORDED = '10 December 2026';
export const SOURCES = [
  { from: 0, to: 36, text: `This part runs on the chain stand-in of the project’s tests, so no wallet signs on camera. The games, prices and pictures are Polymarket’s, ${RECORDED}.` },
  { from: 36, to: 42, text: 'Live: gno.land on the Onyx testnet, a real market of the realm.' },
  { from: 42, to: 47, text: `Real data: the realm on the Onyx testnet, read ${RECORDED}.` },
];
export const END = { from: 47, to: DURATION, black: 51.3 };

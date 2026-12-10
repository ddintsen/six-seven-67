// How long the page waits before it reads the market lists again. Each read is
// two large queries to a shared public node, so fewer of them let the node
// answer everyone sooner.
import type { ChainMarket } from './gno.ts';

// Quotes move while a market is open for trading.
export const POLL_MS = 20_000;
// A market that only waits for its result changes once, when the result lands.
export const WAITING_POLL_MS = 120_000;
// With every market final only a winner's claim changes the lists.
export const QUIET_POLL_MS = 300_000;

type Listed = Pick<ChainMarket, 'version' | 'finalized' | 'state' | 'closesAt'>;

// `failed`: the last read ended in an error; `failures` counts such reads in a
// row, and the wait doubles with each, up to five minutes. `now` is the chain's
// clock in seconds. `sellsV1` is false once Markets v2 is configured: the page
// then shows v1 markets and their claims but sells only on v2 (view.ts).
export function pollDelay(failed: boolean, markets: readonly Listed[] | undefined, failures: number, now: number, sellsV1: boolean): number {
  if (failed) return Math.min(POLL_MS * 2 ** Math.min(Math.max(failures, 1), 4), QUIET_POLL_MS);
  if (!markets) return POLL_MS;
  const trading = (market: Listed) => !market.finalized && market.state !== 'proposed' && now < market.closesAt && (market.version === 2 || sellsV1);
  if (markets.some(trading)) return POLL_MS;
  return markets.some(market => !market.finalized) ? WAITING_POLL_MS : QUIET_POLL_MS;
}

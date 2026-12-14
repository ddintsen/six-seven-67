// Saves the chain's markets beside the site as public/snapshot.json, so a page
// opens with them at once and a slow node never leaves it empty. The app shows
// them only until the chain itself answers and says which block they are from
// (src/live/store.ts, src/ui/EntryStrip.tsx). Run before each build that is published:
//   node --experimental-strip-types scripts/snapshot.ts
// (testnet: VITE_GNO_NETWORK=onyx VITE_GNO_REALM_V2=gno.land/r/nym-sixseven067/markets/v2)
// The file is not kept in git: a build without it reads the chain as before.
import { writeFileSync } from 'node:fs';
import { fetchStatus, parseSavedRead, qeval } from '../src/live/gno.ts';

// The same switch as the app's: mainnet unless VITE_GNO_NETWORK=onyx.
const testnet = process.env.VITE_GNO_NETWORK === 'onyx';
const rpcUrl = process.env.VITE_GNO_RPC || (testnet ? 'https://rpc.onyx.testnets.gno.land' : 'https://rpc.gno.land');
const realms: { path: string; version: 1 | 2 }[] = testnet ? [
  { path: process.env.VITE_GNO_REALM || 'gno.land/r/nym-sixseven067/markets', version: 1 },
  ...(process.env.VITE_GNO_REALM_V2 ? [{ path: process.env.VITE_GNO_REALM_V2, version: 2 as const }] : []),
] : [{ path: process.env.VITE_GNO_REALM_V2 || 'gno.land/r/g1hsxx0r86afsrwxkf38kqq5zursfrgjmp35fcvy/sixseven/markets/v2', version: 2 }];

// The public node can take a minute for one list, and now and then drops a query.
const TIMEOUT_MS = 90_000;
async function patient<T>(label: string, job: () => Promise<T>): Promise<T> {
  let last: unknown;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try { return await job(); } catch (error) {
      last = error;
      console.error(`${label}: attempt ${attempt} failed (${error instanceof Error ? error.message : String(error)})`);
      await new Promise(resolve => setTimeout(resolve, 4000));
    }
  }
  throw last;
}

const status = await patient('status', () => fetchStatus(rpcUrl));
const saved: { path: string; version: 1 | 2; settings?: unknown; markets: unknown[] }[] = [];
// One query after another: the node answers a single heavy query sooner than two at once.
for (const realm of realms) {
  const markets: unknown = JSON.parse(await patient(`${realm.path} MarketsJSON`, () => qeval(rpcUrl, realm.path, 'MarketsJSON()', undefined, TIMEOUT_MS)));
  if (!Array.isArray(markets)) throw new Error(`${realm.path}: MarketsJSON is not a list`);
  if (realm.version === 2) {
    const settings: unknown = JSON.parse(await patient(`${realm.path} RealmJSON`, () => qeval(rpcUrl, realm.path, 'RealmJSON()', undefined, TIMEOUT_MS)));
    saved.push({ ...realm, settings, markets });
  } else saved.push({ ...realm, markets });
}

const file = { chainId: status.chainId, height: status.height, blockTime: status.blockTime, realms: saved };
// The same checks the page applies: a file the page would refuse is never written.
const checked = parseSavedRead(JSON.parse(JSON.stringify(file)), realms);
const text = JSON.stringify(file);
writeFileSync(new URL('../public/snapshot.json', import.meta.url), text);
console.log(`public/snapshot.json: block ${status.height} (${new Date(status.blockTime * 1000).toISOString()}), ${checked.markets.length} markets (${saved.map(r => `${r.markets.length} in v${r.version}`).join(', ')}), ${Math.round(text.length / 1024)} KB`);

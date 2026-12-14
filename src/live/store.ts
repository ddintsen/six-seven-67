import { useEffect, useSyncExternalStore } from 'react';
import { CHAIN, REALMS, V1_REALM } from './config';
import { ChainError, fetchMarkets, fetchPositions, fetchStatus, parseSavedRead } from './gno';
import type { ChainMarket, ChainPosition, ChainStatus } from './gno';
import { fetchTrades } from './indexer';
import type { TradeEvent } from './indexer';
import { pollDelay } from './polling';

export type Load<T> =
  | { status: 'idle' }
  | { status: 'loading'; data?: T; observedAt?: number }
  | { status: 'ready'; data: T; observedAt: number }
  | { status: 'error'; code: string; message: string; data?: T; observedAt?: number };

export interface LiveState {
  markets: Load<ChainMarket[]>;
  chain: ChainStatus | null;
  positions: { owner: string; load: Load<ChainPosition[]> } | null;
  trades: Load<TradeEvent[]>;
  // The block of the read saved with the site, while its markets are the ones on
  // screen: from the page opening until the chain itself answers.
  saved: { height: number; blockTime: number } | null;
}

let state: LiveState = { markets: { status: 'idle' }, chain: null, positions: null, trades: { status: 'idle' }, saved: null };
const listeners = new Set<() => void>();
function publish(next: Partial<LiveState>) { state = { ...state, ...next }; listeners.forEach(listener => listener()); }

function failure<T>(error: unknown, previous: Load<T>): Load<T> {
  const code = error instanceof ChainError ? error.code : 'UNAVAILABLE';
  const message = error instanceof Error ? error.message : 'The network could not be read.';
  // Retain the last good data with its observation time; the UI labels it as retained.
  const data = 'data' in previous ? previous.data : undefined;
  const observedAt = 'observedAt' in previous ? previous.observedAt : undefined;
  return { status: 'error', code, message, data, observedAt };
}

// The market lists are large (v2's grows with every listing) and Onyx can take
// more than the default 10 s under load. An empty page waits this long before it
// says the chain could not be read.
const LIST_TIMEOUT_MS = 18_000;
// With markets already on screen a slow answer is still worth waiting for: the
// public node has taken 40 s and more for one list under load.
export const PATIENT_TIMEOUT_MS = 50_000;
// For a read nobody asked for by hand: a list read this recently is the same
// read, and a read still on its way is joined instead of repeated ('recent', the
// status page). The poll ('settled') also keeps, for a few minutes, the list of
// a realm where nothing is on offer: every market final, or Markets v1 once the
// page sells only on v2. There only a claim or a late result changes anything.
const SAME_READ_MS = 15_000;
const SETTLED_TTL_MS = 300_000;
const nothingOnOffer = (realm: (typeof REALMS)[number], list: ChainMarket[]) =>
  list.length > 0 && (list.every(market => market.finalized) || (realm.version === 1 && CHAIN.realmV2 !== null));
const lists = new Map<string, { at: number; list: ChainMarket[] }>();
const reading = new Map<string, Promise<ChainMarket[]>>();
const turns = new Map<string, number>();

// A read the visitor causes (a purchase, a claim, "Try again") shares nothing:
// it asks the chain afresh.
export interface ListRead { timeoutMs?: number; share?: 'recent' | 'settled' }

function readList(realm: (typeof REALMS)[number], read: ListRead): Promise<ChainMarket[]> {
  if (read.share) {
    const kept = lists.get(realm.path);
    const age = kept ? Date.now() - kept.at : Infinity;
    const settled = read.share === 'settled' && age < SETTLED_TTL_MS && kept !== undefined && nothingOnOffer(realm, kept.list);
    if (kept && (age < SAME_READ_MS || settled)) return Promise.resolve(kept.list);
    const running = reading.get(realm.path);
    if (running) return running;
  }
  const turn = (turns.get(realm.path) ?? 0) + 1;
  turns.set(realm.path, turn);
  const started: Promise<ChainMarket[]> = fetchMarkets(CHAIN.rpcUrl, realm.path, undefined, realm.version, read.timeoutMs ?? LIST_TIMEOUT_MS)
    .catch(error => {
      // A v2 realm that is configured but not deployed yet adds nothing.
      if (realm.version === 2 && V1_REALM && error instanceof ChainError && error.code === 'REALM_NOT_FOUND') return [] as ChainMarket[];
      throw error;
    })
    .then(list => {
      // Kept only if no later read of this realm has started: an answer that
      // arrives late must not pass for the newest one.
      if (turns.get(realm.path) === turn) lists.set(realm.path, { at: Date.now(), list });
      return list;
    })
    .finally(() => { if (reading.get(realm.path) === started) reading.delete(realm.path); });
  reading.set(realm.path, started);
  return started;
}

// Markets from every realm. v1 must answer, and any v2 failure other than "not
// deployed yet" fails the read.
export async function fetchAllMarkets(read: ListRead = {}): Promise<ChainMarket[]> {
  return (await Promise.all(REALMS.map(realm => readList(realm, read)))).flat();
}
export async function fetchAllPositions(owner: string, signal?: AbortSignal): Promise<ChainPosition[]> {
  const lists = await Promise.all(REALMS.map(r => fetchPositions(CHAIN.rpcUrl, r.path, owner, signal, r.version).catch(error => {
    if (r.version === 2 && error instanceof ChainError && error.code === 'REALM_NOT_FOUND') return [];
    throw error;
  })));
  return lists.flat();
}

// `timed` marks the poll's own reads, which share lists (readList); anything the
// visitor causes reads every realm afresh.
let marketsRequest = 0;
export async function refreshMarkets(timed = false): Promise<void> {
  const request = ++marketsRequest;
  const previous = state.markets;
  const shown = 'data' in previous && previous.data ? previous.data : undefined;
  publish({ markets: { status: 'loading', data: shown, observedAt: 'observedAt' in previous ? previous.observedAt : undefined } });
  try {
    const [markets, chain] = await Promise.all([fetchAllMarkets({ timeoutMs: shown ? PATIENT_TIMEOUT_MS : LIST_TIMEOUT_MS, share: timed ? 'settled' : undefined }), fetchStatus(CHAIN.rpcUrl)]);
    if (request !== marketsRequest) return;
    if (chain.chainId !== CHAIN.chainId) throw new ChainError('CHAIN_MISMATCH', `The RPC reports ${chain.chainId}, not ${CHAIN.chainId}.`);
    publish({ markets: { status: 'ready', data: markets, observedAt: Date.now() }, chain, saved: null });
  } catch (error) {
    if (request !== marketsRequest) return;
    // The state as it is now: the saved read may have arrived while this one ran.
    publish({ markets: failure(error, state.markets) });
  }
}

// The site carries the chain's markets as read when it was published
// (scripts/snapshot.ts), so a page opens with them at once and a slow node never
// leaves it empty. They stay only until the chain itself answers, and the page
// says which block they are from (ui/EntryStrip.tsx). The chain's clock stays
// unknown meanwhile, so the visitor's own clock decides what is still open. A
// purchase reads the market again before it reaches the wallet
// (ui/TestnetTicket.tsx), so nothing is ever bought at a saved price.
const SAVED_TIMEOUT_MS = 4_000;
let savedLoad: Promise<void> | null = null;
function loadSaved(): Promise<void> {
  return (savedLoad ??= (async () => {
    if (CHAIN.id === 'local' || typeof fetch === 'undefined') return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), SAVED_TIMEOUT_MS);
    try {
      const base = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env?.BASE_URL ?? './';
      const response = await fetch(`${base}snapshot.json`, { cache: 'no-cache', signal: controller.signal });
      if (!response.ok) return;
      const read = parseSavedRead(await response.json(), REALMS);
      if (read.chainId !== CHAIN.chainId) return;
      const now = state.markets;
      if ('data' in now && now.data) return; // the chain answered first
      const kept = { data: read.markets, observedAt: read.blockTime * 1000 };
      publish({ markets: now.status === 'error' ? { ...now, ...kept } : { status: 'loading', ...kept }, saved: { height: read.height, blockTime: read.blockTime } });
    } catch { /* No usable file: the page reads the chain as before. */ } finally {
      clearTimeout(timeout);
    }
  })());
}

let positionsRequest = 0;
export async function refreshPositions(owner: string | null): Promise<ChainPosition[] | null> {
  const request = ++positionsRequest;
  if (!owner) { publish({ positions: null }); return null; }
  const previous = state.positions?.owner === owner ? state.positions.load : { status: 'idle' } as Load<ChainPosition[]>;
  publish({ positions: { owner, load: { status: 'loading', data: 'data' in previous ? previous.data : undefined, observedAt: 'observedAt' in previous ? previous.observedAt : undefined } } });
  try {
    const items = await fetchAllPositions(owner);
    if (request !== positionsRequest) return items;
    publish({ positions: { owner, load: { status: 'ready', data: items, observedAt: Date.now() } } });
    return items;
  } catch (error) {
    if (request === positionsRequest) publish({ positions: { owner, load: failure(error, previous) } });
    return null;
  }
}

let tradesRequest = 0;
export async function refreshTrades(): Promise<void> {
  if (!CHAIN.indexerUrl) { publish({ trades: { status: 'error', code: 'NO_INDEXER', message: 'Trade history is not available on this network.' } }); return; }
  const request = ++tradesRequest;
  const previous = state.trades;
  publish({ trades: { status: 'loading', data: 'data' in previous ? previous.data : undefined, observedAt: 'observedAt' in previous ? previous.observedAt : undefined } });
  try {
    const url = CHAIN.indexerUrl;
    const trades = (await Promise.all(REALMS.map(r => fetchTrades(url, r.path)))).flat().sort((a, b) => b.height - a.height);
    if (request !== tradesRequest) return;
    publish({ trades: { status: 'ready', data: trades, observedAt: Date.now() } });
  } catch (error) {
    if (request !== tradesRequest) return;
    publish({ trades: failure(error, previous) });
  }
}

export function getLiveState(): LiveState { return state; }

// Polling runs only while a testnet view is mounted and the page is visible.
// How often depends on what the lists hold (polling.ts), and the next read is
// set only when the last one has ended, so a slow node is never asked twice at once.
let mounted = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let currentOwner: string | null = null;
let failures = 0;
let runs = 0;
let sessions = 0;
async function tick(timed: boolean): Promise<void> {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  await Promise.all([refreshMarkets(timed), currentOwner ? refreshPositions(currentOwner) : null]);
  failures = state.markets.status === 'error' ? failures + 1 : 0;
}
function run(timed: boolean) {
  clearTimeout(timer);
  const mine = ++runs;
  void tick(timed).finally(() => {
    if (mounted === 0 || mine !== runs) return;
    const load = state.markets;
    const delay = pollDelay(load.status === 'error', 'data' in load ? load.data : undefined, failures, state.chain?.blockTime ?? Math.floor(Date.now() / 1000), CHAIN.realmV2 === null);
    timer = setTimeout(() => run(true), delay);
  });
}
function onVisible() { if (document.visibilityState === 'visible') run(true); }
function mount() {
  if (mounted++ === 0) {
    // The saved read first, a file beside the page, then the chain: with markets
    // on screen the first read can afford to wait for a slow node.
    const session = ++sessions;
    void loadSaved().then(() => { if (mounted > 0 && session === sessions) run(false); });
    void refreshTrades();
    document.addEventListener('visibilitychange', onVisible);
  }
  return () => {
    if (--mounted === 0) {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    }
  };
}

export function useLiveState(active: boolean, owner: string | null): LiveState {
  useEffect(() => (active ? mount() : undefined), [active]);
  useEffect(() => {
    if (!active) return;
    if (owner !== currentOwner) {
      currentOwner = owner;
      void refreshPositions(owner);
    }
  }, [active, owner]);
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, getLiveState, getLiveState);
}

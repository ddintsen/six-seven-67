import { useEffect, useState } from 'react';
import { CHAIN, explorerRealmUrl, V1_REALM } from '../live/config';
import { fetchRolesV2 } from '../live/gno';
import type { ChainMarket, RolesV2 } from '../live/gno';
import type { Load } from '../live/store';
import { EVENTS, READ_FUNCTIONS, SOURCE_EXCERPT, V1_GROUPS, V2_EVENTS, V2_GROUPS, V2_OWN_KEY_CALLS, V2_READ_FUNCTIONS, V2_SOURCE_EXCERPT, WRITE_FUNCTIONS } from './contractFacts';
import type { RealmFunction } from './contractFacts';
import { Scene } from '../brand/Scene';
import type { SceneData } from '../brand/Scene';
import { BUY_DROP, CLAIM_PAYOUT, KEY_HANDOVER, ORACLE_RESULT, POSITIONS_LOCKED, PRICE_SPLIT, QUESTION_FROZEN, UNITS_SPLIT } from '../brand/scenes';

const SOURCES = 'https://github.com/ddintsen/six-seven-67/tree/main/contracts';
const CHECKS = 'https://github.com/ddintsen/six-seven-67/actions/workflows/tests.yml';

// The page follows the guide's rule: a picture and one line, the rest opens on
// request. Each stage of a market's life has its picture.
const STAGE_SCENES: Record<string, SceneData> = {
  'Listing': QUESTION_FROZEN,
  'Prices': PRICE_SPLIT,
  'Money in': BUY_DROP,
  'The result': ORACLE_RESULT,
  'Money out': CLAIM_PAYOUT,
  'Roles and settings': KEY_HANDOVER,
  'The administrator': KEY_HANDOVER,
};

// A call shows its first sentence; the rest of its text opens with the
// signature and the refusals.
function lead(text: string): [string, string] {
  const cut = text.search(/\.\s/);
  return cut < 0 ? [text, ''] : [text.slice(0, cut + 1), text.slice(cut + 2)];
}

function Call({ fn, ownKey }: { fn: RealmFunction; ownKey: boolean }) {
  const [line, rest] = lead(fn.text);
  const refusals = fn.guards.length;
  return (
    <article className="call" aria-labelledby={`fn-${fn.name}`}>
      <div className="call-id">
        <h4 id={`fn-${fn.name}`}>{fn.name}</h4>
        <p className="call-who">{fn.who}</p>
      </div>
      <div className="call-body">
        <p className="call-line">{line}</p>
        <details className="identifiers call-more">
          <summary>Signature and {refusals} {refusals === 1 ? 'refusal' : 'refusals'}<span className="sr-only">: {fn.name}</span></summary>
          {rest && <p>{rest}</p>}
          {ownKey && <p>It needs the account’s own signature: a session key is refused.</p>}
          <p className="function-sig">{fn.signature}</p>
          <ul className="function-guards" aria-label={`${fn.name} refuses with`}>
            {fn.guards.map(guard => <li key={guard}>{guard}</li>)}
          </ul>
        </details>
      </div>
    </article>
  );
}

// Who holds Markets v2's roles now, read once from the realm. The page is
// complete without it: a slow node only leaves the addresses out.
function useRoles(realm: string | null): RolesV2 | null {
  const [roles, setRoles] = useState<RolesV2 | null>(null);
  useEffect(() => {
    if (!realm) return;
    const controller = new AbortController();
    fetchRolesV2(CHAIN.rpcUrl, realm, controller.signal).then(setRoles, () => undefined);
    return () => controller.abort();
  }, [realm]);
  return roles;
}

// The accounts the listed markets name, most used first, each with how many
// markets name it when there is more than one.
function named(values: (string | null)[]): string[] {
  const counts = new Map<string, number>();
  for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  if (ranked.length === 1) return [ranked[0][0]];
  if (ranked.length > 4) return [`${ranked.length} accounts`];
  return ranked.map(([account, count]) => `${account}, ${count} ${count === 1 ? 'market' : 'markets'}`);
}

export default function ContractPage({ load }: { load: Load<ChainMarket[]> }) {
  const v2 = CHAIN.realmV2;
  const realm = v2 ?? CHAIN.realm;
  const data = 'data' in load && load.data ? load.data : null;
  const deployed = data !== null;
  const missing = load.status === 'error' && load.code === 'REALM_NOT_FOUND';
  const listed = data ? data.filter(market => market.realm === realm) : [];
  const earlier = data && V1_REALM ? data.filter(market => market.realm === V1_REALM).length : 0;
  const count = listed.length;
  const realmUrl = explorerRealmUrl(realm);
  const earlierUrl = V1_REALM ? explorerRealmUrl(V1_REALM) : null;
  const roles = useRoles(v2);
  const rates = v2 ? [...new Set(listed.map(market => market.feePpm))] : [];
  const groups = v2 ? V2_GROUPS : V1_GROUPS;
  const calls = groups.reduce((sum, group) => sum + group.functions.length, 0);
  const parties: [string, string, string[]][] = [
    ['Administrator', 'Lists on any terms, resumes trading, sets limits, settings and listing terms, and hands roles over.', roles?.administrator ? [roles.administrator] : []],
    ['Lister', 'Lists markets, only on the listing terms the administrator fixed.', roles?.lister ? [roles.lister] : []],
    ['Quoter', 'Publishes prices and can pause trading.', roles?.quoter ? [roles.quoter] : []],
    ['Guardian', 'Can pause trading, and can cancel a proposed result for 24 hours.', roles?.guardian ? [roles.guardian] : []],
    ['Oracle', 'Fixed per market at listing. Proposes that market’s result and nothing else.', named(listed.map(market => market.oracle))],
    ['Treasury', 'Fixed per market at listing. The only place a final market’s surplus and fees can go.', named(listed.map(market => market.treasury))],
  ];
  // The realm's numbers, one to a tile.
  const figures: [string, string][] = [
    ['1,000,000', 'ugnot in one GNOT. Every amount in the realm is a whole ugnot.'],
    ['1 GNOT', 'paid by each winning share. A share is 1,000,000 micro-shares, and a winning micro-share pays 1 ugnot.'],
    ...(v2 ? [
      ['0.03 to 0.97', 'the price of each side, kept in parts per million of the payout: 420000 is 0.42 GNOT per share. Yes and No add up to at least 1, so buying both sides is never a sure gain.'],
      rates.length === 1
        ? [(rates[0] / 1_000_000).toFixed(2), 'the fee rate of every market listed so far. A purchase adds the rate × shares × price × (1 − price), rounded up to the ugnot. The rate is fixed at listing and can never be above 0.07.']
        : ['0.07', 'the highest fee rate a market can be listed with. A purchase adds the rate × shares × price × (1 − price), rounded up to the ugnot, and the rate is fixed at listing.'],
    ] as [string, string][] : [
      ['420000', 'a Yes price of 0.42 GNOT per share, kept in parts per million of the payout. The No price is always the rest, 580000.'],
    ] as [string, string][]),
  ];

  return (
    <div className="contract-page">
      <section className="contract-hero" aria-labelledby="contract-title">
        <h1 id="contract-title" className="display">One realm, every rule.</h1>
        <p className="lede">One Gno package holds each market’s money, quotes and positions.</p>
        <dl className="contract-facts">
          <div><dt>Realm</dt><dd className="mono">{realm}</dd></div>
          <div><dt>Network</dt><dd>{CHAIN.chainName} <span className="muted">({CHAIN.chainId})</span></dd></div>
          <div><dt>Status</dt><dd>
            {deployed
              ? <span className="contract-status live">Deployed, {count} {count === 1 ? 'market' : 'markets'}</span>
              : missing ? <span className="contract-status">Not deployed yet</span>
                : <span className="contract-status">{load.status === 'error' ? 'Could not be read' : 'Checking'}</span>}
          </dd></div>
          <div><dt>Checked</dt><dd>{v2
            ? <>31 test groups pass with gno 1.5.0, <a className="text-link" href={CHECKS} target="_blank" rel="noopener noreferrer">run on every push<span className="sr-only"> (opens in a new tab)</span></a></>
            : '27 test groups pass with gno 1.5.0'}</dd></div>
          {deployed && realmUrl && <div><dt>Source</dt><dd><a className="text-link" href={realmUrl} target="_blank" rel="noopener noreferrer">Open the realm in gnoweb<span className="sr-only"> (opens in a new tab)</span></a></dd></div>}
        </dl>
      </section>

      <section className="chapter has-scene units" aria-labelledby="units-title">
        <h2 id="units-title" className="chapter-title">Units</h2>
        <div className="chapter-scene"><Scene scene={UNITS_SPLIT} /></div>
        <dl className="figures">
          {figures.map(([figure, meaning]) => <div key={figure}><dt>{figure}</dt><dd>{meaning}</dd></div>)}
        </dl>
      </section>

      {v2 && (
        <section className="keys" aria-labelledby="roles-title">
          <div className="section-head">
            <h2 id="roles-title">Who holds which key</h2>
            <p>The realm keeps the parts apart: the oracle must be a different account from the administrator, the quoter and the lister, and no role can send a market’s money anywhere but to its holders and its treasury.</p>
          </div>
          <dl className="roles">
            {parties.map(([name, text, holders]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{text}{holders.map(holder => <span className="mono" key={holder}>{holder}</span>)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section className="contract-functions" aria-labelledby="functions-title">
        <div className="section-head">
          <h2 id="functions-title">What each call does</h2>
          <p>{calls} calls change the realm, in the order of a market’s life. Each one checks its own conditions and stops the whole transaction when one fails. Open a call for its signature and its refusal messages, word for word.</p>
        </div>
        {groups.map(group => {
          const id = `calls-${group.title.toLowerCase().replace(/[^a-z]+/g, '-')}`;
          return (
            <section className="stage" key={group.title} aria-labelledby={id}>
              <div className="stage-head">
                <h3 id={id}>{group.title}</h3>
                <p className="stage-line">{group.line}</p>
                <Scene scene={STAGE_SCENES[group.title]} />
              </div>
              <div className="stage-calls">
                {group.functions.map(fn => <Call key={fn.name} fn={fn} ownKey={v2 !== null && V2_OWN_KEY_CALLS.includes(fn.name)} />)}
              </div>
            </section>
          );
        })}
      </section>

      <section className="chapter has-scene limits" aria-labelledby="limits-title">
        <h2 id="limits-title" className="chapter-title">What it cannot do</h2>
        <div className="chapter-scene"><Scene scene={POSITIONS_LOCKED} /></div>
        <ul className="cannot">
          {v2 ? <>
            <li>Edit a question, its rules, its source, its fee rate, its oracle or its treasury</li>
            <li>Pay anyone but a claiming holder or the treasury fixed at listing</li>
            <li>Pause a claim</li>
            <li>Sell or cancel a position</li>
            <li>Learn a result by itself: only the market’s oracle can propose one, and it is final only after 24 hours</li>
          </> : <>
            <li>Edit a question, its rules, its source or its oracle</li>
            <li>Withdraw collateral, for anyone</li>
            <li>Sell or cancel a position</li>
            <li>Learn a result by itself: only the pinned oracle can finalize</li>
          </>}
        </ul>
      </section>

      <section className="reading" aria-labelledby="reading-title">
        <div className="section-head">
          <h2 id="reading-title">Read it yourself</h2>
          <p>Nothing here needs a signature or a wallet.</p>
        </div>
        <div className="reading-lists">
          <div>
            <h3 id="reads-title">Read without signing</h3>
            <ul aria-labelledby="reads-title">{(v2 ? V2_READ_FUNCTIONS : READ_FUNCTIONS).map(fn => <li key={fn}><code>{fn}</code></li>)}</ul>
          </div>
          <div>
            <h3 id="events-title">Events for indexers</h3>
            <ul aria-labelledby="events-title">{(v2 ? V2_EVENTS : EVENTS).map(event => <li key={event}><code>{event}</code></li>)}</ul>
          </div>
        </div>
      </section>

      <section className="source" aria-labelledby="guard-title">
        <div className="section-head">
          <h2 id="guard-title">The purchase guard</h2>
          <p>{v2
            ? 'Four checks from Buy. The age of the quote, the price, the payment and the collateral are verified by the chain for every trade.'
            : 'Three checks from Buy. The price, the payment and the collateral are verified by the chain for every trade.'}</p>
        </div>
        <pre className="code" tabIndex={0} aria-label="Excerpt from Buy in the 67 realm"><code>{(v2 ? V2_SOURCE_EXCERPT : SOURCE_EXCERPT).map(([kind, text], index) => <span key={index} className={`tok-${kind}`}>{text}</span>)}</code></pre>
      </section>

      {V1_REALM && (
        <section className="versions" aria-labelledby="earlier-title">
          <div className="section-head">
            <h2 id="earlier-title">The earlier realm</h2>
            <p>Markets v1, <code>{V1_REALM}</code>, was the first deployment{earlier > 0 ? ` and holds ${earlier} ${earlier === 1 ? 'market' : 'markets'}` : ''}. This site shows them read only; a holder still claims from it in Portfolio.</p>
          </div>
          <table className="compare">
            <thead>
              <tr><td></td><th scope="col">Markets v1</th><th scope="col">Markets v2</th></tr>
            </thead>
            <tbody>
              <tr><th scope="row">Price</th><td data-label="v1">One Yes price. No is always the rest</td><td data-label="v2">A quote for each side, and quotes expire</td></tr>
              <tr><th scope="row">Fee</th><td data-label="v1">None</td><td data-label="v2">A rate fixed at listing, at most 0.07</td></tr>
              <tr><th scope="row">Result</th><td data-label="v1">Final at once</td><td data-label="v2">Proposed, then final after 24 hours</td></tr>
              <tr><th scope="row">No result</th><td data-label="v1">No way out</td><td data-label="v2">Void refunds. Anyone can void a market left without a result for 60 days</td></tr>
              <tr><th scope="row">Limits and pauses</th><td data-label="v1">None</td><td data-label="v2">Limits per trade, per holder and per side. Trading can be paused, claims cannot</td></tr>
              <tr><th scope="row">Calls</th><td data-label="v1">{WRITE_FUNCTIONS.length}</td><td data-label="v2">{calls}</td></tr>
            </tbody>
          </table>
          <p className="versions-links">
            {earlierUrl && <><a className="text-link" href={earlierUrl} target="_blank" rel="noopener noreferrer">Markets v1 in gnoweb<span className="sr-only"> (opens in a new tab)</span></a>. </>}
            <a className="text-link" href={SOURCES} target="_blank" rel="noopener noreferrer">Both sources and their tests on GitHub<span className="sr-only"> (opens in a new tab)</span></a>.
          </p>
        </section>
      )}
    </div>
  );
}

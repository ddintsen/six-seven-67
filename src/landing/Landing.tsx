import { Fragment, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { CHAIN } from '../live/config';
import type { ChainStatus } from '../live/gno';
import type { Load } from '../live/store';
import type { ChainMarket } from '../live/gno';
import { canTrade, priceOf } from '../view';
import type { MarketView } from '../view';
import { formatDay, formatPrice } from '../ui/format';
import type { ScaleHandle } from './forestScene';
import type { StoryHandle } from './storyScene';
import Parties from './Parties';
import { canRun3D } from './gpu';
import { Scene } from '../brand/Scene';
import type { SceneData } from '../brand/Scene';
import { BUY_DROP, CLAIM_PAYOUT, ORACLE_RESULT, QUESTION_FROZEN } from '../brand/scenes';
import { SOURCE_EXCERPT } from '../site/contractFacts';

const SHORT: Record<string, string> = {
  'btc-vs-gold-2026': 'Bitcoin vs gold', 'starship-reusable-2026': 'Starship', 'apple-new-line-2026': 'Apple', 'fed-hike-2026': 'Fed hike',
  'bitcoin-150k': 'Bitcoin $150k', 'ethereum-5000': 'Ethereum $5k', 'gno-mainnet': 'Gno mainnet', 'fed-rate-cut': 'Fed cut', 'euro-digital': 'Digital euro',
};
const shortName = (market: MarketView) => SHORT[market.id] ?? market.question.split(' ').slice(0, 3).join(' ');

function Stage({ yes }: { yes: number }) {
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<ScaleHandle | null>(null);
  const yesRef = useRef(yes);
  const [mode, setMode] = useState<'flat' | 'ready'>('flat');
  yesRef.current = yes;

  useEffect(() => {
    let cancelled = false;
    const node = host.current;
    if (!node) return;
    // Without a hardware GPU the still stays and three.js is never loaded.
    if (!canRun3D()) return;
    import('./forestScene').then(({ mountScale }) => {
      if (cancelled || !host.current) return;
      handle.current = mountScale(node, { yes: yesRef.current, onReady: () => setMode('ready'), onFallback: () => setMode('flat') });
    }).catch(() => setMode('flat'));
    return () => {
      cancelled = true;
      handle.current?.dispose();
      handle.current = null;
    };
  }, []);

  useEffect(() => { handle.current?.setYes(yes); }, [yes]);

  return (
    // Until the scene is ready, and on devices that cannot run it, the stage
    // shows a still of the same forest with the balance at rest.
    <div className={`scale-stage is-${mode}`} ref={host} />
  );
}

// The four calls. Titles are broken by meaning, so each line can rise
// through its own mask.
const MOVES: { call: string; title: [string, string]; text: string; scene: SceneData }[] = [
  { call: 'CreateMarket', scene: QUESTION_FROZEN, title: ['The question', 'is fixed.'], text: 'Question and rules are copied word for word and frozen in the realm. Nothing can edit them.' },
  { call: 'Buy', scene: BUY_DROP, title: ['You pay the price', 'you reviewed.'], text: 'The realm refuses any other price, any other amount, and any purchase the market cannot cover.' },
  { call: 'FinalizeByOracle', scene: ORACLE_RESULT, title: ['The oracle records', 'the result.'], text: 'Only the oracle pinned to the market can, once, with the full source binding. Trading stops at once.' },
  { call: 'Claim', scene: CLAIM_PAYOUT, title: ['A winning share', 'pays 1 GNOT.'], text: 'Straight from the market’s own collateral to your address. A second claim is refused.' },
];
const stateOf = (index: number, page: number) => (index === page ? 'active' : index < page ? 'past' : 'next');

function Lines({ lines }: { lines: readonly string[] }) {
  // The space keeps the accessible name readable ("Four calls settle a market").
  return <>{lines.map((line, index) => <Fragment key={index}>{index > 0 && ' '}<span className="story-line" style={{ '--i': index } as CSSProperties}><span>{line}</span></span></Fragment>)}</>;
}

// "Four calls settle a market": the plot of the night forest stays in view
// beside the text (above it on portrait screens) and plays each call while
// that call's text rises to the reading line. The text keeps its natural
// height, so every bit of scroll moves the page; scrolling back plays the
// calls in reverse. Without a GPU the plot becomes each call's block picture.
const PORTRAIT = '(max-width: 1023px) and (max-aspect-ratio: 1/1)';

// Where the text is read: below the plot on portrait screens, the whole
// height beside it otherwise. `held` is the plot's height, which is where
// the section's bottom edge is when the plot lets go.
function readingArea(stage: HTMLElement | null) {
  const view = window.innerHeight;
  const held = stage?.offsetHeight ?? view;
  const top = window.matchMedia(PORTRAIT).matches ? held : 0;
  return { top, area: Math.max(1, view - top), held };
}

function Story() {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const panels = useRef<(HTMLElement | null)[]>([]);
  const handle = useRef<StoryHandle | null>(null);
  // Devices that cannot run the scene get the pictures from the first paint.
  const [mode, setMode] = useState<'idle' | 'ready' | 'flat'>(() => (canRun3D() ? 'idle' : 'flat'));
  const [page, setPage] = useState(0);
  // One bit per panel: its title has come into view and risen through its masks.
  const [seen, setSeen] = useState(0);
  const names = useRef<HTMLOListElement>(null);

  // On narrow screens the four names scroll sideways; the one playing stays in view.
  useEffect(() => {
    const list = names.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!list || !current || list.scrollWidth <= list.clientWidth) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.scrollTo({ left: current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' });
  }, [page]);

  useEffect(() => {
    const node = section.current;
    if (!node) return;
    let cancelled = false;
    // Load the scene when the section comes near.
    const near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || handle.current || cancelled || !canRun3D()) return;
      near.disconnect();
      import('./storyScene').then(({ mountStory }) => {
        if (cancelled || !host.current) return;
        handle.current = mountStory(host.current, { onReady: () => setMode('ready'), onFallback: () => setMode('flat') });
        update();
      }).catch(() => setMode('flat'));
    }, { rootMargin: '600px 0px' });
    near.observe(node);

    // Each title rises once, as its panel comes into view.
    const enter = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const index = Number((entry.target as HTMLElement).dataset.page);
        setSeen(bits => bits | (1 << index));
        enter.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    for (const panel of panels.current) if (panel) enter.observe(panel);

    let ticking = false;
    function update() {
      ticking = false;
      const { top, area, held } = readingArea(stage.current);
      const bottom = node!.getBoundingClientRect().bottom;
      let progress = 0;
      let current = 0;
      panels.current.forEach((panel, index) => {
        if (!panel) return;
        const at = panel.getBoundingClientRect().top;
        if (at <= top + area * 0.5) current = index;
        if (index === 0) return;
        // A call plays while its text rises from the middle of the reading
        // area to near its top, and is done before the plot lets go.
        const end = Math.max(top + area * 0.12, held - (bottom - at));
        const start = Math.max(top + area * 0.6, end + area * 0.25);
        progress += Math.min(1, Math.max(0, (start - at) / (start - end)));
      });
      handle.current?.setProgress(progress);
      setPage(current);
    }
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
    return () => {
      cancelled = true;
      near.disconnect();
      enter.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      handle.current?.dispose();
      handle.current = null;
    };
  }, []);

  // The index scrolls to where a call has just finished playing, never past
  // the point where the plot lets go.
  function jump(index: number) {
    const node = section.current;
    const panel = panels.current[index];
    if (!node || !panel) return;
    const { top, area, held } = readingArea(stage.current);
    const target = panel.getBoundingClientRect().top + window.scrollY - (top + area * 0.1);
    const last = node.getBoundingClientRect().bottom + window.scrollY - held;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: Math.min(target, last), behavior: reduce ? 'auto' : 'smooth' });
  }

  const risen = (index: number) => (seen & (1 << index) ? '' : undefined);
  return (
    <section ref={section} className={`moves story is-${mode}`} aria-labelledby="moves-title">
      <div className="story-copy">
        <div className="story-panel" ref={element => { panels.current[0] = element; }} data-page={0} data-state={stateOf(0, page)} data-seen={risen(0)}>
          <h2 id="moves-title" className="story-title"><Lines lines={['Four calls', 'settle a market.']} /></h2>
          <p>No server decides a payout. Each step is a public function of the 67 realm, and each one checks its own rules.</p>
        </div>
        {MOVES.map((move, index) => (
          <article key={move.call} ref={element => { panels.current[index + 1] = element; }} className="story-panel" data-page={index + 1} data-state={stateOf(index + 1, page)} data-seen={risen(index + 1)} aria-labelledby={`move-${move.call}`}>
            <h3 id={`move-${move.call}`} className="story-title"><Lines lines={move.title} /></h3>
            <p>{move.text}</p>
          </article>
        ))}
      </div>
      <div className="story-stage" ref={stage}>
        <div className="story-host" ref={host} aria-hidden="true" />
        {mode === 'flat' && MOVES.map((move, index) => (
          <div key={move.call} className="story-picture" aria-hidden="true" data-state={stateOf(index + 1, Math.max(1, page))}><Scene scene={move.scene} /></div>
        ))}
        <ol className="story-index" ref={names} aria-label="The four calls">
          {MOVES.map((move, index) => (
            <li key={move.call}>
              <button type="button" aria-current={page === index + 1 ? 'step' : undefined} onClick={() => jump(index + 1)}><code>{move.call}</code></button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

interface Props {
  markets: MarketView[] | null;
  load: Load<ChainMarket[]>;
  chain: ChainStatus | null;
}

export default function Landing({ markets, load, chain }: Props) {
  // The balance weighs a live market; until the realm answers it stays level and says so.
  const open = (markets ?? []).filter(canTrade);
  const [selected, setSelected] = useState<string | null>(null);
  const market = open.find(item => item.id === selected) ?? open[0];
  const yes = market ? priceOf(market, 'Yes') : 0.5;

  return (
    <div className="landing">
      <section className="hero" aria-labelledby="hero-title">
        <figure className="hero-scene" aria-hidden="true"><Stage yes={yes} /></figure>
        <div className="hero-copy">
          <h1 id="hero-title" className="hero-title display"><span className="yes-text">Six.</span><span className="no-text">Seven.</span>Take a side.</h1>
          <p className="lede">A prediction exchange on Gno.land. Buy Yes or No on real questions with test GNOT. Every price, position and payout lives in one realm anyone can read.</p>
          <div className="hero-actions">
            <a className="button primary" href="#/markets">Open markets</a>
            <a className="text-link" href="#/how">How it works</a>
          </div>
        </div>
        <div className="hero-market">
          {market ? (
            <div className="scale-caption">
              <a className="scale-question" href={`#/market/${market.id}`}>{market.question}</a>
              <p className="scale-prices">
                <span className="yes-text"><strong>{Math.round(yes * 100)}%</strong> {market.chain.labels.Yes} at {formatPrice(yes)}</span>
                <span className="no-text"><strong>{Math.round((1 - yes) * 100)}%</strong> {market.chain.labels.No} at {formatPrice(priceOf(market, 'No'))}</span>
              </p>
              <p className="scale-venue">Live on {CHAIN.chainName}, weighed by the balance</p>
            </div>
          ) : (
            <div className="scale-caption"><p className="scale-venue">{load.status === 'error' ? 'Markets could not be read' : markets ? 'No market is open for trading right now' : `Reading ${CHAIN.chainName}`}</p></div>
          )}
          {open.length > 1 && (
            <div className="scale-picker" role="group" aria-label="Weigh another question">
              {open.slice(0, 5).map(item => (
                <button type="button" key={item.id} aria-pressed={item.id === market?.id} onClick={() => setSelected(item.id)}>{shortName(item)}</button>
              ))}
            </div>
          )}
        </div>
      </section>

      <Story />

      <Parties markets={markets} load={load} />

      {open.length > 0 && (
        <section className="landing-markets" aria-labelledby="landing-markets-title">
          <div className="section-head">
            <h2 id="landing-markets-title">Open on {CHAIN.chainName}</h2>
            <a className="text-link" href="#/markets">All markets</a>
          </div>
          <ul className="landing-rows">
            {open.slice(0, 4).map(item => (
              <li key={item.id}>
                <a className="landing-row" href={`#/market/${item.id}`}>
                  <span className="landing-row-question">{item.question}</span>
                  <span className="landing-row-meta">Closes {formatDay(item.closesAt)}{item.stats ? `, ${item.stats.volume} GNOT volume` : ''}</span>
                  <span className="landing-row-price yes-text"><span>{item.chain.labels.Yes}</span> <span>{formatPrice(priceOf(item, 'Yes'))}</span></span>
                  <span className="landing-row-price no-text"><span>{item.chain.labels.No}</span> <span>{formatPrice(priceOf(item, 'No'))}</span></span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="source" id="source" aria-labelledby="source-title">
        <div className="section-head">
          <h2 id="source-title">Read every line</h2>
          <p>The rules that protect a purchase are three checks in Gno. They run on chain for every trade, whatever any app shows.</p>
        </div>
        <pre className="code" tabIndex={0} aria-label="Excerpt from Buy in the 67 realm"><code>{SOURCE_EXCERPT.map(([kind, text], index) => <span key={index} className={`tok-${kind}`}>{text}</span>)}</code></pre>
        <p className="source-foot">
          <span className="mono">{CHAIN.realm}</span>
          <a className="text-link" href="#/contract">Every function of the realm</a>
          {chain && <span>Block {chain.height.toLocaleString('en-US')}</span>}
        </p>
      </section>
    </div>
  );
}

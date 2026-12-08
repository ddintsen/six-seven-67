import { Fragment, useEffect, useRef, useState } from 'react';
import { useCompact } from '../ui/compact';
import type { CSSProperties } from 'react';
import { CHAIN } from '../live/config';
import type { ChainStatus } from '../live/gno';
import type { Load } from '../live/store';
import type { ChainMarket } from '../live/gno';
import type { MarketView } from '../view';
import { BoardWall, boardMarkets } from '../ui/Board';
import Parties from './Parties';
import Hero, { lastSettled } from './Hero';
import { canRun3D } from './gpu';
import type { WallHandle } from './wallScene';
import { Scene } from '../brand/Scene';
import type { SceneData } from '../brand/Scene';
import { BUY_DROP, CLAIM_PAYOUT, ORACLE_RESULT, QUESTION_FROZEN } from '../brand/scenes';
import { SOURCE_EXCERPT } from '../site/contractFacts';

// The four calls. Titles are broken by meaning, so each line can rise
// through its own mask.
const MOVES: { call: string; title: [string, string]; text: string; scene: SceneData }[] = [
  { call: 'CreateMarket', scene: QUESTION_FROZEN, title: ['The question', 'is fixed.'], text: 'Question and rules are copied word for word and frozen in the realm. Nothing can edit them.' },
  { call: 'Buy', scene: BUY_DROP, title: ['You pay the price', 'you reviewed.'], text: 'Your blocks are the price. The market’s collateral must hold the rest of the 1 GNOT, or the realm refuses the purchase. Any other price or amount is refused too.' },
  { call: 'FinalizeByOracle', scene: ORACLE_RESULT, title: ['The oracle records', 'the result.'], text: 'Only the oracle pinned to the market can, once, with the full source binding. Trading stops at once.' },
  { call: 'Claim', scene: CLAIM_PAYOUT, title: ['A winning share', 'pays 1 GNOT.'], text: 'Straight from the market’s own collateral to your address. A second claim is refused.' },
];
const PORTRAIT = '(max-width: 1023px) and (max-aspect-ratio: 1/1)';
const stateOf = (index: number, page: number) => (index === page ? 'active' : index < page ? 'past' : 'next');

function Lines({ lines }: { lines: readonly string[] }) {
  // The space keeps the accessible name readable ("Four calls settle a market").
  return <>{lines.map((line, index) => <Fragment key={index}>{index > 0 && ' '}<span className="story-line" style={{ '--i': index } as CSSProperties}><span>{line}</span></span></Fragment>)}</>;
}

// "Four calls settle a market": the blocks of the run stand beside this text
// (above it on portrait screens) and rebuild themselves for each call as that
// call's text rises. Without a GPU each call shows its block picture instead.
function Story({ latest }: { latest: string | null }) {
  const section = useRef<HTMLElement>(null);
  const panels = useRef<(HTMLElement | null)[]>([]);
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
      let current = 0;
      panels.current.forEach((panel, index) => {
        if (panel && panel.getBoundingClientRect().top <= window.innerHeight * 0.62) current = index;
      });
      setPage(current);
    }
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    update();
    return () => { enter.disconnect(); window.removeEventListener('scroll', onScroll); };
  }, []);

  function jump(index: number) {
    const panel = panels.current[index];
    if (!panel) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const portrait = window.matchMedia(PORTRAIT).matches;
    window.scrollTo({ top: panel.getBoundingClientRect().top + window.scrollY - window.innerHeight * (portrait ? 0.56 : 0.28), behavior: reduce ? 'auto' : 'smooth' });
  }

  const risen = (index: number) => (seen & (1 << index) ? '' : undefined);
  return (
    <section ref={section} className="moves story" aria-labelledby="moves-title">
      <div className="story-copy">
        <div className="story-panel" ref={element => { panels.current[0] = element; }} data-page={0} data-state={stateOf(0, page)} data-seen={risen(0)}>
          <h2 id="moves-title" className="story-title"><Lines lines={['Four calls', 'settle a market.']} /></h2>
          <p>No server decides a payout. Each step is a public function of the 67 realm, and each one checks its own rules.</p>
        </div>
        {MOVES.map((move, index) => (
          <article key={move.call} ref={element => { panels.current[index + 1] = element; }} className="story-panel" data-page={index + 1} data-state={stateOf(index + 1, page)} data-seen={risen(index + 1)} aria-labelledby={`move-${move.call}`}>
            <div className="story-picture" aria-hidden="true"><Scene scene={move.scene} /></div>
            <h3 id={`move-${move.call}`} className="story-title"><Lines lines={move.title} /></h3>
            <p>{move.text}{move.call === 'FinalizeByOracle' && latest ? ` Latest on chain: ${latest}.` : ''}</p>
          </article>
        ))}
      </div>
      <ol className="story-index" ref={names} aria-label="The four calls">
        {MOVES.map((move, index) => (
          <li key={move.call}>
            <button type="button" aria-current={page === index + 1 ? 'step' : undefined} onClick={() => jump(index + 1)}><code>{move.call}</code></button>
          </li>
        ))}
      </ol>
    </section>
  );
}

// The page ends where it began: two sides, one choice, built from blocks.
function Closer() {
  const section = useRef<HTMLElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const wall = useRef<WallHandle | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const node = section.current;
    if (!node || !canRun3D()) return;
    let cancelled = false;
    const near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      near.disconnect();
      import('./wallScene').then(({ mountWall }) => {
        if (!cancelled && host.current) wall.current = mountWall(host.current, () => setReady(true));
      }).catch(() => {});
    }, { rootMargin: '240px 0px' });
    near.observe(node);
    return () => { cancelled = true; near.disconnect(); wall.current?.dispose(); wall.current = null; };
  }, []);

  return (
    <section ref={section} className={`closer${ready ? ' is-walled' : ''}`} aria-labelledby="closer-title"
      onPointerMove={event => wall.current?.point(event.clientX, event.clientY)} onPointerDown={event => wall.current?.point(event.clientX, event.clientY)}
      onPointerLeave={() => wall.current?.point(null)}>
      <div ref={host} className="wall-host" aria-hidden="true" />
      <h2 id="closer-title">Which side are you on?</h2>
      <p>Paid in test GNOT, which has no market value. Adena shows every purchase before it signs.</p>
      <a className="button" href="#/markets">See every market</a>
    </section>
  );
}

interface Props {
  markets: MarketView[] | null;
  load: Load<ChainMarket[]>;
  chain: ChainStatus | null;
}

export default function Landing({ markets, load, chain }: Props) {
  const { open, settled, finals } = boardMarkets(markets ?? []);
  const shown = [...open, ...settled].slice(0, 6);
  const last = markets ? lastSettled(markets) : undefined;
  // On a phone home is one screen, the market itself; the rest of the story lives under Guide.
  const compact = useCompact();

  return (
    <div className="landing">
      <Hero markets={markets} load={load}>
        {!compact && <Story latest={last ? `${last.chain.labels[last.finalOutcome!]} won, ${last.question}` : null} />}
      </Hero>

      {!compact && <>
      {shown.length > 0 && (
        <section className="landing-markets landing-board" aria-labelledby="landing-markets-title">
          <div className="section-head">
            <h2 id="landing-markets-title">Markets on {CHAIN.chainName}</h2>
            <p>{open.length > 0 ? `${open.length} open for trading` : 'None open right now'}{finals > 0 ? `, ${finals} settled on chain` : ''}.</p>
            <a className="text-link" href="#/markets">All markets</a>
          </div>
          <BoardWall markets={shown} label="Open markets and latest results" />
        </section>
      )}

      <Parties markets={markets} load={load} />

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

      <Closer />
      </>}
    </div>
  );
}

// The home page's run: one hundred glass blocks are the live market and the
// interface. On the first screen they stand as the price; pressing a block
// makes your own call, taking a side previews a stake, and the real purchase
// happens on the market page, in Adena. Scrolling, the same blocks rebuild
// themselves through the four calls (`children`). Nothing here sends anything.
import { useEffect, useRef, useState } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import { CHAIN } from '../live/config';
import type { ChainMarket } from '../live/gno';
import { feeUgnot, formatUgnot, maxPurchase, outcomePricePpm, quoteCost } from '../live/gno';
import { refreshMarkets } from '../live/store';
import type { Load } from '../live/store';
import { canTrade, priceOf } from '../view';
import type { MarketView } from '../view';
import { formatDayTime, formatPrice } from '../ui/format';
import { useAdenaWallet } from '../adena';
import { useCannotSign, useCompact } from '../ui/compact';
import { canRun3D } from './gpu';
import type { BlocksHandle, Box, Side } from './blocksScene';

const MAX_SHARES = 9;

const SHORT: Record<string, string> = {
  'btc-vs-gold-2026': 'Bitcoin vs gold', 'starship-reusable-2026': 'Starship', 'apple-new-line-2026': 'Apple', 'fed-hike-2026': 'Fed hike',
};
function shortName(market: MarketView): string {
  if (SHORT[market.id]) return SHORT[market.id];
  const { Yes, No } = market.chain.labels;
  return Yes !== 'Yes' ? `${Yes} vs. ${No}` : market.question.replace(/^Will /, '').split(' ').slice(0, 3).join(' ');
}

/** The last market with a winner: shown when nothing is open. */
export function lastSettled(markets: MarketView[]): MarketView | undefined {
  return markets.filter(item => !item.readOnly && item.chain.finalized && item.finalOutcome)
    .sort((a, b) => b.chain.finalizedAt - a.chain.finalizedAt)[0];
}

/** What `shares` preview shares cost, fee included, with the realm's rounding. */
export function previewCost(chain: ChainMarket, side: Side, shares: number): bigint {
  const micro = BigInt(shares) * 1_000_000n;
  const price = outcomePricePpm(chain, side);
  return quoteCost(micro, price) + feeUgnot(micro, price, chain.feePpm);
}

function Plus() {
  return <svg className="side-plus" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14" /></svg>;
}

// Where the story's panels are read decides which shape the blocks are in:
// each panel adds one step as it rises through the middle of the screen.
function storyProgress(run: HTMLElement, stage: HTMLElement, slot: HTMLElement) {
  const view = stage.offsetHeight || window.innerHeight;
  const portrait = slot.offsetWidth > stage.offsetWidth * 0.8;
  const top = portrait ? slot.offsetTop + slot.offsetHeight : 0;
  const area = Math.max(1, view - top);
  let progress = 0;
  for (const panel of run.querySelectorAll<HTMLElement>('[data-page]')) {
    const at = panel.getBoundingClientRect().top;
    const start = top + area * 0.86;
    const end = top + area * 0.34;
    progress += Math.min(1, Math.max(0, (start - at) / (start - end)));
  }
  return progress;
}

interface Props { markets: MarketView[] | null; load: Load<ChainMarket[]>; children: ReactNode }

export default function Hero({ markets, load, children }: Props) {
  const compact = useCompact();
  const cannotSign = useCannotSign(useAdenaWallet());
  const open = (markets ?? []).filter(canTrade);
  const [selected, setSelected] = useState<string | null>(null);
  const live = open.find(item => item.id === selected) ?? open[0];
  const last = markets ? lastSettled(markets) : undefined;
  const settled = !live ? last : undefined;
  const market = live ?? settled;
  const percent = market ? Math.round(priceOf(market, 'Yes') * 100) : null;
  const winner: Side = last?.finalOutcome ?? 'Yes';

  const [stake, setStake] = useState<{ id: string; side: Side; shares: number; call: number | null } | null>(null);
  const mine = stake && market && stake.id === market.id ? stake : null;
  const call = mine?.call ?? null;
  const name = (side: Side) => market?.chain.labels[side] ?? side;

  const run = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const heroSlot = useRef<HTMLDivElement>(null);
  const storySlot = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLDivElement>(null);
  const handle = useRef<BlocksHandle | null>(null);
  const pressed = useRef(false);
  const [mode, setMode] = useState<'flat' | 'loading' | 'ready'>(() => (canRun3D() ? 'loading' : 'flat'));
  const latest = useRef({ yes: percent, call, winner });
  latest.current = { yes: percent, call, winner };
  const place = useRef(() => {});

  // The blocks stand at once and take their colours when the chain answers.
  useEffect(() => {
    let cancelled = false;
    let ticking = false;
    function update() {
      ticking = false;
      const canvasHost = host.current;
      if (!canvasHost || !run.current || !stage.current || !heroSlot.current || !storySlot.current) return;
      const origin = canvasHost.getBoundingClientRect();
      const rel = (node: HTMLElement): Box => {
        const box = node.getBoundingClientRect();
        return { x: box.left - origin.left, y: box.top - origin.top, w: box.width, h: box.height };
      };
      const progress = storyProgress(run.current, stage.current, storySlot.current);
      stage.current.style.setProperty('--veil', String(Math.min(1, progress)));
      handle.current?.frame(progress, rel(heroSlot.current), rel(storySlot.current));
    }
    // Directly on scroll, so the object moves in the same frame as the page.
    const onScroll = () => { if (!ticking) { ticking = true; update(); } };
    place.current = update;
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    const observer = new ResizeObserver(onScroll);
    if (heroSlot.current) observer.observe(heroSlot.current);
    if (run.current) observer.observe(run.current);
    if (canRun3D()) {
      import('./blocksScene').then(({ mountBlocks }) => {
        if (cancelled || !host.current) return;
        handle.current = mountBlocks(host.current, {
          state: latest.current,
          onReady: () => setMode('ready'),
          onFallback: () => setMode('flat'),
          onAnchor: point => {
            const node = tag.current;
            if (!node) return;
            node.style.opacity = point ? '1' : '0';
            if (point) node.style.transform = `translate(${Math.round(point.x)}px, ${Math.round(point.y)}px)`;
          },
        });
        update();
      }).catch(() => setMode('flat'));
    }
    return () => {
      cancelled = true;
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      observer.disconnect();
      handle.current?.dispose();
      handle.current = null;
    };
  }, []);

  useEffect(() => { handle.current?.set({ yes: percent, call, winner }); place.current(); }, [percent, call, winner]);

  const take = (side: Side) => {
    if (!market) return;
    setStake({ id: market.id, side, call: null, shares: mine?.side === side && mine.call === null ? Math.min(MAX_SHARES, mine.shares + 1) : 1 });
  };
  // A call above the price is a Yes, below it a No.
  const choose = (next: number) => {
    if (!market || percent === null) return;
    const side: Side = next >= percent ? 'Yes' : 'No';
    setStake({ id: market.id, side, call: next, shares: mine?.side === side ? mine.shares : 1 });
  };
  const pointAt = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || pressed.current) handle.current?.point(event.clientX, event.clientY);
    if (!pressed.current) return;
    const picked = handle.current?.pick(event.clientX, event.clientY);
    if (picked) choose(picked);
  };

  const cost = market && mine ? previewCost(market.chain, mine.side, mine.shares) : 0n;
  const fits = !live || !mine ? true : cost <= maxPurchase(live.chain, mine.side).costUgnot;
  const count = mine ? `${mine.shares} ${name(mine.side)} ${mine.shares === 1 ? 'share' : 'shares'}` : '';
  const buyHref = live && mine ? `#/market/${live.id}?outcome=${mine.side}&amount=${formatUgnot(cost, 6, 0).replace(/,/g, '')}` : '';
  const one = mine?.shares === 1;

  const sideButton = (side: Side) => {
    const held = mine?.side === side ? mine.shares : 0;
    const label = name(side);
    return (
      <button type="button" className={`hero-side ${side.toLowerCase()}${held ? ' is-held' : ''}${label.length > 7 ? ' is-long' : ''}`}
        disabled={!market} onClick={() => take(side)}>
        <span className="side-name">{label}</span>
        <span className="side-price">
          {/* A settled market states the result, not a chance. */}
          {settled ? <><strong>{settled.finalOutcome === side ? 'Won' : 'Lost'}</strong><span>last at {formatPrice(priceOf(settled, side))}</span></>
            : market ? <><strong>{side === 'Yes' ? percent : 100 - percent!}%</strong><span>at {formatPrice(priceOf(market, side))}</span></>
              : <strong>&nbsp;</strong>}
        </span>
        <Plus />
        <span className="sr-only">, add a preview share</span>
      </button>
    );
  };

  return (
    <div ref={run} className={`run is-${mode}`}>
      <div ref={stage} className="run-stage" aria-hidden="true">
        <div ref={host} className="blocks-host" />
        <div ref={storySlot} className="story-slot" />
        <div ref={tag} className="call-tag">{call !== null && <>Your call <strong>{call}%</strong></>}</div>
      </div>

      <section className="hero" aria-labelledby="hero-title">
        <h1 id="hero-title" className="hero-title display"><span>Six. Seven.</span> <span>Take a side.</span></h1>

        <div className="hero-arena">
          {sideButton('Yes')}
          <div ref={heroSlot} className={`field-slot scale-stage is-${mode === 'ready' ? 'ready' : 'flat'}`} aria-hidden="true"
            onPointerDown={event => { pressed.current = true; pointAt(event); }} onPointerMove={pointAt}
            onPointerUp={() => { pressed.current = false; }} onPointerCancel={() => { pressed.current = false; }}
            onPointerLeave={() => { pressed.current = false; handle.current?.point(null); }}>
            {mode === 'flat' && (
              <div className="blocks-flat">
                {Array.from({ length: 100 }, (_, i) => {
                  const between = percent !== null && call !== null && i >= Math.min(percent, call) && i < Math.max(percent, call);
                  return <span key={i} className={between ? 'mine' : percent === null ? '' : i < percent ? 'yes' : 'no'} onClick={() => choose(Math.min(99, i + 1))} />;
                })}
              </div>
            )}
          </div>
          {sideButton('No')}
        </div>

        <label className="hero-call">
          <span>Your call</span>
          <input type="range" min={1} max={99} value={call ?? percent ?? 50} disabled={percent === null}
            aria-valuetext={`${call ?? percent ?? 50}% ${name('Yes')}`} onChange={event => choose(Number(event.target.value))} />
          <output>{call === null ? 'one block is 1%' : `${call}%`}</output>
        </label>

        <div className="hero-ticket">
          {market ? (
            <div className="scale-caption">
              {settled && <p className="scale-venue">No market is open for trading right now</p>}
              <a className="scale-question" href={`#/market/${market.id}`}>{market.question}</a>
              <p className="scale-venue">{live ? `Trading closes ${formatDayTime(live.closesAt)}` : `Last settled on ${CHAIN.chainName}: ${name(market.finalOutcome!)} won`}</p>
            </div>
          ) : (
            <div className="scale-caption"><p className="scale-venue">{load.status === 'error' ? 'Markets could not be read' : markets ? 'No market is open for trading right now' : `Reading ${CHAIN.chainName}`}</p></div>
          )}
          <p className={`hero-readout${mine ? '' : ' is-idle'}`} aria-live="polite">
            {!market ? 'A prediction exchange on Gno.land. A share that turns out right pays 1 GNOT.'
              : !mine ? <>A prediction exchange on Gno.land. {live ? 'Press a block to make your call, or take a side: a share that turns out right pays 1 GNOT.' : 'Take a side to see what a share would have paid.'}</>
                : live ? <>
                  {call !== null && <>You say {call}%, the market says {percent}%. </>}
                  <strong>{count}</strong> {one ? 'costs' : 'cost'} <strong>{formatUgnot(cost, 4)} GNOT</strong> and {one ? 'pays' : 'pay'} <strong>{mine.shares} GNOT</strong> if {name(mine.side)} wins. Preview, nothing is sent.{fits ? '' : ' This market cannot cover that many right now.'}
                </>
                  : <><strong>{count}</strong> {one ? 'costs' : 'cost'} <strong>{formatUgnot(cost, 4)} GNOT</strong> and paid <strong>{market.finalOutcome === mine.side ? `${mine.shares} GNOT` : 'nothing'}</strong>.</>}
          </p>
          <div className="hero-actions">
            {cannotSign && buyHref && fits && <p className="cannot-sign">Buying needs Adena, a Chrome extension on a computer.</p>}
            {buyHref && fits
              ? <a className={`button primary${mine!.side === 'No' ? ' side-no' : ''}`} href={buyHref}>{cannotSign ? 'Review the trade' : 'Review and buy'}</a>
              : compact && !market && load.status === 'error' ? <button type="button" className="button primary" onClick={() => void refreshMarkets()}>Try again</button>
              : compact && market ? <a className="button primary" href={`#/market/${market.id}`}>Open this market</a>
                : <a className="button primary" href="#/markets">Open markets</a>}
            {!compact && buyHref && fits && <a className="text-link also-markets" href="#/markets">Open markets</a>}
            {mine ? <button type="button" className="text-button" onClick={() => setStake(null)}>Clear</button> : !compact && <a className="text-link" href="#/how">How it works</a>}
          </div>
          {open.length > 1 && (
            <div className="scale-picker" role="group" aria-label="Weigh another question">
              {open.slice(0, 5).map(item => (
                <button type="button" key={item.id} aria-pressed={item.id === market?.id} onClick={() => { setSelected(item.id); setStake(null); }}>{shortName(item)}</button>
              ))}
            </div>
          )}
        </div>
      </section>

      {children}
    </div>
  );
}

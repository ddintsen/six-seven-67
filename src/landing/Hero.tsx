// The first screen is the market: two colour fields that meet at the live Yes
// price, with a glass balance on the seam. Taking a side drops a preview share
// onto its pan and shows what it costs and pays; the real purchase happens on
// the market page, in Adena. Nothing here signs or sends anything.
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { CHAIN } from '../live/config';
import type { ChainMarket } from '../live/gno';
import { feeUgnot, formatUgnot, maxPurchase, outcomePricePpm, quoteCost } from '../live/gno';
import type { Load } from '../live/store';
import { canTrade, priceOf } from '../view';
import type { MarketView } from '../view';
import { formatDayTime, formatPrice } from '../ui/format';
import { canRun3D } from './gpu';
import type { BalanceHandle, Side } from './balanceScene';

const MAX_SHARES = 9;

const SHORT: Record<string, string> = {
  'btc-vs-gold-2026': 'Bitcoin vs gold', 'starship-reusable-2026': 'Starship', 'apple-new-line-2026': 'Apple', 'fed-hike-2026': 'Fed hike',
};
function shortName(market: MarketView): string {
  if (SHORT[market.id]) return SHORT[market.id];
  const { Yes, No } = market.chain.labels;
  return Yes !== 'Yes' ? `${Yes} vs. ${No}` : market.question.replace(/^Will /, '').split(' ').slice(0, 3).join(' ');
}

/** The last market with a winner: what the scale weighs when nothing is open. */
function lastSettled(markets: MarketView[]): MarketView | undefined {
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

interface Props { markets: MarketView[] | null; load: Load<ChainMarket[]> }

export default function Hero({ markets, load }: Props) {
  const open = (markets ?? []).filter(canTrade);
  const [selected, setSelected] = useState<string | null>(null);
  const live = open.find(item => item.id === selected) ?? open[0];
  const settled = !live && markets ? lastSettled(markets) : undefined;
  const market = live ?? settled;
  const yes = market ? priceOf(market, 'Yes') : 0.5;

  const [stake, setStake] = useState<{ id: string; side: Side; shares: number } | null>(null);
  const mine = stake && market && stake.id === market.id ? stake : null;
  const name = (side: Side) => market?.chain.labels[side] ?? side;

  const hero = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<BalanceHandle | null>(null);
  const [mode, setMode] = useState<'flat' | 'loading' | 'ready'>(() => (canRun3D() ? 'loading' : 'flat'));
  const price = market ? yes : null;
  const latest = useRef({ price, mine });
  latest.current = { price, mine };

  const measure = () => {
    const box = stage.current;
    const node = hero.current;
    if (!box || !node) return;
    node.style.setProperty('--stage-top', `${box.offsetTop}px`);
    node.style.setProperty('--stage-height', `${box.offsetHeight}px`);
    handle.current?.setStage(box.offsetTop, box.offsetTop + box.offsetHeight);
  };

  // The scale stands at once; its cubes pour in when the chain has answered.
  useEffect(() => {
    let cancelled = false;
    if (!canRun3D()) return;
    import('./balanceScene').then(({ mountBalance }) => {
      if (cancelled || !host.current) return;
      handle.current = mountBalance(host.current, { yes: latest.current.price, onReady: () => setMode('ready'), onFallback: () => setMode('flat') });
      measure();
      const now = latest.current.mine;
      if (now) handle.current.setStake(now.side, now.shares);
    }).catch(() => setMode('flat'));
    return () => { cancelled = true; handle.current?.dispose(); handle.current = null; };
  }, []);

  useEffect(() => {
    const observer = new ResizeObserver(measure);
    if (stage.current) observer.observe(stage.current);
    if (hero.current) observer.observe(hero.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => { if (price !== null) handle.current?.setPrice(price); }, [price]);
  useEffect(() => { handle.current?.setStake(mine?.side ?? 'Yes', mine?.shares ?? 0); }, [mine?.side, mine?.shares]);

  const take = (side: Side) => {
    if (!market) return;
    setStake({ id: market.id, side, shares: mine?.side === side ? Math.min(MAX_SHARES, mine.shares + 1) : 1 });
  };

  const cost = market && mine ? previewCost(market.chain, mine.side, mine.shares) : 0n;
  const fits = !live || !mine ? true : cost <= maxPurchase(live.chain, mine.side).costUgnot;
  const count = mine ? `${mine.shares} ${name(mine.side)} ${mine.shares === 1 ? 'share' : 'shares'}` : '';
  const buyHref = live && mine ? `#/market/${live.id}?outcome=${mine.side}&amount=${formatUgnot(cost, 6, 0).replace(/,/g, '')}` : '';

  const sideButton = (side: Side) => {
    const held = mine?.side === side ? mine.shares : 0;
    const won = settled?.finalOutcome === side;
    const label = name(side);
    return (
      <button type="button" className={`hero-side ${side.toLowerCase()}${held ? ' is-held' : ''}${label.length > 10 ? ' is-long' : ''}`}
        disabled={!market} onClick={() => take(side)} onPointerEnter={event => { if (event.pointerType === 'mouse') handle.current?.nudge(side); }}>
        <span className="side-name">{label}</span>
        <span className="side-price">
          {/* A settled market states the result, not a chance. */}
          {settled ? <><strong>{won ? 'Won' : 'Lost'}</strong><span>last at {formatPrice(priceOf(settled, side))}</span></>
            : market ? <><strong>{side === 'Yes' ? Math.round(yes * 100) : 100 - Math.round(yes * 100)}%</strong><span>at {formatPrice(priceOf(market, side))}</span></>
              : <strong>&nbsp;</strong>}
        </span>
        <Plus />
        <span className="sr-only">, put a share on the scale</span>
      </button>
    );
  };

  return (
    <section ref={hero} className={`hero is-${mode}`} aria-labelledby="hero-title" style={{ '--seam': `${Math.round(Math.min(0.68, Math.max(0.32, yes)) * 1000) / 10}%` } as CSSProperties}>
      <div className="hero-head">
        <h1 id="hero-title" className="hero-title display"><span>Six. Seven.</span> <span>Take a side.</span></h1>
      </div>

      <div ref={stage} className="hero-stage" aria-hidden="true">
        {(['Yes', 'No'] as const).map(side => <span key={side} className="hero-hit" onClick={() => take(side)} onPointerEnter={event => { if (event.pointerType === 'mouse') handle.current?.nudge(side); }} />)}
      </div>

      <div ref={host} className={`scale-stage is-${mode === 'ready' ? 'ready' : 'flat'}`}>
        {mode === 'flat' && <div className="scale-still" />}
      </div>

      <div className="hero-controls">
        {sideButton('Yes')}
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
          <p className="hero-readout" aria-live="polite">
            {!market ? 'A prediction exchange on Gno.land. A share that turns out right pays 1 GNOT.'
              : !mine ? <>A prediction exchange on Gno.land. {live ? 'Take a side: a share that turns out right pays 1 GNOT.' : 'Take a side to see what a share would have paid.'}</>
                : live ? <><strong>{count}</strong> cost <strong>{formatUgnot(cost, 4)} GNOT</strong> and pay <strong>{mine.shares} GNOT</strong> if {name(mine.side)} wins. Preview, nothing is sent.{fits ? '' : ' This market cannot cover that many right now.'}</>
                  : <><strong>{count}</strong> cost <strong>{formatUgnot(cost, 4)} GNOT</strong> and paid <strong>{market.finalOutcome === mine.side ? `${mine.shares} GNOT` : 'nothing'}</strong>.</>}
          </p>
          <div className="hero-actions">
            {buyHref && fits
              ? <a className={`button primary${mine!.side === 'No' ? ' side-no' : ''}`} href={buyHref}>Review and buy</a>
              : <a className="button primary" href="#/markets">Open markets</a>}
            {buyHref && fits && <a className="text-link also-markets" href="#/markets">Open markets</a>}
            {mine ? <button type="button" className="text-button" onClick={() => setStake(null)}>Clear</button> : <a className="text-link" href="#/how">How it works</a>}
          </div>
          {open.length > 1 && (
            <div className="scale-picker" role="group" aria-label="Weigh another question">
              {open.slice(0, 5).map(item => (
                <button type="button" key={item.id} aria-pressed={item.id === market?.id} onClick={() => { setSelected(item.id); setStake(null); }}>{shortName(item)}</button>
              ))}
            </div>
          )}
        </div>
        {sideButton('No')}
      </div>
    </section>
  );
}

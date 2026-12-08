// A wall of real markets in the split system: an open market is two fields
// meeting at its Yes price; a settled one has been flooded by the winner.
// Every figure is read from the realm.
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { canTrade, priceOf } from '../view';
import type { MarketView } from '../view';
import { formatDay } from './format';

/** Open markets first (soonest to close), then the latest results. */
export function boardMarkets(markets: MarketView[]) {
  const own = markets.filter(item => !item.readOnly);
  const open = own.filter(canTrade).sort((a, b) => a.closesAt - b.closesAt);
  const settled = own.filter(item => item.chain.finalized && item.finalOutcome)
    .sort((a, b) => b.chain.finalizedAt - a.chain.finalizedAt);
  const finals = own.filter(item => item.chain.finalized).length;
  return { open, settled, finals };
}

// The seam stays far enough from the edges for both names to sit on their colour.
export const seamOf = (yes: number) => Math.min(0.72, Math.max(0.28, yes)) * 100;

function Card({ market, index }: { market: MarketView; index: number }) {
  const won = market.finalOutcome;
  const yes = priceOf(market, 'Yes');
  const percent = Math.round(yes * 100);
  const at = won ? (won === 'Yes' ? 100 : 0) : seamOf(yes);
  return (
    <li>
      <a className={`board-card ${won ? 'is-settled' : 'is-open'}`} href={`#/market/${market.id}`}
        style={{ '--at': `${at}%`, '--i': index } as CSSProperties}>
        <span className="board-question">{market.question}</span>
        {won ? (
          <span className="board-won">{market.chain.labels[won]} won</span>
        ) : (
          <span className="board-sides">
            <span><span className="board-name">{market.chain.labels.Yes}</span> <span className="board-value">{percent}%</span></span>
            {' '}
            <span><span className="board-name">{market.chain.labels.No}</span> <span className="board-value">{100 - percent}%</span></span>
          </span>
        )}
        <span className="board-when">
          {won ? (market.chain.finalizedAt ? `Final ${formatDay(market.chain.finalizedAt)}` : 'Final') : `Open until ${formatDay(market.closesAt)}`}
        </span>
      </a>
    </li>
  );
}

export function BoardWall({ markets, label }: { markets: MarketView[]; label: string }) {
  const list = useRef<HTMLUListElement>(null);
  // The cards start even and move to their price, or flood with the winner,
  // once, as the wall comes into view.
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    const node = list.current;
    if (!node || seen) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setSeen(true);
      observer.disconnect();
    }, { rootMargin: '0px 0px -12% 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [seen]);

  return (
    <ul ref={list} className={`board-wall${seen ? ' is-seen' : ''}`} aria-label={label}>
      {markets.map((market, index) => <Card key={market.id} market={market} index={index} />)}
    </ul>
  );
}

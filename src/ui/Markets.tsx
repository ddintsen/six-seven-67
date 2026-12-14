import type { CSSProperties } from 'react';
import { useEffect, useRef, useState } from 'react';
import EmptyState from './EmptyState';
import { PLOT_WAITING } from '../brand/scenes';
import type { Category } from '../domain';
import { CHAIN, COIN } from '../live/config';
import type { ChainMarket, ChainStatus } from '../live/gno';
import { refreshMarkets } from '../live/store';
import type { Load } from '../live/store';
import { canTrade, priceOf } from '../view';
import { ROBOT_PAUSED_SINCE } from '../live/keeper';
import type { MarketView } from '../view';
import { QuoteFreshness } from './QuoteFreshness';
import { PriceChart } from './Chart';
import Catalogue from './Catalogue';
import { MarketThumb } from './MarketThumb';
import { seamOf } from './Board';
import { useCompact } from './compact';
import { useMarketImages } from '../live/images';
import { usePolymarketHistory } from '../live/history';
import { formatDay, formatDayTime } from './format';

export const categories: Category[] = ['All', 'Politics', 'World', 'Economy', 'Crypto', 'Technology', 'Science', 'Culture', 'Sports'];

interface Props {
  markets: MarketView[] | null;
  load: Load<ChainMarket[]>;
  chain: ChainStatus | null;
  // The markets are the read saved with the site; the chain has not answered yet.
  saved?: boolean;
  query: string;
  category: Category;
  onCategory: (value: Category) => void;
  onClear: () => void;
  onQuery: (value: string) => void;
}

function OutcomeLinks({ market, size = 'row' }: { market: MarketView; size?: 'row' | 'lead' }) {
  if (!canTrade(market)) {
    const chain = market.chain;
    const named = (value: string) => value === 'Yes' || value === 'No' ? market.chain.labels[value] : value;
    const text = market.finalOutcome ? `${named(market.finalOutcome)} won` : chain?.finalized && chain.outcome === 'Void' ? 'Void, refunds open'
      : market.readOnly ? 'Read only'
        : market.source === 'proposed' ? `${named(chain?.outcome ?? '')} proposed` : market.trading === 'paused' ? 'Paused'
          : market.trading === 'open' ? 'Quote unavailable' : 'Trading closed';
    return <p className={`outcome-closed outcome-closed-${size}`}>{text}</p>;
  }
  // The lead states both chances in its big figures, so its buttons only act; a
  // row says the chance on the button. The price of a share is in the ticket.
  const yes = Math.round(priceOf(market, 'Yes') * 100);
  return (
    <div className={`outcome-links outcome-links-${size}${market.chain.labels.Yes !== 'Yes' ? ' named' : ''}`}>
      {(['Yes', 'No'] as const).map(side => {
        const label = market.chain.labels[side];
        const chance = side === 'Yes' ? yes : 100 - yes;
        return (
          <a key={side} className={`outcome-link ${side.toLowerCase()}`} href={`#/market/${market.id}?outcome=${side}`}
            aria-label={size === 'lead' ? undefined : `${label} ${chance}%`}>
            {size === 'lead' ? <span>Buy {label}</span> : <><span>{label}</span><strong>{chance}%</strong></>}
          </a>
        );
      })}
    </div>
  );
}

// The strip above the page already says which block a saved read shows.
function VenueNote({ load, count, saved }: { load: Load<ChainMarket[]>; count: number; saved: boolean }) {
  const retained = load.status === 'error' && load.data && !saved;
  return (
    <p className="venue-note">
      {load.status === 'error' && !load.data ? <span>Contract unavailable.</span> : 'data' in load && load.data ? <span>{count} {count === 1 ? 'market' : 'markets'}, priced in {COIN}.</span> : <span>Reading the 67 contract.</span>}
      {retained && load.observedAt && <span className="venue-meta caution">Showing data read {formatDayTime(load.observedAt / 1000)}</span>}
    </p>
  );
}

// Finished questions are a record, not the offer: every open market shows, the
// rest of a list shows its first few and one button opens it all. Kept for the
// session, so coming back from a market finds its row where it was.
const FIRST_ROWS = 6;
const openedLists: Record<string, boolean> = {};

export default function Markets({ markets, load, chain, saved = false, query, category, onCategory, onClear, onQuery }: Props) {
  const [sort, setSort] = useState('listed');
  const compact = useCompact();
  const [opened, setOpened] = useState<Record<string, boolean>>(() => ({ ...openedLists }));
  const focusAfterOpen = useRef<string | null>(null);
  useEffect(() => {
    if (!focusAfterOpen.current) return;
    document.querySelector<HTMLElement>(`[data-market-id="${CSS.escape(focusAfterOpen.current)}"]`)?.focus();
    focusAfterOpen.current = null;
  }, [opened]);
  const all = markets ?? [];
  const imageOf = useMarketImages(all.map(m => m.chain.conditionId));
  const filtered = all.filter(market => (category === 'All' || market.category === category) && market.question.toLowerCase().includes(query.toLowerCase()));
  const sorted = [...filtered];
  if (sort === 'closing') sorted.sort((a, b) => a.closesAt - b.closesAt);
  if (sort === 'price') sorted.sort((a, b) => b.yesPrice - a.yesPrice);
  if (sort === 'volume') sorted.sort((a, b) => (b.chain?.volumeUgnot ?? 0n) > (a.chain?.volumeUgnot ?? 0n) ? 1 : -1);
  // The lead is the first market that can be bought now, in the current order:
  // a settled question, a read-only v1 market or an expired quote never takes
  // the most prominent position. With none open, the page says so instead.
  const leadIndex = sorted.findIndex(canTrade);
  const lead = leadIndex >= 0 ? sorted[leadIndex] : null;
  const leadReference = usePolymarketHistory(lead ? lead.chain.yesTokenId : null);
  const rest = sorted.filter((_, index) => index !== leadIndex);
  // Markets v2 first, those open for trading at the top; v1 follows as the earlier contract.
  // What cannot be bought is a record: in the default order its latest result leads.
  const record = (list: MarketView[]) => (sort === 'listed' ? [...list].sort((a, b) => (b.chain.finalizedAt || b.closesAt) - (a.chain.finalizedAt || a.closesAt)) : list);
  const current = [...rest.filter(m => !m.readOnly && canTrade(m)), ...record(rest.filter(m => !m.readOnly && !canTrade(m)))];
  const earlier = record(rest.filter(m => m.readOnly));
  const filtering = Boolean(query) || category !== 'All';

  const rowsOf = (list: MarketView[], key: string) => {
    const limit = filtering || opened[key] ? list.length : list.filter(canTrade).length + FIRST_ROWS;
    const shown = list.slice(0, limit);
    const openAll = () => {
      focusAfterOpen.current = list[limit]?.id ?? null;
      openedLists[key] = true;
      setOpened({ ...openedLists });
    };
    return <>
    <div className="rows rows-testnet">
      <div className="rows-head" aria-hidden="true"><span>Question</span><span>Closes</span><span>{shown.some(m => m.chain.volumeUgnot > 0n) ? 'Volume' : ''}</span><span>{list.some(canTrade) ? 'Buy' : 'State'}</span></div>
      {shown.map(market => (
        <article key={market.id} className="row">
          <div className="row-copy">
            <MarketThumb src={imageOf(market.chain.conditionId)} />
            <a href={`#/market/${market.id}`} data-market-id={market.id} className="question-link">
              <h3 style={{ viewTransitionName: `question-${market.id}` }}>{market.question}</h3>
            </a>
          </div>
          <p className="row-date"><span className="row-label">Closes </span>{formatDay(market.closesAt)}</p>
          <p className="row-volume">{market.stats && market.chain.volumeUgnot > 0n ? <><span className="row-label">Volume </span>{market.stats.volume} GNOT</> : null}</p>
          <OutcomeLinks market={market} />
        </article>
      ))}
    </div>
    {shown.length < list.length && <button type="button" className="button catalogue-more" onClick={openAll}>Show all {list.length}</button>}
    </>;
  };

  let body;
  if (!markets) {
    if (load.status === 'error') {
      body = load.code === 'REALM_NOT_FOUND'
        ? <EmptyState scene={PLOT_WAITING} title={`The 67 contract is not on ${CHAIN.chainName} yet`}
          action={<a className="button primary" href="#/how">How it works</a>}>
          Markets appear here once the contract is deployed.
        </EmptyState>
        : <section className="page-state"><h2>Markets could not be read</h2><p>{load.message}</p><button type="button" className="button" onClick={() => void refreshMarkets()}>Try again</button></section>;
    } else {
      body = <section className="page-state" aria-busy="true"><h2>Reading markets from {CHAIN.chainName}</h2></section>;
    }
  } else if (sorted.length === 0 && filtering) {
    // Polymarket's own markets follow below, so a short line is enough here.
    body = <section className="page-state compact"><h2>Nothing on 67 matches yet</h2><p>{query ? 'No listed market matches this search.' : 'No market in this topic is listed on 67 yet.'} Polymarket’s markets are below.</p><button type="button" className="button" onClick={onClear}>Clear filters</button></section>;
  } else if (sorted.length === 0) {
    body = <EmptyState scene={PLOT_WAITING} title="No markets yet">New questions appear here when the operator lists them.</EmptyState>;
  } else {
    const change = lead && lead.history.length > 1 ? Math.round((lead.history[lead.history.length - 1].yes - lead.history[0].yes) * 100) : 0;
    body = <>
      {lead ? (
        <section className="lead" aria-labelledby="lead-question">
          {/* Two fields meeting at the live Yes price: the same picture as the home page. */}
          <div className="lead-field" style={{ '--at': `${seamOf(lead.yesPrice)}%` } as CSSProperties}>
            <div className="lead-title">
              <MarketThumb src={imageOf(lead.chain.conditionId)} size="lead" />
              <a href={`#/market/${lead.id}`} data-market-id={lead.id} className="question-link">
                <h2 id="lead-question" className="lead-question" style={{ viewTransitionName: `question-${lead.id}` }}>{lead.question}</h2>
              </a>
            </div>
            <div className="lead-figures">
              <p><span className="lead-side">{lead.chain.labels.Yes}</span><span className="quote-number">{Math.round(lead.yesPrice * 100)}<span>%</span></span></p>
              <p><span className="lead-side">{lead.chain.labels.No}</span><span className="quote-number">{100 - Math.round(lead.yesPrice * 100)}<span>%</span></span></p>
            </div>
            <div className="lead-foot">
              <OutcomeLinks market={lead} size="lead" />
              <dl className="lead-facts">
                <div><dt>Trading closes</dt><dd>{formatDay(lead.closesAt)}</dd></div>
                {lead.stats && lead.chain.volumeUgnot > 0n && <div><dt>Volume</dt><dd>{lead.stats.volume} GNOT</dd></div>}
                {lead.stats && lead.stats.trades > 0 && <div><dt>Trades</dt><dd>{lead.stats.trades}</dd></div>}
              </dl>
            </div>
          </div>
          <div className="lead-quote">
            <div>
              <p className="quote-label">{lead.chain.labels.Yes} price</p>
              {change !== 0 && <p className="quote-sub">{change > 0 ? 'Up' : 'Down'} {Math.abs(change)} {Math.abs(change) === 1 ? 'point' : 'points'} since listing</p>}
              <QuoteFreshness market={lead} />
            </div>
            <PriceChart question={lead.question} points={lead.history} unit={lead.unit} until={chain?.blockTime} reference={leadReference} compact />
          </div>
        </section>
      ) : saved && !ROBOT_PAUSED_SINCE ? (
        // A saved read cannot say what is open now, unless listing is paused anyway.
        <section className="page-state compact" aria-labelledby="none-open" aria-busy="true">
          <h2 id="none-open">Reading the open markets from {CHAIN.chainName}</h2>
        </section>
      ) : (
        <section className="page-state compact" aria-labelledby="none-open">
          <h2 id="none-open">{filtering ? 'Nothing here is open for trading right now' : 'No market is open for trading right now'}</h2>
          <p>{ROBOT_PAUSED_SINCE ? `New listings are paused since ${ROBOT_PAUSED_SINCE}.` : 'New matches open as they are listed.'}</p>
        </section>
      )}

      {current.length > 0 && (
        <section className="market-list" aria-labelledby="more-questions">
          <div className="list-heading">
            <h2 id="more-questions">{filtering ? 'Matching questions' : lead ? 'More questions' : 'Questions'} <span className="count">{current.length}</span></h2>
            <label className="sort-field"><span className="sr-only">Sort by</span>
              <select value={sort} onChange={event => setSort(event.target.value)}>
                <option value="listed">Open first</option>
                <option value="closing">Closing soon</option>
                <option value="price">Yes price</option>
                <option value="volume">Volume</option>
              </select>
            </label>
          </div>
          {rowsOf(current, 'current')}
        </section>
      )}

      {earlier.length > 0 && (
        <section className="market-list earlier" aria-labelledby="earlier-contract">
          <div className="list-heading">
            <h2 id="earlier-contract">Earlier markets <span className="count">{earlier.length}</span></h2>
          </div>
          <p className="earlier-note">Read only. Holders still claim in Portfolio.</p>
          {rowsOf(earlier, 'earlier')}
        </section>
      )}
    </>;
  }

  return (
    <div className="markets-page">
      <div className="page-head">
        <div className="page-title">
          <h1>{compact ? 'Markets' : 'Big questions. Questionable confidence.'}</h1>
          <VenueNote load={load} count={all.length} saved={saved} />
        </div>
        <div className="page-tools">
          {/* Search and topics appear only when there is something to narrow. */}
          {all.length > 0 && (
            <label className="search-field">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>
              <input type="search" aria-label="Search questions" placeholder="Search questions" value={query} onChange={event => onQuery(event.target.value)} />
            </label>
          )}
        </div>
      </div>
      {all.length > 0 && (
        <nav className="topics" aria-label="Market topics">
          {categories.map(item => <button type="button" key={item} aria-pressed={category === item} onClick={() => onCategory(item)}>{item}</button>)}
        </nav>
      )}
      {body}
      {markets && <Catalogue topic={category} query={query} listed={new Map(all.map(m => [m.chain.conditionId, m.id]))} />}
    </div>
  );
}

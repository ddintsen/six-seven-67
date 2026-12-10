// Every page says what 67 is part of: an entry in Gno.land's Gnome Tavern
// hackathon on DoraHacks, built on Gno.land.
// While the markets on screen are the read saved with the site (live/store.ts),
// the same line says which block they are from, until the chain itself answers.
import { formatDayTime } from './format';

export const ENTRY_URL = 'https://dorahacks.io/build/52004';

interface Props {
  saved?: { height: number; blockTime: number } | null;
  // The last read of the chain failed.
  failed?: boolean;
  onRetry?: () => void;
}

export default function EntryStrip({ saved = null, failed = false, onRetry }: Props) {
  return (
    <aside className={`entry-strip${saved ? ' has-saved' : ''}`} aria-label="About this project">
      <span className="entry-mark" aria-hidden="true" />
      <a className="entry-link" href={ENTRY_URL} target="_blank" rel="noopener noreferrer">Gnome Tavern<span className="entry-host"> hackathon</span> entry<span className="entry-host"> on DoraHacks</span><span className="sr-only"> (opens in a new tab)</span></a>
      <span className="entry-dot" aria-hidden="true">·</span>
      <a className="entry-link" href="https://gno.land" target="_blank" rel="noopener noreferrer">Built on Gno.land<span className="sr-only"> (opens in a new tab)</span></a>
      {saved && <>
        <span className="entry-dot" aria-hidden="true">·</span>
        <span className="entry-saved" role="status">
          {failed ? 'The chain could not be read just now. ' : ''}Showing block {saved.height.toLocaleString('en-US')}, read {formatDayTime(saved.blockTime)}.{failed ? '' : ' Reading the chain now.'}
          {failed && onRetry && <> <button type="button" className="text-button" onClick={onRetry}>Try again</button></>}
        </span>
      </>}
    </aside>
  );
}

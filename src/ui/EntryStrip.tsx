// Every page says what 67 is part of: an entry in Gno.land's Gnome Tavern
// hackathon on DoraHacks, built on Gno.land.
export const ENTRY_URL = 'https://dorahacks.io/build/52004';

export default function EntryStrip() {
  return (
    <aside className="entry-strip" aria-label="About this project">
      <span className="entry-mark" aria-hidden="true" />
      <a href={ENTRY_URL} target="_blank" rel="noopener noreferrer">Gnome Tavern<span className="entry-host"> hackathon</span> entry<span className="entry-host"> on DoraHacks</span><span className="sr-only"> (opens in a new tab)</span></a>
      <span className="entry-dot" aria-hidden="true">·</span>
      <a href="https://gno.land" target="_blank" rel="noopener noreferrer">Built on Gno.land<span className="sr-only"> (opens in a new tab)</span></a>
    </aside>
  );
}

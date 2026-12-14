import type { Section } from './Header';

// The app's four places, one for each thing a person does here. Text only:
// the selected one is filled with flint, like any other selected choice.
export default function TabBar({ active, marketsHref }: { active: Section; marketsHref: string }) {
  const tabs = [
    { href: '#/', label: 'Take a side', on: active === 'home' },
    { href: marketsHref, label: 'Markets', on: active === 'markets' || active === 'market' },
    { href: '#/portfolio', label: 'Portfolio', on: active === 'portfolio' },
    { href: '#/how', label: 'Guide', on: isGuide(active) },
  ];
  return (
    <nav className="tab-bar" aria-label="App">
      {tabs.map(tab => (
        <a key={tab.label} href={tab.href} aria-current={tab.on ? 'page' : undefined}
          onClick={() => { if (tab.on) window.scrollTo({ top: 0 }); }}>{tab.label}</a>
      ))}
    </nav>
  );
}

export function isGuide(active: Section) { return active === 'how' || active === 'contract' || active === 'status'; }

// The guide's other two pages, as links inside the page: the tab bar is the only bar of buttons.
export function GuideLinks() {
  return (
    <nav className="guide-links" aria-label="Guide">
      <a className="text-link" href="#/contract">Contract</a>
      <a className="text-link" href="#/status">Status</a>
    </nav>
  );
}

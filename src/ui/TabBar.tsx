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

export function GuideTabs({ active }: { active: Section }) {
  return (
    <nav className="guide-tabs" aria-label="Guide">
      <a href="#/how" aria-current={active === 'how' ? 'page' : undefined}>How it works</a>
      <a href="#/contract" aria-current={active === 'contract' ? 'page' : undefined}>Contract</a>
      <a href="#/status" aria-current={active === 'status' ? 'page' : undefined}>Status</a>
    </nav>
  );
}

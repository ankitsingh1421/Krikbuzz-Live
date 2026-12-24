import Segmented from './Segmented.jsx';

const Icon = ({ d }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
const ICONS = {
  live: <Icon d={<><circle cx="12" cy="12" r="2.5" /><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.5 4.5a10.6 10.6 0 0 0 0 15M19.5 4.5a10.6 10.6 0 0 1 0 15" /></>} />,
  predict: <Icon d={<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r=".8" fill="currentColor" /></>} />,
  chat: <Icon d={<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.1A8 8 0 1 1 20 12Z" />} />,
  ask: <Icon d={<><circle cx="12" cy="12" r="9" /><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2.9-1.2 1.8M12 16.8v.1" /></>} />,
};

/** Desktop: segmented control above the panel. Mobile: iOS-style bottom tab bar. */
export default function Tabs({ tabs, value, onChange, desktop }) {
  if (desktop) return <div className="tabs-top"><Segmented label="Match sections" value={value} options={tabs} onChange={onChange} /></div>;
  return (
    <nav className="tabbar" aria-label="Match sections">
      {tabs.map(([k, text]) => (
        <button key={k} aria-current={value === k ? 'page' : undefined} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>
          {ICONS[k]}<span>{text}</span>
        </button>
      ))}
    </nav>
  );
}

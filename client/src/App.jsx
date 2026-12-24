import { useEffect, useState } from 'react';
import { auth, api } from './lib/api.js';
import { useMatch } from './lib/useMatch.js';
import Account from './components/Account.jsx';
import Scoreboard from './components/Scoreboard.jsx';
import Feed from './components/Feed.jsx';
import Predict from './components/Predict.jsx';
import Chat from './components/Chat.jsx';
import Ask from './components/Ask.jsx';
import Tabs from './components/Tabs.jsx';

const ALL = [['live', 'Live'], ['predict', 'Predict'], ['chat', 'Chat'], ['ask', 'Ask']];
const MQ = '(min-width: 920px)';

function useDesktop() {
  const [d, setD] = useState(() => window.matchMedia(MQ).matches);
  useEffect(() => {
    const mq = window.matchMedia(MQ);
    const on = () => setD(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return d;
}

function notify(m) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const body = `${m.batsman} out (${m.wicketType}), ${m.score.runs}/${m.score.wickets}`;
  navigator.serviceWorker?.ready.then((r) => r.showNotification('Wicket', { body, icon: '/icon.svg', tag: 'wicket' })).catch(() => new Notification('Wicket', { body }));
}

export default function App() {
  const desktop = useDesktop();
  const [user, setUser] = useState(() => auth.get()?.user || null);
  const [tab, setTab] = useState('live');
  const [alerts, setAlerts] = useState(() => 'Notification' in window && Notification.permission === 'granted');
  const m = useMatch({ onWicket: (b) => alerts && notify(b) });

  const tabs = desktop ? ALL.filter(([k]) => k !== 'live') : ALL;
  const current = tabs.some(([k]) => k === tab) ? tab : tabs[0][0];

  useEffect(() => { if (user) api('/api/auth/me').catch(() => setUser(null)); }, []); // drop a stale token

  const login = () => document.querySelector('.account .btn')?.click();
  async function toggleAlerts() {
    if (Notification.permission !== 'granted') setAlerts((await Notification.requestPermission()) === 'granted');
    else setAlerts((a) => !a);
  }
  const status = m.offline ? ['Offline', 'off'] : m.conn === 'live' ? ['Live', 'live'] : m.conn === 'reconnecting' ? ['Reconnecting', 'warn'] : ['Connecting', 'warn'];

  return (
    <>
      <a className="skip" href="#main">Skip to match</a>
      <header className="top">
        <div className="top-in">
          <h1>Krikbuzz</h1>
          <span className={`status ${status[1]}`} role="status"><i aria-hidden="true" />{status[0]}</span>
          <span className="grow" />
          {'Notification' in window && <button className="link" onClick={toggleAlerts} aria-pressed={alerts}>{alerts ? 'Alerts on' : 'Alerts'}</button>}
          <Account user={user} onChange={setUser} />
        </div>
      </header>

      <main id="main">
        {m.offline && <p className="banner" role="status">You're offline. Showing the last saved scorecard. It updates when you reconnect.</p>}
        {m.phase === 'loading' && <div className="skel" aria-busy="true" aria-label="Loading match"><div /><div /></div>}
        {m.phase === 'error' && (
          <div className="card pad errbox" role="alert">
            <p>Couldn't load the match. {m.error}</p>
            <button className="btn" onClick={m.refresh}>Try again</button>
          </div>
        )}
        {m.phase === 'ready' && m.sb && (
          <div className="layout">
            <div className="col-main">
              <Scoreboard snap={m.snap} sb={m.sb} />
              {(desktop || current === 'live') && <Feed balls={m.balls} summaries={m.summaries} />}
            </div>
            {(desktop || current !== 'live') && (
              <div className="col-side">
                {desktop && <Tabs tabs={tabs} value={current} onChange={setTab} desktop />}
                {current === 'predict' && <Predict snap={m.snap} sb={m.sb} user={user} leaderboard={m.leaderboard} overResult={m.overResult} onLogin={login} />}
                {current === 'chat' && <Chat chat={m.chat} user={user} onLogin={login} />}
                {current === 'ask' && <Ask />}
              </div>
            )}
          </div>
        )}
      </main>
      {!desktop && <Tabs tabs={tabs} value={current} onChange={setTab} />}
    </>
  );
}

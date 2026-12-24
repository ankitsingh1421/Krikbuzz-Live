import { useState } from 'react';
import { api, auth } from '../lib/api.js';

export default function Account({ user, onChange }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const body = mode === 'signup' ? form : { email: form.email, password: form.password };
      const res = await api(`/api/auth/${mode}`, { method: 'POST', body });
      auth.set(res); onChange(res.user); setOpen(false);
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }

  if (user) {
    return (
      <div className="account">
        <span className="who">{user.name}{user.role === 'admin' ? ' · admin' : ''}</span>
        <button className="link" onClick={() => { auth.clear(); onChange(null); }}>Log out</button>
      </div>
    );
  }
  return (
    <div className="account">
      <button className="btn small" onClick={() => setOpen(true)}>Log in</button>
      {open && (
        <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
          <form className="sheet" role="dialog" aria-modal="true" aria-labelledby="auth-title" onSubmit={submit}>
            <h2 id="auth-title">{mode === 'login' ? 'Log in' : 'Create account'}</h2>
            <p className="hint">{mode === 'login' ? 'Predict overs, chat and climb the leaderboard.' : 'It takes ten seconds.'}</p>
            {mode === 'signup' && (
              <label>Name<input autoFocus required maxLength={50} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" /></label>
            )}
            <label>Email<input autoFocus={mode === 'login'} required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" /></label>
            <label>Password<input required type="password" minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
            {err && <p className="error" role="alert">{err}</p>}
            <button className="btn block" disabled={busy}>{busy ? 'One moment…' : mode === 'login' ? 'Log in' : 'Create account'}</button>
            <div className="row center">
              <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setErr(''); }}>
                {mode === 'login' ? 'Create an account' : 'I have an account'}
              </button>
              <button type="button" className="link" onClick={() => setOpen(false)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

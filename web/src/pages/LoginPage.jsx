import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

// the public demo logins from the README
const demos = [
  { label: 'Demo engineer', email: 'engineer@bomtrace.dev', password: 'BomTrace-Eng-2026' },
  { label: 'Demo approver', email: 'approver@bomtrace.dev', password: 'BomTrace-App-2026' },
];

export default function LoginPage() {
  const { user, login } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // after logging in, go back to the page that asked for it
  const destination = location.state?.from?.pathname || '/';
  if (user) return <Navigate to={destination} replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <form className="card" onSubmit={handleSubmit}>
        <h1>BOMTrace</h1>
        <p className="muted">Sign in to manage items, BOMs and change orders.</p>

        <label htmlFor="email">Email</label>
        <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />

        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        {error && <p role="alert" className="error">{error}</p>}

        <button type="submit" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>

        <div className="demos">
          {demos.map((demo) => (
            <button
              key={demo.label}
              type="button"
              className="secondary"
              onClick={() => { setEmail(demo.email); setPassword(demo.password); }}
            >
              {demo.label}
            </button>
          ))}
        </div>
      </form>
    </div>
  );
}
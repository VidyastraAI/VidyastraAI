import { useState } from 'react';
import ERPLayout from '../components/ERPLayout';
import { apiRequest } from '../services/api';

export default function VerifyEmail({ onNavigate }) {
  const [token] = useState(() => window.location.hash.slice(1));
  const [status, setStatus] = useState('ready');
  const [error, setError] = useState('');
  async function verify() {
    setStatus('saving');
    setError('');
    try {
      await apiRequest('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) });
      window.history.replaceState(null, '', window.location.pathname);
      setStatus('verified');
    } catch (err) {
      setError(err.message);
      setStatus('ready');
    }
  }
  return <ERPLayout isPublic onNavigate={onNavigate}>
    <main className="login-card">
      <h1 className="login-heading">Verify your email</h1>
      {status === 'verified' ? <p role="status">Your email is verified. You can now sign in.</p> :
        <button type="button" className="btn btn-primary" disabled={!token || status === 'saving'} onClick={verify}>
          {status === 'saving' ? 'Verifying…' : 'Verify email address'}
        </button>}
      {(!token || error) && status !== 'verified' && <p role="alert">{error || 'Open the verification link from your email.'}</p>}
      <button className="btn btn-link" onClick={() => onNavigate('login')}>Sign in</button>
    </main>
  </ERPLayout>;
}

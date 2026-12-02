import { useState } from 'react';
import ERPLayout from '../components/ERPLayout';
import api from '../services/api';

export default function ResetPassword({ onNavigate, onReset }) {
  const [token] = useState(() => window.location.hash.slice(1));
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [completed, setCompleted] = useState(false);
  const validLink = /^[a-f0-9]{64}$/.test(token);

  async function submit(event) {
    event.preventDefault();
    if (password !== confirmation) {
      setError('The passwords must match.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await api.resetPassword(token, password);
      await api.logout();
      onReset();
      setCompleted(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ERPLayout isPublic onNavigate={onNavigate}>
      <main className="login-card">
        <h1 className="login-heading">Reset password</h1>
        {!validLink && <p role="alert">This reset link is invalid. Request a new link to continue.</p>}
        {completed && <p role="status">Your password has been updated.</p>}
        {validLink && !completed && (
          <form onSubmit={submit}>
            <div className="form-group">
              <label htmlFor="new-password">New password</label>
              <input id="new-password" className="form-control" type="password" autoComplete="new-password"
                required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="confirm-password">Confirm password</label>
              <input id="confirm-password" className="form-control" type="password" autoComplete="new-password"
                required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
            </div>
            {error && <p role="alert">{error}</p>}
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Update password'}
            </button>
          </form>
        )}
        <button className="btn btn-link" type="button" onClick={() => onNavigate(validLink ? 'login' : 'forgot')}>
          {validLink ? 'Back to sign in' : 'Request a new link'}
        </button>
      </main>
    </ERPLayout>
  );
}

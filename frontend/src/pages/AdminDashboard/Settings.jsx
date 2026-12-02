import { useEffect, useState } from 'react';
import { Bell, BookOpen, Mail, Settings, ShieldCheck } from 'lucide-react';
import api from '../../services/api';
import '../dashboard-panels.css';

function Policy({ label, description, checked, onChange }) {
  return <label className="policy-row"><span><strong>{label}</strong><small>{description}</small></span>
    <input type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)} />
  </label>;
}

export default function AdminSettings() {
  const [baseline, setBaseline] = useState(null);
  const [changes, setChanges] = useState({});
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let current = true;
    api.getSettings().then(value => { if (current) setBaseline(value); })
      .catch(err => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [version]);

  const form = { ...baseline, ...changes };
  function change(field, value) {
    setSaved(false);
    setError('');
    setChanges(prev => {
      const next = { ...prev, [field]: value };
      if (value === (baseline[field] ?? '') || (field === 'smtpPass' && !value)) delete next[field];
      return next;
    });
  }
  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await api.updateSettings(changes);
      setBaseline(result.settings);
      document.title = result.settings.siteTitle;
      setChanges({});
      setSaved(true);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  if (!baseline) return <div className="gorgeous-card" role={error ? 'alert' : 'status'}>{error || 'Loading settings…'} {error && <button className="panel-button" onClick={() => { setError(''); setVersion(v => v + 1); }}>Retry</button>}</div>;
  const policy = (key, label, description) => <Policy label={label} description={description} checked={Boolean(form[key])} onChange={value => change(key, value)} />;
  return <form className="panel-settings" onSubmit={save}>
    <fieldset disabled={busy} className="policy-grid">
      <section className="gorgeous-card"><h2 className="panel-heading"><BookOpen />Course publishing</h2>
        {policy('requireMaterialReview', 'Review new documents before publication', 'Send new documents to moderation before students can open them. Recordings publish after processing.')}
      </section>
      <section className="gorgeous-card"><h2 className="panel-heading"><ShieldCheck />Student access</h2>
        {policy('requireEmailVerification', 'Verify new student email addresses', 'New self-registered students must confirm their email before signing in.')}
        <p className="panel-muted"><Mail size={15}/> Email delivery {baseline.mailConfigured ? 'configured' : 'needs configuration'}</p>
      </section>
      <section className="gorgeous-card"><h2 className="panel-heading"><Bell />Admin notifications</h2>
        {policy('moderationAlerts', 'Materials awaiting review', 'Show pending submissions in the admin notification inbox.')}
        {policy('notifyOnNewUsers', 'New student registrations', 'Show an inbox notification when a student creates an account.')}
      </section>
      <section className="gorgeous-card"><h2 className="panel-heading"><Settings />Platform</h2>
        <label className="panel-field">Browser tab title<input required maxLength={120} value={form.siteTitle || ''} onChange={e => change('siteTitle', e.target.value)}/></label>
        <details className="panel-mail"><summary>Advanced email delivery</summary>
          <div className="panel-mail-fields">
            {[['smtpHost','SMTP host','text'],['smtpPort','Port','number'],['smtpUser','Username','text'],['smtpPass','Password','password']].map(([key, label, type]) =>
              <label key={key} className="panel-field">{label}<input type={type} value={form[key] ?? ''} autoComplete={key === 'smtpPass' ? 'new-password' : 'off'}
                min={key === 'smtpPort' ? 1 : undefined} max={key === 'smtpPort' ? 65535 : undefined}
                placeholder={key === 'smtpPass' && baseline.smtpPassConfigured ? 'Saved password' : undefined}
                onChange={e => change(key, key === 'smtpPort' && e.target.value ? Number(e.target.value) : e.target.value)} /></label>)}
          </div>
        </details>
      </section>
    </fieldset>
    <div className="panel-save">{error && <span role="alert">{error}</span>}{saved && <span role="status">Settings saved.</span>}
      <button type="submit" className="btn-primary-rect" disabled={busy || !Object.keys(changes).length}>{busy ? 'Saving…' : 'Save changes'}</button></div>
  </form>;
}

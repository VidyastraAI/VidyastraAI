import { useState } from 'react';
import { Activity, Cpu, Sparkles } from 'lucide-react';
import api from '../../services/api';
import '../dashboard-panels.css';

const engines = { gemini: 'Gemini cloud generation', local: 'Local text generation', whisper: 'Whisper transcription', summarizer: 'Study summarizer' };

export default function AIManager({ aiSettings, error, refresh, handleToggleAISetting, triggerToast }) {
  const [results, setResults] = useState({});
  const [saving, setSaving] = useState(false);

  async function test(provider) {
    setResults(prev => ({ ...prev, [provider]: { busy: true } }));
    try {
      const result = await api.testAIConnection(provider);
      const text = result.success ? `Passed · ${(result.latencyMs / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} s` : result.status;
      setResults(prev => ({ ...prev, [provider]: { text, passed: result.success } }));
    } catch (err) {
      setResults(prev => ({ ...prev, [provider]: { text: err.message, failed: true } }));
    }
    await refresh();
  }

  async function clearCache() {
    setSaving(true);
    try {
      const result = await api.clearSystemCache();
      triggerToast(`Cleared ${result.cleared} cached responses.`);
      await refresh();
    } catch (err) { triggerToast(err.message, 'error'); }
    finally { setSaving(false); }
  }

  async function toggle(field) {
    setSaving(true);
    try { await handleToggleAISetting(field); } finally { setSaving(false); }
  }

  if (error) return <div className="gorgeous-card panel-tools"><span role="alert">{error}</span><button className="panel-button" onClick={refresh}>Retry</button></div>;
  if (!aiSettings) return <div className="gorgeous-card" role="status">Loading AI worker settings…</div>;

  const { provider, geminiDisabledReason, localModel, geminiModel, tokensUsed, maxTokenLimit, cacheEntries } = aiSettings;
  const localOnly = provider === 'local';
  const mode = localOnly ? 'Local only' : provider === 'gemini' ? 'Gemini only' : 'Automatic';
  const percent = Math.min(100, 100 * tokensUsed / Math.max(1, maxTokenLimit));
  const settings = [
    ['fallbackToPro', 'Alternate Gemini models', geminiDisabledReason || 'Try another available cloud model when the configured model fails.'],
    ['cacheResponses', 'Cache matching responses', 'Reuse responses for identical text prompts for up to 15 minutes.']
  ];

  return <div className="panel-stack animate-fade-in">
    <section className="gorgeous-card">
      <h2 className="panel-heading"><Cpu /> Inference usage</h2>
      <div className="ai-runtime-metrics">
        <div><small>Generated tokens this session</small><strong>{tokensUsed.toLocaleString()}</strong></div>
        <div><small>Generation mode</small><strong>{mode}</strong></div>
        <div><small>Cached responses</small><strong>{cacheEntries.toLocaleString()}</strong></div>
      </div>
      <progress className="ai-reference-meter" aria-label="Token usage against reference allocation" value={percent} max="100" />
      <small className="panel-muted">Reference allocation {maxTokenLimit.toLocaleString()} tokens</small>
    </section>

    <div className="policy-grid">
      <section className="gorgeous-card">
        <h2 className="panel-heading"><Activity /> Inference checks</h2>
        {Object.entries(engines).filter(([key]) => key !== 'local' || provider !== 'gemini').map(([key, label]) => {
          const disabledReason = key === 'gemini' ? geminiDisabledReason : null;
          const result = results[key];
          const model = key === 'local' ? localModel : key === 'gemini' ? geminiModel : null;
          return <div className="ai-probe-row" key={key}>
            <div><strong>{label}</strong>
              {model && !disabledReason && <small>{model}</small>}
              <div className={'ai-probe-result' + (result?.failed ? ' failed' : result?.passed ? ' passed' : '')} aria-live="polite">
                {disabledReason || (result?.busy ? 'Testing…' : result?.text || 'Ready to test')}
              </div>
            </div>
            {disabledReason ? <span className="ai-probe-off">{localOnly ? 'Off' : 'Setup needed'}</span> :
              <button type="button" className="panel-button" aria-label={'Test ' + label} disabled={result?.busy} onClick={() => test(key)}>Test</button>}
          </div>;
        })}
      </section>
      <section className="gorgeous-card">
        <h2 className="panel-heading"><Sparkles /> AI settings</h2>
        {settings.map(([key, label, description]) =>
          <label className="policy-row" key={key}><span><strong>{label}</strong><small>{description}</small></span>
            <input type="checkbox" role="switch" aria-label={label} checked={aiSettings[key]} disabled={saving || (key === 'fallbackToPro' && Boolean(geminiDisabledReason))}
              onChange={() => toggle(key)} />
          </label>)}
        <button type="button" className="panel-button" disabled={saving} onClick={clearCache}>Clear response cache</button>
      </section>
    </div>
  </div>;
}

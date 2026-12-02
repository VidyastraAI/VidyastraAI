import MobileActivity from './MobileActivity';
import { Users, Cpu } from 'lucide-react';

const AnalyticsReports = ({
  dailySessions,
  sessionsPointsList,
  modelRatios,
  activityMax
}) => {
  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }} className="settings-layout">
        {/* Chart 1: Daily Active Users */}
        <div className="gorgeous-card">
          <h3 className="section-header-title">
            <Users className="h-5 w-5 text-indigo-600" />
            <span>Learning activities created per day</span>
          </h3>
          <MobileActivity rows={dailySessions} />
          <div className={dailySessions?.length ? 'desktop-activity-chart' : undefined} style={{ width: '100%', height: '220px', margin: '20px 0' }}>
            {dailySessions && dailySessions.length > 0 ? (
              <svg viewBox="0 0 500 220" width="100%" height="100%">
                <line x1="40" y1="20" x2="480" y2="20" stroke="#E2E8F0" strokeWidth="1" />
                <line x1="40" y1="70" x2="480" y2="70" stroke="#E2E8F0" strokeWidth="1" />
                <line x1="40" y1="120" x2="480" y2="120" stroke="#E2E8F0" strokeWidth="1" />
                <line x1="40" y1="170" x2="480" y2="170" stroke="#E2E8F0" strokeWidth="1" />

                <polyline
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={sessionsPointsList.join(' ')}
                />
                {dailySessions.map((m, idx) => {
                  const x = 40 + idx * 73;
                  const y = 170 - (m.activeSessions / activityMax) * 150;
                  return <circle key={idx} cx={x} cy={y} r="4" fill="#10B981" />;
                })}
                {dailySessions.map((m, idx) => {
                  const x = 40 + idx * 73;
                  const dateObj = new Date(m.date + 'T12:00:00');
                  const formattedDate = dateObj.toLocaleDateString('en-US', { day: '2-digit', month: 'short' });
                  return (
                    <text key={idx} x={x} y="195" fill="#64748B" fontSize="9" textAnchor="middle">
                      {formattedDate}
                    </text>
                  );
                })}
              </svg>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)' }}>
                Loading platform activity analytics...
              </div>
            )}
          </div>
        </div>

        {/* Chart 2: API Calls Count */}
        <div className="gorgeous-card">
          <h3 className="section-header-title">
            <Cpu className="h-5 w-5 text-indigo-600" />
            <span>Model calls since worker startup</span>
          </h3>
          <div style={{ width: '100%', height: '220px', margin: '20px 0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {modelRatios ? (
              <>
                {modelRatios.totalCalls ? <div style={{ width: '90%' }}>
                  {Object.entries({ gemini: 'Gemini generation', local: 'Local generation', whisper: 'Whisper transcription' }).map(([key, label]) =>
                    <div key={key} style={{ marginBottom: 12 }}>
                      <label htmlFor={'usage-' + key}>{label} · {modelRatios.counts[key]} calls ({modelRatios.ratios[key]}%)</label>
                      <progress id={'usage-' + key} style={{ width: '100%' }} value={modelRatios.counts[key]} max={modelRatios.totalCalls} />
                    </div>)}
                </div> : <p>No model calls recorded since startup.</p>}
              </>
            ) : (
              <div style={{ color: 'var(--text-muted)' }}>
                Loading model API ratio metrics...
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsReports;

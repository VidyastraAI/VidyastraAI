import { Terminal, HardDrive, Database } from 'lucide-react';

const SystemLogs = ({
  terminalLogs,
  terminalEndRef,
  isBackupRunning,
  triggerManualBackup,
  saveBackupSchedule,
  systemInfo
}) => {
  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* Database and terminal stdout grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '24px' }} className="settings-layout">
        {/* Console card */}
        <div className="terminal-container">
          <div className="terminal-header">
            <span className="terminal-header-title">
              <Terminal className="h-4 w-4" />
              <span>Administrator activity</span>
            </span>
            <div className="terminal-dots">
              <span className="terminal-dot red" />
              <span className="terminal-dot yellow" />
              <span className="terminal-dot green" />
            </div>
          </div>

          <div className="terminal-body">
            {terminalLogs.length === 0 && <p>No administrator actions recorded yet.</p>}
            {terminalLogs.map((log, index) => (
              <div key={index} className="terminal-log-line">{log}</div>
            ))}
            <div ref={terminalEndRef} />
          </div>
        </div>

        {/* Storage and backup trigger */}
        <div className="gorgeous-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <h3 className="section-header-title" style={{ marginBottom: '16px' }}>
              <HardDrive className="h-5 w-5 text-indigo-600" />
              <span>System Resource Allocation</span>
            </h3>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', fontWeight: 'bold' }}>
              <span style={{ color: 'var(--text-muted)' }}>Memory Usage</span>
              <span style={{ color: 'var(--text)' }}>{systemInfo?.memoryUsage || '—'}</span>
            </div>

            <div className="progress-bar-fancy-container" style={{ margin: '8px 0 16px 0' }}>
              <div className="progress-bar-fancy-fill" style={{ width: systemInfo?.memoryUsage || '0%', background: 'linear-gradient(90deg, #F59E0B 0%, #EF4444 100%)' }} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: 'var(--text-muted)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>CPU Usage:</span>
                <strong style={{ color: 'var(--text)' }}>{systemInfo?.cpuUsage || 'N/A'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Disk Storage:</span>
                <strong style={{ color: 'var(--text)' }}>{systemInfo?.storageUsed || 'N/A'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Server Status:</span>
                <strong style={{ color: systemInfo?.serverStatus === 'Online' ? 'var(--success)' : 'var(--danger)' }}>
                  {systemInfo?.serverStatus || 'N/A'}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Database:</span>
                <strong style={{ color: systemInfo?.databaseStatus === 'Connected' ? 'var(--success)' : 'var(--danger)' }}>
                  {systemInfo?.databaseStatus || 'N/A'}
                </strong>
              </div>
            </div>
          </div>

          {systemInfo && (
            <form key={JSON.stringify([systemInfo.backupScheduleSince, systemInfo.backupFrequency])}
              style={{ display: 'grid', gap: '8px', marginTop: '16px' }}
              onSubmit={event => {
                event.preventDefault();
                const values = new FormData(event.currentTarget);
                void saveBackupSchedule({ autoBackup: values.has('autoBackup'), backupFrequency: values.get('backupFrequency') });
              }}>
              <label><input type="checkbox" name="autoBackup" defaultChecked={Boolean(systemInfo.autoBackup && systemInfo.backupScheduleSince)} /> Enable automatic backups</label>
              <label>Backup frequency{' '}
                <select name="backupFrequency" defaultValue={systemInfo.backupFrequency || 'Daily'}>
                  <option value="Daily">Every 24 hours</option>
                  <option value="Weekly">Every 7 days</option>
                  <option value="Monthly">Every 30 days</option>
                </select>
              </label>
              <button type="submit" className="btn-default">Save backup schedule</button>
              <small>Last full backup: {systemInfo.lastFullBackup ? new Date(systemInfo.lastFullBackup).toLocaleString() : 'Not yet run'}</small>
            </form>
          )}

          <button 
            className="btn-primary-rect" 
            style={{ width: '100%', marginTop: '24px', justifyContent: 'center' }}
            onClick={triggerManualBackup}
            disabled={isBackupRunning}
          >
            <Database className="h-4 w-4" />
            <span>{isBackupRunning ? 'Creating Backup...' : 'Create Backup Snapshot'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default SystemLogs;

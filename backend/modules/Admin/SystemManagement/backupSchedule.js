const { createBackup } = require('./backup');
const AppError = require('../../../common/utils/AppError');
const DAY = 86400000;
const periods = { Daily: DAY, Weekly: 7 * DAY, Monthly: 30 * DAY };
function isBackupDue(settings, now) {
  if (settings?.autoBackup !== true || !settings.backupScheduleSince || !Object.hasOwn(periods, settings.backupFrequency)) return false;
  const baseline = Math.max(...[settings.lastFullBackup, settings.backupScheduleSince]
    .filter(Boolean).map(v => new Date(v).getTime()).filter(Number.isFinite));
  return Number.isFinite(baseline) && now - baseline >= periods[settings.backupFrequency];
}
function makeBackupService({ settings, db, save = createBackup, clock = Date.now }) {
  let active, checking;
  function run() {
    if (active) throw new AppError('A backup is already running.', 409);
    active = (async () => {
      const result = await save(db());
      await settings.updateOne({}, { $set: { lastBackup: result.lastBackup, lastFullBackup: result.lastBackup } }, { upsert: true });
      return result;
    })().finally(() => { active = undefined; });
    return active;
  }
  function tick() {
    if (active || checking) return;
    checking = (async () => {
      const current = await settings.findOne({}).lean();
      if (!active && isBackupDue(current, clock())) await run();
    })().finally(() => { checking = undefined; });
    return checking;
  }
  function start() {
    const check = () => Promise.resolve(tick()).catch(error => console.error('Automatic backup failed:', error.message));
    const timer = setInterval(check, 15 * 60000);
    timer.unref();
    check();
    return async () => { clearInterval(timer); await Promise.allSettled([checking, active]); };
  }
  return { run, start, tick };
}
module.exports = { isBackupDue, makeBackupService };
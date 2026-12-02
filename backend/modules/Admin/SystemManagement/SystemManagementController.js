const mongoose = require('mongoose');
const SystemManagement = require('./SystemManagementModel');
const { Audit } = require('./auditMiddleware');
const { resources } = require('./health');
const { makeBackupService } = require('./backupSchedule');
const ai = require('../../../common/utils/aiClient');
const AppError = require('../../../common/utils/AppError');
const backups = makeBackupService({ settings: SystemManagement, db: () => mongoose.connection.db });

exports.getSystemManagement = async (req, res) => {
  const [settings, usage, stats, events] = await Promise.all([
    SystemManagement.findOne({}).lean(), resources(),
    mongoose.connection.db.command({ dbStats: 1 }).catch(() => null),
    Audit.find({}).sort({ at: -1 }).limit(100).lean()
  ]);
  res.json({ ...(settings || {}), cpuUsage: usage.cpuUsage === null ? 'Unknown' : usage.cpuUsage + '%',
    memoryUsage: usage.memoryUsage + '%', serverStatus: 'Online',
    databaseStatus: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected',
    storageUsed: stats ? ((stats.dataSize + stats.indexSize) / 1048576).toFixed(2) + ' MB' : 'Unknown',
    events: events.reverse() });
};

exports.updateSystemManagement = async (req, res) => {
  const changes = {};
  for (const key of ['maintenanceMode', 'backupFrequency', 'autoBackup', 'logRetentionDays', 'cacheEnabled', 'maxUploadSize'])
    if (req.body[key] !== undefined) changes[key] = req.body[key];
  if (changes.autoBackup !== undefined && typeof changes.autoBackup !== 'boolean') throw new AppError('Choose whether to enable automatic backups.', 400);
  if (changes.autoBackup === true) changes.backupScheduleSince = new Date();
  if (changes.autoBackup === false) changes.backupScheduleSince = null;
  const system = await SystemManagement.findOneAndUpdate({}, { $set: changes }, { upsert: true, new: true, runValidators: true });
  res.json({ success: true, system });
};

exports.startBackupSchedule = backups.start;
exports.runBackup = async (req, res) => {
  const result = await backups.run();
  res.json({ success: true, ...result, message: 'Database, uploads, and AI output backup saved as ' + result.filename });
};

exports.clearCache = async (req, res) => res.json(await ai.request('runtime/flush', {}, 5000));

const Settings = require('./SettingsModel');
const User = require('../../Auth/userModel');
const AppError = require('../../../common/utils/AppError');

async function settingsFor(user) {
  const account = await User.findById(user.id).select('name email department').lean();
  return Settings.findOneAndUpdate({ facultyId: user.id }, { $setOnInsert: {
    name: account.name, email: account.email, department: account.department || '',
    office: '', phone: '', smsAlerts: false, autoGrader: false
  } }, { new: true, upsert: true });
}

function ownSettings(req) {
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) throw new AppError('Invalid profile ID.', 400);
  return { _id: req.params.id, facultyId: req.user.id };
}

exports.getAllSettings = async (req, res) => {
  res.json({ success: true, data: await settingsFor(req.user) });
};

exports.getSettingsById = async (req, res) => {
  const settings = await Settings.findOne(ownSettings(req));
  if (!settings) throw new AppError('Profile not found.', 404);
  res.json(settings);
};

exports.updateSettings = async (req, res) => {
  const updates = {};
  for (const key of ['name', 'office', 'phone']) {
    if (!Object.hasOwn(req.body, key)) continue;
    if (typeof req.body[key] !== 'string' || req.body[key].length > 200 || (key === 'name' && !req.body[key].trim())) {
      throw new AppError('Enter a valid ' + key + '.', 400);
    }
    updates[key] = req.body[key].trim();
  }
  for (const key of ['autoGrader', 'smsAlerts']) {
    if (!Object.hasOwn(req.body, key)) continue;
    if (typeof req.body[key] !== 'boolean') throw new AppError('Invalid preference.', 400);
    updates[key] = req.body[key];
  }
  const settings = await settingsFor(req.user);
  const updated = await Settings.findOneAndUpdate({ _id: settings._id, facultyId: req.user.id },
    { $set: updates }, { new: true, runValidators: true });
  res.json({ success: true, data: updated });
};

exports.createSettings = exports.updateSettings;

exports.deleteSettings = async (req, res) => {
  const settings = await Settings.findOneAndDelete(ownSettings(req));
  if (!settings) throw new AppError('Profile not found.', 404);
  res.json({ message: 'Faculty preferences reset.' });
};

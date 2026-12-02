const Settings = require('../../modules/Admin/Settings/SettingsModel');

async function publicationPolicy() {
  const settings = await Settings.findOne({}).select('requireMaterialReview').lean();
  return settings?.requireMaterialReview ? { published: false, moderationStatus: 'Pending' } : { published: true };
}

module.exports = publicationPolicy;

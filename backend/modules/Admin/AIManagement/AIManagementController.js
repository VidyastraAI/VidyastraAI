const AISettings = require('./AIManagementModel');
const ai = require('../../../common/utils/aiClient');
const AppError = require('../../../common/utils/AppError');

exports.getAISettings = async (req, res) => {
  const [settings, runtime] = await Promise.all([AISettings.findOne({}).lean(), ai.request('runtime', undefined, 5000)]);
  res.json({ maxTokenLimit: settings?.maxTokenLimit ?? 10000000, ...runtime });
};

exports.updateAISettings = async (req, res) => {
  const values = {};
  for (const field of ['fallbackToPro', 'cacheResponses']) {
    if (req.body[field] !== undefined) {
      if (typeof req.body[field] !== 'boolean') throw new AppError('Choose an enabled or disabled setting.', 400);
      values[field] = req.body[field];
    }
  }
  if (!Object.keys(values).length) throw new AppError('Choose a runtime setting to change.', 400);
  const settings = await ai.request('runtime', values, 5000);
  res.json({ success: true, settings });
};

exports.testAIConnection = async (req, res) => {
  if (!['gemini', 'local', 'whisper', 'summarizer'].includes(req.body.provider)) throw new AppError('Unknown inference service.', 400);
  res.json(await ai.request('runtime/probe', { provider: req.body.provider }));
};

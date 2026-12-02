const express = require('express');
const aiClient = require('../../common/utils/aiClient');
const { protect, authorize } = require('../../common/middlewares/authMiddleware');
const { requireLecture } = require('../../common/utils/lectureAccess');
const AppError = require('../../common/utils/AppError');

const router = express.Router();

function requireText(value, name, limit) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) {
    throw new AppError(`Enter a ${name} of up to ${limit} characters.`, 400);
  }
  return value.trim();
}

router.get('/health', async (req, res) => res.json(await aiClient.request('ready', undefined, 5000)));

router.get('/materials/:lectureId', protect, async (req, res) => {
  const lecture = await requireLecture(req.user, req.params.lectureId);
  if (!lecture.jobId) throw new AppError('This lecture has no generated materials.', 404);
  res.json(await aiClient.getMaterials(lecture.jobId));
});

router.post('/ask', protect, async (req, res) => {
  const question = requireText(req.body.question, 'question', 4000);
  let collection;
  if (req.body.lectureId) {
    const lecture = await requireLecture(req.user, req.body.lectureId);
    if (!lecture.collectionName) throw new AppError('This lecture has no searchable transcript.', 404);
    collection = lecture.collectionName;
  }
  const history = Array.isArray(req.body.history)
    ? req.body.history.slice(-6).filter(turn => turn && ['user', 'assistant'].includes(turn.role) &&
      typeof turn.text === 'string' && turn.text.trim()).map(turn => ({ role: turn.role, text: turn.text.slice(0, 1200) }))
    : [];
  res.json(await aiClient.askQuestion(question, collection, history));
});

router.post('/copilot', protect, authorize(['teacher']), require('../Faculty/AIAssistant/AIAssistantController').ask);

router.post('/live-transcript', protect, authorize(['teacher']), async (req, res) => {
  const topic = requireText(req.body.topic, 'topic', 200);
  res.json(await aiClient.request('live-transcript', { topic }));
});

module.exports = router;

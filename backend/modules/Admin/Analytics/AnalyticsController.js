const AINotes = require('../../Students/AINotes/AINotesModel');
const AIQuiz = require('../../Students/AIQuiz/AIQuizModel');
const AITutor = require('../../Students/AITutor/AITutorModel');
const RecordLecture = require('../../Faculty/RecordLecture/RecordLectureModel');

const ai = require('../../../common/utils/aiClient');

exports.getDailySessions = async (req, res) => {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const first = new Date(today.getTime() - 6 * 86400000);
  const byDay = new Map(Array.from({ length: 7 }, (_, day) =>
    [new Date(first.getTime() + day * 86400000).toISOString().slice(0, 10), 0]));
  const groups = await Promise.all([AINotes, AIQuiz, AITutor, RecordLecture].map(model => model.aggregate([
    { $match: { createdAt: { $gte: first } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } }, count: { $sum: 1 } } }
  ])));
  for (const row of groups.flat()) {
    if (byDay.has(row._id)) byDay.set(row._id, byDay.get(row._id) + row.count);
  }
  res.json(Array.from(byDay, ([date, activeSessions]) => ({ date, activeSessions })));
};

exports.getModelRatios = async (req, res) => {
  const runtime = await ai.request('runtime', undefined, 5000);
  if (!runtime.calls) return res.status(503).json({ message: 'Restart the AI worker to update usage reporting.' });
  const counts = runtime.calls;
  const totalCalls = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const ratios = Object.fromEntries(Object.entries(counts).map(([key, n]) =>
    [key, totalCalls ? Number((n * 100 / totalCalls).toFixed(1)) : 0]));
  res.json({ counts, ratios, totalCalls });
};

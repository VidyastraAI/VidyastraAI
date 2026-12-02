const ModerationItem = require('./ContentModerationModel');
const Lecture = require('../../Students/LectureLibrary/LectureLibraryModel');
const AppError = require('../../../common/utils/AppError');
const { serializeLecture } = require('../../../common/utils/lectureAccess');

exports.getModerationQueue = async (req, res) => {
  const [legacy, lectures] = await Promise.all([
    ModerationItem.find({ status: 'Pending' }).lean(),
    Lecture.find({ moderationStatus: 'Pending', published: false })
  ]);
  res.json([...legacy, ...lectures.map(item => ({
    _id: item._id, title: item.title, type: item.resourceType, course: item.courseCode,
    submittedBy: item.facultyName, date: item.uploadDate, size: '—', resourceUrl: serializeLecture(item, req.user).resourceUrl
  }))].sort((a, b) => new Date(b.date) - new Date(a.date)));
};

async function decide(req, res, approve) {
  const status = approve ? 'Approved' : 'Rejected';
  const lecture = await Lecture.findOneAndUpdate({ _id: req.params.id, moderationStatus: 'Pending', published: false },
    { $set: { moderationStatus: status, published: approve } }, { new: true });
  if (lecture) return res.json({ success: true, item: lecture });
  const legacy = await ModerationItem.findOne({ _id: req.params.id, status: 'Pending' });
  if (!legacy) throw new AppError('This submission has already been reviewed or no longer exists.', 409);
  if (approve) throw new AppError('This older submission has no linked upload. Ask the instructor to submit the original file for review.', 409);
  const result = await ModerationItem.updateOne({ _id: legacy._id, status: 'Pending' }, { status });
  if (!result.modifiedCount) throw new AppError('This submission has already been reviewed.', 409);
  res.json({ success: true });
}

exports.approveResource = (req, res) => decide(req, res, true);
exports.rejectResource = (req, res) => decide(req, res, false);

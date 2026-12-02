const RecordLecture = require('./RecordLectureModel');
const findFacultyCourses = require('../../../common/utils/facultyCourses');
const AppError = require('../../../common/utils/AppError');

function ownRecording(req) {
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) throw new AppError('Invalid recording ID.', 400);
  return { _id: req.params.id, facultyId: req.user.id };
}

exports.getAllRecordings = async (req, res) => {
  res.json(await RecordLecture.find({ facultyId: req.user.id }).sort({ createdAt: -1 }));
};

exports.getRecordingById = async (req, res) => {
  const recording = await RecordLecture.findOne(ownRecording(req));
  if (!recording) throw new AppError('Recording not found.', 404);
  res.json(recording);
};

exports.startRecording = async (req, res) => {
  const { course, topic, quality, microphone } = req.body;
  if (typeof course !== 'string' || typeof topic !== 'string' || !topic.trim() || topic.length > 200
      || (quality !== undefined && !['480p', '720p', '1080p'].includes(quality))) {
    throw new AppError('Select a course, topic and supported quality.', 400);
  }
  const [owned] = await findFacultyCourses(req.user, { code: course });
  if (!owned) throw new AppError('Select a course you teach.', 403);
  res.status(201).json(await RecordLecture.create({
    facultyId: req.user.id, course: owned.code, topic: topic.trim(), quality, microphone: microphone !== false
  }));
};

exports.stopRecording = async (req, res) => {
  const scope = ownRecording(req);
  const recording = await RecordLecture.findOne(scope);
  if (!recording) throw new AppError('Recording not found.', 404);
  if (recording.recordingStatus === 'Recording') {
    await RecordLecture.updateOne({ ...scope, recordingStatus: 'Recording' }, {
      recordingStatus: 'Stopped', duration: Math.max(0, Math.round((Date.now() - recording.createdAt.getTime()) / 1000))
    });
  }
  res.json(await RecordLecture.findOne(scope));
};

exports.deleteRecording = async (req, res) => {
  const recording = await RecordLecture.findOneAndDelete(ownRecording(req));
  if (!recording) throw new AppError('Recording not found.', 404);
  res.json({ message: 'Recording deleted.' });
};

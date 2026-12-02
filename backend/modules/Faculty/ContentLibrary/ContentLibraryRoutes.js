const express = require('express');
const { protect, authorize } = require('../../../common/middlewares/authMiddleware');
const { requireLecture, serializeLecture } = require('../../../common/utils/lectureAccess');
const AppError = require('../../../common/utils/AppError');
const lectureController = require('../../Students/LectureLibrary/LectureLibraryController');
const router = express.Router();

router.use(protect, authorize(['teacher']));
router.get('/', lectureController.getAllLectures);
router.post('/:id/review', async (req, res) => {
  const lecture = await requireLecture(req.user, req.params.id);
  if (lecture.resourceType === 'VIDEO') {
    throw new AppError('Recordings do not require admin review. Publish from Content Library.', 409);
  }
  lecture.published = false;
  lecture.moderationStatus = 'Pending';
  await lecture.save();
  res.json({ success: true, data: serializeLecture(lecture, req.user) });
});
module.exports = router;

const express = require('express');
const { protect, authorize } = require('../../../common/middlewares/authMiddleware');
const { getAnalytics } = require('../Analytics/AnalyticsController');
const router = express.Router();
router.get('/', protect, authorize(['teacher']), getAnalytics);
module.exports = router;

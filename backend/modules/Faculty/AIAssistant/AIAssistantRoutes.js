const router = require('express').Router();
const controller = require('./AIAssistantController');
const { protect, authorize } = require('../../../common/middlewares/authMiddleware');

router.use(protect, authorize(['teacher']));
router.route(['/', '/ai']).get(controller.getAIAssistant).put(controller.updateAIAssistant);
router.get('/history', controller.getHistory);
router.get('/conversations', controller.getConversations);
router.route('/conversations/:id').get(controller.getConversation).delete(controller.deleteConversation);
router.post(['/test', '/ai/test'], controller.testAIAssistant);

module.exports = router;

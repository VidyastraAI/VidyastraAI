const Notification = require("./NotificationsModel");

exports.getNotifications = async (req, res) => {
    try {

        const notifications =
            await Notification.find({ studentId: req.user.id }).sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: notifications.length,
            data: notifications
        });

    } catch (error) {

        res.status(500).json({
            success: false,
            message: error.message
        });

    }
};

exports.markAllRead = async (req, res) => {
    await Notification.updateMany({ studentId: req.user.id, isRead: false }, { isRead: true });
    res.json({ success: true });
};

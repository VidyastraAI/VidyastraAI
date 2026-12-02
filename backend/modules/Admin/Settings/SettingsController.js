const Settings = require("./SettingsModel");
const { mailConfig } = require("../../../common/utils/mail");

// @desc    Get Admin Settings
// @route   GET /api/admin/settings
// @access  Private/Admin
const getSettings = async (req, res, next) => {
    try {
        const settings = await Settings.findOne({}) || new Settings();

        res.status(200).json({ ...settings.toJSON(), mailConfigured: Boolean(mailConfig(settings)) });

    } catch (err) {
        next(err);
    }
};

// @desc    Update Admin Settings
// @route   PUT /api/admin/settings
// @access  Private/Admin
const updateSettings = async (req, res, next) => {
    try {

        let settings = await Settings.findOne({});

        if (!settings) {
            // A stable key prevents two first-time saves from creating conflicting settings.
            settings = await Settings.findOneAndUpdate({ _id: '000000000000000000000001' },
                { $setOnInsert: { siteTitle: 'Vidyastra AI Platform' } }, { upsert: true, returnDocument: 'after' });
        }

        const {
            siteTitle,
            adminEmail,
            smtpHost,
            smtpPort,
            smtpUser,
            smtpPass,
            notifyOnNewUsers,
            requireEmailVerification,
            moderationAlerts, requireMaterialReview
        } = req.body;

        if ([notifyOnNewUsers, requireEmailVerification, moderationAlerts, requireMaterialReview].some(v => v !== undefined && typeof v !== 'boolean'))
            return res.status(400).json({ message: 'Choose an enabled or disabled policy.' });
        if (requireMaterialReview !== undefined) settings.requireMaterialReview = requireMaterialReview;
        if (smtpPort !== undefined && (!Number.isInteger(Number(smtpPort)) || Number(smtpPort) < 1 || Number(smtpPort) > 65535))
            return res.status(400).json({ message: "Enter a valid SMTP port." });
        if (adminEmail !== undefined && (typeof adminEmail !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)))
            return res.status(400).json({ message: "Enter a valid administrator email address." });

        if (siteTitle !== undefined) {
            if (typeof siteTitle !== "string" || !siteTitle.trim() || siteTitle.length > 120) return res.status(400).json({ message: "Enter a site title of up to 120 characters." });
            settings.siteTitle = siteTitle.trim();
        }

        if (adminEmail !== undefined)
            settings.adminEmail = adminEmail;

        if (smtpHost !== undefined)
            settings.smtpHost = smtpHost;

        if (smtpPort !== undefined)
            settings.smtpPort = smtpPort;

        if (smtpUser !== undefined)
            settings.smtpUser = smtpUser;

        if (typeof smtpPass === "string" && smtpPass.length > 0)
            settings.smtpPass = smtpPass;

        if (notifyOnNewUsers !== undefined)
            settings.notifyOnNewUsers = notifyOnNewUsers;

        if (requireEmailVerification !== undefined)
            settings.requireEmailVerification = requireEmailVerification;

        if (moderationAlerts !== undefined)
            settings.moderationAlerts = moderationAlerts;

        if (settings.requireEmailVerification && !mailConfig(settings)) return res.status(400).json({ message: "Configure SMTP before requiring email verification." });
        const updatedSettings = await settings.save();

        res.status(200).json({
            success: true,
            message: "Settings updated successfully.",
            settings: { ...updatedSettings.toJSON(), mailConfigured: Boolean(mailConfig(updatedSettings)) },
        });

    } catch (err) {
        next(err);
    }
};

module.exports = {
    getSettings,
    updateSettings,
};

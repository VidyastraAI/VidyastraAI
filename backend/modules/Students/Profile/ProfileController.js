const Profile = require("./ProfileModel");
const User = require("../../Auth/userModel");

async function accountFor(id) {
    return User.findById(id).select("name email username department academicClass details.semester details.rollNo").lean();
}

function publicProfile(account, profile = {}) {
    return {
        ...profile,
        name: profile.name || account.name,
        email: account.email,
        department: (account.academicClass && account.department) || profile.department || account.department || "",
        semester: (account.academicClass && Number(account.details?.semester)) || profile.semester || account.details?.semester || null,
        rollNo: account.details?.rollNo || account.username,
        attendance: profile.attendance ?? null
    };
}

exports.getProfile = async (req, res) => {
    const [account, profile] = await Promise.all([
        accountFor(req.user.id), Profile.findOne({ studentId: req.user.id }).lean()
    ]);
    if (!account) return res.status(404).json({ message: "Student account not found." });
    res.json({ success: true, count: 1, data: [publicProfile(account, profile || {})] });
};

exports.updateProfile = async (req, res) => {
    const edits = {};
    for (const [field, limit] of Object.entries({ name: 120, phone: 50, studyGoal: 500, studyTime: 200 })) {
        if (req.body[field] === undefined) continue;
        if (typeof req.body[field] !== "string" || req.body[field].length > limit ||
            (field === "name" && !req.body[field].trim())) {
            return res.status(400).json({ message: `Enter a valid ${field} (up to ${limit} characters).` });
        }
        edits[field] = req.body[field].trim();
    }
    for (const field of ["emailAlerts", "smsAlerts"]) {
        if (req.body[field] === undefined) continue;
        if (typeof req.body[field] !== "boolean") return res.status(400).json({ message: "Invalid notification preference." });
        edits[field] = req.body[field];
    }
    const account = await accountFor(req.user.id);
    if (!account) return res.status(404).json({ message: "Student account not found." });
    const profile = await Profile.findOneAndUpdate({ studentId: req.user.id }, {
        $set: { ...edits, email: account.email },
        $setOnInsert: { ...(edits.name ? {} : { name: account.name }), department: account.department || "",
            semester: Number(account.details?.semester) || null }
    }, { upsert: true, new: true, runValidators: true }).lean();
    if (edits.name && edits.name !== account.name) {
        await User.updateOne({ _id: req.user.id }, { $set: { name: edits.name } });
    }
    res.json({ success: true, data: publicProfile(account, profile) });
};

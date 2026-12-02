const jwt = require('jsonwebtoken');
const { createHash } = require('node:crypto');
const User = require('../../modules/Auth/userModel');

// 1. Authentication Middleware: Token verify karne ke liye
const protect = async (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ message: "Access Denied: No Token Provided" });
    }

    const token = authHeader.split(' ')[1];

    let decoded;
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
        return res.status(401).json({ message: "Invalid or expired token" });
    }
    if (typeof decoded.id !== 'string' || !/^[a-f0-9]{24}$/i.test(decoded.id)) {
        return res.status(401).json({ message: "Invalid session" });
    }
    const hash = createHash('sha256').update(token).digest('hex');
    const user = await User.findById(decoded.id).select('name role status sessionVersion academicClass placementPending teachingCourses +revokedSessions');
    if (!user || user.status === 'Inactive' || user.revokedSessions?.some(session => session.hash === hash) || (decoded.sessionVersion ?? 0) !== (user.sessionVersion ?? 0)) {
        return res.status(401).json({ message: "Invalid session" });
    }
    req.session = { hash, expires: new Date(decoded.exp * 1000) };
    if (user.placementPending) await require('../../modules/Admin/CourseManagement/classes').syncStudent(user);
    req.user = { id: user.id, name: user.name, role: user.role, teachingCourses: user.teachingCourses };
    next();
};

// 2. Authorization Middleware: Role check karne ke liye
const authorize = (allowedRoles = []) => {
    return (req, res, next) => {
        if (!req.user || !allowedRoles.includes(req.user.role)) {
            return res.status(403).json({ 
                message: "Access Denied: You do not have permission to perform this action" 
            });
        }
        next();
    };
};

module.exports = { protect, authorize };

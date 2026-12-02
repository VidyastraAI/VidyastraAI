const express = require('express');
const cors = require('cors');
const frontendOrigins = require('./common/config/cors');
const helmet = require('helmet');
const morgan = require('morgan');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const path = require('node:path');
const { access } = require('node:fs/promises');
const sampleFiles = new Set(['recursion_notes.pdf', 'sample_lecture.mp4']);
const { uploadRoot } = require('./common/utils/uploader');
const { mediaLectureScope } = require('./common/utils/lectureAccess');
const LectureLibrary = require('./modules/Students/LectureLibrary/LectureLibraryModel');

const app = express();

// Middlewares
app.use(helmet());
app.use(cors({ origin: frontendOrigins(process.env) }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev', { skip: req => req.path.startsWith('/uploads/') }));

app.get('/uploads/:filename', async (req, res) => {
    const { filename } = req.params;
    res.set('Cache-Control', 'private, no-store');
    if (!/^[\w-][\w.-]*$/.test(filename) || typeof req.query.ticket !== 'string') {
        return res.sendStatus(403);
    }
    let ticket;
    try {
        ticket = jwt.verify(req.query.ticket, process.env.JWT_SECRET, { audience: 'lecture-media', algorithms: ['HS256'] });
    } catch {
        return res.sendStatus(403);
    }
    if (ticket.filename !== filename || typeof ticket.lectureId !== 'string' || !/^[a-f0-9]{24}$/i.test(ticket.lectureId)) return res.sendStatus(403);
    const scope = await mediaLectureScope(ticket.sub);
    if (!scope) return res.sendStatus(403);
    const lecture = await LectureLibrary.exists({
        _id: ticket.lectureId,
        resourceUrl: { $in: [`uploads/${filename}`, `/uploads/${filename}`] },
        ...scope
    });
    if (!lecture) return res.sendStatus(404);
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    let root = uploadRoot;
    if (sampleFiles.has(filename)) {
        try { await access(path.join(root, filename)); }
        catch (err) {
            if (err.code !== 'ENOENT') throw err;
            root = path.join(__dirname, 'fixtures');
        }
    }
    res.sendFile(filename, { root, cacheControl: false, headers: { 'Cache-Control': 'private, no-store' } });
});

// ========== Rate Limiting for Auth ==========
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // limit each IP to 20 requests per windowMs
  skipSuccessfulRequests: true,
  message: { message: 'Too many failed attempts. Please try again after 15 minutes.' }
});

// ========== Auth Routes ==========
app.use('/api/auth', authLimiter, require("./modules/Auth/authRoutes"));

// ========== Admin Routes (/api/admin/) ==========
// Dashboard handles: /stats, /health, /users, /users/:id
app.use('/api/admin', require('./modules/Admin/SystemManagement/auditMiddleware'));
app.use('/api/admin', require("./modules/Admin/Dashboard/DashboardRoutes"));
// NOTE: UserManagement module REMOVED — Dashboard already handles /users CRUD using Auth/userModel
app.use('/api/admin', require("./modules/Admin/AIManagement/AIManagementRoutes"));
app.use('/api/admin', require("./modules/Admin/Analytics/AnalyticsRoutes"));
app.use('/api/admin', require("./modules/Admin/ContentModeration/ContentModerationRoutes"));
app.use('/api/admin', require("./modules/Admin/CourseManagement/CourseManagementRoutes"));
app.use('/api/admin', require("./modules/Admin/Notifications/NotificationsRoutes"));
app.use('/api/admin', require("./modules/Admin/Settings/SettingsRoutes"));
app.use('/api/admin', require("./modules/Admin/SystemManagement/SystemManagementRoutes"));

// ========== Faculty Routes (/api/faculty/) ==========
app.use('/api/faculty/ai', require("./modules/Faculty/AIAssistant/AIAssistantRoutes"));
app.use('/api/faculty/analytics', require("./modules/Faculty/Analytics/AnalyticsRoutes"));
app.use('/api/faculty/assignments', require("./modules/Faculty/Assignments/AssignmentsRoutes"));
app.use('/api/faculty/content-library', require("./modules/Faculty/ContentLibrary/ContentLibraryRoutes"));
app.use('/api/faculty/courses', require("./modules/Faculty/Courses/CoursesRoutes"));
app.use('/api/faculty/dashboard', require("./modules/Faculty/Dashboard/DashboardRoutes"));
app.use('/api/faculty/live-class', require("./modules/Faculty/LiveClass/LiveClassRoutes"));
app.use('/api/faculty/messages', require("./modules/Faculty/Messages/MessagesRoutes"));
app.use('/api/faculty/processing-center', require("./modules/Faculty/ProcessingCenter/ProcessingCenterRoutes"));
app.use('/api/faculty/record-lecture', require("./modules/Faculty/RecordLecture/RecordLectureRoutes"));
app.use('/api/faculty/settings', require("./modules/Faculty/Settings/SettingsRoutes"));
app.use('/api/faculty/students', require("./modules/Faculty/Students/StudentsRoutes"));

// ========== Student Routes (/api/student/) ==========
app.use('/api/student/notes', require("./modules/Students/AINotes/AINotesRoutes"));
app.use('/api/student/quiz', require("./modules/Students/AIQuiz/AIQuizRoutes"));
app.use('/api/student/tutor', require("./modules/Students/AITutor/AITutorRoutes"));
app.use('/api/student/assignments', require("./modules/Students/Assignments/AssignmentsRoutes"));
app.use('/api/student/courses', require("./modules/Students/Courses/CoursesRoutes"));
app.use('/api/student/dashboard', require("./modules/Students/Dashboard/DashboardRoutes"));
app.use('/api/student/lecture-library', require("./modules/Students/LectureLibrary/LectureLibraryRoutes"));
app.use('/api/student/notifications', require("./modules/Students/Notifications/NotificationsRoutes"));
app.use('/api/student/profile', require("./modules/Students/Profile/ProfileRoutes"));
app.use('/api/student/progress', require("./modules/Students/Progress/ProgressRoutes"));

// ========== AI Proxy Routes (bridges Node.js → Python FastAPI) ==========
app.use('/api/ai', require("./modules/AIProxy/AIProxyRoutes"));

app.get('/api/site', async (req, res) => {
    const settings = await require('./modules/Admin/Settings/SettingsModel').findOne({}).select('siteTitle').lean();
    res.json({ siteTitle: settings?.siteTitle || 'VidyAstra AI - Learning Platform' });
});

// ========== Health Check ==========
app.get('/health', (req, res) => {
    res.status(200).json({ status: 'OK', message: 'System is running' });
});

// Global Error Handler
app.use((err, req, res, next) => {
    if (err.type === 'entity.too.large') {
        return res.status(413).json({ success: false, message: 'JSON requests are limited to 1 MiB.' });
    }
    if (err instanceof multer.MulterError) {
        return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ success: false, message: err.message });
    }
    err.statusCode = err.statusCode || 500;
    err.status = err.status || 'error';

    if (!err.isOperational) console.error("Request failed:", err.name, err.code || '');
    
    res.status(err.statusCode).json({
        success: false,
        status: err.status,
        message: err.isOperational || err.statusCode < 500 ? err.message : 'Internal server error.'
    });
});

module.exports = app;

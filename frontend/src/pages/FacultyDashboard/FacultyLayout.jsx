import useMobileDrawer from '../../hooks/useMobileDrawer';
import { useState, useEffect } from 'react';
import api, { apiRequest, BASE_URL } from '../../services/api';
import useDashboardTab from '../../hooks/useDashboardTab';
import useLectureLibrary from '../../hooks/useLectureLibrary';
import LecturesArchive from '../LecturesArchive';
import { Film } from 'lucide-react';
import useClassroomRecorder from './useClassroomRecorder';
import { 
  GraduationCap, 
  LayoutDashboard, 
  BookOpen, 
  Video, 
  Tv, 
  FileText, 
  Users, 
  ClipboardList, 
  BarChart2, 
  MessageSquare, 
  Bell, 
  Settings, 
  LogOut, 
  Menu, 
  X,
  Sparkles
} from 'lucide-react';

// Subcomponents imports
import FacultyHome from './FacultyHome';
import MyCourses from './MyCourses';
import LiveClass from './LiveClass';
import LectureRecorder from './LectureRecorder';
import LectureCenter from './LectureCenter';
import ContentLibrary from './ContentLibrary';
import StudentManagement from './StudentManagement';
import AssignmentAssess from './AssignmentAssess';
import Analytics from './Analytics';
import AIAssistant from './AIAssistant';
import MessagesAnnounce from './MessagesAnnounce';
import ProfileSettings from './ProfileSettings';



const mapAssignments = entries => entries.map(ass => ({
  id: ass._id || ass.id,
  course: ass.course,
  student: ass.studentName || 'Student',
  assignment: ass.assignmentTitle || 'Assignment',
  submission: ass.submissionText || ass.submittedFile, description: ass.description,
  date: ass.submittedDate ? new Date(ass.submittedDate).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—',
  deadlineStatus: ass.deadlineStatus,
  status: ass.status === 'EVALUATED' ? 'Graded' : ass.status === 'ASSIGNED' ? 'Assigned' : 'Pending review',
  grade: ass.grade !== null && ass.grade !== undefined ? `${ass.grade} / 50` : ''
}));
const mapThreads = entries => entries.map(t => ({
  id: t._id || t.id,
  studentName: t.studentName,
  subject: t.subject,
  unread: t.unread,
  messages: (t.messages || []).map(m => ({
    sender: m.sender === 'faculty' ? 'teacher' : 'student',
    text: m.text,
    time: m.time && /^\d{4}-/.test(m.time) ? new Date(m.time).toLocaleString() : m.time
  }))
}));

function mapProcessingTask(task) {
  const label = status => status === 'Completed' ? 'Success'
    : status === 'Processing' ? `Processing (${task.progress || 0}%)` : status;
  return {
    id: task._id || task.id,
    topic: task.topic,
    course: task.course,
    transcript: label(task.transcriptStatus),
    summary: label(task.summaryStatus),
    quiz: task.transcriptStatus === 'Completed' && task.quizStatus === 'Processing' ? 'Processing' : label(task.quizStatus),
    date: new Date(task.createdAt).toLocaleDateString(),
    status: task.quizStatus === 'Processing' ? 'Processing' : task.transcriptStatus,
    progress: task.progress || 0,
    statusMessage: task.statusMessage || '',
    error: task.error,
    canRetry: (task.transcriptStatus === 'Failed' && Boolean(task.filename)) ||
      (task.transcriptStatus === 'Completed' && task.quizStatus === 'Failed' && Boolean(task.jobId)),
    quizOnlyRetry: task.transcriptStatus === 'Completed' && task.quizStatus === 'Failed'
  };
}

function mapLibraryResource(lecture) {
  return {
    id: lecture._id || lecture.id,
    title: lecture.title,
    subject: lecture.courseCode,
    date: new Date(lecture.uploadDate || lecture.createdAt).toLocaleDateString(),
    status: lecture.published === false ? 'Draft' : 'Published',
    resourceUrl: lecture.resourceUrl,
    moderationStatus: lecture.moderationStatus,
    resourceType: lecture.resourceType,
    facultyName: lecture.facultyName,
    hasAI: Boolean(lecture.hasAI)
  };
}

const FacultyLayout = ({ user, onLogout }) => {
  // Navigation & UI States
  const [activeTab, setActiveTab] = useDashboardTab('/fdashboard', ['courses','live','record','processing','library','archive','students','assignments','analytics','assistant','messages','settings']);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  useMobileDrawer(sidebarOpen, setSidebarOpen);
  const [toast, setToast] = useState(null);
  const [dataError, setDataError] = useState('');

  // Toast Helper
  const triggerToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Profile Info State
  const [profile, setProfile] = useState({
    name: user?.name || '',
    department: '',
    email: '',
    phone: '',
    office: '',
    smsAlerts: true,
    autoGrader: false
  });

  const [recCourse, setRecCourse] = useState('');
  const [recTopic, setRecTopic] = useState('');
  const [recQuality, setRecQuality] = useState('720p');
  const [recCamera, setRecCamera] = useState('');
  const [recMic, setRecMic] = useState('Default Input');
  const recorder = useClassroomRecorder({ course: recCourse, topic: recTopic, quality: recQuality, microphone: recMic, camera: recCamera, studioOpen: activeTab === 'record' });

  const [pushingLiveQuiz, setPushingLiveQuiz] = useState(false);
  const [liveQuizPushed, setLiveQuizPushed] = useState(false);
  const [quizError, setQuizError] = useState('');

  const formatRecTime = (totalSeconds) => {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  const handlePushLiveQuiz = async (content) => {
    setPushingLiveQuiz(true);
    setLiveQuizPushed(false);
    setQuizError('');
    try {
      await api.pushLiveQuiz(recCourse, recTopic.trim(), content);
      setLiveQuizPushed(true);
      triggerToast("Quiz published to enrolled students.");
    } catch (err) {
      setQuizError(err.message);
    } finally {
      setPushingLiveQuiz(false);
    }
  };

  // Resources Inventory & AI Pipeline Tasks
  const library = useLectureLibrary(mapLibraryResource);
  const { items: libraryResources, setItems: setLibraryResources, refresh: refreshLibrary } = library;
  const [libSearch, setLibSearch] = useState('');
  const [processingTasks, setProcessingTasks] = useState([]);
  const [refreshingQueue, setRefreshingQueue] = useState(false);

  const refreshProcessingQueue = async () => {
    setRefreshingQueue(true);
    try {
      const tasks = await api.getFacultyProcessingCenter();
      setProcessingTasks(tasks.map(mapProcessingTask));
      refreshLibrary();
    } catch (err) {
      console.error(err);
      triggerToast("Failed to sync pipelines.", "error");
    } finally {
      setRefreshingQueue(false);
    }
  };

  const processingIds = processingTasks.filter(task => task.status === 'Processing').map(task => task.id).join(',');
  useEffect(() => {
    if (!processingIds) return;
    const pending = new Set(processingIds.split(','));
    let active = true;
    let timer;
    async function poll() {
      try {
        const tasks = (await api.getFacultyProcessingCenter()).map(mapProcessingTask);
        if (!active) return;
        if (tasks.some(task => pending.has(task.id) && task.status !== 'Processing')) refreshLibrary();
        setProcessingTasks(tasks);
      } catch { /* The next poll retries. */ }
      if (active) timer = setTimeout(poll, 4000);
    }
    timer = setTimeout(poll, 4000);
    return () => { active = false; clearTimeout(timer); };
  }, [processingIds, refreshLibrary]);

  const togglePublishStatus = async (id) => {
    const resource = libraryResources.find(item => item.id === id);
    if (!resource) return;
    try {
      const result = await api.setLecturePublished(id, resource.status !== 'Published');
      setLibraryResources(items => items.map(item => item.id === id ? mapLibraryResource(result.data) : item));
    } catch (err) {
      triggerToast(err.message, 'error');
    }
  };

  const requestReview = async id => {
    try {
      const result = await apiRequest('/faculty/content-library/' + id + '/review', { method: 'POST' });
      setLibraryResources(items => items.map(item => item.id === id ? mapLibraryResource(result.data) : item));
      triggerToast('Lecture submitted for review.');
    } catch (error) { triggerToast(error.message, 'error'); }
  };

  const deleteLibraryResource = async (id) => {
    try {
      await api.deleteLecture(id);
      setLibraryResources((prev) => prev.filter((res) => res.id !== id));
      triggerToast("Document purged from syllabus inventory.");
    } catch (err) {
      console.error(err);
      triggerToast("Failed to purge lecture document.", "error");
    }
  };

  // Student directory & roster metrics
  const [students, setStudents] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');

  // Course management list
  const [courses, setCourses] = useState([]);
  const courseSchedule = courses.map(course => ({
    id: course.id, code: course.code, subject: course.name, time: course.schedule
  }));

  // Tasks grading panel
  const [assignments, setAssignments] = useState([]);
  const [activeGradeAssignment, setActiveGradeAssignment] = useState(null);
  const [gradingScore, setGradingScore] = useState('');
  const [gradingFeedback, setGradingFeedback] = useState('');

  // AI settings metric state
  const [chatThreads, setChatThreads] = useState([]);

  // Fetch real data on mount
  useEffect(() => {
    const loadFacultyData = async () => {
      try {
        const results = await Promise.allSettled([
          api.getTeacherProfile(), api.getFacultyStudents(), api.getFacultyAssignments(),
          api.getFacultyProcessingCenter(), api.getFacultyMessages(), api.getFacultyCourses()
        ]);
        const [profRes, studentsRes, assignmentsRes, tasksRes, msgsRes, coursesRes] =
          results.map(result => result.status === 'fulfilled' ? result.value : null);
        if (results.some(result => result.status === 'rejected')) {
          setDataError('Some dashboard records could not load. Refresh to try again.');
        }
        if (profRes && profRes.success && profRes.data) {
          setProfile(prev => ({
            ...prev,
            name: profRes.data.name || prev.name,
            email: profRes.data.email || prev.email,
            facultyId: profRes.data.facultyId,
            department: profRes.data.department || prev.department,
            phone: profRes.data.phone || prev.phone,
            office: profRes.data.office || prev.office,
            smsAlerts: profRes.data.smsAlerts !== undefined ? profRes.data.smsAlerts : prev.smsAlerts,
            autoGrader: profRes.data.autoGrader !== undefined ? profRes.data.autoGrader : prev.autoGrader
          }));
        }


        const rawStudents = studentsRes?.data || (Array.isArray(studentsRes) ? studentsRes : []);
        setStudents(rawStudents);

        const rawAssignments = assignmentsRes?.data || (Array.isArray(assignmentsRes) ? assignmentsRes : []);
        setAssignments(mapAssignments(rawAssignments));

        setProcessingTasks((tasksRes || []).map(mapProcessingTask));

        const rawMsgs = msgsRes?.data || (Array.isArray(msgsRes) ? msgsRes : []);
        setChatThreads(mapThreads(rawMsgs));


        if (coursesRes) {
          const mappedCourses = coursesRes.map(c => ({
            ...c,
            code: c.code,
            name: c.name,
            studentsCount: c.enrollments || 0,
            progress: c.progress || 0,
            bgGradient: 'from-blue-500 to-indigo-600',
            id: c._id || c.id,
            schedule: c.schedule || '',
            semester: c.semester || ''
          }));
          setCourses(mappedCourses);

        }
      } catch (err) {
        console.error("Failed to load faculty dashboard data", err);
      }
    };

    loadFacultyData();
  }, []);

  const refreshAssignments = async () => {
    setAssignments(mapAssignments((await api.getFacultyAssignments()).data));
  };
  const refreshInbox = async () => setChatThreads(mapThreads(await api.getFacultyMessages()));
  useEffect(() => {
    if (activeTab !== 'messages' && activeTab !== 'assignments') return;
    let active = true;
    const loadTab = activeTab === 'messages'
      ? api.getFacultyMessages().then(rows => { if (active) setChatThreads(mapThreads(rows)); })
      : api.getFacultyAssignments().then(result => { if (active) setAssignments(mapAssignments(result.data)); });
    loadTab.catch(err => { if (active) setDataError(err.message); });
    return () => { active = false; };
  }, [activeTab]);

  const submitGradeAction = async () => {
    if (!gradingScore.trim() || !Number.isFinite(Number(gradingScore)) || Number(gradingScore) < 0 || Number(gradingScore) > 50) {
      triggerToast("Enter a score from 0 to 50.", "error");
      return;
    }
    try {
      await api.gradeSubmission(activeGradeAssignment.id, parseFloat(gradingScore), gradingFeedback);
      setAssignments((prev) =>
        prev.map((ass) => {
          if (ass.id === activeGradeAssignment.id) {
            return {
              ...ass,
              status: 'Graded',
              grade: `${gradingScore} / 50`,
            };
          }
          return ass;
        })
      );
      triggerToast(`Submission successfully marked! Score: ${gradingScore}/50.`);
      setActiveGradeAssignment(null);
      setGradingScore('');
      setGradingFeedback('');
    } catch (err) { triggerToast(err.message, 'error'); }
  };

  // Student messaging threads
  const [activeMessageThread, setActiveMessageThread] = useState(null);
  const [messageReplyText, setMessageReplyText] = useState('');

  const sendFacultyMessageReply = async () => {
    if (!messageReplyText.trim() || !activeMessageThread) return;
    try {
      await api.replyFacultyMessage(activeMessageThread, messageReplyText);
      setChatThreads((prev) =>
        prev.map((thread) => {
          if (thread.id === activeMessageThread) {
            return {
              ...thread,
              messages: [
                ...thread.messages,
                {
                  sender: 'teacher',
                  text: messageReplyText,
                  time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                },
              ],
            };
          }
          return thread;
        })
      );
      setMessageReplyText('');
      triggerToast("Message sent to student inbox.");
    } catch (err) {
      console.error(err);
      triggerToast("Failed to reply to message thread.", "error");
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await api.updateTeacherProfile(profile);
      triggerToast("Profile configurations updated.");
    } catch (err) {
      console.error(err);
      triggerToast("Failed to save profile.", "error");
    }
  };

  const [uploading, setUploading] = useState(false);


  const handleUploadVideo = async (file, course, topic, additionalCourses = []) => {
    if (!file || !course || !topic) {
      triggerToast("Please fill all fields and select a video file.", "error");
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("video", file);
      formData.append("course", course);
      formData.append("topic", topic);
      formData.append("additionalCourses", JSON.stringify(additionalCourses));
      const token = localStorage.getItem('token');
      const response = await fetch(`${BASE_URL}/faculty/processing-center/upload`, {
        method: 'POST',
        headers: {
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: formData
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || "Upload failed");
      }
      triggerToast("Video uploaded and queued for AI processing.");
      
      // Sync processing tasks queue
      await refreshProcessingQueue();
      
      // Navigate to Processing Center tab
      setActiveTab('processing');
    } catch (err) {
      console.error(err);
      triggerToast("Upload failed: " + err.message, "error");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="vidyastra-container">
      {/* Global CSS Embedded Styles */}
      <style>{`
        /* ... existing styles ... */
        .sidebar-overlay {
          position: fixed;
          top: 0; left: 0; right: 0; bottom: 0;
          background: rgba(15, 23, 42, 0.4);
          backdrop-filter: blur(2px);
          z-index: 999;
          display: none;
        }
        @media (max-width: 1024px) {
          .sidebar-overlay.open { display: block; }
        }
        .vidyastra-container {
          display: flex;
          min-height: 100vh;
          font-family: var(--sans-font);
          background-color: var(--bg);
          color: var(--text);
          position: relative;
        }
        .sidebar {
          width: 260px;
          background: #0F172A;
          color: white;
          display: flex;
          flex-direction: column;
          position: fixed;
          top: 0;
          bottom: 0;
          left: 0;
          z-index: 1000;
          transition: transform 0.3s ease;
          border-right: 1px solid rgba(255,255,255,0.08);
          box-shadow: 4px 0 20px rgba(15, 23, 42, 0.15);
        }
        .sidebar-brand {
          padding: 24px 20px;
          display: flex;
          align-items: center;
          gap: 12px;
          border-bottom: 1px solid rgba(255,255,255,0.08);
        }
        .brand-logo-circle {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          background: linear-gradient(135deg, var(--primary) 0%, #6366F1 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3);
        }
        .brand-name {
          font-family: var(--heading-font);
          font-size: 18px;
          font-weight: 700;
          background: linear-gradient(to right, #FFFFFF, #E2E8F0);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          letter-spacing: 0.5px;
        }
        .sidebar-menu {
          flex: 1;
          padding: 24px 12px;
          display: flex;
          flex-direction: column;
          gap: 4px;
          overflow-y: auto;
        }
        .menu-item {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 11px 16px;
          border-radius: 8px;
          color: #94A3B8;
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          transition: all var(--transition-fast);
          border: none;
          background: transparent;
          width: 100%;
          text-align: left;
        }
        .menu-item:hover {
          color: white;
          background-color: rgba(255,255,255,0.04);
        }
        .menu-item.active {
          color: white;
          background: var(--primary);
          box-shadow: 0 4px 12px rgba(79, 70, 229, 0.25);
        }
        .sidebar-footer {
          padding: 20px 12px;
          border-top: 1px solid rgba(255,255,255,0.08);
        }
        .logout-btn {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 16px;
          border-radius: 8px;
          color: #EF4444;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: all var(--transition-fast);
          width: 100%;
          background: transparent;
          border: none;
        }
        .logout-btn:hover {
          background-color: rgba(239, 68, 68, 0.08);
        }
        .main-workspace {
          flex: 1;
          margin-left: 260px;
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          background-color: var(--bg);
          transition: margin-left 0.3s ease;
        }
        .workspace-header {
          height: 70px;
          background-color: white;
          border-bottom: 1px solid var(--border);
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 32px;
          position: sticky;
          top: 0;
          z-index: 900;
        }
        .mobile-menu-toggle {
          display: none;
          background: none;
          border: none;
          color: var(--text);
          cursor: pointer;
          padding: 4px;
        }
        .header-title {
          font-family: var(--heading-font);
          font-size: 20px;
          font-weight: 700;
          color: var(--text);
        }
        .header-actions {
          display: flex;
          align-items: center;
          gap: 20px;
        }
        .bell-trigger {
          position: relative;
          cursor: pointer;
          padding: 8px;
          border-radius: 50%;
          transition: background-color var(--transition-fast);
          border: none;
          background: none;
          color: var(--text-muted);
        }
        .bell-trigger:hover {
          background-color: #F1F5F9;
          color: var(--text);
        }
        .bell-badge {
          position: absolute;
          top: 4px;
          right: 4px;
          background-color: var(--danger);
          color: white;
          font-size: 10px;
          font-weight: bold;
          border-radius: 50%;
          width: 16px;
          height: 16px;
          display: flex;
          align-items: center;
          justify-content: center;
          border: 2px solid white;
        }
        .user-avatar-profile {
          display: flex;
          align-items: center;
          gap: 12px;
          cursor: pointer;
        }
        .avatar-circle-sm {
          width: 36px;
          height: 36px;
          border-radius: 50%;
          background: linear-gradient(135deg, #4F46E5 0%, #818CF8 100%);
          color: white;
          font-weight: 700;
          font-size: 13px;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 2px 8px rgba(79, 70, 229, 0.2);
        }
        .user-meta-header {
          display: flex;
          flex-direction: column;
        }
        .user-name-txt {
          font-size: 14px;
          font-weight: 600;
          color: var(--text);
        }
        .user-role-txt {
          font-size: 11px;
          color: var(--text-muted);
        }
        .workspace-content {
          flex: 1;
          padding: 32px;
          overflow-y: auto;
        }
        @media (max-width: 1024px) {
          .sidebar { transform: translateX(-260px); }
          .sidebar.open { transform: translateX(0); }
          .main-workspace { margin-left: 0; min-width: 0; transition: none; }
          .mobile-menu-toggle { display: block; }
          .workspace-header { padding: 0 16px; }
          .workspace-content { padding: 20px 16px; }
        }
        @media (max-width: 768px) {
          .metrics-grid { grid-template-columns: 1fr !important; }
          .dashboard-main-grid { grid-template-columns: 1fr !important; }
          .fancy-table-container { overflow-x: auto; }
          .vidyastra-container { flex-direction: column; }
        }
        .gorgeous-card {
          background-color: white;
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          box-shadow: var(--shadow-sm);
          padding: 24px;
          transition: all var(--transition-normal);
        }
        .gorgeous-card:hover { box-shadow: var(--shadow-md); }
        .metrics-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 20px;
          margin-bottom: 24px;
        }
        .metric-card-styled {
          background: white;
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 20px;
          display: flex;
          align-items: center;
          gap: 16px;
          box-shadow: var(--shadow-sm);
          transition: transform var(--transition-fast), box-shadow var(--transition-fast);
        }
        .metric-card-styled:hover {
          transform: translateY(-2px);
          box-shadow: var(--shadow-md);
        }
        .metric-icon-box {
          width: 48px;
          height: 48px;
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 20px;
        }
        .metric-value {
          font-family: var(--heading-font);
          font-size: 22px;
          font-weight: 700;
          color: var(--text);
        }
        .metric-label {
          font-size: 12px;
          color: var(--text-muted);
          font-weight: 500;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .dashboard-main-grid {
          display: grid;
          grid-template-columns: 2fr 1.2fr;
          gap: 24px;
        }
        @media (max-width: 1024px) {
          .dashboard-main-grid { grid-template-columns: 1fr; }
        }
        .section-header-title {
          font-family: var(--heading-font);
          font-size: 16px;
          font-weight: 700;
          color: var(--text);
          margin-bottom: 16px;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .faculty-action-btn-styled {
          background-color: var(--primary);
          color: white;
          border: none;
          padding: 8px 16px;
          border-radius: 6px;
          font-weight: 600;
          font-size: 12px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
         .faculty-action-btn-styled:hover { opacity: 0.95; }
        .faculty-action-btn-styled:disabled {
          background-color: #CBD5E1;
          color: #94A3B8;
          cursor: not-allowed;
          opacity: 0.7;
        }
        .vidyastra-toast {
          position: fixed;
          bottom: 24px;
          right: 24px;
          background-color: #0F172A;
          color: white;
          padding: 12px 24px;
          border-radius: 10px;
          box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.3);
          z-index: 2000;
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 14px;
          font-weight: 500;
          border-left: 4px solid var(--primary);
          animation: slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .courses-grid-cards {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
          gap: 24px;
        }
        .course-fancy-card {
          background: white;
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          overflow: hidden;
          box-shadow: var(--shadow-sm);
          transition: all var(--transition-normal);
        }
        .course-fancy-card:hover {
          transform: translateY(-4px);
          box-shadow: var(--shadow-lg);
        }
        .course-fancy-header {
          padding: 24px;
          color: white;
          position: relative;
        }
        /* Fallback for Tailwind CSS Gradients used by course.bgGradient */
        .bg-gradient-to-br {
          background-image: linear-gradient(to bottom right, var(--tw-gradient-stops, #3b82f6, #4f46e5));
        }
        .from-blue-500 { --tw-gradient-from: #3b82f6; --tw-gradient-stops: var(--tw-gradient-from), var(--tw-gradient-to, rgba(59, 130, 246, 0)); }
        .to-indigo-600 { --tw-gradient-to: #4f46e5; }
        .from-emerald-500 { --tw-gradient-from: #10b981; --tw-gradient-stops: var(--tw-gradient-from), var(--tw-gradient-to, rgba(16, 185, 129, 0)); }
        .to-teal-600 { --tw-gradient-to: #0d9488; }
        .from-purple-500 { --tw-gradient-from: #a855f7; --tw-gradient-stops: var(--tw-gradient-from), var(--tw-gradient-to, rgba(168, 85, 247, 0)); }
        .to-pink-600 { --tw-gradient-to: #db2777; }
        .from-amber-500 { --tw-gradient-from: #f59e0b; --tw-gradient-stops: var(--tw-gradient-from), var(--tw-gradient-to, rgba(245, 158, 11, 0)); }
        .to-orange-600 { --tw-gradient-to: #ea580c; }
        .course-fancy-body {
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .fancy-progress-bar-container {
          background-color: #F1F5F9;
          height: 8px;
          border-radius: 4px;
          overflow: hidden;
          width: 100%;
        }
        .fancy-progress-bar-fill {
          height: 100%;
          border-radius: 4px;
          transition: width 0.8s ease-out;
        }
        .fancy-table-container {
          width: 100%;
          overflow-x: auto;
          border-radius: var(--radius-md);
          border: 1px solid var(--border);
          background-color: white;
        }
        .fancy-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
          font-size: 14px;
        }
        .fancy-table th {
          background-color: #F8FAFC;
          padding: 16px;
          font-weight: 600;
          color: var(--text-muted);
          border-bottom: 1px solid var(--border);
          font-size: 12px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .fancy-table td {
          padding: 16px;
          border-bottom: 1px solid var(--border);
          vertical-align: middle;
        }
        .fancy-table tr:last-child td { border-bottom: none; }
        .camera-simulation-preview {
          background-color: #0F172A;
          border-radius: var(--radius-md);
          height: 280px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          position: relative;
          overflow: hidden;
          margin-bottom: 20px;
        }
        .camera-active-signal {
          position: absolute;
          top: 16px;
          left: 16px;
          display: flex;
          align-items: center;
          gap: 8px;
          background-color: rgba(0,0,0,0.5);
          padding: 4px 10px;
          border-radius: 20px;
          color: white;
          font-size: 11px;
          font-weight: 700;
        }
        .record-dot-blinking {
          width: 8px;
          height: 8px;
          background-color: #EF4444;
          border-radius: 50%;
          animation: blink 1s infinite alternate;
        }
        @keyframes blink {
          0% { opacity: 0.2; }
          100% { opacity: 1; }
        }
        .badge-status {
          font-size: 11px;
          font-weight: 700;
          padding: 3px 8px;
          border-radius: 4px;
        }
        .badge-status.success { background-color: #ECFDF5; color: #10B981; }
        .badge-status.processing { background-color: #EFF6FF; color: #3B82F6; }
        .badge-status.queue { background-color: #F1F5F9; color: #64748B; }
        .chat-container {
          background-color: white;
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          height: 520px;
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }
        .chat-messages-scroll {
          flex: 1;
          padding: 24px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 16px;
          background-color: #F8FAFC;
        }
        .chat-bubble {
          max-width: 75%;
          padding: 14px 18px;
          border-radius: 14px;
          font-size: 14px;
          line-height: 1.5;
          position: relative;
        }
        .chat-bubble.ai {
          background-color: white;
          color: var(--text);
          border: 1px solid var(--border);
          align-self: flex-start;
          border-top-left-radius: 2px;
          box-shadow: 0 2px 4px rgba(0,0,0,0.02);
        }
        .chat-bubble.user {
          background-color: var(--primary);
          color: white;
          align-self: flex-end;
          border-top-right-radius: 2px;
          box-shadow: 0 4px 12px rgba(79, 70, 229, 0.15);
        }
        .chat-time {
          font-size: 10px;
          color: var(--text-muted);
          margin-top: 4px;
          display: block;
          text-align: right;
        }
        .chat-bubble.user .chat-time { color: rgba(255, 255, 255, 0.7); }
        .chat-chips-container {
          padding: 12px 24px;
          background-color: white;
          border-top: 1px solid var(--border);
          display: flex;
          gap: 8px;
          overflow-x: auto;
          flex-shrink: 0;
        }
        .chat-chip {
          padding: 6px 12px;
          border-radius: 9999px;
          background-color: #EEF2FF;
          color: var(--primary);
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: all var(--transition-fast);
          border: 1px solid #E0E7FF;
          white-space: nowrap;
        }
        .chat-chip:hover {
          background-color: var(--primary);
          color: white;
          border-color: var(--primary);
        }
        .chat-input-bar {
          padding: 16px 24px;
          background-color: white;
          border-top: 1px solid var(--border);
          display: flex;
          gap: 12px;
          align-items: center;
        }
        .chat-input-field {
          flex: 1;
          height: 40px;
          border-radius: 8px;
          border: 1px solid var(--border);
          padding: 0 16px;
          font-size: 14px;
          outline: none;
        }
        .chat-input-field:focus {
          border-color: var(--primary);
          box-shadow: 0 0 0 2px rgba(79, 70, 229, 0.1);
        }
        .chat-send-btn {
          height: 40px;
          width: 40px;
          border-radius: 8px;
          background-color: var(--primary);
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          border: none;
          transition: opacity var(--transition-fast);
        }
        .chat-send-btn:hover { opacity: 0.9; }
        .messages-split-view {
          display: grid;
          grid-template-columns: 1fr 2fr;
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          background-color: white;
          height: 520px;
          overflow: hidden;
        }
        .thread-sidebar {
          border-right: 1px solid var(--border);
          overflow-y: auto;
          display: flex;
          flex-direction: column;
        }
        .thread-item-wrapper {
          padding: 16px;
          border-bottom: 1px solid var(--border);
          cursor: pointer;
          transition: background-color 0.15s;
        }
        .thread-item-wrapper:hover { background-color: #F8FAFC; }
        .thread-item-wrapper.active {
          background-color: var(--primary-light);
          border-left: 3px solid var(--primary);
        }
        .active-thread-chat {
          display: flex;
          flex-direction: column;
          background-color: #F8FAFC;
        }
        .active-thread-body-scroll {
          flex: 1;
          padding: 24px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .settings-grid {
          display: grid;
          grid-template-columns: 1.2fr 2fr;
          gap: 32px;
        }
        @media (max-width: 900px) {
          .settings-grid { grid-template-columns: 1fr; }
        }
        .profile-side-card {
          background: white;
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 24px;
          text-align: center;
          box-shadow: var(--shadow-sm);
        }
        .profile-avatar-large {
          width: 80px;
          height: 80px;
          border-radius: 50%;
          background: linear-gradient(135deg, #4F46E5 0%, #818CF8 100%);
          color: white;
          font-size: 32px;
          font-weight: 700;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 16px;
          box-shadow: 0 4px 14px rgba(79, 70, 229, 0.3);
        }
        .settings-form-group { margin-bottom: 16px; }
        .settings-form-label {
          display: block;
          font-size: 13px;
          font-weight: 600;
          color: var(--text);
          margin-bottom: 6px;
        }
        .settings-input-control {
          width: 100%;
          height: 40px;
          border-radius: 8px;
          border: 1px solid var(--border);
          padding: 0 16px;
          font-size: 14px;
          outline: none;
          color: var(--text);
        }
        .settings-input-control:focus {
          border-color: var(--primary);
          box-shadow: 0 0 0 2px rgba(79, 70, 229, 0.1);
        }
        .btn-submit-settings {
          background-color: var(--primary);
          color: white;
          border: none;
          padding: 10px 24px;
          border-radius: 8px;
          font-weight: 600;
          cursor: pointer;
          transition: opacity var(--transition-fast);
        }
        .btn-submit-settings:hover { opacity: 0.9; }
        .form-toggle-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 12px 0;
          border-bottom: 1px solid var(--border);
        }
        .toggle-switch-input { cursor: pointer; height: 20px; width: 38px; }
        .typing-dots {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 10px 16px;
          background-color: white;
          border: 1px solid var(--border);
          border-radius: 14px;
          align-self: flex-start;
          border-top-left-radius: 2px;
        }
        .typing-dot {
          width: 6px;
          height: 6px;
          background-color: var(--text-muted);
          border-radius: 50%;
          animation: bounce-dot 1.2s infinite ease-in-out;
        }
        .typing-dot:nth-child(2) { animation-delay: 0.2s; }
        .typing-dot:nth-child(3) { animation-delay: 0.4s; }
        @keyframes bounce-dot {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }
        .chart-svg-container {
          width: 100%;
          height: 200px;
          background-color: #F8FAFC;
          border-radius: 8px;
          border: 1px solid var(--border);
          position: relative;
          overflow: hidden;
          padding: 16px;
        }
      `}</style>

      {/* Sidebar Overlay for mobile */}
      <div 
        className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`} 
        onClick={() => setSidebarOpen(false)}
      ></div>

      {/* Persistent Left-Aligned Sidebar */}
      <aside id="faculty-dashboard-navigation" className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-logo-circle">
            <GraduationCap className="text-white h-5 w-5" />
          </div>
          <span className="brand-name">Vidyastra AI</span>
          <button type="button" className="mobile-sidebar-close" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}><X className="h-5 w-5" /></button>
        </div>

        <nav className="sidebar-menu">
          <button className={`menu-item ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => { setActiveTab('dashboard'); setSidebarOpen(false); }}>
            <LayoutDashboard className="h-4 w-4" />
            <span>Dashboard</span>
          </button>
          
          <button className={`menu-item ${activeTab === 'courses' ? 'active' : ''}`} onClick={() => { setActiveTab('courses'); setSidebarOpen(false); }}>
            <BookOpen className="h-4 w-4" />
            <span>My Courses</span>
          </button>

          <button className={`menu-item ${activeTab === 'live' ? 'active' : ''}`} onClick={() => { setActiveTab('live'); setSidebarOpen(false); }}>
            <Tv className="h-4 w-4" />
            <span>Course Schedule</span>
          </button>

          <button className={`menu-item ${activeTab === 'record' ? 'active' : ''}`} onClick={() => { setActiveTab('record'); setSidebarOpen(false); }}>
            <Video className="h-4 w-4" />
            <span>Lecture Upload & Quizzes</span>
          </button>

          <button className={`menu-item ${activeTab === 'processing' ? 'active' : ''}`} onClick={() => { setActiveTab('processing'); setSidebarOpen(false); }}>
            <span style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <Sparkles className="h-4 w-4" />
                <span>Processing Center</span>
              </span>
            </span>
          </button>

          <button className={`menu-item ${activeTab === 'library' ? 'active' : ''}`} onClick={() => { setActiveTab('library'); setSidebarOpen(false); }}>
            <FileText className="h-4 w-4" />
            <span>Content Library</span>
          </button>

          <button className={`menu-item ${activeTab === 'archive' ? 'active' : ''}`} onClick={() => { setActiveTab('archive'); setSidebarOpen(false); }}>
            <Film className="h-4 w-4" />
            <span>Lecture Archive</span>
          </button>
          <button className={`menu-item ${activeTab === 'students' ? 'active' : ''}`} onClick={() => { setActiveTab('students'); setSidebarOpen(false); }}>
            <Users className="h-4 w-4" />
            <span>Student Roster</span>
          </button>

          <button className={`menu-item ${activeTab === 'assignments' ? 'active' : ''}`} onClick={() => { setActiveTab('assignments'); setSidebarOpen(false); }}>
            <ClipboardList className="h-4 w-4" />
            <span>Assignments</span>
          </button>

          <button className={`menu-item ${activeTab === 'analytics' ? 'active' : ''}`} onClick={() => { setActiveTab('analytics'); setSidebarOpen(false); }}>
            <BarChart2 className="h-4 w-4" />
            <span>Analytics</span>
          </button>

          <button className={`menu-item ${activeTab === 'assistant' ? 'active' : ''}`} onClick={() => { setActiveTab('assistant'); setSidebarOpen(false); }}>
            <MessageSquare className="h-4 w-4" />
            <span>AI Assistant</span>
          </button>

          <button className={`menu-item ${activeTab === 'messages' ? 'active' : ''}`} onClick={() => { setActiveTab('messages'); setSidebarOpen(false); }}>
            <Bell className="h-4 w-4" />
            <span style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
              <span>Messages</span>
            </span>
          </button>

          <button className={`menu-item ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => { setActiveTab('settings'); setSidebarOpen(false); }}>
            <Settings className="h-4 w-4" />
            <span>Settings</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <button className="logout-btn" onClick={onLogout}>
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="main-workspace">
        {/* Top Header Navigation */}
        <header className="workspace-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button type="button" aria-label={sidebarOpen ? "Close navigation" : "Open navigation"} aria-controls="faculty-dashboard-navigation" aria-expanded={sidebarOpen} className="mobile-menu-toggle" onClick={() => setSidebarOpen(!sidebarOpen)}>
              {sidebarOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
            <h1 className="header-title">
              {activeTab === 'dashboard' && 'Faculty Dashboard Overview'}
              {activeTab === 'courses' && 'My Active Courses'}
              {activeTab === 'live' && 'Upcoming Broadcast Schedules'}
              {activeTab === 'record' && 'Virtual Streaming Classroom'}
              {activeTab === 'processing' && 'AI Pipeline Synthesis Status'}
              {activeTab === 'library' && 'Content library'}
              {activeTab === 'students' && 'Enrolled Students Performance'}
              {activeTab === 'assignments' && 'Student Task Submissions Evaluation'}
              {activeTab === 'analytics' && 'Teaching analytics'}
              {activeTab === 'archive' && 'Lecture archive'}
              {activeTab === 'assistant' && 'AI Classroom Assistant'}
              {activeTab === 'messages' && 'Student Inboxes Messages Thread'}
              {activeTab === 'settings' && 'Profile Settings Manager'}
            </h1>
          </div>

          <div className="header-actions">
            <div className="user-avatar-profile" onClick={() => setActiveTab('settings')}>
              <div className="avatar-circle-sm">{profile.name.split(/\s+/).slice(0, 2).map(part => part[0]).join('')}</div>
              <div className="user-meta-header">
                <span className="user-name-txt">{profile.name}</span>
                <span className="user-role-txt">Faculty Instructor</span>
              </div>
            </div>
          </div>
        </header>

        {/* Workspace Content Scrollable Area */}
        <div className="workspace-content">
          {dataError && <p role="alert">{dataError}</p>}
          {library.error && activeTab !== 'archive' && <p role="alert">{library.error} <button onClick={refreshLibrary}>Reload library</button></p>}
          {activeTab === 'dashboard' && (
            <FacultyHome 
              user={user}
              profile={profile}
              courseSchedule={courseSchedule}
              students={students}
              processingTasks={processingTasks}
              libraryResources={libraryResources}
              courses={courses}
              setRecCourse={setRecCourse}
              setRecTopic={setRecTopic}
              setActiveTab={setActiveTab}
              triggerToast={triggerToast}
            />
          )}

          {activeTab === 'courses' && (
            <MyCourses 
              courses={courses}
              setCourses={setCourses}
              setLibSearch={setLibSearch}
              setActiveTab={setActiveTab}
              triggerToast={triggerToast}
            />
          )}

          {activeTab === 'live' && (
            <LiveClass 
              setActiveTab={setActiveTab}
              courseSchedule={courseSchedule}
              courses={courses}
            />
          )}

          {activeTab === 'record' && (
            <LectureRecorder 
              recCourse={recCourse}
              setRecCourse={setRecCourse}
              recTopic={recTopic}
              setRecTopic={setRecTopic}
              recQuality={recQuality}
              setRecQuality={setRecQuality}
              recCamera={recCamera} setRecCamera={setRecCamera}
              recMic={recMic}
              setRecMic={setRecMic}
              {...recorder}
              formatRecTime={formatRecTime}
              handleUploadVideo={handleUploadVideo}
              uploading={uploading}
              courses={courses}
              handlePushLiveQuiz={handlePushLiveQuiz}
              pushingLiveQuiz={pushingLiveQuiz}
              liveQuizPushed={liveQuizPushed}
              quizError={quizError}
            />
          )}

          {activeTab === 'processing' && (
            <LectureCenter 
              refreshProcessingQueue={refreshProcessingQueue}
              refreshingQueue={refreshingQueue}
              processingTasks={processingTasks}
              courses={courses}
              triggerToast={triggerToast}
            />
          )}

          {activeTab === 'library' && (
            <ContentLibrary 
              libSearch={libSearch}
              setLibSearch={setLibSearch}
              libraryResources={libraryResources}
              togglePublishStatus={togglePublishStatus}
              requestReview={requestReview}
              deleteLibraryResource={deleteLibraryResource}
            />
          )}

          {activeTab === 'students' && (
            <StudentManagement 
              onRosterChange={async () => {
                setStudents(await api.getFacultyStudents());
              }}
              triggerToast={triggerToast}
              studentSearch={studentSearch}
              setStudentSearch={setStudentSearch}
              students={students}
            />
          )}

          {activeTab === 'assignments' && (
            <AssignmentAssess 
              assignments={assignments}
              courses={courses}
              activeGradeAssignment={activeGradeAssignment}
              setActiveGradeAssignment={item => { setGradingScore(''); setGradingFeedback(''); setActiveGradeAssignment(item); }}
              gradingScore={gradingScore}
              setGradingScore={setGradingScore}
              gradingFeedback={gradingFeedback}
              setGradingFeedback={setGradingFeedback}
              refreshAssignments={refreshAssignments}
              autoGrader={profile.autoGrader}
              submitGradeAction={submitGradeAction}
              triggerToast={triggerToast}
            />
          )}

          {activeTab === 'archive' && <LecturesArchive library={library} />}
          {activeTab === 'analytics' && (
            <Analytics />
          )}

          {activeTab === 'assistant' && (
            <AIAssistant />
          )}

          {activeTab === 'messages' && (
            <MessagesAnnounce 
              refreshInbox={refreshInbox}
              chatThreads={chatThreads}
              courses={courses}
              activeMessageThread={activeMessageThread}
              setActiveMessageThread={setActiveMessageThread}
              messageReplyText={messageReplyText}
              setMessageReplyText={setMessageReplyText}
              sendFacultyMessageReply={sendFacultyMessageReply}
              triggerToast={triggerToast}
            />
          )}

          {activeTab === 'settings' && (
            <ProfileSettings 
              profile={profile}
              setProfile={setProfile}
              handleSaveProfile={handleSaveProfile}
            />
          )}
        </div>
      </main>

      {/* Floating Status Toast Alert */}
      {toast && (
        <div className={`vidyastra-toast ${toast.type}`}>
          <Sparkles className="h-4 w-4" />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};

export default FacultyLayout;

/**
 * Centralized API client for Vidyastra AI.
 * 
 * Backend API: http://localhost:5000/api
 * AI Python Server: proxied through Node.js backend at /api/ai/*
 */

export const BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

export function mediaUrl(value) {
  if (!value || typeof value !== 'string') return '';
  const origin = new URL(BASE_URL, window.location.origin).origin;
  try {
    const url = new URL(value, origin + '/');
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

function clearSession() {
  for (const key of ['token', 'currentUser', 'currentUserRole', 'currentUserName', 'currentUserId']) {
    localStorage.removeItem(key);
  }
}

// Helper to handle standard HTTP requests to the backend
export async function apiRequest(endpoint, options = {}) {
  const token = localStorage.getItem('token');
  const headers = {
    ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    if (response.status === 401 && token && !endpoint.startsWith('/auth/') && localStorage.getItem('token') === token) {
      clearSession();
      window.dispatchEvent(new Event('vidyastra-session-ended'));
    }
    const errorData = await response.json().catch(() => ({}));
    const error = new Error(errorData.message || errorData.errors?.[0]?.msg || 'Request failed with status ' + response.status);
    error.status = response.status;
    throw error;
  }

  return response.json();
}

const api = {
  // ==========================================
  // --- AUTHENTICATION ENDPOINTS ---
  // ==========================================
  login: async (username, password) => {
    const response = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
    if (response.token) {
      localStorage.setItem('token', response.token);
      localStorage.setItem('currentUser', response.user.username);
      localStorage.setItem('currentUserRole', response.user.role);
      localStorage.setItem('currentUserName', response.user.name);
      localStorage.setItem('currentUserId', response.user.id);
    }
    return response;
  },

  forgotPassword: async (email) => {
    return apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
  },

  resetPassword: async (token, password) => apiRequest('/auth/reset-password', {
    method: 'PUT',
    body: JSON.stringify({ token, password })
  }),

  logout: async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch (e) {
      console.error('Logout error on server', e);
    } finally {
      clearSession();
    }
    return { success: true };
  },

  // ==========================================
  // --- STUDENT DASHBOARD ENDPOINTS ---
  // ==========================================
  getStudentProfile: async () => {
    return apiRequest('/student/profile');
  },

  getStudentCourses: async () => {
    return apiRequest('/student/courses');
  },

  getStudentLectures: async options => {
    return apiRequest('/student/lecture-library', options);
  },

  getStudentNotifications: async () => {
    return apiRequest('/student/notifications');
  },

  markStudentNotificationsRead: async () => apiRequest('/student/notifications/read', { method: 'PATCH' }),

  submitStudentAssignment: async (assignmentId, submissionText) => {
    return apiRequest(`/student/assignments/submit/${assignmentId}`, {
      method: 'PUT',
      body: JSON.stringify({ submissionText })
    });
  },

  // ==========================================
  // --- TEACHER/FACULTY DASHBOARD ENDPOINTS ---
  // ==========================================
  getTeacherProfile: async () => {
    return apiRequest('/faculty/settings');
  },

  updateTeacherProfile: async (profileData) => {
    return apiRequest('/faculty/settings', {
      method: 'PUT',
      body: JSON.stringify(profileData)
    });
  },

  getFacultyAnalytics: async (options) => {
    return apiRequest('/faculty/analytics', options);
  },

  getFacultyStudents: async () => {
    return apiRequest('/faculty/students');
  },

  getFacultyAssignments: async () => {
    return apiRequest('/faculty/assignments?includePending=1');
  },

  createAssignment: async (course, title, description, dueDate, additionalCourses) => {
    return apiRequest('/faculty/assignments', {
      method: 'POST',
      body: JSON.stringify({ course, title, description, dueDate, additionalCourses })
    });
  },

  getFacultyProcessingCenter: async () => {
    return apiRequest('/faculty/processing-center');
  },

  retryLectureProcessing: async (id) => apiRequest(`/faculty/processing-center/${id}/retry`, { method: 'POST' }),

  uploadStaticDocument: async (file, course, title, additionalCourses = []) => {
    const token = localStorage.getItem('token');
    const formData = new FormData();
    formData.append("document", file);
    formData.append("additionalCourses", JSON.stringify(additionalCourses));
    formData.append("course", course);
    formData.append("title", title);

    const response = await fetch(`${BASE_URL}/faculty/processing-center/upload-document`, {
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

    return response.json();
  },

  setLecturePublished: async (lectureId, published) => apiRequest(
    `/student/lecture-library/${lectureId}/publication`, { method: 'PATCH', body: JSON.stringify({ published }) }
  ),

  deleteLecture: async (lectureId) => {
    return apiRequest(`/student/lecture-library/${lectureId}`, {
      method: 'DELETE'
    });
  },

  getFacultyMessages: async () => {
    return apiRequest('/faculty/messages');
  },

  replyFacultyMessage: async (id, text) => {
    return apiRequest(`/faculty/messages/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify({ text })
    });
  },

  startLectureRecording: async (payload) => {
    return apiRequest('/faculty/record-lecture/start', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  stopLectureRecording: async (recordingId) => {
    return apiRequest(`/faculty/record-lecture/stop/${encodeURIComponent(recordingId)}`, {
      method: 'PUT'
    });
  },

  getSubmissions: async () => {
    return apiRequest('/faculty/assignments');
  },

  // FIXED: was POST to wrong path, now PUT to correct path with submissionId
  gradeSubmission: async (submissionId, grade, feedback) => {
    return apiRequest(`/faculty/assignments/${submissionId}/grade`, {
      method: 'PUT',
      body: JSON.stringify({ grade, feedback })
    });
  },

  createAnnouncement: async (title, content, courseCode) => {
    return apiRequest('/faculty/messages/announcement', {
      method: 'POST',
      body: JSON.stringify({ title, content, courseCode })
    });
  },

  getAnnouncements: async () => {
    return apiRequest('/faculty/messages');
  },

  // ==========================================
  // --- ADMIN DASHBOARD ENDPOINTS ---
  // ==========================================
  getOverviewStats: async () => {
    return apiRequest('/admin/stats');
  },

  getSystemHealth: async () => {
    return apiRequest('/admin/health');
  },

  getUsers: async () => {
    return apiRequest('/admin/users');
  },

  addUser: async (user) => {
    return apiRequest('/admin/users', {
      method: 'POST',
      body: JSON.stringify(user)
    });
  },

  editUser: async (userId, updatedData) => {
    return apiRequest(`/admin/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(updatedData)
    });
  },

  deleteUser: async (userId) => {
    return apiRequest(`/admin/users/${userId}`, {
      method: 'DELETE'
    });
  },

  toggleUserStatus: async (userId, newStatus) => {
    return apiRequest(`/admin/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify({ status: newStatus })
    });
  },

  getCourses: async () => {
    return apiRequest('/admin/courses');
  },

  getFacultyCourses: async () => {
    return apiRequest('/faculty/courses');
  },

  updateFacultyCourse: async (courseId, updatedData) => {
    return apiRequest(`/faculty/courses/${courseId}`, {
      method: 'PUT',
      body: JSON.stringify(updatedData)
    });
  },

  addCourse: async (course) => {
    return apiRequest('/admin/courses', {
      method: 'POST',
      body: JSON.stringify(course)
    });
  },

  getAISettings: async () => {
    return apiRequest('/admin/settings/ai');
  },

  updateAISettings: async (settings) => {
    return apiRequest('/admin/settings/ai', {
      method: 'PUT',
      body: JSON.stringify(settings)
    });
  },

  testAIConnection: async (provider) => {
    return apiRequest('/admin/settings/ai/test', {
      method: 'POST',
      body: JSON.stringify({ provider })
    });
  },

  editCourse: async (courseId, updatedData) => {
    return apiRequest(`/admin/courses/${courseId}`, {
      method: 'PUT',
      body: JSON.stringify(updatedData)
    });
  },

  deleteCourse: async (courseId) => {
    return apiRequest(`/admin/courses/${courseId}`, {
      method: 'DELETE'
    });
  },

  clearSystemCache: async () => {
    return apiRequest('/admin/system/cache', {
      method: 'POST'
    });
  },

  runSystemBackup: async () => {
    return apiRequest('/admin/system/backup', {
      method: 'POST'
    });
  },

  getSettings: async () => {
    return apiRequest('/admin/settings');
  },

  updateSettings: async (settings) => {
    return apiRequest('/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settings)
    });
  },

  getAuditLogs: async () => {
    return apiRequest('/admin/system');
  },

  // --- CONTENT MODERATION ENDPOINTS ---
  getModerationQueue: async () => {
    return apiRequest('/admin/content-moderation/queue');
  },

  approveResource: async (id) => {
    return apiRequest(`/admin/content-moderation/approve/${id}`, {
      method: 'POST'
    });
  },

  rejectResource: async (id) => {
    return apiRequest(`/admin/content-moderation/reject/${id}`, {
      method: 'POST'
    });
  },

  // --- PLATFORM PERFORMANCE ANALYTICS ENDPOINTS ---
  getDailySessions: async () => {
    return apiRequest('/admin/analytics/sessions');
  },

  getModelRatios: async () => {
    return apiRequest('/admin/analytics/model-ratios');
  },

  // ==========================================
  // --- AI INTEGRATION / RAG ENDPOINTS ---
  // All proxied through Node.js → Python FastAPI
  // ==========================================
  askAI: async (question, lectureId, history) => {
    return apiRequest('/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ question, lectureId, history })
    });
  },

  getAINotes: async () => {
    return apiRequest('/student/notes');
  },

  getStudentProgress: async () => {
    return apiRequest('/student/progress');
  },

  getAIQuiz: async () => {
    return apiRequest('/student/quiz');
  },

  getStudentQuiz: async id => apiRequest(`/student/quiz/${encodeURIComponent(id)}`),

  getActiveLiveQuizzes: async () => {
    return apiRequest('/student/quiz/live');
  },

  generateAIQuiz: async (topic, difficulty) => {
    return apiRequest('/student/quiz/generate', {
      method: 'POST',
      body: JSON.stringify({ topic, difficulty })
    });
  },

  submitQuizAnswers: async (quizId, answers) => {
    return apiRequest(`/student/quiz/submit/${quizId}`, {
      method: 'POST',
      body: JSON.stringify({ answers })
    });
  },

  getAIAssignment: async () => {
    return apiRequest('/student/assignments');
  },

  getAIHealth: async () => {
    return apiRequest('/ai/health');
  },

  getAIMaterials: async (lectureId, options) => {
    return apiRequest(`/ai/materials/${encodeURIComponent(lectureId)}`, options);
  },

  askFacultyCopilot: async (prompt, remember = false, chatId, history) => {
    return apiRequest('/ai/copilot', {
      method: 'POST',
      body: JSON.stringify({ prompt, remember, chatId, history })
    });
  },

  generateLiveTranscript: async (topic) => {
    return apiRequest('/ai/live-transcript', {
      method: 'POST',
      body: JSON.stringify({ topic })
    });
  },

  pushLiveQuiz: async (courseCode, topic, content) => {
    return apiRequest('/faculty/live-class/push-quiz', {
      method: 'POST',
      body: JSON.stringify({ courseCode, topic, content })
    });
  },

  updateStudentProfile: async (profileData) => {
    return apiRequest('/student/profile', {
      method: 'PUT',
      body: JSON.stringify(profileData)
    });
  }
};

export default api;

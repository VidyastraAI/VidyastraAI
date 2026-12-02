import { lazy, Suspense, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import VerifyEmail from './pages/VerifyEmail';
import api, { apiRequest } from './services/api';

const AdminDashboard = lazy(() => import('./pages/AdminDashboard/AdminLayout'));
const TeacherDashboard = lazy(() => import('./pages/FacultyDashboard/FacultyLayout'));
const StudentDashboard = lazy(() => import('./pages/StudentDashboard/StudentLayout'));

// Protected Route wrapper — redirects to /login if no auth token
const ProtectedRoute = ({ children, allowedRoles }) => {
  const token = localStorage.getItem('token');
  const role = localStorage.getItem('currentUserRole');

  if (!token || !role) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    // Redirect to their own dashboard if role doesn't match
    const roleRoutes = { admin: '/admin', teacher: '/fdashboard', student: '/sdashboard' };
    return <Navigate to={roleRoutes[role] || '/login'} replace />;
  }

  return children;
};

function App() {
  const [user, setUser] = useState(() => {
    const token = localStorage.getItem('token');
    const role = localStorage.getItem('currentUserRole');
    const name = localStorage.getItem('currentUserName');
    return token && role && name ? { role, name } : null;
  });
  const navigate = useNavigate();
  useEffect(() => {
    apiRequest('/site').then(settings => { if (settings.siteTitle) document.title = settings.siteTitle; }).catch(() => {});
    const signedOut = () => {
      setUser(null);
      navigate('/login', { replace: true });
    };
    const otherTab = event => {
      if (event.key === 'token' || event.key === null) window.location.reload();
    };
    window.addEventListener('vidyastra-session-ended', signedOut);
    window.addEventListener('storage', otherTab);
    return () => {
      window.removeEventListener('vidyastra-session-ended', signedOut);
      window.removeEventListener('storage', otherTab);
    };
  }, [navigate]);

  const handleLogin = (role, name) => {
    setUser({ role, name });
    // Navigate to the correct dashboard after login
    const roleRoutes = { admin: '/admin', teacher: '/fdashboard', student: '/sdashboard' };
    navigate(roleRoutes[role] || '/sdashboard', { replace: true });
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch (err) {
      console.warn("Logout endpoint returned error or was offline:", err.message);
    }
    setUser(null);
    navigate('/login', { replace: true });
  };

  const handleNavigate = (v) => {
    if (v === 'forgot') navigate('/forgot-password');
    else if (v === 'login') navigate('/login');
    else if (v === 'archive') navigate('/archive');
    else if (v === 'dashboard') {
      const role = user?.role || localStorage.getItem('currentUserRole');
      const roleRoutes = { admin: '/admin', teacher: '/fdashboard', student: '/sdashboard' };
      navigate(roleRoutes[role] || '/login');
    }
  };

  return (
    <div className="app-container">
      <Suspense fallback={<p role="status">Loading page…</p>}>
      <Routes>
        {/* Public Routes */}
        <Route path="/login" element={
          user && localStorage.getItem('token') ? <Navigate to={
            user.role === 'admin' ? '/admin' :
            user.role === 'teacher' ? '/fdashboard' : '/sdashboard'
          } replace /> : <Login onLogin={handleLogin} onNavigate={handleNavigate} />
        } />
        <Route path="/forgot-password" element={
          <ForgotPassword onNavigate={handleNavigate} />
        } />
        <Route path="/reset-password" element={<ResetPassword onNavigate={handleNavigate} onReset={() => setUser(null)} />} />
        <Route path="/verify-email" element={<VerifyEmail onNavigate={handleNavigate} />} />

        {/* Admin Routes */}
        <Route path="/admin/*" element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminDashboard user={user} onLogout={handleLogout} />
          </ProtectedRoute>
        } />

        {/* Faculty Routes */}
        <Route path="/fdashboard/*" element={
          <ProtectedRoute allowedRoles={['teacher']}>
            <TeacherDashboard user={user} onLogout={handleLogout} />
          </ProtectedRoute>
        } />

        {/* Student Routes */}
        <Route path="/sdashboard/*" element={
          <ProtectedRoute allowedRoles={['student']}>
            <StudentDashboard user={user} onLogout={handleLogout} />
          </ProtectedRoute>
        } />

        {/* Lectures Archive */}
        <Route path="/archive" element={
          <ProtectedRoute allowedRoles={['student', 'teacher']}>
            <Navigate replace to={localStorage.getItem('currentUserRole') === 'teacher' ? '/fdashboard/archive' : '/sdashboard/archive'} />
          </ProtectedRoute>
        } />

        {/* Default — redirect to login */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
      </Suspense>
    </div>
  );
}

export default App;

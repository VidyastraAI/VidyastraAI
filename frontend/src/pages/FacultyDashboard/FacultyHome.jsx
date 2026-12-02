import {
  BookOpen,
  Video,
  Users,
  Sparkles,
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw
} from 'lucide-react';

export default function FacultyHome({
  courseSchedule = [],
  students = [],
  processingTasks = [],
  libraryResources = [],
  setRecCourse,
  setRecTopic,
  setActiveTab,
  triggerToast
}) {
  const completedTasks = processingTasks.filter(t => t.status === 'Completed').length;
  const metrics = [
    { label: 'Assigned Courses', value: courseSchedule.length, Icon: BookOpen, bg: '#EEF2FF', color: 'var(--primary)' },
    { label: 'Recorded Lectures', value: libraryResources.filter(r => r.resourceType === 'VIDEO').length, Icon: Video, bg: '#ECFDF5', color: '#10B981' },
    { label: 'Enrolled Students', value: students.length, Icon: Users, bg: '#FAF5FF', color: '#8B5CF6' },
    { label: 'AI Tasks Ready', value: `${completedTasks} / ${processingTasks.length}`, Icon: Sparkles, bg: '#FFF7ED', color: '#F59E0B' }
  ];

  return (
    <div className="view-fade-in">
      {/* Stats Counters Grid */}
      <div className="metrics-grid">
        {metrics.map(({ label, value, Icon, bg, color }) => (
          <div key={label} className="metric-card-styled">
            <div className="metric-icon-box" style={{ backgroundColor: bg, color }}>
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <div className="metric-value">{value}</div>
              <div className="metric-label">{label}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="dashboard-main-grid">
        {/* Course Schedule */}
        <section className="gorgeous-card">
          <h3 className="section-header-title">
            <Clock className="h-4 w-4 text-indigo-500" /> Course Schedule & Lecture Streams
          </h3>
          {courseSchedule.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>No courses are assigned to your faculty account.</p>
          ) : (
            <div className="fancy-table-container mobile-cards-table">
              <table className="fancy-table" role="table">
                <thead>
                  <tr>
                    <th>Course</th>
                    <th>Schedule</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {courseSchedule.map(course => (
                    <tr key={course.id}>
                      <td data-label="Course" data-mobile-primary="true">
                        <span style={{ fontWeight: '700', color: '#1E293B' }}>{course.subject}</span>
                        <span style={{ fontSize: '11px', display: 'block', color: 'var(--text-muted)' }}>{course.code}</span>
                      </td>
                      <td data-label="Schedule">{course.time || 'No schedule set'}</td>
                      <td data-label="Action" data-mobile-action="true">
                        <button
                          className="faculty-action-btn-styled"
                          onClick={() => {
                            setRecCourse(course.code);
                            setRecTopic('');
                            setActiveTab('record');
                            if (triggerToast) triggerToast(`Opened lecture studio for ${course.code}.`);
                          }}
                        >
                          Open Studio
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* AI Study Resource Tracker */}
        <section className="gorgeous-card" style={{ border: '1px dashed #A5B4FC', backgroundColor: '#F5F3FF' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', color: '#6D28D9' }}>
            <Sparkles className="h-5 w-5" />
            <h3 style={{ margin: 0, fontWeight: '700', fontSize: '15px' }}>AI Study Resource Tracker</h3>
          </div>
          <p style={{ fontSize: '13px', color: '#5B21B6', lineHeight: '1.4', marginBottom: '16px' }}>
            AI processes lecture uploads into transcripts, notes, quizzes, and flashcards.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {processingTasks.length > 0 ? (
              processingTasks.slice(0, 4).map((task) => (
                <div
                  key={task.id}
                  style={{
                    backgroundColor: 'white',
                    padding: '12px',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    border: '1px solid #E9D5FF'
                  }}
                >
                  <div>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block' }}>{task.course}</span>
                    <span style={{ fontSize: '13px', fontWeight: '600' }}>{task.topic}</span>
                  </div>
                  {task.status === 'Completed' ? (
                    <span className="badge-status success" style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
                      <CheckCircle2 className="h-3 w-3" /> Ready
                    </span>
                  ) : task.status === 'Processing' ? (
                    <span className="badge-status processing" style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
                      <RefreshCw className="h-3 w-3 animate-spin" /> {task.progress}%
                    </span>
                  ) : task.status === 'Failed' ? (
                    <span className="badge-status" style={{ display: 'inline-flex', gap: '4px', alignItems: 'center', backgroundColor: '#FEE2E2', color: '#DC2626' }}>
                      <AlertCircle className="h-3 w-3" /> Failed
                    </span>
                  ) : (
                    <span className="badge-status queue" style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
                      <Clock className="h-3 w-3" /> Pending
                    </span>
                  )}
                </div>
              ))
            ) : (
              <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                No AI processing tasks active.
              </div>
            )}

            <button
              onClick={() => setActiveTab('processing')}
              style={{
                backgroundColor: '#7C3AED',
                color: 'white',
                border: 'none',
                padding: '10px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                textAlign: 'center'
              }}
            >
              Launch Processing Center →
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

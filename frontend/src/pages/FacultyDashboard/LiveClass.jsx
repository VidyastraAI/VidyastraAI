import { Calendar, Tv } from 'lucide-react';

export default function LiveClass({ setActiveTab, courseSchedule = [] }) {
  return (
    <div className="view-fade-in">
      <div className="dashboard-main-grid">
        <div className="gorgeous-card">
          <h3 className="section-header-title">
            <Calendar className="h-4 w-4 text-indigo-500" /> Scheduled Streams & Timetable
          </h3>
          {courseSchedule.length > 0 ? (
            <div className="fancy-table-container mobile-cards-table">
              <table className="fancy-table" role="table">
                <thead>
                  <tr>
                    <th>Course</th>
                    <th>Schedule</th>
                  </tr>
                </thead>
                <tbody>
                  {courseSchedule.map((course) => (
                    <tr key={course.id}>
                      <td data-label="Course" data-mobile-primary="true">
                        <span style={{ fontWeight: '700' }}>{course.code} • {course.subject}</span>
                      </td>
                      <td data-label="Schedule">{course.time || 'No schedule set'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>No courses are assigned to your faculty account.</p>
          )}
        </div>

        <div className="gorgeous-card">
          <h3 className="section-header-title">
            <Tv className="h-4 w-4 text-indigo-500" /> Classroom Recording Studio
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.5, marginBottom: '16px' }}>
            Record a class with your camera and microphone, follow live captions in supported browsers, or publish a quiz to enrolled students.
          </p>
          <button
            onClick={() => setActiveTab('record')}
            className="faculty-action-btn-styled"
            style={{ width: '100%', justifyContent: 'center' }}
          >
            Open Lecture Studio →
          </button>
        </div>
      </div>
    </div>
  );
}

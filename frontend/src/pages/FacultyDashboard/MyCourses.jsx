import { useState } from 'react';
import { X } from 'lucide-react';
import api from '../../services/api';

const MyCourses = ({
  courses,
  setCourses,
  setLibSearch,
  setActiveTab,
  triggerToast
}) => {
  const [managingCourse, setManagingCourse] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleUpdateCourse = async () => {
    if (!managingCourse.name) {
      triggerToast("Course Name is required", "error");
      return;
    }
    setIsSubmitting(true);
    try {
      await api.updateFacultyCourse(managingCourse.id, {
        name: managingCourse.name,
        schedule: managingCourse.schedule,
        semester: managingCourse.semester
      });
      
      // Update local state
      setCourses(courses.map(c => c.id === managingCourse.id ? {
        ...c, 
        name: managingCourse.name,
        schedule: managingCourse.schedule,
        semester: managingCourse.semester
      } : c));
      
      triggerToast("Course settings saved successfully!", "success");
      setManagingCourse(null);
    } catch (err) {
      console.error(err);
      triggerToast("Failed to update course: " + err.message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="view-fade-in">
      <div className="courses-grid-cards">
        {courses.map((course, idx) => (
          <div key={idx} className="course-fancy-card">
            <div className={`course-fancy-header bg-gradient-to-br ${course.bgGradient}`}>
              <span style={{ backgroundColor: 'rgba(255,255,255,0.2)', fontSize: '10px', fontWeight: '700', padding: '2px 8px', borderRadius: '4px', display: 'inline-block', marginBottom: '8px' }}>
                {course.code}
              </span>
              <h3 style={{ fontSize: '16px', fontWeight: '700', margin: 0 }}>{course.name}</h3>
              <span style={{ fontSize: '12px', display: 'block', color: 'rgba(255,255,255,0.8)', marginTop: '4px' }}>
                {course.studentsCount} Students Enrolled
              </span>
            </div>

            <div className="course-fancy-body">
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: '600', marginBottom: '4px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Syllabus Completion</span>
                  <span style={{ color: 'var(--text)' }}>{course.progress}%</span>
                </div>
                <div className="fancy-progress-bar-container">
                  <div className="fancy-progress-bar-fill" style={{ width: `${course.progress}%`, backgroundColor: '#4F46E5' }} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button 
                  onClick={() => {
                    setLibSearch(course.code);
                    setActiveTab('library');
                    triggerToast(`Displaying documents for ${course.name}`);
                  }}
                  style={{ flex: 1, backgroundColor: '#F1F5F9', border: '1px solid #E2E8F0', padding: '8px', fontSize: '12px', fontWeight: '600', borderRadius: '6px', cursor: 'pointer', color: 'var(--text)' }}
                >
                  Course Files
                </button>
                <button 
                  onClick={() => setManagingCourse(course)}
                  className="faculty-action-btn-styled"
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  Manage Course
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Floating manage course form */}
      {managingCourse && (
        <div className="mobile-scroll-dialog" style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.4)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 2000
        }}>
          <div className="gorgeous-card" style={{ width: '100%', maxWidth: '400px', backgroundColor: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '12px', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontWeight: '700', fontSize: '16px' }}>Manage Course: {managingCourse.code}</h3>
              <button 
                onClick={() => setManagingCourse(null)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>Course Name</label>
                <input
                  type="text"
                  readOnly={Boolean(managingCourse.classKey)}
                  value={managingCourse.name}
                  onChange={(e) => setManagingCourse({...managingCourse, name: e.target.value})}
                  style={{ width: '100%', height: '38px', borderRadius: '6px', border: '1px solid var(--border)', padding: '0 10px', outline: 'none' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>Schedule / Timings</label>
                <input
                  type="text"
                  placeholder="e.g. Mon/Wed 10:00 AM"
                  value={managingCourse.schedule || ''}
                  onChange={(e) => setManagingCourse({...managingCourse, schedule: e.target.value})}
                  style={{ width: '100%', height: '38px', borderRadius: '6px', border: '1px solid var(--border)', padding: '0 10px', outline: 'none' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>Semester</label>
                <input
                  type="text"
                  placeholder="e.g. Fall 2026"
                  readOnly={Boolean(managingCourse.classKey)}
                  value={managingCourse.semester || ''}
                  onChange={(e) => setManagingCourse({...managingCourse, semester: e.target.value})}
                  style={{ width: '100%', height: '38px', borderRadius: '6px', border: '1px solid var(--border)', padding: '0 10px', outline: 'none' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button 
                  onClick={() => setManagingCourse(null)}
                  disabled={isSubmitting}
                  style={{ backgroundColor: '#F1F5F9', border: '1px solid #E2E8F0', padding: '8px 16px', borderRadius: '6px', fontSize: '13px', fontWeight: '600', cursor: 'pointer', color: 'var(--text)' }}
                >
                  Cancel
                </button>
                <button 
                  onClick={handleUpdateCourse}
                  disabled={isSubmitting}
                  className="faculty-action-btn-styled"
                >
                  {isSubmitting ? "Saving..." : "Save Settings"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyCourses;

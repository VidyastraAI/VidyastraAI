import { useEffect, useState } from 'react';
import { Check, Play, Clock, Sparkles, Download, X } from 'lucide-react';
import api, { mediaUrl } from '../../services/api';

const LectureLibrary = ({
  lectureFilter,
  setLectureFilter,
  lectureSearch,
  setLectureSearch,
  lectures,
  toggleLectureWatched,
  openLectureNotes
}) => {
  const [activeVideo, setActiveVideo] = useState(null);
  const [videoMaterials, setVideoMaterials] = useState(null);
  const [materialsLoading, setMaterialsLoading] = useState(false);
  const [materialsError, setMaterialsError] = useState('');

  const categories = ['All', ...Array.from(new Set(lectures.map(l => l.subject).filter(Boolean)))];
  if (lectureFilter !== 'All' && !categories.includes(lectureFilter)) categories.push(lectureFilter);
  const activeFilter = lectureFilter;

  useEffect(() => {
    if (!activeVideo?.hasAI) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setMaterialsLoading(true);
      setMaterialsError('');
      setVideoMaterials(null);
      try {
        const data = await api.getAIMaterials(activeVideo.id);
        if (!cancelled) setVideoMaterials(data);
      } catch (err) {
        if (!cancelled) setMaterialsError(err.message || 'Could not load AI notes.');
      } finally {
        if (!cancelled) setMaterialsLoading(false);
      }
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeVideo]);

  const closeVideoModal = () => {
    setActiveVideo(null);
    setVideoMaterials(null);
    setMaterialsError('');
    setMaterialsLoading(false);
  };


  const downloadNotes = (title, text) => {
    const file = new Blob([`# ${title}\n\n${text || ''}\n`], { type: 'text/markdown' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_notes.md`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="view-fade-in">
      <style>{`
        .video-modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(15, 23, 42, 0.8);
          backdrop-filter: blur(12px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 9999;
          animation: modalFadeIn 0.25s ease-out;
        }
        .video-modal-container {
          background: white;
          border-radius: 20px;
          width: 92%;
          max-width: 900px;
          max-height: 92vh;
          display: flex;
          flex-direction: column;
          box-shadow: 0 25px 60px -15px rgba(0, 0, 0, 0.4);
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.15);
          animation: modalSlideUp 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        .video-modal-header {
          padding: 20px 24px;
          background: #F8FAFC;
          border-bottom: 1px solid #E2E8F0;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .video-modal-title {
          font-size: 18px;
          font-weight: 800;
          color: #0F172A;
          font-family: var(--heading-font);
        }
        .video-close-btn {
          background: none;
          border: none;
          color: #64748B;
          cursor: pointer;
          padding: 6px;
          border-radius: 50%;
          transition: all 0.2s;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .video-close-btn:hover {
          background: #E2E8F0;
          color: #0F172A;
          transform: rotate(90deg);
        }
        .video-player-wrapper {
          background: #000;
          aspect-ratio: 16 / 9;
          width: 100%;
          max-height: 45vh;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .video-player-element {
          width: 100%;
          height: 100%;
          outline: none;
        }
        .video-modal-body {
          padding: 24px;
          background: white;
          overflow-y: auto;
        }
        .video-desc-title {
          font-size: 14px;
          font-weight: 700;
          text-transform: uppercase;
          color: var(--primary);
          margin-bottom: 8px;
          letter-spacing: 0.5px;
        }
        .video-desc-text {
          font-size: 15px;
          color: #334155;
          line-height: 1.6;
        }
        @keyframes modalFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes modalSlideUp {
          from { transform: translateY(20px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
      `}</style>

      {/* Filter and Search Bar Row */}
      <div className="gorgeous-card" style={{ marginBottom: '24px', padding: '16px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', justifyContent: 'space-between', alignItems: 'center' }}>
          {/* Category Filter Pills */}
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setLectureFilter(cat)}
                style={{
                  padding: '6px 14px',
                  borderRadius: '9999px',
                  fontSize: '12px',
                  fontWeight: '600',
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: activeFilter === cat ? 'var(--primary)' : '#EEF2FF',
                  color: activeFilter === cat ? 'white' : 'var(--primary)',
                  transition: 'all var(--transition-fast)'
                }}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Search input field */}
          <input
            type="text"
            placeholder="Search lecture topic..."
            value={lectureSearch}
            onChange={(e) => setLectureSearch(e.target.value)}
            style={{
              height: '36px',
              borderRadius: '8px',
              border: '1px solid var(--border)',
              padding: '0 12px',
              fontSize: '13px',
              outline: 'none',
              width: '260px'
            }}
          />
        </div>
      </div>

      {/* Lecture Archive Listing Table */}
      <div className="gorgeous-card">
        <div className="fancy-table-container mobile-cards-table">
          <table className="fancy-table" role="table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Lecture Topic</th>
                <th>Course</th>
                <th>Instructor</th>
                <th>Duration</th>
                <th>Uploaded Date</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {lectures
                .filter(l => activeFilter === 'All' || l.subject === activeFilter)
                .filter(l => l.topic.toLowerCase().includes(lectureSearch.toLowerCase()))
                .map((lecture) => (
                  <tr key={lecture.id}>
                    <td data-label="Watched">
                      <button 
                        onClick={() => toggleLectureWatched(lecture.id)}
                        title={lecture.watched ? 'Mark as Not Watched' : 'Mark as Watched'}
                        style={{
                          borderRadius: '50%',
                          width: '30px',
                          height: '30px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          border: 'none',
                          cursor: 'pointer',
                          transition: 'all var(--transition-fast)',
                          backgroundColor: lecture.watched ? '#D1FAE5' : '#F1F5F9',
                          color: lecture.watched ? '#059669' : '#94A3B8'
                        }}
                      >
                        {lecture.watched ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#94A3B8' }} />
                        )}
                      </button>
                    </td>
                    <td data-label="Lecture" data-mobile-primary="true">
                      <span style={{ fontWeight: '600', color: lecture.watched ? 'var(--text-muted)' : 'var(--text)' }}>
                        {lecture.topic}
                      </span>
                    </td>
                    <td data-label="Course">
                      <span style={{ display: 'inline-block', fontSize: '11px', fontWeight: '700', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#EFF6FF', color: 'var(--primary)' }}>
                        {lecture.subject}
                      </span>
                    </td>
                    <td data-label="Instructor">
                      <span style={{ fontSize: '13px', color: 'var(--text)', fontWeight: '500' }}>
                        {lecture.facultyName}
                      </span>
                    </td>
                    <td data-label="Duration">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--text-muted)' }}>
                        <Clock className="h-3.5 w-3.5" /> {lecture.duration}
                      </span>
                    </td>
                    <td data-label="Uploaded">
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{lecture.date}</span>
                    </td>
                    <td data-label="Actions" data-mobile-action="true" style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {lecture.hasAI && openLectureNotes && (
                          <button
                            onClick={() => openLectureNotes(lecture.id)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '6px 12px',
                              borderRadius: '8px',
                              backgroundColor: '#F5F3FF',
                              color: '#6D28D9',
                              fontWeight: '700',
                              fontSize: '12px',
                              border: '1px solid #DDD6FE',
                              cursor: 'pointer'
                            }}
                          >
                            <Sparkles className="h-3.5 w-3.5" /> AI Notes
                          </button>
                        )}
                        {lecture.resourceUrl && lecture.resourceType !== 'VIDEO' ? (
                          <a className="btn btn-default" href={mediaUrl(lecture.resourceUrl)}
                            target="_blank" rel="noopener noreferrer">Open material</a>
                        ) : lecture.resourceUrl ? (
                          <button
                            onClick={() => setActiveVideo(lecture)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '6px 14px',
                              borderRadius: '8px',
                              backgroundColor: '#4F46E5',
                              color: 'white',
                              fontWeight: '700',
                              fontSize: '12px',
                              border: 'none',
                              cursor: 'pointer',
                              boxShadow: '0 4px 12px rgba(79, 70, 229, 0.2)',
                              transition: 'all 0.2s'
                            }}
                          >
                            <Play className="h-3.5 w-3.5 fill-current" /> Watch Lecture
                          </button>
                        ) : (
                          <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                            No video
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Video Player Modal */}
      {activeVideo && (
        <div className="video-modal-overlay" onClick={closeVideoModal}>
          <div className="video-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="video-modal-header">
              <span className="video-modal-title">Watching: {activeVideo.topic}</span>
              <button className="video-close-btn" onClick={closeVideoModal}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="video-player-wrapper">
              <video 
                className="video-player-element" 
                controls 
                autoPlay 
                src={mediaUrl(activeVideo.resourceUrl)}
              >
                Your browser does not support the video tag.
              </video>
            </div>
            <div className="video-modal-body">
              <div className="video-desc-title">Lecture Details</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div className="video-desc-text">
                    <strong>Course:</strong> {activeVideo.subject}
                  </div>
                  <div className="video-desc-text">
                    <strong>Instructor:</strong> {activeVideo.facultyName}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {activeVideo.hasAI && openLectureNotes && (
                    <button
                      onClick={() => {
                        const lectureId = activeVideo.id;
                        closeVideoModal();
                        openLectureNotes(lectureId);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 14px',
                        borderRadius: '8px',
                        backgroundColor: '#F5F3FF',
                        color: '#6D28D9',
                        fontWeight: '700',
                        fontSize: '13px',
                        border: '1px solid #DDD6FE',
                        cursor: 'pointer'
                      }}
                    >
                      <Sparkles className="h-4 w-4" /> Open Full Study Hub
                    </button>
                  )}
                  <button
                    onClick={() => {
                      toggleLectureWatched(activeVideo.id);
                      setActiveVideo(prev => ({ ...prev, watched: !prev.watched }));
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px 16px',
                      borderRadius: '8px',
                      backgroundColor: activeVideo.watched ? '#D1FAE5' : '#F1F5F9',
                      color: activeVideo.watched ? '#059669' : '#64748B',
                      fontWeight: '700',
                      fontSize: '13px',
                      border: 'none',
                      cursor: 'pointer',
                      transition: 'all 0.2s'
                    }}
                  >
                    <Check className="h-4 w-4" /> {activeVideo.watched ? 'Completed' : 'Mark Completed'}
                  </button>
                </div>
              </div>

              {activeVideo.hasAI && (
                <div style={{ marginTop: '20px', borderTop: '1px solid var(--border)', paddingTop: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                    <div className="video-desc-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Sparkles className="h-4 w-4" /> Automatic Lecture Notes
                    </div>
                    {videoMaterials?.notes && (
                      <button
                        type="button"
                        onClick={() => downloadNotes(activeVideo.topic, videoMaterials.notes)}
                        className="btn-join-class"
                        style={{ padding: '6px 12px', fontSize: '12px' }}
                      >
                        <Download className="h-3.5 w-3.5" /> Download Notes
                      </button>
                    )}
                  </div>
                  {materialsLoading && <p role="status">Loading AI-generated notes…</p>}
                  {materialsError && <p role="alert" style={{ color: 'var(--danger)' }}>{materialsError}</p>}
                  {videoMaterials?.notes && (
                    <div style={{ backgroundColor: '#F8FAFC', border: '1px solid var(--border)', borderRadius: '8px', padding: '14px', maxHeight: '220px', overflowY: 'auto', whiteSpace: 'pre-wrap', fontSize: '13.5px', lineHeight: 1.6 }}>
                      {videoMaterials.notes}
                    </div>
                  )}
                  {Array.isArray(videoMaterials?.ocr) && videoMaterials.ocr.length > 0 && (
                    <details style={{ marginTop: '10px' }}>
                      <summary style={{ cursor: 'pointer', fontSize: '13px', fontWeight: 700, color: 'var(--primary)' }}>
                        Slide OCR Text ({videoMaterials.ocr.length} keyframes)
                      </summary>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                        {videoMaterials.ocr.map((frame, idx) => (
                          <div key={idx} style={{ backgroundColor: '#F8FAFC', border: '1px solid var(--border)', borderRadius: '6px', padding: '10px', fontSize: '12.5px' }}>
                            <strong>{frame.image} ({frame.content_type})</strong>
                            {frame.ocr_text && <p style={{ whiteSpace: 'pre-wrap', margin: '4px 0 0' }}>{frame.ocr_text}</p>}
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LectureLibrary;

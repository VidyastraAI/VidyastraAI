import { useState } from 'react';
import { Download, Sparkles, X } from 'lucide-react';
import api, { mediaUrl } from '../../services/api';

const ContentLibrary = ({
  libSearch,
  setLibSearch,
  libraryResources,
  togglePublishStatus,
  requestReview,
  deleteLibraryResource
}) => {
  const [activeVideo, setActiveVideo] = useState(null);
  const [notesModalResource, setNotesModalResource] = useState(null);
  const [materials, setMaterials] = useState(null);
  const [materialsLoading, setMaterialsLoading] = useState(false);
  const [materialsError, setMaterialsError] = useState('');

  const openNotesPreview = async (resource) => {
    setNotesModalResource(resource);
    setMaterials(null);
    setMaterialsError('');
    setMaterialsLoading(true);
    try {
      setMaterials(await api.getAIMaterials(resource.id));
    } catch (err) {
      setMaterialsError(err.message || 'Could not load AI notes.');
    } finally {
      setMaterialsLoading(false);
    }
  };

  const downloadMarkdownNotes = (title, text) => {
    const file = new Blob([`# ${title}\n\n${text || ''}\n`], { type: 'text/markdown' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_ai_notes.md`;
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
          max-width: 850px;
          max-height: 90vh;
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
          display: flex;
          align-items: center;
          justify-content: center;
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

      {/* Toolbar */}
      <div className="gorgeous-card" style={{ marginBottom: '24px', padding: '16px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontWeight: '700', fontSize: '15px' }}>Course Resource Archive</h3>
          
          <input
            type="text"
            placeholder="Search documents..."
            value={libSearch}
            onChange={(e) => setLibSearch(e.target.value)}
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

      {/* Resources Table */}
      <div className="gorgeous-card">
        <div className="fancy-table-container mobile-cards-table">
          <table className="fancy-table" role="table">
            <thead>
              <tr>
                <th>Resource Name</th>
                <th>Subject</th>
                <th>Uploaded Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {libraryResources
                .filter(res => res.title.toLowerCase().includes(libSearch.toLowerCase()) || res.subject.toLowerCase().includes(libSearch.toLowerCase()))
                .map((res) => (
                  <tr key={res.id}>
                    <td data-label="Resource" data-mobile-primary="true">
                      <span style={{ fontWeight: '700' }}>{res.title}</span>
                    </td>
                    <td data-label="Subject">{res.subject}</td>
                    <td data-label="Uploaded">{res.date}</td>
                    <td data-label="Status">
                      <span style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        backgroundColor: res.status === 'Published' ? '#D1FAE5' : '#F1F5F9',
                        color: res.status === 'Published' ? '#059669' : '#64748B'
                      }}>
                        {res.moderationStatus === 'Pending' && res.resourceType !== 'VIDEO' ? 'Awaiting review' : res.moderationStatus === 'Rejected' ? 'Review rejected' : res.status}
                      </span>
                    </td>
                    <td data-label="Actions" data-mobile-action="true">
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {res.resourceType === 'VIDEO' && res.resourceUrl && (
                          <button
                            onClick={() => setActiveVideo(res)}
                            style={{ border: 'none', backgroundColor: '#EFF6FF', color: 'var(--primary)', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}
                          >
                            Watch
                          </button>
                        )}
                        {res.hasAI && (
                          <button
                            onClick={() => openNotesPreview(res)}
                            style={{ border: 'none', backgroundColor: '#F5F3FF', color: '#6D28D9', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                          >
                            <Sparkles size={12} /> AI Notes & OCR
                          </button>
                        )}
                        {res.resourceType !== 'VIDEO' && res.resourceUrl && (
                          <a className="btn btn-default" href={mediaUrl(res.resourceUrl)}
                            target="_blank" rel="noopener noreferrer">Open material</a>
                        )}
                        {res.resourceType !== 'VIDEO' && res.moderationStatus !== 'Pending' && (
                          <button className="btn btn-default" onClick={() => requestReview(res.id)}>Submit for review</button>
                        )}
                        <button disabled={res.moderationStatus === 'Rejected' || (res.resourceType !== 'VIDEO' && res.moderationStatus === 'Pending')}
                          onClick={() => togglePublishStatus(res.id)}
                          style={{ border: 'none', backgroundColor: '#EEF2FF', color: 'var(--primary)', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}
                        >
                          {res.status === 'Published' ? 'Unpublish' : 'Publish'}
                        </button>
                        <button 
                          onClick={() => deleteLibraryResource(res.id)}
                          style={{ border: 'none', backgroundColor: '#FEF2F2', color: '#EF4444', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}
                        >
                          Delete
                        </button>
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
        <div className="video-modal-overlay" onClick={() => setActiveVideo(null)}>
          <div className="video-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="video-modal-header">
              <span className="video-modal-title">Watching: {activeVideo.title}</span>
              <button className="video-close-btn" onClick={() => setActiveVideo(null)}>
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
            <div className="video-modal-body" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <div>
                <div className="video-desc-title">Lecture Details</div>
                <div className="video-desc-text">
                  <strong>Course:</strong> {activeVideo.subject}
                </div>
              </div>
              {activeVideo.hasAI && (
                <button
                  onClick={() => {
                    const target = activeVideo;
                    setActiveVideo(null);
                    void openNotesPreview(target);
                  }}
                  className="faculty-action-btn-styled"
                >
                  <Sparkles size={14} /> View Generated AI Notes & OCR
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AI Notes & OCR Modal */}
      {notesModalResource && (
        <div className="video-modal-overlay" onClick={() => setNotesModalResource(null)}>
          <div className="video-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="video-modal-header">
              <span className="video-modal-title">AI Notes & Slide OCR: {notesModalResource.title}</span>
              <button className="video-close-btn" onClick={() => setNotesModalResource(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="video-modal-body">
              {materialsLoading && <p role="status">Loading AI study notes and OCR output…</p>}
              {materialsError && <p role="alert" style={{ color: 'var(--danger)' }}>{materialsError}</p>}
              {materials && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {materials.notes ? (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                        <div className="video-desc-title" style={{ margin: 0 }}>Automatic Study Notes</div>
                        <button
                          type="button"
                          className="faculty-action-btn-styled"
                          onClick={() => downloadMarkdownNotes(notesModalResource.title, materials.notes)}
                        >
                          <Download size={14} /> Download Notes
                        </button>
                      </div>
                      <div style={{ backgroundColor: '#F8FAFC', border: '1px solid var(--border)', borderRadius: '8px', padding: '16px', whiteSpace: 'pre-wrap', lineHeight: 1.6, fontSize: '14px' }}>
                        {materials.notes}
                      </div>
                    </div>
                  ) : (
                    <p>No notes generated for this lecture.</p>
                  )}

                  {Array.isArray(materials.ocr) && materials.ocr.length > 0 && (
                    <details>
                      <summary style={{ cursor: 'pointer', fontWeight: 700, color: 'var(--primary)' }}>
                        Extracted Slide OCR & Vision Analysis ({materials.ocr.length} frames)
                      </summary>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
                        {materials.ocr.map((frame, idx) => (
                          <div key={idx} style={{ backgroundColor: '#F8FAFC', border: '1px solid var(--border)', borderRadius: '8px', padding: '12px', fontSize: '13px' }}>
                            <strong>{frame.image} ({frame.content_type})</strong>
                            {frame.ocr_text && <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}><strong>OCR:</strong> {frame.ocr_text}</p>}
                            {frame.analysis && <p style={{ margin: '4px 0 0', color: '#475569' }}><strong>Summary:</strong> {frame.analysis}</p>}
                          </div>
                        ))}
                      </div>
                    </details>
                  )}

                  {materials.transcript && (
                    <details>
                      <summary style={{ cursor: 'pointer', fontWeight: 700, color: 'var(--primary)' }}>
                        Spoken Transcript
                      </summary>
                      <p style={{ whiteSpace: 'pre-wrap', fontSize: '13px', marginTop: '8px', backgroundColor: '#F8FAFC', padding: '12px', borderRadius: '8px' }}>
                        {materials.transcript}
                      </p>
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

export default ContentLibrary;

import { ShieldCheck } from 'lucide-react';
import { mediaUrl } from '../../services/api';

const ContentModeration = ({
  moderationQueue,
  handleApproveResource,
  handleRejectResource
}) => {
  return (
    <div className="animate-fade-in">
      <div className="section-header-title">
        <ShieldCheck className="h-5 w-5 text-indigo-600" />
        <span>Pending Syllabus Material Moderation</span>
      </div>

      <div className="premium-table-container mobile-cards-table">
        <table className="premium-table" role="table">
          <thead>
            <tr>
              <th>Material Resource Name</th>
              <th>Resource Type</th>
              <th>Course Target</th>
              <th>Uploaded By</th>
              <th>Date Submitted</th>
              <th>File Size</th>
              <th style={{ textAlign: 'right' }}>Moderation Actions</th>
            </tr>
          </thead>
          <tbody>
            {moderationQueue.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '48px' }}>
                  <div style={{ color: '#10B981', fontSize: '24px', marginBottom: '8px' }}>✓</div>
                  <strong style={{ color: 'var(--text)' }}>Review queue is empty</strong>
                  <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)', fontSize: '13px' }}>
                    No classroom syllabus materials are waiting in the staging queue.
                  </p>
                </td>
              </tr>
            ) : (
              moderationQueue.map((item) => (
                <tr key={item._id || item.id}>
                  <td data-label="Material" data-mobile-primary="true">
                    {item.resourceUrl ? <a href={mediaUrl(item.resourceUrl)} target="_blank" rel="noreferrer">{item.title}</a> : <strong>{item.title}</strong>}
                  </td>
                  <td data-label="Type">
                    <span style={{ fontSize: '12px', padding: '2px 6px', borderRadius: '4px', backgroundColor: '#F8FAFC', border: '1px solid var(--border)' }}>
                      {item.type}
                    </span>
                  </td>
                  <td data-label="Course"><strong style={{ color: 'var(--primary)' }}>{item.course}</strong></td>
                  <td data-label="Uploaded by">{item.submittedBy}</td>
                  <td data-label="Submitted">{item.date ? new Date(item.date).toLocaleDateString() : ''}</td>
                  <td data-label="File size" style={{ color: 'var(--text-muted)' }}>{item.size}</td>
                  <td data-label="Actions" data-mobile-action="true" style={{ textAlign: 'right' }}>
                    <button 
                      className="btn-primary-rect" 
                      style={{ padding: '6px 12px', fontSize: '12px', backgroundColor: '#10B981' }}
                      onClick={() => handleApproveResource(item._id || item.id, item.title)}
                    >
                      Approve
                    </button>
                    <button 
                      className="btn-primary-rect" 
                      style={{ padding: '6px 12px', fontSize: '12px', backgroundColor: '#EF4444', marginLeft: '8px' }}
                      onClick={() => handleRejectResource(item._id || item.id, item.title)}
                    >
                      Reject
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ContentModeration;

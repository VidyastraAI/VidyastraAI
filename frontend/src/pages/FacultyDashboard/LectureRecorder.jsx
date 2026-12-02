import AdditionalSections from './AdditionalSections';
import { useEffect, useRef, useState } from 'react';
import api from '../../services/api';
import { BookOpenCheck, Camera, Download, Settings, Sparkles, Upload } from 'lucide-react';

export default function LectureRecorder({
  recCourse,
  setRecCourse,
  recTopic,
  setRecTopic,
  recCamera, setRecCamera, cameras,
  recQuality,
  setRecQuality,
  recMic,
  setRecMic,
  isRecording,
  recordingSeconds,
  formatRecTime,
  cameraStream,
  recordedFile,
  startRecording,
  stopRecording,
  liveTranscriptFeed = [],
  phase, recordingError, microphones, captionStatus, captionsSupported, startCaptions,
  courses = [],
  handleUploadVideo,
  uploading,
  handlePushLiveQuiz,
  pushingLiveQuiz,
  liveQuizPushed,
  quizError
}) {
  const [additional, setAdditional] = useState([]);
  const [file, setFile] = useState(null);
  const [notes, setNotes] = useState('');
  const [draftLoading, setDraftLoading] = useState(false);
  const [draftError, setDraftError] = useState('');
  const draftLectureNotes = async () => {
    setDraftLoading(true);
    setDraftError('');
    try {
      const result = await api.generateLiveTranscript(recTopic.trim());
      if (!result.paragraphs?.length) throw new Error('No teaching notes were returned.');
      setNotes(result.paragraphs.join('\n\n').slice(0, 12000));
    } catch (err) { setDraftError(err.message); }
    finally { setDraftLoading(false); }
  };
  const videoPreviewRef = useRef(null);

  useEffect(() => {
    const videoEl = videoPreviewRef.current;
    if (!videoEl) return;
    if (cameraStream) {
      videoEl.srcObject = cameraStream;
    } else {
      videoEl.srcObject = null;
    }
  }, [cameraStream]);

  const canSubmit = courses.some(course => course.code === recCourse) && Boolean(recTopic.trim());
  const busy = uploading || pushingLiveQuiz || phase !== 'idle';
  const activeUploadFile = file || recordedFile;

  const copyTranscriptToQuiz = () => {
    if (!liveTranscriptFeed.length) return;
    setNotes(liveTranscriptFeed.join('\n\n'));
  };

  const downloadRecordedVideo = () => {
    if (!recordedFile) return;
    const url = URL.createObjectURL(recordedFile);
    const link = document.createElement('a');
    link.href = url;
    link.download = recordedFile.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="view-fade-in">
      <div className="dashboard-main-grid" style={{ marginBottom: '20px' }}>
        {/* Camera / Recording Studio */}
        <div className="gorgeous-card">
          <h3 className="section-header-title">
            <Camera className="h-4 w-4 text-indigo-500" /> Classroom Video Recorder
          </h3>

          <div className="camera-simulation-preview">
            {isRecording && (
              <div className="camera-active-signal" style={{ zIndex: 2 }}>
                <div className="record-dot-blinking" />
                <span>REC: {formatRecTime(recordingSeconds)}</span>
              </div>
            )}

            {cameraStream ? (
              <video
                ref={videoPreviewRef}
                autoPlay
                muted
                playsInline
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <>
                <Camera className="h-16 w-16 text-slate-700" />
                <span style={{ fontSize: '13px', color: '#94A3B8', marginTop: '12px', fontWeight: '600', textAlign: 'center', padding: '0 16px' }}>
                  Start recording to capture your camera and selected microphone.
                </span>
              </>
            )}
          </div>

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap', marginBottom: isRecording || recordedFile ? '16px' : '0' }}>
            {isRecording ? (
              <button
                type="button"
                onClick={stopRecording}
                className="faculty-action-btn-styled"
                style={{ background: 'linear-gradient(135deg, #EF4444 0%, #DC2626 100%)' }}
              >
                Stop Recording
              </button>
            ) : (
              <button
                type="button"
                onClick={startRecording}
                disabled={busy || !canSubmit}
                className="faculty-action-btn-styled"
              >
                {phase === 'starting' ? 'Waiting for camera…' : phase === 'stopping' ? 'Saving recording…' : 'Start Recording'}
              </button>
            )}

            {recordedFile && !isRecording && (
              <button
                type="button"
                onClick={downloadRecordedVideo}
                className="btn btn-default"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Download size={14} /> Download Recording
              </button>
            )}
          </div>

          {recordingError && <p role="alert">{recordingError}</p>}
          {/* Live Speech-to-Text Feed */}
          {(isRecording || liveTranscriptFeed.length > 0) && (
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: '16px', marginTop: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
                <h4 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Sparkles className="h-4 w-4 text-indigo-500" />
                  Live Speech-to-Text Transcript
                </h4>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-default"
                    disabled={!isRecording || !captionsSupported || recMic === 'Muted' || captionStatus === 'Listening…'}
                    onClick={startCaptions}
                    style={{ fontSize: '12px', padding: '4px 10px' }}
                  >
                    Enable live captions
                  </button>
                  {liveTranscriptFeed.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-default"
                      onClick={copyTranscriptToQuiz}
                      style={{ fontSize: '12px', padding: '4px 10px' }}
                    >
                      Use for Quiz →
                    </button>
                  )}
                </div>
              </div>

              <div
                style={{
                  height: '130px',
                  overflowY: 'auto',
                  backgroundColor: '#F8FAFC',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  padding: '12px',
                  fontSize: '13px',
                  lineHeight: '1.5',
                  color: '#334155'
                }}
              >
                {liveTranscriptFeed.length > 0 ? (
                  liveTranscriptFeed.map((para, idx) => (
                    <p key={idx} style={{ margin: '0 0 8px 0' }}>{para}</p>
                  ))
                ) : (
                  <span style={{ color: 'var(--text-muted)' }}>
                    {captionStatus || (captionsSupported ? 'Enable live captions to transcribe microphone input using your browser. You can also upload the recording for transcription.' : 'Upload your recording to transcribe its audio in the processing center.')}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Stream Settings */}
        <div className="gorgeous-card">
          <h3 className="section-header-title">
            <Settings className="h-4 w-4 text-indigo-500" /> Stream & Lecture Settings
          </h3>
          {courses.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label htmlFor="lecture-course">Course</label>
                <select
                  id="lecture-course"
                  className="form-control"
                  value={recCourse}
                  disabled={busy}
                  onChange={event => { setRecCourse(event.target.value); setAdditional([]); }}
                >
                  <option value="">Select a course</option>
                  {courses.map(course => (
                    <option key={course.code} value={course.code}>{course.code} · {course.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label htmlFor="lecture-topic">Lecture Topic *</label>
                <input
                  id="lecture-topic"
                  className="form-control"
                  placeholder="e.g. Graph Algorithms: BFS & DFS"
                  value={recTopic}
                  maxLength={200}
                  disabled={busy}
                  onChange={event => setRecTopic(event.target.value)}
                />
              </div>

              <label htmlFor="lecture-camera">Camera</label>
              <select id="lecture-camera" className="form-control" value={recCamera} disabled={isRecording || busy}
                onChange={event => setRecCamera(event.target.value)}>
                <option value="">System default camera</option>
                {cameras.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || 'Camera ' + (index + 1)}</option>)}
              </select>
              <div className="recording-device-fields" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="lecture-quality">Video Quality</label>
                  <select
                    id="lecture-quality"
                    className="form-control"
                    value={recQuality}
                    disabled={isRecording || busy}
                    onChange={event => setRecQuality(event.target.value)}
                  >
                    <option value="480p">SD 480p</option>
                    <option value="720p">HD 720p</option>
                    <option value="1080p">FHD 1080p</option>
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="lecture-mic">Audio Mic Input</label>
                  <select
                    id="lecture-mic"
                    className="form-control"
                    value={recMic}
                    disabled={isRecording || busy}
                    onChange={event => setRecMic(event.target.value)}
                  >
                    <option value="Default Input">System Default Microphone</option>
                    {microphones.map((mic, index) => <option key={mic.deviceId} value={mic.deviceId}>{mic.label || 'Microphone ' + (index + 1)}</option>)}
                    <option value="Muted">Muted (Video Only)</option>
                  </select>
                </div>
              </div>
            </div>
          ) : (
            <p>No courses are assigned to your faculty account.</p>
          )}
        </div>
      </div>

      {/* Upload Video + Publish Course Quiz */}
      <div className="dashboard-main-grid">
        <form
          className="gorgeous-card"
          onSubmit={event => {
            event.preventDefault();
            if (canSubmit && activeUploadFile) void handleUploadVideo(activeUploadFile, recCourse, recTopic, additional);
          }}
        >
          <h3 className="section-header-title"><Upload size={18} /> Upload a Recorded Lecture</h3>
          <div className="form-group">
            <label htmlFor="lecture-file">Video file</label>
            <input
              id="lecture-file"
              type="file"
              accept=".mp4,.mkv,.avi,.mov,.webm"
              disabled={busy}
              onChange={event => setFile(event.target.files[0] ?? null)}
            />
            {recordedFile && !file && (
              <p style={{ fontSize: '12px', color: 'var(--primary)', marginTop: '6px' }}>
                Ready to upload captured recording: <strong>{recordedFile.name}</strong>
              </p>
            )}
          </div>
          <AdditionalSections courses={courses} course={recCourse} selected={additional} change={setAdditional} />
          <button type="submit" className="faculty-action-btn-styled" disabled={!canSubmit || !activeUploadFile || busy}>
            {uploading ? 'Uploading video…' : 'Upload and process'}
          </button>
          {uploading && <p role="status">Uploading your video. Please keep this page open.</p>}
        </form>

        <form
          className="gorgeous-card"
          onSubmit={event => {
            event.preventDefault();
            if (canSubmit && notes.trim()) void handlePushLiveQuiz(notes.trim());
          }}
        >
          <h3 className="section-header-title"><BookOpenCheck size={18} /> Publish a Course Quiz</h3>
          <div className="form-group">
            <label htmlFor="quiz-source">Lecture notes or transcript</label>
            <textarea
              id="quiz-source"
              className="form-control"
              rows={5}
              maxLength={12000}
              value={notes}
              disabled={busy}
              onChange={event => setNotes(event.target.value)}
            />
          </div>
          <button type="button" className="btn btn-default" disabled={!recTopic.trim() || busy || draftLoading} onClick={draftLectureNotes}>
            {draftLoading ? 'Drafting notes…' : 'Draft teaching notes from topic'}
          </button>
          {draftError && <p role="alert">{draftError}</p>}
          <button type="submit" className="faculty-action-btn-styled" disabled={!canSubmit || !notes.trim() || busy || draftLoading}>
            {pushingLiveQuiz ? 'Generating questions…' : 'Generate and publish quiz'}
          </button>
          {pushingLiveQuiz && <p role="status">Generating three questions from your notes. Local generation can take a minute or two.</p>}
          {quizError && <p role="alert">{quizError}</p>}
          {liveQuizPushed && <p role="status">Published to enrolled students.</p>}
        </form>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import api from '../../services/api';

function releaseStream(stream) {
  stream?.getTracks().forEach(track => track.stop());
}

export default function useClassroomRecorder({ course, topic, quality, microphone, camera, studioOpen }) {
  const active = useRef(null);
  const [phase, setPhase] = useState('idle');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [cameraStream, setCameraStream] = useState(null);
  const [recordedFile, setRecordedFile] = useState(null);
  const [error, setError] = useState('');
  const [cameras, setCameras] = useState([]);
  const [microphones, setMicrophones] = useState([]);
  const [liveTranscriptFeed, setLiveTranscriptFeed] = useState([]);
  const [captionStatus, setCaptionStatus] = useState('');
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  useEffect(() => {
    let mounted = true;
    const devices = navigator.mediaDevices;
    const list = async () => {
      try {
        const inputs = await devices?.enumerateDevices?.();
        if (mounted) {
          setMicrophones((inputs || []).filter(d => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default'));
          setCameras((inputs || []).filter(d => d.kind === 'videoinput' && d.deviceId));
        }
      } catch { /* Default input remains selectable without device permission. */ }
    };
    void list();
    devices?.addEventListener('devicechange', list);
    return () => { mounted = false; devices?.removeEventListener('devicechange', list); };
  }, [cameraStream]);

  useEffect(() => () => {
    const session = active.current;
    active.current = null;
    if (!session) return;
    clearInterval(session.timer);
    session.recognition?.abort();
    if (session.recorder?.state === 'recording') session.recorder.stop();
    releaseStream(session.stream);
  }, []);

  useEffect(() => {
    if (!studioOpen) return;
    return () => {
      const session = active.current;
      if (session?.recorder?.state === 'recording') session.recorder.stop();
      else if (session && !session.recorder) {
        active.current = null;
        setPhase('idle');
      }
    };
  }, [studioOpen]);

  const startRecording = async () => {
    if (active.current) return;
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Camera capture needs a supported browser on HTTPS or localhost. You can upload an existing video below.');
      return;
    }
    const session = {};
    active.current = session;
    setPhase('starting');
    try {
      const height = parseInt(quality, 10);
      session.stream = await navigator.mediaDevices.getUserMedia({
        video: { ...(camera ? { deviceId: { exact: camera } } : {}), width: { ideal: Math.round(height * 16 / 9) }, height: { ideal: height } },
        audio: microphone === 'Muted' ? false : microphone === 'Default Input' ? true : { deviceId: { exact: microphone } }
      });
      if (active.current !== session) { releaseStream(session.stream); return; }
      const mimeType = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(type => MediaRecorder.isTypeSupported?.(type));
      const recorder = new MediaRecorder(session.stream, mimeType ? { mimeType } : undefined);
      session.recorder = recorder;
      const chunks = [];
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        clearInterval(session.timer);
        session.recognition?.stop();
        releaseStream(session.stream);
        session.record?.then(record => api.stopLectureRecording(record._id)).catch(() => {
          if (active.current === null) setError('Recording history could not be synchronized. Your captured file can still be uploaded.');
        });
        if (active.current !== session) return;
        active.current = null;
        setCameraStream(null);
        setPhase('idle');
        if (!chunks.length) { setError('The device returned an empty recording. Please try again.'); return; }
        const type = recorder.mimeType || chunks[0].type;
        const extension = type.includes('mp4') ? 'mp4' : 'webm';
        const name = topic.trim().replace(/[^a-z0-9]+/gi, '_') || 'lecture';
        setRecordedFile(new File(chunks, name + '.' + extension, { type }));
      };
      recorder.onerror = () => {
        setError('The camera stopped unexpectedly. Any captured video will be available below.');
        if (recorder.state === 'recording') recorder.stop();
      };
      session.stream.getVideoTracks()[0].onended = () => { if (recorder.state === 'recording') recorder.stop(); };
      recorder.start(1000);
      const began = Date.now();
      session.timer = setInterval(() => setRecordingSeconds(Math.floor((Date.now() - began) / 1000)), 500);
      // Stop waits for the matching history entry even if the user stops immediately.
      session.record = api.startLectureRecording({ course, topic: topic.trim(), quality, microphone: microphone !== 'Muted' });
      session.record.catch(() => { if (active.current === session) setError('Recording locally. Recording history could not be saved.'); });
      setRecordingSeconds(0);
      setLiveTranscriptFeed([]);
      setCaptionStatus('');
      setRecordedFile(null);
      setCameraStream(session.stream);
      setPhase('recording');
    } catch (err) {
      releaseStream(session.stream);
      if (active.current !== session) return;
      active.current = null;
      setPhase('idle');
      setError(err.name === 'NotAllowedError' ? 'Camera or microphone access was denied. Allow access in your browser or upload an existing video.'
        : 'Could not start capture. Check your selected devices and try again. ' + err.message);
    }
  };

  const stopRecording = () => {
    const session = active.current;
    if (session?.recorder?.state === 'recording') {
      setPhase('stopping');
      session.recorder.stop();
    }
  };

  const startCaptions = () => {
    const session = active.current;
    if (!Recognition || !session?.recorder || session.recognition || microphone === 'Muted') return;
    const recognition = new Recognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = navigator.language;
    session.recognition = recognition;
    recognition.onresult = e => {
      if (active.current !== session) return;
      const lines = Array.from(e.results).slice(e.resultIndex).filter(r => r.isFinal).map(r => r[0].transcript.trim()).filter(Boolean);
      setLiveTranscriptFeed(old => [...old, ...lines]);
    };
    recognition.onerror = e => { if (active.current === session) setCaptionStatus('Live captions unavailable (' + e.error + '). Upload the recording for transcription.'); };
    recognition.onend = () => {
      session.recognition = null;
      if (active.current === session) setCaptionStatus(old => old === 'Listening…' ? 'Live captions stopped.' : old);
    };
    try { recognition.start(); setCaptionStatus('Listening…'); }
    catch (err) { session.recognition = null; setCaptionStatus(err.message); }
  };

  return { phase, isRecording: phase === 'recording', recordingSeconds, cameraStream, recordedFile,
    recordingError: error, cameras, microphones, startRecording, stopRecording, liveTranscriptFeed,
    captionStatus, startCaptions, captionsSupported: Boolean(Recognition) };
}

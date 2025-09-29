import { useEffect, useRef, useState } from "react";

function DetectedSpeechPage() {
  const [recording, setRecording] = useState(false);
  const [speech, setSpeech] = useState(false);
  const wsRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);

  const startStreaming = async () => {
    if (recording) return;
    wsRef.current = new WebSocket("ws://localhost:8000/vad/stream");
    wsRef.current.onopen = () => console.log("[WS] open");
    wsRef.current.onclose = () => { setRecording(false); };
    wsRef.current.onerror = (e) => { setRecording(false); };
    wsRef.current.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (typeof data.speech === "boolean") setSpeech(data.speech);
    };
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    streamRef.current = stream;
    mediaRecorderRef.current = new MediaRecorder(stream, { mimeType: "audio/webm" });
    mediaRecorderRef.current.ondataavailable = (e) => {
      if (wsRef.current?.readyState === 1 && e.data?.size > 0) {
        e.data.arrayBuffer().then(buf => wsRef.current.send(buf));
      }
    };
    mediaRecorderRef.current.start(1000); // 1 second chunks
    setRecording(true);
  };

  const stopStreaming = () => {
    try { mediaRecorderRef.current?.stop(); } catch {}
    try { wsRef.current?.close(); } catch {}
    try { streamRef.current?.getTracks().forEach(track => track.stop()); } catch {}
    setRecording(false);
    setSpeech(false);
  };

  useEffect(() => () => stopStreaming(), []);

  return (
    <div>
      <h2>Detected Speech (VAD Demo)</h2>
      <button onClick={recording ? stopStreaming : startStreaming}>
        {recording ? "Stop" : "Start"}
      </button>
      <div style={{marginTop: 20, fontSize: 32, fontWeight: "bold"}}>
        {speech ? "Speaking 🎤" : "Silent 🤫"}
      </div>
    </div>
  );
}

export default DetectedSpeechPage;
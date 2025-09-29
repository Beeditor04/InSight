import { useEffect, useRef, useState } from "react";

function VoiceAgentVideoPage() {
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [answer, setAnswer] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [imageId, setImageId] = useState(null);
  const [canSendAudio, _setCanSendAudio] = useState(true);

  const setCanSendAudio = (v) => {
    canSendAudioRef.current = v;
    _setCanSendAudio(v);
  };

  const wsRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioRef = useRef(null);
  const streamRef = useRef(null);
  const isConnectingRef = useRef(false);
  const canSendAudioRef = useRef(true); // gate used inside ondataavailable

  // Camera
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [streaming, setStreaming] = useState(false);

  const startCamera = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    videoRef.current.srcObject = stream;
    setStreaming(true);
  };

  const captureAndUploadImage = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || video.readyState !== 4) return null;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);

    return new Promise((resolve) => {
      canvas.toBlob(async (blob) => {
        if (!blob) return resolve(null);
        const file = new File([blob], "frame.jpg", { type: "image/jpeg" });
        const formData = new FormData();
        formData.append("image", file);
        const res = await fetch("http://localhost:8000/voice-agent/upload-image", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        setImageId(data.image_id);
        resolve(data.image_id);
      }, "image/jpeg");
    });
  };

  const startStreaming = async () => {
    if (recording) return;

    wsRef.current = new WebSocket("ws://localhost:8000/voice-agent/conversation");
    wsRef.current.onopen = () => {
      console.log("[WS] open");
    };
    wsRef.current.onclose = () => { console.log("[WS] close"); setRecording(false); };
    wsRef.current.onerror = (e) => { console.error("[WS] error", e); setRecording(false); };
    wsRef.current.onmessage = async (event) => {
      const data = JSON.parse(event.data);
      if (data.error) {
        console.error("[WS] backend error:", data.error);
        return;
      }
      if (data.transcript) {
        setTranscript(data.transcript);
      }
      if (data.event === "request_image") {
        // Pause sending and recording during handshake
        setCanSendAudio(false);
        try { mediaRecorderRef.current?.pause(); } catch {}
        const imgId = await captureAndUploadImage();
        if (imgId && wsRef.current?.readyState === 1) {
          wsRef.current.send(JSON.stringify({ image_id: imgId }));
        }
        return;
      }
      if (data.answer) setAnswer(data.answer);
      if (data.audio) {
        const bytes = new Uint8Array(data.audio.match(/.{1,2}/g).map(b => parseInt(b, 16)));
        const url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
        setAudioUrl(url);
        setTimeout(() => { audioRef.current?.play().catch(() => {}); }, 0);
        // Resume audio for next utterance
        try { mediaRecorderRef.current?.resume(); } catch {}
        setCanSendAudio(true);
      }
    };

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    streamRef.current = stream;
    mediaRecorderRef.current = new MediaRecorder(stream, { mimeType: "audio/webm" });
    mediaRecorderRef.current.ondataavailable = (e) => {
      if (wsRef.current?.readyState === 1 && e.data?.size > 0 && canSendAudioRef.current) {
        e.data.arrayBuffer().then(buf => wsRef.current.send(buf));
      }
    };
    mediaRecorderRef.current.start(1000); // 1s chunks
    setRecording(true);
  };

  const stopStreaming = () => {
    try { mediaRecorderRef.current?.stop(); } catch {}
    try { wsRef.current?.close(); } catch {}
    try {
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    } catch {}
    setRecording(false);
    setCanSendAudio(true);
  };

  // Optional: "Q" to toggle start/stop
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.repeat) return;
      if (e.key !== "q" && e.key !== "Q") return;
      const tag = (e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || e.target?.isContentEditable) return;
      if (recording) return stopStreaming();
      if (isConnectingRef.current) return;
      isConnectingRef.current = true;
      Promise.resolve(startStreaming())
        .catch(() => {})
        .finally(() => { isConnectingRef.current = false; });
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [recording]);

  return (
    <div>
      <h2>Voice Agent (Camera)</h2>
      <button onClick={startCamera} disabled={streaming}>Open Camera</button>
      <div style={{ position: "relative", display: "inline-block" }}>
        <video ref={videoRef} autoPlay style={{ width: "300px" }} />
        <canvas ref={canvasRef} style={{ display: "none" }} />
      </div>
      <button
        onClick={recording ? stopStreaming : startStreaming}
        disabled={isConnectingRef.current || !streaming}
      >
        {recording ? "Stop" : "Start"}
      </button>
      <div>
        <h4>Transcript</h4>
        <pre>{transcript}</pre>
      </div>
      <div>
        <h4>Answer</h4>
        <pre>{answer}</pre>
      </div>
      <audio ref={audioRef} src={audioUrl} style={{ display: "none" }} />
    </div>
  );
}

export default VoiceAgentVideoPage;
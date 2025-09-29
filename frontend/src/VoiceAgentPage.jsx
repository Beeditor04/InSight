import { useEffect, useRef, useState } from "react";

function VoiceAgentPage() {
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [answer, setAnswer] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [imageId, setImageId] = useState(null);

  const wsRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioRef = useRef(null);
  const streamRef = useRef(null); // <-- Add this
  const isConnectingRef = useRef(false); // <-- add

  const handleImageChange = async (e) => {
    if (e.target.files && e.target.files[0]) {
      const formData = new FormData();
      formData.append("image", e.target.files[0]);
      const res = await fetch("http://localhost:8000/voice-agent/upload-image", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      setImageId(data.image_id);
    }
  };
  const startStreaming = async () => {
    if (recording) return;

    wsRef.current = new WebSocket("ws://localhost:8000/voice-agent/conversation");
    wsRef.current.onopen = () => {
      console.log("[WS] open");
      // Send image_id as JSON before audio streaming
      if (imageId) {
        wsRef.current.send(JSON.stringify({ image_id: imageId }));
      } else {
        wsRef.current.send(JSON.stringify({}));
      }
    };
    wsRef.current.onclose = () => { console.log("[WS] close"); setRecording(false); };
    wsRef.current.onerror = (e) => { console.error("[WS] error", e); setRecording(false); };
    wsRef.current.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.error) {
        console.error("[WS] backend error:", data.error);
        return;
      }
      if (data.transcript) setTranscript(data.transcript);
      if (data.answer) setAnswer(data.answer);
      if (data.audio) {
        const bytes = new Uint8Array(data.audio.match(/.{1,2}/g).map(b => parseInt(b, 16)));
        const url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
        setAudioUrl(url);
        setTimeout(() => { audioRef.current?.play().catch(() => {}); }, 0);
      }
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
    try {
      // Properly release the microphone
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    } catch {}
    setRecording(false);
  };

  // Keyboard shortcut to start/stop recording
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.repeat) return; // ignore key repeat
      if (e.key !== "q" && e.key !== "Q") return;

      // avoid when typing in inputs/textareas/contentEditable
      const tag = (e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || e.target?.isContentEditable) return;

      if (recording) {
        // Stop
        return stopStreaming();
      }

      // Start (guard against double-connect)
      if (isConnectingRef.current) return;
      isConnectingRef.current = true;
      Promise.resolve(startStreaming())
        .catch(() => {})
        .finally(() => { isConnectingRef.current = false; });
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [recording]); // recording toggle is enough


  return (
    <div>
      <h2>Voice Agent</h2>
      <input type="file" accept="image/*" onChange={handleImageChange} />
      <button
          onClick={recording ? stopStreaming : startStreaming}
          disabled={isConnectingRef.current}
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
      <audio ref={audioRef} src={audioUrl} style={{ display: "none" }} controls />
    </div>
  );
}

export default VoiceAgentPage;
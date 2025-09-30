import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

function Shortcut() {
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState("");
  const navigate = useNavigate();
  const wsRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);

  // Listen for "a" key to activate STT
  useEffect(() => {
    const handler = (e) => {
      if (e.repeat) return;
      if (active || loading) return;
      if (e.key === "a" || e.key === "A") {
        setActive(true);
        startSTT();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
    // eslint-disable-next-line
  }, [active, loading]);

  // STT logic (VAD + Whisper, backend API)
  const startSTT = async () => {
    setLoading(true);
    setResult("");
    try {
      // Get audio stream
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      mediaRecorderRef.current = new MediaRecorder(stream, { mimeType: "audio/webm" });

      let chunks = [];
      let speechStarted = false;
      let silenceFrames = 0;
      const SILENCE_FRAMES = 2;

      // Connect to VAD backend
      wsRef.current = new WebSocket("ws://localhost:8000/vad/stream");
      wsRef.current.binaryType = "arraybuffer";

      wsRef.current.onopen = () => {
        mediaRecorderRef.current.start(500); // 0.5s chunks
      };

      wsRef.current.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.speech) {
          speechStarted = true;
          silenceFrames = 0;
        } else if (speechStarted) {
          silenceFrames += 1;
        }
        // If speech ended
        if (speechStarted && silenceFrames >= SILENCE_FRAMES) {
          mediaRecorderRef.current.stop();
        }
      };

      mediaRecorderRef.current.ondataavailable = (e) => {
        if (wsRef.current?.readyState === 1 && e.data?.size > 0) {
          wsRef.current.send(e.data);
          chunks.push(e.data);
        }
      };

      mediaRecorderRef.current.onstop = async () => {
        wsRef.current.close();
        stream.getTracks().forEach((t) => t.stop());
        // Combine chunks and send to STT backend
        const blob = new Blob(chunks, { type: "audio/webm" });
        const file = new File([blob], "speech.webm", { type: "audio/webm" });
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch("http://localhost:8000/voice-agent/stt", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        const text = (data.text || "").toLowerCase();
        setResult(text);
        setLoading(false);
        setActive(false);

        // Redirect based on result
        if (text.includes("qna") || text.includes("q&a") || text.includes("questioning")) {
          navigate("/voice-agent-video");
        } else if (
          text.includes("detect") ||
          text.includes("passive detection") ||
          text.includes("home")
        ) {
          navigate("/video");
        } else if (text.includes("assign") || text.includes("assign and capture")) {
          navigate("/assign");
        }
      };
    } catch (err) {
      setLoading(false);
      setActive(false);
      setResult("Error: " + err.message);
    }
  };

  // Block UI when loading
  if (loading) {
    return (
      <div style={{
        position: "fixed", left: 0, top: 0, width: "100vw", height: "100vh",
        background: "rgba(0,0,0,0.5)", color: "#fff", zIndex: 9999,
        display: "flex", alignItems: "center", justifyContent: "center"
      }}>
        <h2>Listening... Please speak your command.</h2>
      </div>
    );
  }

  return (
    <div>
      {result && <div>STT Result: <b>{result}</b></div>}
    </div>
  );
}

export default Shortcut;
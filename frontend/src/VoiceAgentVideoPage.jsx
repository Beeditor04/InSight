import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom"; // Add this import

function VoiceAgentVideoPage() {
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [answer, setAnswer] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [imageId, setImageId] = useState(null);
  const [canSendAudio, _setCanSendAudio] = useState(true);
  const navigate = useNavigate();

  // gate used inside ondataavailable (avoids stale closure)
  const canSendAudioRef = useRef(true);
  const setCanSendAudio = (v) => {
    canSendAudioRef.current = v;
    _setCanSendAudio(v);
  };

  const wsRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioRef = useRef(null);
  const streamRef = useRef(null);
  const isConnectingRef = useRef(false);

  // Camera
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [streaming, setStreaming] = useState(false);
  const [showContent, setShowContent] = useState(false);

  // auto open camera
  useEffect(() => {
    const startCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setStreaming(true);
      } catch (err) {
        console.error("Camera error:", err);
      }
    };
    startCamera();
    startStreaming();
    // Optionally clean up camera on unmount
    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        videoRef.current.srcObject.getTracks().forEach(track => track.stop());
      }
    };
  }, [showContent]);

  // auto alert sound
  useEffect(() => {
    const audio = new Audio("/qna_mode_on.wav");
    audio.play().catch(() => {});
    const timer = setTimeout(() => setShowContent(true), 2000); // 1 second delay
    return () => clearTimeout(timer);
  }, []);

  const captureAndUploadImage = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || video.readyState !== 4) return null;

    const targetW = 640;
    const scale = targetW / video.videoWidth;
    canvas.width = targetW;
    canvas.height = Math.round(video.videoHeight * scale);

    const ctx = canvas.getContext("2d");
    // Draw as-is; if you mirror the <video>, mirror here too
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    return new Promise((resolve) => {
      canvas.toBlob(async (blob) => {
        if (!blob) return resolve(null);
        const file = new File([blob], "frame.jpg", { type: "image/jpeg" });
        const formData = new FormData();
        formData.append("image", file);
        try {
          const res = await fetch("http://localhost:8000/voice-agent/upload-image", {
            method: "POST",
            body: formData,
          });
          const data = await res.json();
          setImageId(data.image_id);
          resolve(data.image_id);
        } catch {
          resolve(null);
        }
      }, "image/jpeg");
    });
  };

  const startStreaming = async () => {
    if (recording) return;

    wsRef.current = new WebSocket("ws://localhost:8000/voice-agent/conversation");

    wsRef.current.onopen = () => {
      console.log("[WS] open");
    };

    wsRef.current.onclose = () => {
      console.log("[WS] close");
      setRecording(false);
      setCanSendAudio(true); // ensure STT unblocked on close
    };

    wsRef.current.onerror = (e) => {
      console.error("[WS] error", e);
      setRecording(false);
      setCanSendAudio(true); // ensure STT unblocked on error
    };

    wsRef.current.onmessage = async (event) => {
      const data = JSON.parse(event.data);

      if (data.error) {
        console.error("[WS] backend error:", data.error);
        return;
      }

      if (data.transcript) {
        setTranscript(data.transcript);
        const phrase = data.transcript.toLowerCase();
        if (
          phrase.includes("exit qna mode") ||
          phrase.includes("exit questioning mode") ||
          phrase.includes("exit this mode") ||
          phrase.includes("passive detection") ||
          phrase.includes("exit q&a mode") ||
          phrase.includes("stop this mode") ||
          phrase.includes("goodbye") ||
          phrase.includes("bye bye") ||
          phrase.includes("bye") ||
          phrase.includes("exit")
        ) {
          stopStreaming();
          navigate("/video");
          return;
        }
      }

      if (data.event === "request_image") {
        // Do NOT pause MediaRecorder. Just upload image and keep gating STT only during TTS.
        const imgId = await captureAndUploadImage();
        if (imgId && wsRef.current?.readyState === 1) {
          wsRef.current.send(JSON.stringify({ image_id: imgId }));
        }
        return;
      }

      if (data.answer) setAnswer(data.answer);

      if (data.audio) {
        // Block STT only while TTS plays
        setCanSendAudio(false);

        // Convert hex string to WAV blob URL
        const hex = data.audio;
        const bytes = new Uint8Array(hex.match(/.{1,2}/g).map((b) => parseInt(b, 16)));
        const url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));

        // Clean up previous URL
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        setAudioUrl(url);

        // Play and re-enable STT when done (onended/onpause/onerror/catch)
        setTimeout(() => {
          const el = audioRef.current;
          if (!el) {
            setCanSendAudio(true);
            return;
          }
          // Reset handlers to avoid stacking
          el.onended = null;
          el.onpause = null;
          el.onerror = null;

          el.onended = () => setCanSendAudio(true);
          el.onpause = () => setCanSendAudio(true);
          el.onerror = () => setCanSendAudio(true);

          // Ensure new src is loaded before play
          el.load();
          el.play().catch(() => setCanSendAudio(true));
        }, 0);
      }
    };

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    streamRef.current = stream;

    mediaRecorderRef.current = new MediaRecorder(stream, { mimeType: "audio/webm" });
    mediaRecorderRef.current.ondataavailable = (e) => {
      // Gate sending by canSendAudioRef only; never pause the recorder
      if (wsRef.current?.readyState === 1 && e.data?.size > 0 && canSendAudioRef.current) {
        e.data.arrayBuffer().then((buf) => wsRef.current.send(buf));
      }
    };
    mediaRecorderRef.current.start(1000); // 500ms chunks for responsiveness
    setRecording(true);
  };

  const stopStreaming = () => {
    try {
      mediaRecorderRef.current?.stop();
    } catch {}
    try {
      wsRef.current?.close();
    } catch {}
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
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
        .finally(() => {
          isConnectingRef.current = false;
        });
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [recording]);

  useEffect(() => {
    return () => {
      stopStreaming();
    };
  }, []);

  if (!showContent) {
    return null; // Or a loading spinner/message
  }
  return (
    <div>
      <h2>Voice Agent (Camera)</h2>
      <div style={{ position: "relative", display: "inline-block" }}>
        <video
          ref={videoRef}
          autoPlay
          style={{ width: "300px", transform: "scaleX(-1)" }} // flip UI horizontally
        />
        <canvas ref={canvasRef} style={{ display: "none" }} />
      </div>
      {/* <button onClick={recording ? stopStreaming : startStreaming} disabled={isConnectingRef.current || !streaming}>
        {recording ? "Stop" : "Start"}
      </button> */}

      <div>
        <h4>Transcript</h4>
        <pre>{transcript}</pre>
      </div>
      <div>
        <h4>Answer</h4>
        <pre>{answer}</pre>
      </div>

      {/* Hidden audio element that controls the STT gate */}
      <audio ref={audioRef} src={audioUrl} preload="auto" style={{ display: "none" }} />
    </div>
  );
}

export default VoiceAgentVideoPage;
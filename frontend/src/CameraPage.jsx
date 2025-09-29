import { useRef, useState, useEffect } from "react";
import { localAxios, ipAxios, cloudAxios } from "../api/axios";
const axios = [localAxios, ipAxios, cloudAxios][0]; // Change index to switch backend

function CameraPage() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [streaming, setStreaming] = useState(false);
  const [boxes, setBoxes] = useState([]);
  const [canvasDims, setCanvasDims] = useState({ width: 300, height: 225 });

  const lastSentRef = useRef(0);
  const processingRef = useRef(false);
  const spokenIdsRef = useRef(new Set()); // Track spoken IDs

  const seenNamesRef = useRef(new Set());
  const goneNamesRef = useRef(new Set());
  const missingCountRef = useRef({}); // name -> missing frame count
  const spokenNamesBuffer = useRef({}); // name -> frame count since last spoken

  const BUFFER_FRAMES = 30; // Number of frames to wait before TTS


  // Start camera
  const startCamera = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    videoRef.current.srcObject = stream;
    setStreaming(true);
  };

  // Send frame to /detect and update boxes
  const sendFrame = async () => {
    if (processingRef.current) return; // Don't send if previous frame i  s still processing
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || video.readyState !== 4) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    setCanvasDims({ width: video.videoWidth, height: video.videoHeight });
    canvas.getContext("2d").drawImage(video, 0, 0);

    processingRef.current = true;
    canvas.toBlob(async (blob) => {
      if (!blob) {
        processingRef.current = false;
        return;
      }
      const file = new File([blob], "frame.png", { type: "image/png" });
      const formData = new FormData();
      formData.append("file", file);
      formData.append("threshold", 0.5);

      try {
        const res = await axios.post("/detect", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        
        setBoxes(res.data.faces);
      } catch (error) {
        console.log("Error:", error);
      }
      processingRef.current = false;
    }, "image/png");
  };

  // Animation loop
  useEffect(() => {
    let running = true;
    function loop() {
      if (!running) return;
      const now = performance.now();
      if (streaming && now - lastSentRef.current > 100 && !processingRef.current) { // ~15 FPS
        lastSentRef.current = now;
        sendFrame();
      }
      requestAnimationFrame(loop);
    }
    if (streaming) {
      requestAnimationFrame(loop);
    }
    return () => {
      running = false;
    };
  }, [streaming]);

  useEffect(() => {
    // Get current "known" names from boxes
    const currentNames = new Set(
      boxes
        .filter(box => box.identity?.label && box.identity.label !== "Unknown")
        .map(box => box.identity.label)
    );

    // Update missing counts
    seenNamesRef.current.forEach(name => {
      if (!currentNames.has(name)) {
        missingCountRef.current[name] = (missingCountRef.current[name] || 0) + 1;
      } else {
        missingCountRef.current[name] = 0;
      }
    });

    // Find names that have reached the buffer threshold and haven't been TTS'd yet
    const goneNames = [];
    Object.entries(missingCountRef.current).forEach(([name, count]) => {
      if (
        count === BUFFER_FRAMES &&
        !goneNamesRef.current.has(name)
      ) {
        goneNames.push(name);
        goneNamesRef.current.add(name);

        // Reset spokenNamesBuffer so "here" will trigger next time
        spokenNamesBuffer.current[name] = 0; // <-- THIS IS THE KEY LINE
      }
      // Remove from goneNamesRef if name reappears
      if (count === 0 && goneNamesRef.current.has(name)) {
        goneNamesRef.current.delete(name);
      }
    });
    console.log("Spoken Names Buffer:", spokenNamesBuffer.current);

    // TTS for gone names (only once per disappearance)
    if (goneNames.length > 0) {
      let message = "";
      if (goneNames.length === 1) {
        message = `${goneNames[0]} has gone.`;
      } else {
        message = `${goneNames.join(", ")} have gone.`;
      }
      const utter = new window.SpeechSynthesisUtterance(message);
      window.speechSynthesis.speak(utter);
    }

    // Update seenNamesRef for next frame
    currentNames.forEach(name => seenNamesRef.current.add(name));
  }, [boxes]);
  
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Get current "known" names from boxes
    const currentNames = boxes
      .filter(box => box.identity?.label && box.identity.label !== "Unknown")
      .map(box => box.identity.label);

    // Speak for new names (not in buffer or buffer expired)
    currentNames.forEach(name => {
      if (!spokenNamesBuffer.current[name] || spokenNamesBuffer.current[name] === 0) {
        const utter = new window.SpeechSynthesisUtterance(`${name} is here`);
        window.speechSynthesis.speak(utter);
        spokenNamesBuffer.current[name] = 1; // Mark as spoken, start buffer
      } else {
        spokenNamesBuffer.current[name] += 1;
      }
    });

    console.log("Spoken Names Buffer:", spokenNamesBuffer.current);
    // Reset buffer for names that are not present
    // Object.keys(spokenNamesBuffer.current).forEach(name => {
    //   if (!currentNames.includes(name)) {
    //     spokenNamesBuffer.current[name] += 1;
    //     if (spokenNamesBuffer.current[name] > BUFFER_FRAMES) {
    //       spokenNamesBuffer.current[name] = 0; // Allow TTS again when name reappears
    //     }
    //   }
    // });

    boxes.forEach((box) => {
      const [x, y, w, h] = box.bbox;
      ctx.strokeStyle = "lime";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      ctx.font = "16px Arial";
      ctx.fillStyle = "yellow";
      ctx.fillText(
        `ID: ${box.id ?? "-"} Conf: ${Math.round(box.score * 100)}% Identity: ${box.identity.label ?? "Unknown"}`,
        x,
        y - 5
      );
    });
  }, [boxes, canvasDims]);

  return (
    <div>
      <h2>Passive Face Detection</h2>
      <button onClick={startCamera} disabled={streaming}>Open Camera</button>
      <div style={{ position: "relative", display: "inline-block" }}>
        <video ref={videoRef} autoPlay style={{ width: "300px" }} />
        <canvas
          ref={canvasRef}
          width={canvasDims.width}
          height={canvasDims.height}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            pointerEvents: "none",
            width: "300px",
            height: "225px",
          }}
        />
      </div>
      {streaming && <div>Streaming frames to /detect at 15 FPS...</div>}
      {boxes.length > 0 && <div>Detected {boxes.length} face(s), {boxes.map(box => <div key={box.id}>{JSON.stringify(box)}</div>)}</div>}
    </div>
  );
}

export default CameraPage;
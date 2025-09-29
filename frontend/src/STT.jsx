import { useState, useRef } from "react";
import { localAxios, ipAxios, cloudAxios } from "../api/axios";

import SoundWave from "./components/SoundWave";
const axios = [localAxios, ipAxios, cloudAxios][0];

function STTPage() {
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  const startRecording = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorderRef.current = new MediaRecorder(stream);
    audioChunksRef.current = [];
    mediaRecorderRef.current.ondataavailable = (e) => {
      audioChunksRef.current.push(e.data);
    };
    mediaRecorderRef.current.onstop = async () => {
      const audioBlob = new Blob(audioChunksRef.current, { type: "audio/wav" });
      const formData = new FormData();
      formData.append("file", audioBlob, "audio.wav");
      const res = await axios.post("/voice-agent/stt", formData, {
        headers: { "Content-Type": "multipart/form-data" }
      }); 
      setTranscript(res.data.text);
    };
    mediaRecorderRef.current.start();
    setRecording(true);
  };

  const stopRecording = () => {
    mediaRecorderRef.current.stop();
    setRecording(false);
  };

  return (
    <div>
      <h2>Speech-to-Text Test</h2>
      <button onClick={recording ? stopRecording : startRecording}>
        {recording ? "Stop Recording" : "Start Recording"}
      </button>
        <SoundWave active={recording} />
      <div>
        <h3>Transcript:</h3>
        <div>{transcript}</div>
      </div>
    </div>
  );
}

export default STTPage;
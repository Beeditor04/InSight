import { useState } from "react";
import { localAxios, ipAxios, cloudAxios } from "../api/axios";
const axios = [localAxios, ipAxios, cloudAxios][0];

function TTSPage() {
  const [text, setText] = useState("");
  const [audioUrl, setAudioUrl] = useState("");

  const handleTTS = async () => {
    const formData = new FormData();
    formData.append("text", text);
    formData.append("lang", "en");
    const res = await axios.post("/voice-agent/tts", formData, {
      headers: { "Content-Type": "multipart/form-data" },
      responseType: "blob"
    });
    const url = URL.createObjectURL(res.data);
    setAudioUrl(url);
  };

  return (
    <div>
      <h2>Text-to-Speech Test</h2>
      <input
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder="Enter text to speak"
        style={{ width: "300px" }}
      />
      <button onClick={handleTTS}>Speak</button>
      {audioUrl && (
        <div>
          <audio src={audioUrl} controls autoPlay />
        </div>
      )}
    </div>
  );
}

export default TTSPage;
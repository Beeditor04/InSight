import { BrowserRouter as Router, Routes, Route, Link } from "react-router-dom";
import ImagePage from "./ImagePage.jsx";
import CameraPage from "./CameraPage.jsx";
import STTPage from "./STT.jsx";
import TTSPage from "./TTS.jsx";
import VoiceAgentPage from "./VoiceAgentPage.jsx";
import DetectedSpeechPage from "./DetectedSpeechPage.jsx";
import VoiceAgentVideoPage from "./VoiceAgentVideoPage.jsx";
import AssignPage from "./AssignPage.jsx";

import SideBar from "./components/SideBar.jsx";
import "./styles/App.css";

function App() {
  return (
    <Router>
      <div style={{ display: "flex" }}>
        <SideBar />
        <div style={{ flex: 1, padding: "24px" }}>
          <Routes>
            <Route path="/" element={<ImagePage />} />
            <Route path="/video" element={<CameraPage />} />
            <Route path="/camera" element={<CameraPage />} />
            <Route path="/stt" element={<STTPage />} />
            <Route path="/tts" element={<TTSPage />} />
            <Route path="/voice-agent" element={<VoiceAgentPage />} />
            <Route path="/voice-agent-video" element={<VoiceAgentVideoPage />} />
            <Route path="/detected-speech" element={<DetectedSpeechPage />} />
            <Route path="/assign" element={<AssignPage />} />
          </Routes>
        </div>
      </div>
    </Router>
  );
}

export default App;
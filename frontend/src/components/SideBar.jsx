import { Link } from "react-router-dom";
import "../styles/SideBar.css"; 

function SideBar() {
  return (
    <div className="sidebar">
      <h3>Navigation</h3>
      <ul>
        <li><Link to="/">Image Recognition</Link></li>
        <li><Link to="/video">Video Detection</Link></li>
        <li><Link to="/camera">Camera</Link></li>
        <li><Link to="/stt">Speech-to-Text</Link></li>
        <li><Link to="/tts">Text-to-Speech</Link></li>
        <li><Link to="/voice-agent">Voice Agent</Link></li>
        <li><Link to="/voice-agent-video">Voice Agent with Video</Link></li>
        <li><Link to="/detected-speech">Detect Speech</Link></li>
      </ul>
    </div>
  );
}

export default SideBar;
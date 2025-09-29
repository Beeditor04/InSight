from faster_whisper import WhisperModel
import tempfile

# Load model once (choose "base", "small", "medium", "large-v2" as needed)
model = WhisperModel("medium", device="cuda", compute_type="int8_float16")

def transcribe_audio(audio_bytes):
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp.write(audio_bytes)
        tmp.flush()
        segments, info = model.transcribe(tmp.name, vad_filter=True, language="en")
        text = " ".join([seg.text for seg in segments])
    return text
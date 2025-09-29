import io
import wave
from piper import PiperVoice

VOICE_PATH = "services/weights/en_US-hfc_female-medium.onnx"  # Adjust as needed

voice = PiperVoice.load(VOICE_PATH, use_cuda=True)  # CUDA acceleration

def synthesize_tts(text):
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as wav_file:
        wav_file.setnchannels(1)  # Mono
        wav_file.setsampwidth(2)  # 16-bit
        wav_file.setframerate(22050)  # Or your model's sample rate
        voice.synthesize_wav(text, wav_file)
    buffer.seek(0)
    audio_bytes = buffer.read()
    if not audio_bytes:
        raise RuntimeError("TTS produced empty audio!")
    return audio_bytes
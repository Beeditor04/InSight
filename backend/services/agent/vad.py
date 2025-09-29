import io
import numpy as np
import torch
import wave
import os
import tempfile


model, utils = torch.hub.load(repo_or_dir="snakers4/silero-vad", model="silero_vad", force_reload=False, onnx=True)
(get_speech_timestamps, _, read_audio, _, _) = utils

def is_speech(audio_bytes: bytes, sample_rate: int = 16000, threshold: float = 0.7) -> bool:
    if not audio_bytes:
        return False
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp.flush()
            tmp_path = tmp.name
        audio_tensor = read_audio(tmp_path)
        if audio_tensor.numel() == 0:
            return False
        speech_timestamps = get_speech_timestamps(
            audio_tensor, model, sampling_rate=sample_rate, threshold=threshold
        )
        return bool(speech_timestamps)
    finally:
        if tmp_path:
            try:
                os.remove(tmp_path)
            except OSError:
                pass
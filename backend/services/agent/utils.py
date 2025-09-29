import subprocess

def decode_webm_opus_to_wav(webm_bytes):
    """Convert WebM/Opus bytes to WAV PCM bytes using ffmpeg."""
    import tempfile
    with tempfile.NamedTemporaryFile(suffix=".webm", delete=False) as in_file, \
         tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as out_file:
        in_file.write(webm_bytes)
        in_file.flush()
        cmd = [
            "ffmpeg", "-y", "-i", in_file.name,
            "-ar", "16000", "-ac", "1", "-f", "wav", out_file.name
        ]
        subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        out_file.seek(0)
        return out_file.read()
from fastapi import FastAPI, UploadFile, File, Form
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware


app = FastAPI()

origins = [
    "http://localhost",
    "http://localhost:8000",
    "http://172.31.96.77:8000",
    "http://localhost:5173", 
    "http://localhost:3000",  
    "http://172.31.96.77:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_PATH = "database/face_database.joblib"

from services.face_recognition import identify
@app.post("/identify")
async def identify_face(file: UploadFile = File(...), threshold: float = Form(0.5)):
    img_bytes = await file.read()
    result = identify(img_bytes, DB_PATH, threshold)
    return JSONResponse(result)

from services.face_detection import get_current_ids

@app.get("/detect/active-ids")
async def get_active_track_ids():
    ids = get_current_ids()
    return JSONResponse({"active_ids": ids})

from services.face_detection import detect_and_track
@app.post("/detect")
async def detect_and_track_faces(file: UploadFile = File(...), threshold: float = Form(0.5)):
    img_bytes = await file.read()
    results = detect_and_track(img_bytes, threshold)
    print("Detection Results:", results)
    return JSONResponse({"faces": results})


from services.agent.stt import transcribe_audio

@app.post("/voice-agent/stt")
async def stt_api(file: UploadFile = File(...)):
    audio_bytes = await file.read()
    text = transcribe_audio(audio_bytes)
    return JSONResponse({"text": text})


from services.agent.tts import synthesize_tts
from fastapi.responses import Response

@app.post("/voice-agent/tts")
async def tts_api(text: str = Form(...), lang: str = Form("en")):
    audio_bytes = synthesize_tts(text)
    return Response(content=audio_bytes, media_type="audio/wav")

from fastapi import WebSocket
from services.agent.vad import is_speech
from collections import deque
from starlette.websockets import WebSocketDisconnect
from services.agent.utils import decode_webm_opus_to_wav

@app.websocket("/vad/stream")
async def vad_stream(websocket: WebSocket):
    await websocket.accept()
    print("VAD stream connection open")
    header_chunk = None
    recent_chunks = deque(maxlen=6)  # ~3 seconds at 0.5 s chunks
    try:
        while True:
            audio_chunk = await websocket.receive_bytes()
            if header_chunk is None:
                header_chunk = audio_chunk
            recent_chunks.append(audio_chunk)
            # webm_payload = header_chunk + b"".join(recent_chunks) if header_chunk else audio_chunk
            webm_payload = header_chunk + audio_chunk
            try:
                wav_bytes = decode_webm_opus_to_wav(webm_payload)
                print(f"[VAD] decoded {len(wav_bytes)} bytes")
            except Exception as e:
                print(f"Audio decode error: {e}")
                await websocket.send_json({"error": "decode"})
                continue
            try:
                speech = is_speech(wav_bytes)
                print(f"Speech detected: {speech}")
                await websocket.send_json({"speech": speech})
            except Exception as e:
                print(f"VAD error: {e}")
                await websocket.send_json({"error": "vad"})
    except WebSocketDisconnect:
        print("VAD stream client disconnected")
    except Exception as e:
        print(f"VAD stream error: {e}")
    print("VAD stream connection closed")

import uuid
import os

TEMP_IMAGE_DIR = "temp_images"
os.makedirs(TEMP_IMAGE_DIR, exist_ok=True)

@app.post("/voice-agent/upload-image")
async def upload_image(image: UploadFile = File(...)):
    img_bytes = await image.read()
    temp_id = str(uuid.uuid4())
    temp_path = os.path.join(TEMP_IMAGE_DIR, f"{temp_id}.jpg")
    with open(temp_path, "wb") as f:
        f.write(img_bytes)
    return JSONResponse({"image_id": temp_id})

from fastapi import WebSocket
from services.agent.stt import transcribe_audio
from services.agent.google_genai import ask_gemini
from services.agent.tts import synthesize_tts
from services.agent.vad import is_speech
from services.agent.utils import decode_webm_opus_to_wav

import logging

# ...existing imports...
import asyncio, json, os
from fastapi import WebSocket
from starlette.websockets import WebSocketDisconnect
from services.agent.utils import decode_webm_opus_to_wav
from services.agent.vad import is_speech
from services.agent.stt import transcribe_audio
from services.agent.tts import synthesize_tts
from services.agent.google_genai import LLMAgent
from llama_index.core.workflow import Context
from services.agent.google_genai import ask_gemini
from llama_index.core.llms import ChatMessage, TextBlock, ImageBlock
from llama_index.core.memory import Memory

SILENCE_FRAMES = 1
TEMP_IMAGE_DIR = "temp_images"

@app.websocket("/voice-agent/conversation")
async def conversation_ws(websocket: WebSocket):
    await websocket.accept()
    print("connection open")

    # add context
    ctx = Context(LLMAgent)
    memory = Memory.from_defaults(session_id=f"session_{os.urandom(4).hex()}", token_limit=2048)

    header_chunk = None
    utterance_chunks = []
    silent_frames = 0
    waiting_for_speech = True

    try:
        while True:
            # Receive audio chunk
            audio_chunk = await websocket.receive_bytes()
            print(f"[VAD] Received audio chunk of size {len(audio_chunk)} bytes")
            if header_chunk is None:
                header_chunk = audio_chunk

            webm_for_vad = header_chunk + audio_chunk

            try:
                vad_wav = decode_webm_opus_to_wav(webm_for_vad)
            except Exception as e:
                await websocket.send_json({"error": f"Audio decode error: {str(e)}"})
                continue

            try:
                speech = is_speech(vad_wav)
            except Exception as e:
                await websocket.send_json({"error": f"VAD error: {str(e)}"})
                continue

            if waiting_for_speech:
                if speech:
                    print("[VAD] Speech started")
                    waiting_for_speech = False
                    utterance_chunks = [header_chunk, audio_chunk] if header_chunk else [audio_chunk]
                    silent_frames = 0
                else:
                    continue
            else:
                utterance_chunks.append(audio_chunk)
                silent_frames = 0 if speech else silent_frames + 1

                if silent_frames >= SILENCE_FRAMES and len(utterance_chunks) > 1:
                    print("[VAD] Speech ended")
                    # End of utterance
                    utterance_webm = b"".join(utterance_chunks)
                    try:
                        utterance_wav = decode_webm_opus_to_wav(utterance_webm)
                    except Exception as e:
                        await websocket.send_json({"error": f"Audio decode error: {str(e)}"})
                        waiting_for_speech = True
                        silent_frames = 0
                        utterance_chunks = []
                        continue

                    # 1) STT
                    try:
                        text = transcribe_audio(utterance_wav)
                        await websocket.send_json({"transcript": text})
                    except Exception as e:
                        await websocket.send_json({"error": f"STT error: {str(e)}"})
                        waiting_for_speech = True
                        silent_frames = 0
                        utterance_chunks = []
                        continue

                    if not text.strip():
                        waiting_for_speech = True
                        silent_frames = 0
                        utterance_chunks = []
                        continue

                    # 2) Ask client for latest image and robustly wait for text frame
                    await websocket.send_json({"event": "request_image"})
                    image_id = None

                    # Drain any stray audio frames until we get a text frame
                    for _ in range(50):  # up to ~5s with 100ms sleeps
                        try:
                            # Try reading text with timeout
                            image_msg = await asyncio.wait_for(websocket.receive_text(), timeout=0.1)
                            try:
                                image_id = json.loads(image_msg).get("image_id")
                            except Exception:
                                image_id = None
                            break
                        except asyncio.TimeoutError:
                            # no frame yet, loop
                            continue
                        except Exception:
                            # Likely got a binary frame while expecting text; drain one bytes frame
                            try:
                                await asyncio.wait_for(websocket.receive_bytes(), timeout=0.05)
                            except Exception:
                                pass
                            continue

                    # 3) Build agent message (wait for file to appear)
                    blocks = [TextBlock(text=text)]
                    if image_id:
                        img_msg = "Received image path:"
                        temp_path = os.path.join(TEMP_IMAGE_DIR, f"{image_id}.jpg")
                        print("HERE:!!", temp_path)
                        for _ in range(10):  # wait up to ~1s
                            if os.path.exists(temp_path):
                                break
                            await asyncio.sleep(0.1)
                        if os.path.exists(temp_path):
                            img_msg += f" {temp_path}"
                            blocks.append(TextBlock(text=temp_path))
                            blocks.append(ImageBlock(path=temp_path))
                        else:
                            await websocket.send_json({"error": "Image not found on server"})
                    else:
                        await websocket.send_json({"error": "No image_id provided"})

                    msg = ChatMessage(role="user", blocks=blocks)

                    # 4) Agent
                    try:
                        answer = await ask_gemini(msg, ctx=ctx, memory=memory)
                        await websocket.send_json({"answer": str(answer)})
                    except Exception as e:
                        await websocket.send_json({"error": f"Gemini error: {str(e)}"})
                        waiting_for_speech = True
                        silent_frames = 0
                        utterance_chunks = []
                        continue

                    # 5) TTS
                    try:
                        answer = str(answer)
                        answer = answer[len("assistant:"):].strip()
                        audio_bytes = synthesize_tts(str(answer))
                        await websocket.send_json({"audio": audio_bytes.hex()})
                    except Exception as e:
                        await websocket.send_json({"error": f"TTS error: {str(e)}"})

                    # Reset for next utterance
                    waiting_for_speech = True
                    silent_frames = 0
                    utterance_chunks = []
    except WebSocketDisconnect:
        print("Voice agent client disconnected")
    except Exception as e:
        print(f"WebSocket outer error: {e}")
    finally:
        print("connection closed")


##===============WARM UP 
import numpy as np
import cv2
from deepface import DeepFace

def warmup_deepface():
    # Create a dummy image (RGB, 224x224)
    dummy_img = np.zeros((224, 224, 3), dtype=np.uint8)
    # Save to temp file
    dummy_path = "temp_images/deepface_warmup.jpg"
    cv2.imwrite(dummy_path, dummy_img)
    try:
        DeepFace.analyze(dummy_img, actions=['emotion'], enforce_detection=False)
        print("[DeepFace] Warmup complete.")
    except Exception as e:
        print(f"[DeepFace] Warmup error: {e}")

from services.face_detection import detect_and_track

def warmup_detection():
    try:
        import numpy as np, cv2
        dummy = np.zeros((480, 640, 3), dtype=np.uint8)
        _, buf = cv2.imencode(".jpg", dummy)
        detect_and_track(buf.tobytes(), threshold=0.5)
        print("[Detection] Warmup complete.")
    except Exception as e:
        print(f"[Detection] Warmup error: {e}")

warmup_detection()
warmup_deepface()
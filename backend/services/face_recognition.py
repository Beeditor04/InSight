from dotenv import load_dotenv
import os
load_dotenv()

DETECTION_BACKEND = os.getenv("DETECTION_BACKEND", "retinaface")
RECOGNITION_THRESHOLD = float(os.getenv("RECOGNITION_THRESHOLD", "0.5"))
RECOGNITION_MODEL = os.getenv("RECOGNITION_MODEL", "ArcFace")
print(f"Face recognition model: {RECOGNITION_MODEL}, Detection backend: {DETECTION_BACKEND}, Threshold: {RECOGNITION_THRESHOLD}")
import numpy as np
import cv2
import joblib
from deepface import DeepFace
from pathlib import Path

# Resolve DB path relative to this file (backend/services/.. -> backend/)
BACKEND_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DB_PATH = BACKEND_ROOT / "database" / "face_database.joblib"
ENV_DB_PATH = os.getenv("FACE_DB_PATH")  # optional override
DB_PATH = Path(ENV_DB_PATH) if ENV_DB_PATH else DEFAULT_DB_PATH

if not DB_PATH.exists():
    raise FileNotFoundError(
        f"Face DB not found at {DB_PATH}. "
        "Set FACE_DB_PATH env var or run services/database_builder.py to create it."
    )

db = joblib.load(str(DB_PATH))
db_embs = db['embeddings']
db_labels = db['labels']

def get_embedding(img_bytes, 
                  detector_backend=DETECTION_BACKEND, 
                  align=True, 
                  model_name=RECOGNITION_MODEL):
    img_array = np.frombuffer(img_bytes, np.uint8)
    img = cv2.imdecode(img_array, cv2.IMREAD_COLOR)
    # DeepFace expects BGR image (OpenCV format)
    try:
        embedding_objs = DeepFace.represent(
            img_path = img,
            detector_backend = detector_backend,
            align = align,
            model_name = model_name,
            enforce_detection = False
        )
        if not embedding_objs or len(embedding_objs) == 0:
            return None
        # DeepFace.represent returns a list of dicts, get the first embedding
        return np.array(embedding_objs[0]["embedding"])
    except Exception as e:
        print("DeepFace error:", e)
        return None

def cosine_similarity(a, b):
    return np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))

def identify(img_bytes, 
             db_path=None, 
             threshold=RECOGNITION_THRESHOLD):
    emb = get_embedding(img_bytes)
    if emb is None:
        return {"label": "Unknown", "similarity": 0.0}
    sims = np.array([cosine_similarity(emb, db_emb) for db_emb in db_embs])
    best_idx = np.argmax(sims)
    best_sim = sims[best_idx]
    label = db_labels[best_idx] if best_sim > threshold else "Unknown"
    return {"label": label, "similarity": float(best_sim)}
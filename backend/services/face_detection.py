from dotenv import load_dotenv
import os
load_dotenv()

DETECTION_BACKEND = os.getenv("DETECTION_BACKEND", "retinaface")
RECOGNITION_THRESHOLD = float(os.getenv("RECOGNITION_THRESHOLD", "0.4"))

RETRY_ATTEMPTS = 5
RETRY_INTERVAL = 1.5  # seconds

import cv2
import numpy as np
import time
from deepface import DeepFace
from services.tracker.byte_tracker import BYTETracker
from services.face_recognition import identify

class TrackerArgs:
    def __init__(self, track_thresh, track_buffer, match_thresh, fuse_score):
        self.track_thresh = track_thresh
        self.track_buffer = track_buffer
        self.match_thresh = match_thresh
        self.fuse_score = fuse_score
        self.mot20 = False

tracker_args = TrackerArgs(
    track_thresh=0.5,
    track_buffer=20,
    match_thresh=0.85,
    fuse_score=False
)
tracker = BYTETracker(tracker_args)

track_identities = {}
track_identity_meta = {}

def detect_and_track(img_bytes, 
                     threshold=RECOGNITION_THRESHOLD, 
                     detector_backend=DETECTION_BACKEND):
    img_array = np.frombuffer(img_bytes, np.uint8)
    img = cv2.imdecode(img_array, cv2.IMREAD_COLOR)
    img_size = img.shape
    res = []
    detections = []

    # Use DeepFace to detect faces
    try:
        face_objs = DeepFace.extract_faces(
            img_path=img,
            detector_backend=detector_backend,
            enforce_detection=True,
            align=True
        )
    except Exception as e:
        print("DeepFace error:", e)
        face_objs = []

    # face_objs is a list of dicts, each with 'facial_area'
    for face in face_objs:
        bbox = face.get("facial_area")
        if bbox:
            x1, y1, w, h = bbox["x"], bbox["y"], bbox["w"], bbox["h"]
            x2, y2 = x1 + w, y1 + h
            score = 1.0  # DeepFace does not provide score, set default
            detections.append([x1, y1, x2, y2, score])

    if detections:
        detections = np.array(detections)
        tracked = tracker.update(detections, [img.shape[0], img.shape[1]], [img.shape[0], img.shape[1]])
        for track in tracked:
            x1, y1, w, h = track.tlwh
            track_id = int(track.track_id)
            conf = track.score

            meta = track_identity_meta.get(track_id, {"attempts": 0, "last_ts": 0})
            identity = track_identities.get(track_id)

            should_try = False
            now = time.time()
            if identity is None:
                should_try = True
            elif identity.get("label", "Unknown") == "Unknown" and meta["attempts"] < RETRY_ATTEMPTS and now - meta["last_ts"] > RETRY_INTERVAL:
                should_try = True

            if should_try:
                scale = 1.5
                x1i, y1i, x2i, y2i = int(x1/scale), int(y1/scale), int((x1 + w)*scale), int((y1 + h)*scale)
                face_img = img[y1i:y2i, x1i:x2i]
                if face_img.size == 0:
                    identity = {"label": "Unknown", "similarity": 0.0}
                else:
                    _, face_bytes = cv2.imencode('.jpg', face_img)
                    identity = identify(face_bytes.tobytes(), threshold=threshold)
                track_identities[track_id] = identity
                meta["attempts"] += 1
                meta["last_ts"] = now
                track_identity_meta[track_id] = meta

            # --- Direction logic ---
            img_w = img.shape[1]
            bbox_center_x = x1 + w / 2
            percent = (bbox_center_x / img_w) * 100
            if percent < 40:
                direction = "left"
            elif percent > 60:
                direction = "right"
            else:
                direction = "middle"
            # -----------------------

            res.append({
                "bbox": [int(x1), int(y1), int(w), int(h)],
                "score": float(conf),
                "id": track_id,
                "identity": identity,
                "direction": direction 
            })
    else:
        res = []
    return res

def get_current_ids():
    return list(track_identities.keys())
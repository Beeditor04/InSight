from llama_index.core.tools import FunctionTool
from services.face_detection import detect_and_track
from services.face_recognition import identify
from deepface import DeepFace

def path_to_img(img):
    if isinstance(img, str):
        with open(img, "rb") as f:
            return f.read()
    return img

def path_to_numpy(img):
    import cv2
    import numpy as np
    if isinstance(img, str):
        return cv2.imread(img)
    nparr = np.frombuffer(img, np.uint8)
    return cv2.imdecode(nparr, cv2.IMREAD_COLOR)

def count_people(img_path):
    """Count, find the number of people in an image."""
    img_bytes = path_to_img(img_path)
    results = detect_and_track(img_bytes)
    known_faces = []
    for res in results:
        if "identity" in res:
            if res["identity"] != "Unknown":
                known_faces.append(res["identity"]["label"])
    print(results)
    return f"Total people: {len(results)}, Known people: {len(known_faces)}, Known faces: {known_faces}"


def recognize_people(img_path, threshold=0.5):
    """Recognize people in an image and return their names or labels."""
    img_bytes = path_to_img(img_path)
    try:
        results = detect_and_track(img_bytes, threshold=threshold)
        recognized = []
        for person in results:
            identity = person.get("identity", {})
            bbox = person.get("bbox", {})
            direction = person.get("direction", "")

            label = identity.get("label", "Unknown")
            similarity = identity.get("similarity", 0.0)
            print(f"Person ID: {person.get('id')}, Label: {label}, Similarity: {similarity}, BBox: {bbox}, Direction: {direction}")
            recognized.append({"id": person.get("id"), "name": label, "similarity": similarity, "bbox": bbox, "direction": direction})
        return str(recognized)
    except Exception as e:
        return f"Recognition error: {e}"

def detect_emotion(img_path):
    """Detect emotions of people in an image."""
    img_bytes = path_to_numpy(img_path)
    try:
        analysis = DeepFace.analyze(img_bytes, actions=['emotion'], enforce_detection=False)
        return [person['dominant_emotion'] for person in analysis] if isinstance(analysis, list) else [analysis['dominant_emotion']]
    except Exception as e:
        return f"Emotion detection error: {e}"

import math

def estimate_distance(
    bbox_height_px: int,
    img_height_px: int,
    real_height_m: float,
    fov_deg: float = 60.0  # typical phone camera vertical FOV
) -> float:
    """
    Estimate distance from camera to object using bounding box height.
    Args:
        bbox_height_px: height of bounding box in pixels
        img_height_px: height of image in pixels
        real_height_m: real-world height of object in meters
        fov_deg: camera vertical field of view in degrees
    Returns:
        Estimated distance in meters
    """
    # Convert FOV to radians
    fov_rad = math.radians(fov_deg)
    # Calculate perceived height angle
    perceived_angle = (bbox_height_px / img_height_px) * fov_rad
    # Distance = real_height / (2 * tan(perceived_angle / 2))
    distance = real_height_m / (2 * math.tan(perceived_angle / 2))
    return distance

def get_img_size(img_path):
    import cv2
    img = path_to_numpy(img_path)
    return img.shape[1], img.shape[0]  # width, height

from huggingface_hub import InferenceClient
from llama_index.core.tools import FunctionTool
import os
from dotenv import load_dotenv
load_dotenv()

# Wrap as LlamaIndex tools
count_people_tool = FunctionTool.from_defaults(
    fn=count_people, 
    name="count_people", 
    description="Count people in an image")
emotion_tool = FunctionTool.from_defaults(
    fn=detect_emotion, 
    name="detect_emotion", 
    description="Detect emotion of people in an image.")
from llama_index.core.tools import FunctionTool

distance_tool = FunctionTool.from_defaults(
    fn=estimate_distance,
    name="estimate_distance",
    description="Estimate distance to an object from camera, You need to input the real face height in meters, bounding box height in pixels, image height in pixels."
)
recognize_people_tool = FunctionTool.from_defaults(
    fn=recognize_people,
    name="recognize_people",
    description="Recognize and identify people in an image, use when you need to know THE NAME, who they are, or user ask you about who is/who are they"
)  

get_img_size_tool = FunctionTool.from_defaults(
    fn=get_img_size,
    name="get_img_size",
    description="Get image size in pixels, return width and height in pixels."
)

TOOLS = [count_people_tool, emotion_tool, distance_tool, recognize_people_tool, get_img_size_tool]
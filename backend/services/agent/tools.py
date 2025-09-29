from llama_index.core.tools import FunctionTool
from services.face_detection import detect_and_track
from services.face_recognition import identify
from deepface import DeepFace
from ultralytics.solutions import DistanceCalculation

def path_to_img(img):
    if isinstance(img, str):
        with open(img, "rb") as f:
            return f.read()
    return img

def count_people(img_bytes):
    """Count, find and recognize the number of people in an image."""
    img_bytes = path_to_img(img_bytes)
    results = detect_and_track(img_bytes)
    print(results)
    return results

def recognize_people(img_bytes, threshold=0.5):
    """Recognize people in an image and return their names or labels."""
    img_bytes = path_to_img(img_bytes)
    try:
        results = detect_and_track(img_bytes, threshold=threshold)
        recognized = []
        for person in results:
            identity = person.get("identity", {})
            label = identity.get("label", "Unknown")
            similarity = identity.get("similarity", 0.0)
            recognized.append({"id": person.get("id"), "name": label, "similarity": similarity})
        return recognized
    except Exception as e:
        return f"Recognition error: {e}"


def detect_emotion(img_bytes):
    """Detect emotions of people in an image."""
    img_bytes = path_to_img(img_bytes)
    try:
        analysis = DeepFace.analyze(img_bytes, actions=['emotion'], enforce_detection=False)
        return [person['dominant_emotion'] for person in analysis] if isinstance(analysis, list) else [analysis['dominant_emotion']]
    except Exception as e:
        return f"Emotion detection error: {e}"

def estimate_distance(img_bytes):
    """Estimate distance to people in an image using YOLO11."""
    img_bytes = path_to_img(img_bytes)
    try:
        calc = DistanceCalculation(model="yolo11n.pt", show=False)
        result = calc(img_bytes)
        return result
    except Exception as e:
        return f"Distance estimation error: {e}"

# Wrap as LlamaIndex tools
count_people_tool = FunctionTool.from_defaults(
    fn=count_people, 
    name="count_people", 
    description="Count people in an image")
emotion_tool = FunctionTool.from_defaults(
    fn=detect_emotion, 
    name="detect_emotion", 
    description="Detect emotion of people in an image.")
distance_tool = FunctionTool.from_defaults(
    fn=estimate_distance, 
    name="estimate_distance", 
    description="Estimate distance to people in an image.")
recognize_people_tool = FunctionTool.from_defaults(
    fn=recognize_people,
    name="recognize_people",
    description="Recognize and identify people in an image, use when you need to know THE NAME, who they are, or user ask you about who is/who are they"
)  
TOOLS = [count_people_tool, emotion_tool, distance_tool, recognize_people_tool]
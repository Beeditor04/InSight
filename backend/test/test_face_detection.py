import sys
import os

sys.path.append(os.path.join(os.path.dirname(__file__), '..'))

from services.face_detection import detect_and_track_faces

def test_detect_and_track_faces():
    with open("sample/2.jpg", "rb") as f:
        img_bytes = f.read()
    results = detect_and_track_faces(img_bytes, threshold=0.5)
    assert isinstance(results, list)
    assert len(results) > 0
    for face in results:
        assert "bbox" in face
        assert "score" in face
        assert "id" in face
    print(results)

if __name__ == "__main__":
    test_detect_and_track_faces()
    print("All tests passed.")
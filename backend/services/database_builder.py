import os
import numpy as np
import cv2
import joblib
from tqdm import tqdm
from deepface import DeepFace

def build_database(data_dir, output_path='face_database.joblib', detector_backend="retinaface", model_name="ArcFace"):
    embeddings = []
    labels = []
    
    # Check if data_dir has subdirectories (preferred structure)
    has_subdirs = any(os.path.isdir(os.path.join(data_dir, f)) for f in os.listdir(data_dir))
    
    if has_subdirs:
        # Original structure: subdirectories for each person
        for class_name in sorted(os.listdir(data_dir)):
            class_path = os.path.join(data_dir, class_name)
            if not os.path.isdir(class_path):
                continue
                
            print(f"Processing directory: {class_name}")
            for img_name in tqdm(os.listdir(class_path)):
                img_path = os.path.join(class_path, img_name)
                process_image(img_path, class_name, embeddings, labels, detector_backend, model_name)
    else:
        # Flat structure: images directly in data_dir
        print(f"Processing images in: {data_dir}")
        for img_name in tqdm(sorted(os.listdir(data_dir))):
            img_path = os.path.join(data_dir, img_name)
            if os.path.isfile(img_path) and img_path.lower().endswith(('.jpg', '.jpeg', '.png', '.bmp')):
                # Use filename without extension as the label
                label = os.path.splitext(img_name)[0]
                process_image(img_path, label, embeddings, labels, detector_backend, model_name)
    
    if len(embeddings) == 0:
        raise ValueError("No faces found in any of the provided images")
    
    embeddings = np.stack(embeddings)
    
    joblib.dump({'embeddings': embeddings, 'labels': labels}, output_path)
    print(f"Database saved to {output_path} with {len(labels)} faces.")

def process_image(img_path, label, embeddings, labels, detector_backend, model_name):
    """Process a single image and extract face embedding using DeepFace"""
    try:
        img = cv2.imread(img_path)
        if img is None:
            print(f"Could not read image at {img_path}")
            return
        
        # DeepFace expects BGR image (OpenCV format)
        embedding_objs = DeepFace.represent(
            img_path=img,
            detector_backend=detector_backend,
            align=True,
            model_name=model_name,
            enforce_detection=False
        )
        if embedding_objs and len(embedding_objs) > 0:
            emb = np.array(embedding_objs[0]["embedding"])
            embeddings.append(emb)
            labels.append(label)
            print(f"✓ Successfully processed: {img_path} as {label}")
        else:
            print(f"❌ No face detected in {img_path}")
    except Exception as e:
        print(f"Error processing {img_path}: {e}")

if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('--data_dir', type=str, default='database', required=True, help='Path to gallery (database) images')
    parser.add_argument('--output', type=str, default='database/face_database.joblib', help='Output database file')
    parser.add_argument('--detector_backend', type=str, default='retinaface', help='DeepFace detector backend')
    parser.add_argument('--model_name', type=str, default='ArcFace', help='DeepFace model name')
    args = parser.parse_args()
    build_database(args.data_dir, args.output, args.detector_backend, args.model_name)
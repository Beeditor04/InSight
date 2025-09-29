import { useState } from "react";
import { localAxios, ipAxios, cloudAxios } from "../api/axios";
const axios = [localAxios, ipAxios, cloudAxios][0]; // Change index to switch backend

function ImagePage() {
  const [image, setImage] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [res, setRes] = useState({});

  const handleUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImage(URL.createObjectURL(file));
      setImageFile(file);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!imageFile) return;
    const formData = new FormData();
    formData.append("file", imageFile);
    formData.append("threshold", 0.5);

    try {
      const res = await axios.post("/identify", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      console.log("API Response:", res.data);
      setRes(res);
    } catch (error) {
      console.log("Error:", error);
    }
  };

  return (
    <div>
      <h2>Image Recognition</h2>
      <input type="file" accept="image/*" onChange={handleUpload} />
      {image && (
        <div>
          <img src={image} alt="preview" style={{ maxWidth: "300px" }} />
        </div>
      )}
      <button onClick={handleSubmit} disabled={!imageFile}>Submit to /identify</button>
      {res.data && <h2>Debug Information {JSON.stringify(res.data)}</h2>}
    </div>
  );
}

export default ImagePage;
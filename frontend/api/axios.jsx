import axios from "axios";

// Common config (optional)
axios.defaults.headers.post["Content-Type"] = "application/json";

// Localhost backend
const localAxios = axios.create({
  baseURL: "http://localhost:8000",
  withCredentials: true,
});

// WSL2/Network IP backend
const ipAxios = axios.create({
  baseURL: "http://172.31.96.77:8000",
  withCredentials: true,
});

// Cloud backend (example)
const cloudAxios = axios.create({
  baseURL: "https://your-cloud-backend.com/api/",
  withCredentials: true,
});


export {
  localAxios,
  ipAxios,
  cloudAxios
};
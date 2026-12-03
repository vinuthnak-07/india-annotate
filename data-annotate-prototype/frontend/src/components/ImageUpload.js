import React, { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";

function ImageUpload() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const navigate = useNavigate();

  const handleFileChange = (e) => {
    const f = e.target.files[0];
    setFile(f);
    if (f) setPreview(URL.createObjectURL(f));
  };

  const handleUpload = async () => {
    if (!file) return alert("Select a file first");
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await axios.post("http://127.0.0.1:5000/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const filename = res.data.filename;
      // navigate to image annotator and pass filename via query param
      navigate(`/image?filename=${encodeURIComponent(filename)}`);
    } catch (err) {
      console.error(err);
      alert("Upload failed. Make sure backend is running and reachable.");
    }
  };

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div style={styles.logo}>IndiaAnnotate</div>
        <div style={styles.subtitle}>Smart Image Annotation Dashboard</div>
      </header>

      <div style={styles.container}>
        <h2 style={styles.title}>Upload Image</h2>

        <div style={styles.uploader}>
          <input type="file" accept="image/*" onChange={handleFileChange} />
          <button onClick={handleUpload} style={styles.uploadBtn} disabled={!file}>
            Upload & Annotate
          </button>

          {preview && (
            <div style={{ marginTop: 20 }}>
              <img src={preview} alt="preview" style={{ maxWidth: 500, borderRadius: 8 }} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const styles = {
  page: { minHeight: "100vh", backgroundColor: "#0b0f19", color: "#fff", fontFamily: "Poppins, sans-serif" },
  header: {
    background: "linear-gradient(90deg, #00b4d8, #004080)",
    padding: "20px 30px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  logo: { fontFamily: "Orbitron, sans-serif", fontSize: 26, fontWeight: 700 },
  subtitle: { fontSize: 14, opacity: 0.9 },
  container: { display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 60 },
  title: { fontFamily: "Orbitron, sans-serif", color: "#00b4d8", fontSize: 22, marginBottom: 18 },
  uploader: { background: "#0f172a", padding: 24, borderRadius: 12, textAlign: "center" },
  uploadBtn: {
    marginLeft: 12,
    padding: "8px 14px",
    backgroundColor: "#00b4d8",
    border: "none",
    borderRadius: 6,
    color: "#001f2e",
    fontWeight: 700,
    cursor: "pointer",
  },
};

export default ImageUpload;

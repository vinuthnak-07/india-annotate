import React, { useState, useEffect } from "react";
import "./App.css";
import Dashboard from "./components/dashboard/Dashboard";
import AnnotatorProfile from "./components/dashboard/AnnotatorProfile";
import ImageAnnotator from "./components/ImageAnnotator";
import AudioAnnotator from "./components/AudioAnnotator";
import VideoAnnotator from "./components/videoAnnotation/VideoAnnotator";

function App() {
  const [mode, setMode] = useState("dashboard"); // default mode
  const [activeTask, setActiveTask] = useState(null);
  
  // Theme state: dark / light
  const [theme, setTheme] = useState("dark");
  
  // Loader state
  const [loading, setLoading] = useState(false);

  // Toast notifications state
  const [toast, setToast] = useState({ show: false, message: "", type: "info" });

  const showToast = (message, type = "info") => {
    setToast({ show: true, message, type });
  };

  useEffect(() => {
    if (toast.show) {
      const timer = setTimeout(() => {
        setToast((prev) => ({ ...prev, show: false }));
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [toast.show]);

  // Handle selected task from dashboard
  const handleSelectTask = (task) => {
    setLoading(true);
    setActiveTask(task);
    setTimeout(() => {
      // image_folder tasks use the image annotator with multi-image support
      const viewMode = task.type === "image_folder" ? "image" : task.type;
      setMode(viewMode); // type is "image", "audio", or "video"
      setLoading(false);
      showToast(`Loading task: ${task.id}`, "info");
    }, 600);
  };

  const handleBackToDashboard = () => {
    setActiveTask(null);
    setMode("dashboard");
  };

  const toggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    showToast(`Switched to ${nextTheme} mode!`, "success");
  };

  return (
    <div className={`app-wrapper ${theme}-theme`}>
      {/* Toast Alert */}
      {toast.show && (
        <div className={`toast-alert toast-alert--${toast.type}`}>
          <span className="toast-icon">
            {toast.type === "success" ? "✅" : toast.type === "warning" ? "⚠️" : toast.type === "error" ? "❌" : "ℹ️"}
          </span>
          <span className="toast-message">{toast.message}</span>
        </div>
      )}

      {/* Loading Overlay */}
      {loading && (
        <div className="loading-overlay">
          <div className="loading-spinner" />
          <div className="loading-text">Loading dataset workspace...</div>
        </div>
      )}

      {/* Primary Layout */}
      <div className="app-layout">
        {/* Navigation Sidebar */}
        <aside className="app-sidebar-nav">
          <div className="sidebar-logo-area">
            <span className="sidebar-logo-icon">🇮🇳</span>
            <span className="sidebar-logo-text">IndiaAnnotate</span>
          </div>

          <nav className="sidebar-links">
            <button
              className={`sidebar-nav-btn ${mode === "dashboard" ? "sidebar-nav-btn--active" : ""}`}
              onClick={() => {
                setActiveTask(null);
                setMode("dashboard");
              }}
            >
              <span className="nav-icon">📊</span> Dashboard Overview
            </button>

            <button
              className={`sidebar-nav-btn ${mode === "annotators" ? "sidebar-nav-btn--active" : ""}`}
              onClick={() => {
                setActiveTask(null);
                setMode("annotators");
              }}
            >
              <span className="nav-icon">👥</span> Quality Control &amp; Team
            </button>

            <div className="sidebar-divider" />
            <div className="sidebar-section-lbl">Workspace Tools</div>

            <button
              className={`sidebar-nav-btn ${mode === "image" ? "sidebar-nav-btn--active" : ""}`}
              onClick={() => setMode("image")}
            >
              <span className="nav-icon">🖼️</span> Image Annotator
            </button>

            <button
              className={`sidebar-nav-btn ${mode === "audio" ? "sidebar-nav-btn--active" : ""}`}
              onClick={() => setMode("audio")}
            >
              <span className="nav-icon">🎧</span> Audio Annotator
            </button>

            <button
              className={`sidebar-nav-btn ${mode === "video" ? "sidebar-nav-btn--active" : ""}`}
              onClick={() => setMode("video")}
            >
              <span className="nav-icon">📹</span> Video Annotator
            </button>
          </nav>

          {/* Theme & User actions bottom */}
          <div className="sidebar-bottom-actions">
            <button onClick={toggleTheme} className="btn-theme-toggle">
              {theme === "dark" ? "☀️ Light Mode" : "🌙 Dark Mode"}
            </button>
            <div className="user-profile-widget">
              <div className="user-avatar">QA</div>
              <div className="user-info">
                <span className="user-name">QC Manager</span>
                <span className="user-role">Administrator</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Workspace viewport */}
        <main className="app-main-content">
          {mode === "dashboard" && (
            <Dashboard
              onSelectTask={handleSelectTask}
              activeMode={mode}
              showToast={showToast}
            />
          )}

          {mode === "annotators" && (
            <AnnotatorProfile showToast={showToast} />
          )}

          {mode === "image" && (
            <ImageAnnotator
              initialTask={activeTask}
              onBack={handleBackToDashboard}
              showToast={showToast}
            />
          )}

          {mode === "audio" && (
            <AudioAnnotator
              initialTask={activeTask}
              onBack={handleBackToDashboard}
              showToast={showToast}
            />
          )}

          {mode === "video" && (
            <VideoAnnotator
              initialTask={activeTask}
              onBack={handleBackToDashboard}
              showToast={showToast}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;

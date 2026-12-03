import React, { useRef, useState, useEffect, useCallback } from "react";
import axios from "axios";
import "../../App.css";

function VideoAnnotator({ initialTask, onBack, showToast }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  
  const [videoURL, setVideoURL] = useState("");
  const [taskId, setTaskId] = useState("");
  const [filename, setFilename] = useState("");
  
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [fps, setFps] = useState(30); 
  const [currentFrame, setCurrentFrame] = useState(0);
  const [totalFrames, setTotalFrames] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  
  // Annotations database: list of frame objects
  const [videoAnnotations, setVideoAnnotations] = useState([]);
  
  const [drawing, setDrawing] = useState(false);
  const [currentBox, setCurrentBox] = useState(null);
  const [startPoint, setStartPoint] = useState({ x: 0, y: 0 });
  const [selectedBoxIdx, setSelectedBoxIdx] = useState(null);
  const [activeLabel, setActiveLabel] = useState("car");
  
  // Pre-defined classes
  const [availableLabels, setAvailableLabels] = useState([
    "car", "pedestrian", "traffic_light", "truck", "two_wheeler"
  ]);
  const [newLabelText, setNewLabelText] = useState("");

  // Tracking Interpolation States
  const [showInterpolationPanel, setShowInterpolationPanel] = useState(false);
  const [interpolationStartFrame, setInterpolationStartFrame] = useState(0);
  const [interpolationEndFrame, setInterpolationEndFrame] = useState(10);
  const [interpolationSelectedLabel, setInterpolationSelectedLabel] = useState("");

  // Setup if initial task is provided
  useEffect(() => {
    if (initialTask && initialTask.type === "video") {
      loadVideoFromTask(initialTask.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTask]);

  const loadVideoFromTask = async (id) => {
    try {
      const res = await axios.get(`http://127.0.0.1:5000/video/${id}/frames`);
      setTaskId(id);
      setFilename(res.data.filename);
      setVideoURL(res.data.video_url);
      setFps(res.data.estimated_fps || 30);
      
      const annRes = await axios.get(`http://127.0.0.1:5000/video/${id}/annotations`);
      setVideoAnnotations(annRes.data.frames || []);
      if (showToast) showToast("Video loaded successfully!", "success");
    } catch (err) {
      console.error(err);
      if (showToast) showToast("Failed to load video task.", "error");
    }
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    setDuration(video.duration);
    const estFrames = Math.max(1, Math.floor(video.duration * fps));
    setTotalFrames(estFrames);
    setCurrentFrame(0);
  };

  const seekToFrame = (frameNum) => {
    const video = videoRef.current;
    if (!video || totalFrames <= 0) return;
    
    const clampedFrame = Math.max(0, Math.min(frameNum, totalFrames - 1));
    setCurrentFrame(clampedFrame);
    video.currentTime = clampedFrame / fps;
  };

  const getClassColor = (label) => {
    const cleanLabel = (label || "unlabeled").toLowerCase().trim();
    switch (cleanLabel) {
      case "car":
        return "#10b981"; // Emerald green
      case "pedestrian":
      case "person":
        return "#ef4444"; // Red
      case "traffic_light":
      case "traffic_sign":
        return "#3b82f6"; // Blue
      case "truck":
        return "#f59e0b"; // Amber
      case "two_wheeler":
      case "bicycle":
      case "motorcycle":
        return "#8b5cf6"; // Purple
      default:
        let hash = 0;
        for (let i = 0; i < cleanLabel.length; i++) {
          hash = cleanLabel.charCodeAt(i) + ((hash << 5) - hash);
        }
        const h = Math.abs(hash) % 360;
        return `hsl(${h}, 70%, 50%)`;
    }
  };

  const drawFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw current video frame on canvas
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    // Draw existing annotations on this frame
    const frameData = videoAnnotations.find((f) => f.frame_number === currentFrame);
    if (frameData && frameData.annotations) {
      frameData.annotations.forEach((box, i) => {
        const isSelected = selectedBoxIdx === i;
        const color = getClassColor(box.label);
        ctx.strokeStyle = isSelected ? "#00d4ff" : color;
        ctx.lineWidth = isSelected ? 3 : 2;
        ctx.setLineDash(isSelected ? [6, 3] : []);
        ctx.strokeRect(box.x, box.y, box.width, box.height);
        ctx.setLineDash([]);

        // Draw Label tag
        const labelText = box.label || "unlabeled";
        ctx.font = "600 12px 'Inter', sans-serif";
        const textWidth = ctx.measureText(labelText).width;
        const padding = 6;
        const tagH = 20;

        ctx.fillStyle = isSelected ? "#00d4ff" : color;
        ctx.beginPath();
        ctx.roundRect(box.x, box.y - tagH - 4, textWidth + padding * 2, tagH, 4);
        ctx.fill();

        ctx.fillStyle = isSelected ? "#000" : "#fff";
        ctx.fillText(labelText, box.x + padding, box.y - 8);
      });
    }

    // Draw active drawing box
    if (currentBox) {
      ctx.strokeStyle = "#00d4ff";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 4]);
      ctx.strokeRect(currentBox.x, currentBox.y, currentBox.width, currentBox.height);
      ctx.setLineDash([]);
    }
  }, [currentFrame, videoAnnotations, selectedBoxIdx, currentBox]);

  // Keep drawing in sync when inputs modify rendering state
  useEffect(() => {
    drawFrame();
  }, [drawFrame]);

  // Listen to video seek events to repaint
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleSeeked = () => {
      drawFrame();
    };

    video.addEventListener("seeked", handleSeeked);
    return () => {
      video.removeEventListener("seeked", handleSeeked);
    };
  }, [drawFrame]);

  // Handle Playback Speed updates
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Sync state with HTML5 Video listeners
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleEnded = () => setIsPlaying(false);

    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    video.addEventListener("ended", handleEnded);

    return () => {
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("ended", handleEnded);
    };
  }, [videoURL]);

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || !isPlaying) return;
    const frame = Math.floor(video.currentTime * fps);
    setCurrentFrame(frame);
  };

  const handlePlayPause = () => {
    const video = videoRef.current;
    if (!video) return;

    if (isPlaying) {
      video.pause();
    } else {
      video.play();
    }
  };

  // Keyboard Shortcuts Handler
  useEffect(() => {
    const handleKeyDown = (e) => {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          activeEl.tagName === "SELECT")
      ) {
        return; // Don't block typings
      }

      if (!videoURL) return;

      switch (e.key) {
        case " ":
          e.preventDefault();
          handlePlayPause();
          break;
        case "ArrowRight":
          e.preventDefault();
          seekToFrame(currentFrame + 1);
          break;
        case "ArrowLeft":
          e.preventDefault();
          seekToFrame(currentFrame - 1);
          break;
        case "Delete":
        case "Backspace":
          if (selectedBoxIdx !== null) {
            e.preventDefault();
            handleDeleteBox(selectedBoxIdx);
          }
          break;
        case "1":
        case "2":
        case "3":
        case "4":
        case "5":
          const index = parseInt(e.key) - 1;
          if (index < availableLabels.length) {
            setActiveLabel(availableLabels[index]);
            if (showToast) showToast(`Active class: ${availableLabels[index]}`, "info");
          }
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentFrame, videoURL, selectedBoxIdx, availableLabels, isPlaying]);

  const handleMouseDown = (e) => {
    if (isPlaying) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    setStartPoint({ x, y });
    setDrawing(true);
  };

  const handleMouseMove = (e) => {
    if (!drawing) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    setCurrentBox({
      x: Math.min(startPoint.x, x),
      y: Math.min(startPoint.y, y),
      width: Math.abs(x - startPoint.x),
      height: Math.abs(y - startPoint.y)
    });
  };

  const handleMouseUp = () => {
    if (!drawing) return;
    setDrawing(false);
    
    if (currentBox && currentBox.width > 5 && currentBox.height > 5) {
      const newBox = {
        ...currentBox,
        label: activeLabel,
        id: `obj_${Date.now()}` 
      };

      setVideoAnnotations((prev) => {
        const copy = [...prev];
        const frameIdx = copy.findIndex((f) => f.frame_number === currentFrame);
        if (frameIdx >= 0) {
          copy[frameIdx].annotations.push(newBox);
        } else {
          copy.push({
            frame_number: currentFrame,
            annotations: [newBox]
          });
        }
        return copy;
      });

      setSelectedBoxIdx(null);
      if (showToast) showToast("Box added to frame", "success");
    }
    setCurrentBox(null);
  };

  const handleDeleteBox = (idx) => {
    setVideoAnnotations((prev) => {
      return prev.map((f) => {
        if (f.frame_number === currentFrame) {
          return {
            ...f,
            annotations: f.annotations.filter((_, i) => i !== idx)
          };
        }
        return f;
      }).filter((f) => f.annotations.length > 0);
    });
    setSelectedBoxIdx(null);
    if (showToast) showToast("Annotation deleted", "warning");
  };

  // Interpolation Handler Panel UI Triggers
  const handleOpenInterpolation = () => {
    setInterpolationStartFrame(currentFrame);
    
    const nextAnnotatedFrame = videoAnnotations
      .filter((f) => f.frame_number > currentFrame && f.annotations && f.annotations.length > 0)
      .map((f) => f.frame_number)
      .sort((a, b) => a - b)[0];

    setInterpolationEndFrame(nextAnnotatedFrame || currentFrame + 10);

    const currentFrameData = videoAnnotations.find((f) => f.frame_number === currentFrame);
    if (currentFrameData && currentFrameData.annotations && currentFrameData.annotations.length > 0) {
      setInterpolationSelectedLabel(currentFrameData.annotations[0].label);
    } else {
      setInterpolationSelectedLabel("");
    }
    
    setShowInterpolationPanel(true);
  };

  const executeInterpolation = () => {
    const startFr = interpolationStartFrame;
    const endFr = interpolationEndFrame;

    if (isNaN(startFr) || isNaN(endFr) || startFr >= endFr) {
      if (showToast) showToast("Start frame must be less than End frame.", "error");
      return;
    }

    const startFrameData = videoAnnotations.find((f) => f.frame_number === startFr);
    const endFrameData = videoAnnotations.find((f) => f.frame_number === endFr);

    if (!startFrameData || !endFrameData) {
      if (showToast) showToast(`Keyframes must exist on frames ${startFr} and ${endFr}.`, "error");
      return;
    }

    const startBoxes = startFrameData.annotations || [];
    const endBoxes = endFrameData.annotations || [];

    if (startBoxes.length === 0 || endBoxes.length === 0) {
      if (showToast) showToast("Both keyframes must contain at least one box.", "error");
      return;
    }

    let startBox = null;
    if (interpolationSelectedLabel) {
      startBox = startBoxes.find(b => b.label === interpolationSelectedLabel);
    }
    if (!startBox) {
      startBox = startBoxes[0];
    }

    let endBox = endBoxes.find(b => b.label === startBox.label) || endBoxes[0];

    const totalSteps = endFr - startFr;
    const dx = (endBox.x - startBox.x) / totalSteps;
    const dy = (endBox.y - startBox.y) / totalSteps;
    const dw = (endBox.width - startBox.width) / totalSteps;
    const dh = (endBox.height - startBox.height) / totalSteps;

    setVideoAnnotations((prev) => {
      const copy = [...prev];
      for (let f = startFr + 1; f < endFr; f++) {
        const step = f - startFr;
        const interpolatedBox = {
          x: startBox.x + dx * step,
          y: startBox.y + dy * step,
          width: startBox.width + dw * step,
          height: startBox.height + dh * step,
          label: startBox.label,
          id: startBox.id || `obj_${Date.now()}_${f}`
        };

        const existingFrameIdx = copy.findIndex((fr) => fr.frame_number === f);
        if (existingFrameIdx >= 0) {
          const exists = copy[existingFrameIdx].annotations.findIndex(b => b.id === startBox.id);
          if (exists >= 0) {
            copy[existingFrameIdx].annotations[exists] = interpolatedBox;
          } else {
            copy[existingFrameIdx].annotations.push(interpolatedBox);
          }
        } else {
          copy.push({
            frame_number: f,
            annotations: [interpolatedBox]
          });
        }
      }
      return copy;
    });

    if (showToast) showToast(`Linear interpolation populated for ${totalSteps - 1} frames!`, "success");
    setShowInterpolationPanel(false);
  };

  const goToNextKeyframe = () => {
    const keyframes = videoAnnotations
      .filter((f) => f.annotations && f.annotations.length > 0)
      .map((f) => f.frame_number)
      .sort((a, b) => a - b);
      
    const next = keyframes.find((fn) => fn > currentFrame);
    if (next !== undefined) {
      seekToFrame(next);
    } else {
      if (showToast) showToast("No next keyframe found.", "warning");
    }
  };

  const goToPrevKeyframe = () => {
    const keyframes = videoAnnotations
      .filter((f) => f.annotations && f.annotations.length > 0)
      .map((f) => f.frame_number)
      .sort((a, b) => b - a);
      
    const prev = keyframes.find((fn) => fn < currentFrame);
    if (prev !== undefined) {
      seekToFrame(prev);
    } else {
      if (showToast) showToast("No previous keyframe found.", "warning");
    }
  };

  const handleUploadVideoFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const fd = new FormData();
    fd.append("file", file);

    try {
      const res = await axios.post("http://127.0.0.1:5000/upload/video", fd, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      loadVideoFromTask(res.data.video_id);
    } catch (err) {
      console.error(err);
      if (showToast) showToast("Upload failed.", "error");
    }
  };

  const handleSaveAnnotations = async () => {
    if (!taskId) return;
    try {
      const res = await axios.post(`http://127.0.0.1:5000/video/${taskId}/annotations`, {
        frames: videoAnnotations
      });
      if (showToast) showToast(`Annotations saved! (${res.data.saved_boxes} bounds)`, "success");
    } catch (err) {
      console.error(err);
      if (showToast) showToast("Failed to save video annotations.", "error");
    }
  };

  const handleAddNewLabel = (e) => {
    e.preventDefault();
    if (!newLabelText || availableLabels.includes(newLabelText)) return;
    setAvailableLabels((prev) => [...prev, newLabelText]);
    setActiveLabel(newLabelText);
    setNewLabelText("");
    if (showToast) showToast("Class label added", "success");
  };

  const currentFrameData = videoAnnotations.find((f) => f.frame_number === currentFrame);
  const currentBoxes = currentFrameData ? currentFrameData.annotations : [];

  return (
    <div className="annotator-page video-annotator-page">
      <video
        ref={videoRef}
        src={videoURL}
        style={{ display: "none" }}
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
        crossOrigin="anonymous"
      />

      <header className="annotator-header">
        <div className="annotator-header__left">
          <button onClick={onBack} className="btn-back">
            ← Back
          </button>
          <span className="annotator-header__logo">IndiaAnnotate</span>
          <span className="annotator-header__badge">Video</span>
          {filename && <span className="filename-indicator">{filename}</span>}
        </div>
        <span className="annotator-header__subtitle">
          Smart Video Bounding-Box Workspace
        </span>
      </header>

      <div className="annotator-body">
        {/* Sidebar */}
        <aside className="annotator-sidebar">
          {/* Label selector */}
          <div className="sidebar-section label-selector-section">
            <div className="sidebar-title">Active Label Class</div>
            <div className="labels-grid">
              {availableLabels.map((lbl) => (
                <button
                  key={lbl}
                  className={`btn-label-tag ${activeLabel === lbl ? "btn-label-tag--active" : ""}`}
                  onClick={() => setActiveLabel(lbl)}
                  style={{ borderLeft: `3px solid ${getClassColor(lbl)}` }}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <form onSubmit={handleAddNewLabel} className="add-class-form">
              <input
                type="text"
                placeholder="New label class..."
                value={newLabelText}
                onChange={(e) => setNewLabelText(e.target.value)}
              />
              <button type="submit" className="btn-add-class">+</button>
            </form>
          </div>

          {/* Current Frame Annotations list */}
          <div className="sidebar-section">
            <div className="sidebar-title">
              Frame {currentFrame} Boxes
              {currentBoxes.length > 0 && (
                <span className="sidebar-title__count">{currentBoxes.length}</span>
              )}
            </div>

            {currentBoxes.length === 0 ? (
              <div className="sidebar-empty">
                <span className="sidebar-empty__icon">📹</span>
                Draw bounding boxes on the canvas for Frame {currentFrame}
              </div>
            ) : (
              currentBoxes.map((box, i) => (
                <div
                  key={box.id || i}
                  className={`annotation-card ${selectedBoxIdx === i ? "annotation-card--selected" : ""}`}
                  onClick={() => setSelectedBoxIdx(i)}
                  style={{ borderLeft: `4px solid ${getClassColor(box.label)}` }}
                >
                  <div className="annotation-card__label">{box.label}</div>
                  <div className="annotation-card__meta">
                    x:{box.x.toFixed(0)} y:{box.y.toFixed(0)} w:{box.width.toFixed(0)} h:{box.height.toFixed(0)}
                  </div>
                  <div className="annotation-card__actions">
                    <button
                      className="btn-icon btn-icon--danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteBox(i);
                      }}
                    >
                      🗑️ Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="sidebar-actions">
            <div className="file-input-wrapper">
              <label className="file-upload-styled">
                📁 Upload Video File
                <input
                  type="file"
                  accept="video/*,.mkv,.avi,.mov,.flv,.wmv,.webm,.mp4,.ogg,.3gp,.mpg,.mpeg,.m4v"
                  onChange={handleUploadVideoFile}
                  id="video-upload-input"
                  style={{ display: "none" }}
                />
              </label>
            </div>
            
            <button
              className="btn-secondary"
              onClick={handleOpenInterpolation}
              disabled={!videoURL}
              title="Linearly interpolate boxes between two frames"
            >
              🔄 Tracking Interpolation
            </button>

            {/* Interpolation Configuration Panel */}
            {showInterpolationPanel && (
              <div className="interpolation-panel-card animate-fade-in">
                <div className="interpolation-title">🔄 Interpolate Path</div>
                <div className="interpolation-row">
                  <div className="filter-group">
                    <label>Start Frame</label>
                    <input
                      type="number"
                      min="0"
                      max={totalFrames - 1}
                      value={interpolationStartFrame}
                      onChange={(e) => setInterpolationStartFrame(parseInt(e.target.value) || 0)}
                      className="floating-label-input"
                    />
                  </div>
                  <div className="filter-group">
                    <label>End Frame</label>
                    <input
                      type="number"
                      min="0"
                      max={totalFrames - 1}
                      value={interpolationEndFrame}
                      onChange={(e) => setInterpolationEndFrame(parseInt(e.target.value) || 0)}
                      className="floating-label-input"
                    />
                  </div>
                </div>
                <div className="filter-group">
                  <label>Label to Track</label>
                  <select
                    className="form-select"
                    style={{ width: "100%", padding: "6px", fontSize: "0.85rem" }}
                    value={interpolationSelectedLabel}
                    onChange={(e) => setInterpolationSelectedLabel(e.target.value)}
                  >
                    <option value="">-- Choose Box --</option>
                    {(() => {
                      const startFrameData = videoAnnotations.find((f) => f.frame_number === interpolationStartFrame);
                      if (startFrameData && startFrameData.annotations) {
                        const uniqueLabels = [...new Set(startFrameData.annotations.map(b => b.label))];
                        return uniqueLabels.map(l => (
                          <option key={l} value={l}>{l}</option>
                        ));
                      }
                      return null;
                    })()}
                  </select>
                </div>
                <div className="interpolation-btn-group">
                  <button
                    type="button"
                    className="btn-mini-cancel"
                    onClick={() => setShowInterpolationPanel(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn-mini-generate"
                    onClick={executeInterpolation}
                  >
                    Generate
                  </button>
                </div>
              </div>
            )}
            
            <button
              className="btn-primary"
              onClick={handleSaveAnnotations}
              disabled={!videoURL}
            >
              💾 Save Video Dataset
            </button>
          </div>

          {/* Keyboard Shortcuts Legend card */}
          <div className="keyboard-legend-card">
            <div className="sidebar-title" style={{ fontSize: "0.8rem", marginBottom: "8px" }}>⌨️ Keyboard Shortcuts</div>
            <div className="legend-grid">
              <div className="legend-row">
                <span>Play / Pause</span>
                <kbd className="kbd-tag">Space</kbd>
              </div>
              <div className="legend-row">
                <span>Next / Prev Frame</span>
                <kbd className="kbd-tag">→ / ←</kbd>
              </div>
              <div className="legend-row">
                <span>Delete Box</span>
                <kbd className="kbd-tag">Del / Backspace</kbd>
              </div>
              <div className="legend-row">
                <span>Select Class 1-5</span>
                <kbd className="kbd-tag">1 - 5</kbd>
              </div>
            </div>
          </div>
        </aside>

        {/* Workspace */}
        <main className="annotator-workspace">
          {videoURL ? (
            <div className="video-workspace-container">
              {/* Canvas viewport */}
              <div className="canvas-container-box" style={{ position: "relative" }}>
                <canvas
                  ref={canvasRef}
                  width="700"
                  height="400"
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  id="video-annotation-canvas"
                  style={{ cursor: "crosshair" }}
                />
              </div>

              {/* Controls and Timeline */}
              <div className="video-player-controls">
                <div className="controls-row">
                  <button onClick={() => seekToFrame(0)} className="btn-media-control" title="Go to First Frame">⏮</button>
                  <button onClick={goToPrevKeyframe} className="btn-media-control" title="Previous Keyframe">⏪</button>
                  <button onClick={() => seekToFrame(currentFrame - 1)} className="btn-media-control" title="Previous Frame">◀</button>
                  <button onClick={handlePlayPause} className="btn-play-pause-video">
                    {isPlaying ? "⏸ Pause" : "▶ Play"}
                  </button>
                  <button onClick={() => seekToFrame(currentFrame + 1)} className="btn-media-control" title="Next Frame">▶</button>
                  <button onClick={goToNextKeyframe} className="btn-media-control" title="Next Keyframe">⏩</button>
                  <button onClick={() => seekToFrame(totalFrames - 1)} className="btn-media-control" title="Go to Last Frame">⏭</button>

                  <div className="speed-controls-group">
                    {[0.5, 1.0, 1.5, 2.0].map((rate) => (
                      <button
                        key={rate}
                        className={`btn-speed-select ${playbackRate === rate ? "btn-speed-select--active" : ""}`}
                        onClick={() => setPlaybackRate(rate)}
                      >
                        {rate.toFixed(1)}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="timeline-container">
                  <span className="time-display">Frame {currentFrame} / {totalFrames - 1}</span>
                  
                  {/* Timeline with keyframe markers overlay */}
                  <div className="timeline-track-container">
                    <div className="keyframes-markers-bar">
                      {videoAnnotations.map((annFrame) => {
                        if (annFrame.annotations && annFrame.annotations.length > 0) {
                          const percentage = (annFrame.frame_number / (totalFrames - 1 || 1)) * 100;
                          return (
                            <div
                              key={annFrame.frame_number}
                              className="keyframe-marker-dot"
                              style={{ left: `${percentage}%` }}
                              title={`Frame ${annFrame.frame_number}`}
                            />
                          );
                        }
                        return null;
                      })}
                    </div>
                    <input
                      type="range"
                      min="0"
                      max={totalFrames - 1}
                      value={currentFrame}
                      onChange={(e) => seekToFrame(parseInt(e.target.value) || 0)}
                      className="timeline-slider"
                    />
                  </div>
                  
                  <span className="time-display-sec">Time: {videoRef.current ? videoRef.current.currentTime.toFixed(2) : "0.00"}s / {duration.toFixed(2)}s</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="workspace-empty">
              <span className="workspace-empty__icon">📹</span>
              <h3 className="workspace-empty__title">No video dataset loaded</h3>
              <p className="workspace-empty__desc">
                Select a video task from the Dashboard directory or upload a video file from the sidebar.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default VideoAnnotator;

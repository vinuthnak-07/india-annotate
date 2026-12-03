import React, { useRef, useState, useEffect, useCallback } from "react";
import "../App.css";

function ImageAnnotator({ initialTask, onBack, showToast }) {
  const canvasRef = useRef(null);
  const imageRef = useRef(null);
  const [imageURL, setImageURL] = useState(null);
  const [annotations, setAnnotations] = useState([]);
  const [drawing, setDrawing] = useState(false);
  const [currentBox, setCurrentBox] = useState(null);
  const [start, setStart] = useState({ x: 0, y: 0 });
  const [selected, setSelected] = useState(null);

  // Zoom & Pan States
  const [zoomScale, setZoomScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [activeTool, setActiveTool] = useState("draw"); // "draw" or "pan"
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });

  // Floating Editor States
  const [showLabelEditor, setShowLabelEditor] = useState(false);
  const [editorCoords, setEditorCoords] = useState({ left: 0, top: 0 });
  const [labelText, setLabelText] = useState("");
  const [tempNewBox, setTempNewBox] = useState(null);
  const [editingBoxIndex, setEditingBoxIndex] = useState(null);
  const [activeLabel, setActiveLabel] = useState("car");

  // Folder multi-image states
  const [folderFiles, setFolderFiles] = useState([]);
  const [currentFileIndex, setCurrentFileIndex] = useState(0);
  const [folderAnnotations, setFolderAnnotations] = useState({});
  const isFolder = initialTask && initialTask.type === "image_folder";

  useEffect(() => {
    if (initialTask && initialTask.type === "image") {
      const url = `http://127.0.0.1:5000/uploads/${initialTask.filename}`;
      setImageURL(url);
      
      // Load annotations from backend
      fetch(`http://127.0.0.1:5000/annotations/${initialTask.filename}`)
        .then(res => res.json())
        .then(data => {
          setAnnotations(data.annotations || []);
          if (showToast) showToast("Image annotations loaded!", "success");
        })
        .catch(err => {
          console.error("Failed to load annotations:", err);
        });
    } else if (initialTask && initialTask.type === "image_folder") {
      // Fetch folder file list and annotations
      const folderName = initialTask.filename;
      
      Promise.all([
        fetch(`http://127.0.0.1:5000/folder/${folderName}/files`).then(r => r.json()),
        fetch(`http://127.0.0.1:5000/annotations/folder/${folderName}`).then(r => r.json())
      ])
        .then(([filesData, annData]) => {
          const files = filesData.files || [];
          setFolderFiles(files);
          setFolderAnnotations(annData.annotations || {});
          setCurrentFileIndex(0);
          
          if (files.length > 0) {
            setImageURL(`http://127.0.0.1:5000/uploads/${folderName}/${files[0]}`);
            setAnnotations((annData.annotations || {})[files[0]] || []);
          }
          if (showToast) showToast(`Folder loaded: ${files.length} images`, "success");
        })
        .catch(err => {
          console.error("Failed to load folder:", err);
        });
    }
  }, [initialTask, showToast]);

  // Save current file's annotations into folderAnnotations and switch file
  const switchToFile = (newIndex) => {
    if (!isFolder || newIndex < 0 || newIndex >= folderFiles.length) return;
    
    // Save current annotations into the folder map
    const currentFile = folderFiles[currentFileIndex];
    const updatedFolderAnns = { ...folderAnnotations, [currentFile]: annotations };
    setFolderAnnotations(updatedFolderAnns);
    
    // Switch to new file
    const newFile = folderFiles[newIndex];
    setCurrentFileIndex(newIndex);
    setImageURL(`http://127.0.0.1:5000/uploads/${initialTask.filename}/${newFile}`);
    setAnnotations(updatedFolderAnns[newFile] || []);
    setSelected(null);
    setShowLabelEditor(false);
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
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
      case "building":
        return "#ec4899"; // Pink
      case "road":
        return "#64748b"; // Slate
      default:
        // Hash label to get a color
        let hash = 0;
        for (let i = 0; i < cleanLabel.length; i++) {
          hash = cleanLabel.charCodeAt(i) + ((hash << 5) - hash);
        }
        const h = Math.abs(hash) % 360;
        return `hsl(${h}, 70%, 50%)`;
    }
  };

  const redrawBoxes = useCallback(
    (ctx) => {
      const img = imageRef.current;
      if (!img) return;
      const canvas = canvasRef.current;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(panOffset.x, panOffset.y);
      ctx.scale(zoomScale, zoomScale);

      // Draw background image
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      annotations.forEach((a, i) => {
        const color = getClassColor(a.label);
        const isSelected = selected === i;
        ctx.strokeStyle = isSelected ? "#00d4ff" : color;
        ctx.lineWidth = isSelected ? 3 / zoomScale : 2 / zoomScale;
        ctx.setLineDash(isSelected ? [6 / zoomScale, 3 / zoomScale] : []);
        ctx.strokeRect(a.x, a.y, a.width, a.height);
        ctx.setLineDash([]);

        // Label background
        const labelText = a.label || "unlabeled";
        ctx.font = `600 ${Math.max(9, 12 / zoomScale)}px 'Inter', sans-serif`;
        const textWidth = ctx.measureText(labelText).width;
        const labelPadding = 6 / zoomScale;
        const labelH = 20 / zoomScale;

        ctx.fillStyle = isSelected ? "#00d4ff" : color;
        const rx = a.x;
        const ry = a.y - labelH - 4 / zoomScale;
        ctx.beginPath();
        ctx.roundRect(rx, ry, textWidth + labelPadding * 2, labelH, 4 / zoomScale);
        ctx.fill();

        ctx.fillStyle = isSelected ? "#000" : "#fff";
        ctx.fillText(labelText, rx + labelPadding, ry + 14 / zoomScale);
      });

      if (currentBox) {
        ctx.strokeStyle = "#00d4ff";
        ctx.lineWidth = 2 / zoomScale;
        ctx.setLineDash([8 / zoomScale, 4 / zoomScale]);
        ctx.strokeRect(
          currentBox.x,
          currentBox.y,
          currentBox.width,
          currentBox.height
        );
        ctx.setLineDash([]);
      }

      ctx.restore();
    },
    [annotations, currentBox, selected, zoomScale, panOffset]
  );

  useEffect(() => {
    if (!imageURL) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.src = imageURL;
    imageRef.current = img;
    img.onload = () => {
      const maxWidth = 700;
      const scale = Math.min(maxWidth / img.width, 1);
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      redrawBoxes(ctx);
    };
  }, [imageURL, redrawBoxes]);

  useEffect(() => {
    if (imageURL && canvasRef.current) {
      const ctx = canvasRef.current.getContext("2d");
      redrawBoxes(ctx);
    }
  }, [currentBox, annotations, selected, imageURL, redrawBoxes, zoomScale, panOffset]);

  const getTransformedCoords = (e) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;
    const x = (screenX - panOffset.x) / zoomScale;
    const y = (screenY - panOffset.y) / zoomScale;
    return { x, y };
  };

  const handleMouseDown = (e) => {
    if (!imageURL) return;

    if (activeTool === "pan") {
      setIsPanning(true);
      setPanStart({ x: e.clientX, y: e.clientY });
    } else {
      // Draw Mode
      const coords = getTransformedCoords(e);
      
      // Check if clicked inside an existing box to select it
      let foundIdx = -1;
      for (let i = annotations.length - 1; i >= 0; i--) {
        const a = annotations[i];
        if (
          coords.x >= a.x &&
          coords.x <= a.x + a.width &&
          coords.y >= a.y &&
          coords.y <= a.y + a.height
        ) {
          foundIdx = i;
          break;
        }
      }

      if (foundIdx !== -1) {
        setSelected(foundIdx);
        setShowLabelEditor(false);
      } else {
        setSelected(null);
        setStart(coords);
        setDrawing(true);
        setShowLabelEditor(false);
      }
    }
  };

  const handleMouseMove = (e) => {
    if (activeTool === "pan" && isPanning) {
      const dx = e.clientX - panStart.x;
      const dy = e.clientY - panStart.y;
      setPanOffset(prev => ({ x: prev.x + dx, y: prev.y + dy }));
      setPanStart({ x: e.clientX, y: e.clientY });
    } else if (drawing) {
      const coords = getTransformedCoords(e);
      setCurrentBox({
        x: Math.min(start.x, coords.x),
        y: Math.min(start.y, coords.y),
        width: Math.abs(coords.x - start.x),
        height: Math.abs(coords.y - start.y),
      });
    }
  };

  const handleMouseUp = () => {
    if (activeTool === "pan") {
      setIsPanning(false);
    } else if (drawing) {
      setDrawing(false);
      if (currentBox && currentBox.width > 5 && currentBox.height > 5) {
        setTempNewBox(currentBox);
        setLabelText(activeLabel);
        setEditingBoxIndex(null);

        // Position the editor near the box
        const screenX = currentBox.x * zoomScale + panOffset.x;
        const screenY = currentBox.y * zoomScale + panOffset.y;
        const screenW = currentBox.width * zoomScale;
        const screenH = currentBox.height * zoomScale;

        let left = screenX + screenW + 10;
        let top = screenY;
        if (left + 270 > canvasRef.current.width) {
          left = Math.max(10, screenX + screenW / 2 - 130);
          top = screenY + screenH + 10;
        }
        if (top + 180 > canvasRef.current.height) {
          top = Math.max(10, screenY - 190);
        }

        setEditorCoords({ left, top });
        setShowLabelEditor(true);
      }
      setCurrentBox(null);
    }
  };

  const handleSaveLabel = () => {
    const finalLabel = labelText.trim() || "unlabeled";
    if (editingBoxIndex !== null) {
      setAnnotations((prev) => {
        const copy = [...prev];
        copy[editingBoxIndex] = { ...copy[editingBoxIndex], label: finalLabel };
        return copy;
      });
    } else if (tempNewBox) {
      const newBox = { ...tempNewBox, label: finalLabel };
      setAnnotations((prev) => [...prev, newBox]);
      setActiveLabel(finalLabel);
    }
    setShowLabelEditor(false);
    setTempNewBox(null);
    setEditingBoxIndex(null);
    setLabelText("");
  };

  const handleCancelLabel = () => {
    setShowLabelEditor(false);
    setTempNewBox(null);
    setEditingBoxIndex(null);
    setLabelText("");
  };

  const handleZoomIn = () => {
    setZoomScale(prev => Math.min(prev + 0.25, 4));
  };

  const handleZoomOut = () => {
    setZoomScale(prev => Math.max(prev - 0.25, 0.5));
  };

  const handleZoomReset = () => {
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setImageURL(url);
    setAnnotations([]);
    setSelected(null);
    handleZoomReset();
  };

  const handleSave = () => {
    if (initialTask && isFolder) {
      // Save all folder annotations
      const currentFile = folderFiles[currentFileIndex];
      const allAnns = { ...folderAnnotations, [currentFile]: annotations };
      setFolderAnnotations(allAnns);

      fetch(`http://127.0.0.1:5000/annotations/folder/${initialTask.filename}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ annotations: allAnns })
      })
      .then(res => res.json())
      .then(data => {
        if (showToast) showToast(`All folder annotations saved! (${data.total_annotations} total)`, "success");
      })
      .catch(err => {
        console.error("Failed to save folder annotations:", err);
        if (showToast) showToast("Failed to save annotations.", "error");
      });
      return;
    }

    if (annotations.length === 0) return;

    if (initialTask) {
      fetch("http://127.0.0.1:5000/annotations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: initialTask.filename,
          annotations: annotations
        })
      })
      .then(res => res.json())
      .then(data => {
        if (showToast) showToast("Annotations saved to server!", "success");
      })
      .catch(err => {
        console.error("Failed to save annotations:", err);
        if (showToast) showToast("Failed to save annotations.", "error");
      });
      return;
    }

    const data = JSON.stringify({ annotations }, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "annotations.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const renameBox = (index) => {
    const box = annotations[index];
    setEditingBoxIndex(index);
    setTempNewBox(null);
    setLabelText(box.label);

    const screenX = box.x * zoomScale + panOffset.x;
    const screenY = box.y * zoomScale + panOffset.y;
    const screenW = box.width * zoomScale;
    const screenH = box.height * zoomScale;

    let left = screenX + screenW + 10;
    let top = screenY;
    if (left + 270 > canvasRef.current.width) {
      left = Math.max(10, screenX + screenW / 2 - 130);
      top = screenY + screenH + 10;
    }
    if (top + 180 > canvasRef.current.height) {
      top = Math.max(10, screenY - 190);
    }

    setEditorCoords({ left, top });
    setShowLabelEditor(true);
  };

  const deleteBox = (index) => {
    setAnnotations((prev) => prev.filter((_, i) => i !== index));
    if (selected === index) setSelected(null);
    setShowLabelEditor(false);
  };

  return (
    <div className="annotator-page">
      {/* Header */}
      <header className="annotator-header">
        <div className="annotator-header__left">
          <button onClick={onBack} className="btn-back" id="btn-back">
            ← Back
          </button>
          <span className="annotator-header__logo">IndiaAnnotate</span>
          <span className="annotator-header__badge">Image</span>
        </div>
        <span className="annotator-header__subtitle">
          Smart Image Bounding-Box Workspace
        </span>
      </header>

      <div className="annotator-body">
        {/* Sidebar */}
        <aside className="annotator-sidebar">
          <div className="sidebar-section">
            <div className="sidebar-title">
              Annotations
              {annotations.length > 0 && (
                <span className="sidebar-title__count">
                  {annotations.length}
                </span>
              )}
            </div>

            {annotations.length === 0 ? (
              <div className="sidebar-empty">
                <span className="sidebar-empty__icon">📋</span>
                Draw on the canvas to create annotations
              </div>
            ) : (
              annotations.map((a, i) => (
                <div
                  key={i}
                  className={`annotation-card ${
                    selected === i ? "annotation-card--selected" : ""
                  }`}
                  onClick={() => setSelected(i)}
                  style={{ borderLeft: `4px solid ${getClassColor(a.label)}` }}
                >
                  <div className="annotation-card__label">{a.label}</div>
                  <div className="annotation-card__meta">
                    x:{a.x.toFixed(0)} y:{a.y.toFixed(0)} w:
                    {a.width.toFixed(0)} h:{a.height.toFixed(0)}
                  </div>
                  <div className="annotation-card__actions">
                    <button
                      className="btn-icon"
                      onClick={(e) => {
                        e.stopPropagation();
                        renameBox(i);
                      }}
                    >
                      ✏️ Rename
                    </button>
                    <button
                      className="btn-icon btn-icon--danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteBox(i);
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
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                id="image-upload"
              />
            </div>
            <button
              className="btn-primary"
              onClick={handleSave}
              disabled={!isFolder && annotations.length === 0}
              id="btn-save"
            >
              💾 {isFolder ? "Save All Annotations" : "Save Annotations"}
            </button>
          </div>
        </aside>

        {/* Workspace */}
        <main className="annotator-workspace">
          {imageURL ? (
            <>
              {isFolder && folderFiles.length > 0 && (
                <div className="folder-nav-bar">
                  <button
                    className="btn-folder-nav"
                    onClick={() => switchToFile(currentFileIndex - 1)}
                    disabled={currentFileIndex === 0}
                  >
                    ⬅ Prev
                  </button>
                  <span className="folder-nav-info">
                    <span className="folder-nav-counter">{currentFileIndex + 1} / {folderFiles.length}</span>
                    <span className="folder-nav-filename" title={folderFiles[currentFileIndex]}>
                      {folderFiles[currentFileIndex]}
                    </span>
                  </span>
                  <button
                    className="btn-folder-nav"
                    onClick={() => switchToFile(currentFileIndex + 1)}
                    disabled={currentFileIndex === folderFiles.length - 1}
                  >
                    Next ➡
                  </button>
                </div>
              )}
              <div className="workspace-title">
                {activeTool === "draw"
                  ? "Draw Mode — Click and drag to create boxes. Select a box to inspect."
                  : "Pan Mode — Click and drag to pan. Use Zoom buttons below."}
              </div>
              <div className="canvas-container" style={{ position: "relative" }}>
                <canvas
                  ref={canvasRef}
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  id="annotation-canvas"
                  style={{
                    cursor: activeTool === "pan" ? (isPanning ? "grabbing" : "grab") : "crosshair",
                  }}
                />

                {/* Floating Label Editor */}
                {showLabelEditor && (
                  <div
                    className="floating-label-editor"
                    style={{
                      left: `${editorCoords.left}px`,
                      top: `${editorCoords.top}px`,
                    }}
                  >
                    <input
                      type="text"
                      className="floating-label-input"
                      placeholder="Enter label..."
                      value={labelText}
                      onChange={(e) => setLabelText(e.target.value)}
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveLabel();
                        if (e.key === "Escape") handleCancelLabel();
                      }}
                    />
                    <div className="floating-tags-grid">
                      {["car", "pedestrian", "traffic_sign", "building", "road", "person"].map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          className={`btn-tag-select ${labelText.toLowerCase() === tag ? "btn-tag-select--active" : ""}`}
                          onClick={() => setLabelText(tag)}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                    <div className="floating-editor-actions">
                      <button
                        type="button"
                        className="btn-floating-cancel"
                        onClick={handleCancelLabel}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn-floating-save"
                        onClick={handleSaveLabel}
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}

                {/* Zoom & Pan Toolbar */}
                <div className="zoom-toolbar">
                  <button
                    className={`btn-zoom-tool ${activeTool === "draw" ? "btn-zoom-tool--active" : ""}`}
                    onClick={() => {
                      setActiveTool("draw");
                      setShowLabelEditor(false);
                    }}
                    title="Draw Bounding Box"
                  >
                    ✏️
                  </button>
                  <button
                    className={`btn-zoom-tool ${activeTool === "pan" ? "btn-zoom-tool--active" : ""}`}
                    onClick={() => {
                      setActiveTool("pan");
                      setShowLabelEditor(false);
                    }}
                    title="Pan/Move Workspace"
                  >
                    🖐️
                  </button>
                  <button className="btn-zoom-tool" onClick={handleZoomIn} title="Zoom In">
                    🔍+
                  </button>
                  <button className="btn-zoom-tool" onClick={handleZoomOut} title="Zoom Out">
                    🔍-
                  </button>
                  <span className="zoom-status">{Math.round(zoomScale * 100)}%</span>
                  <button className="btn-zoom-tool" onClick={handleZoomReset} title="Reset Scale">
                    🔄
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="workspace-empty">
              <span className="workspace-empty__icon">🖼️</span>
              <div className="workspace-empty__title">No image loaded</div>
              <div className="workspace-empty__desc">
                Upload an image from the sidebar or select a task to start annotating.
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default ImageAnnotator;

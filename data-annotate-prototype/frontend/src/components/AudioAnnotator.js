import React, { useEffect, useRef, useState } from "react";
import WaveSurfer from "wavesurfer.js";
import RegionsPlugin from "wavesurfer.js/dist/plugins/regions.js";
import "../App.css";

const AudioAnnotator = ({ initialTask, onBack, showToast }) => {
  const waveformRef = useRef(null);
  const wavesurferRef = useRef(null);
  const regionsPluginRef = useRef(null);

  const [regions, setRegions] = useState([]);
  const [audioFile, setAudioFile] = useState(null);
  const [audioURL, setAudioURL] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // Premium controls state
  const [volume, setVolume] = useState(0.8);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [zoomPx, setZoomPx] = useState(30); // zoom in px per second

  // Floating label editor state
  const [showRegionEditor, setShowRegionEditor] = useState(false);
  const [editorCoords, setEditorCoords] = useState({ left: 0, top: 0 });
  const [regionLabel, setRegionLabel] = useState("");
  const [tempNewRegion, setTempNewRegion] = useState(null);
  const [editingRegionId, setEditingRegionId] = useState(null);

  useEffect(() => {
    if (audioFile) {
      const url = URL.createObjectURL(audioFile);
      setAudioURL(url);
      return () => {
        URL.revokeObjectURL(url);
      };
    } else if (initialTask && initialTask.type === "audio") {
      setAudioURL(`http://127.0.0.1:5000/uploads/${initialTask.filename}`);
    } else {
      setAudioURL(null);
    }
  }, [audioFile, initialTask]);

  const getRegionColor = (label) => {
    const cleanLabel = (label || "unlabeled").toLowerCase().trim();
    switch (cleanLabel) {
      case "speech":
      case "voice":
        return "rgba(16, 185, 129, 0.25)"; // Emerald Green
      case "noise":
      case "music":
      case "background":
        return "rgba(239, 68, 68, 0.25)"; // Red
      case "silence":
        return "rgba(100, 116, 139, 0.25)"; // Slate
      case "laughter":
        return "rgba(139, 92, 246, 0.25)"; // Purple
      default:
        let hash = 0;
        for (let i = 0; i < cleanLabel.length; i++) {
          hash = cleanLabel.charCodeAt(i) + ((hash << 5) - hash);
        }
        const h = Math.abs(hash) % 360;
        return `hsla(${h}, 70%, 50%, 0.25)`;
    }
  };

  useEffect(() => {
    if (!waveformRef.current || !audioURL) return;

    regionsPluginRef.current = RegionsPlugin.create();

    const ws = WaveSurfer.create({
      container: waveformRef.current,
      waveColor: "rgba(0, 212, 255, 0.3)",
      progressColor: "#00d4ff",
      cursorColor: "#7c3aed",
      cursorWidth: 2,
      height: 140,
      barWidth: 2,
      barGap: 1,
      barRadius: 2,
      responsive: true,
      plugins: [regionsPluginRef.current],
    });

    wavesurferRef.current = ws;

    ws.on("play", () => setIsPlaying(true));
    ws.on("pause", () => setIsPlaying(false));
    ws.on("finish", () => setIsPlaying(false));

    ws.load(audioURL);

    ws.on("ready", () => {
      ws.setVolume(volume);
      ws.setPlaybackRate(playbackSpeed);
      ws.zoom(zoomPx);

      if (initialTask && initialTask.type === "audio") {
        fetch(`http://127.0.0.1:5000/annotations/${initialTask.filename}`)
          .then((res) => res.json())
          .then((data) => {
            const loaded = data.annotations || [];
            setRegions(loaded);
            loaded.forEach((r) => {
              regionsPluginRef.current.addRegion({
                id: r.id,
                start: r.start,
                end: r.end,
                color: getRegionColor(r.label),
                data: { label: r.label },
              });
            });
            if (showToast) showToast("Audio annotations loaded!", "success");
          })
          .catch((err) => console.error(err));
      }
    });

    regionsPluginRef.current.on("region-created", (region) => {
      if (region.data && region.data.label) return;

      setTempNewRegion(region);
      setEditingRegionId(null);
      setRegionLabel("speech");

      setTimeout(() => {
        if (region.element) {
          const rect = region.element.getBoundingClientRect();
          const parentRect = waveformRef.current.getBoundingClientRect();
          const left = Math.min(parentRect.width - 280, Math.max(10, rect.left - parentRect.left + rect.width / 2 - 130));
          const top = rect.bottom - parentRect.top + 10;
          setEditorCoords({ left, top });
          setShowRegionEditor(true);
        }
      }, 50);
    });

    regionsPluginRef.current.on("region-updated", (region) => {
      setRegions((prev) =>
        prev.map((r) =>
          r.id === region.id
            ? { ...r, start: region.start, end: region.end }
            : r
        )
      );
    });

    regionsPluginRef.current.on("region-removed", (region) => {
      setRegions((prev) => prev.filter((r) => r.id !== region.id));
    });

    return () => ws.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioURL, initialTask, showToast]);

  // Handle setting updates reactively
  useEffect(() => {
    if (wavesurferRef.current) {
      wavesurferRef.current.setVolume(volume);
    }
  }, [volume]);

  useEffect(() => {
    if (wavesurferRef.current) {
      wavesurferRef.current.setPlaybackRate(playbackSpeed);
    }
  }, [playbackSpeed]);

  useEffect(() => {
    if (wavesurferRef.current) {
      wavesurferRef.current.zoom(zoomPx);
    }
  }, [zoomPx]);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setAudioFile(file);
    setRegions([]);
  };

  const handleAddRegion = () => {
    if (!regionsPluginRef.current || !wavesurferRef.current) return;
    const current = wavesurferRef.current.getCurrentTime();

    regionsPluginRef.current.addRegion({
      start: current,
      end: current + 3,
      color: "rgba(0, 212, 255, 0.2)",
    });
  };

  const handleSave = () => {
    if (regions.length === 0) return;

    if (initialTask) {
      fetch("http://127.0.0.1:5000/annotations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: initialTask.filename,
          annotations: regions,
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (showToast) showToast("Annotations saved to server!", "success");
        })
        .catch((err) => {
          console.error(err);
          if (showToast) showToast("Failed to save annotations.", "error");
        });
      return;
    }

    const data = JSON.stringify(regions, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "audio_annotations.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRegionClick = (regionId) => {
    if (!regionsPluginRef.current) return;
    const allRegions = regionsPluginRef.current.getRegions();
    const region = allRegions.find((r) => r.id === regionId);
    if (region) region.play();
  };

  const renameRegion = (id) => {
    const reg = regions.find((r) => r.id === id);
    if (!reg) return;
    setEditingRegionId(id);
    setTempNewRegion(null);
    setRegionLabel(reg.label);

    if (regionsPluginRef.current) {
      const allRegions = regionsPluginRef.current.getRegions();
      const wsRegion = allRegions.find((r) => r.id === id);
      if (wsRegion && wsRegion.element) {
        const rect = wsRegion.element.getBoundingClientRect();
        const parentRect = waveformRef.current.getBoundingClientRect();
        const left = Math.min(parentRect.width - 280, Math.max(10, rect.left - parentRect.left + rect.width / 2 - 130));
        const top = rect.bottom - parentRect.top + 10;
        setEditorCoords({ left, top });
        setShowRegionEditor(true);
      }
    }
  };

  const deleteRegion = (id) => {
    setRegions((prev) => prev.filter((r) => r.id !== id));
    if (regionsPluginRef.current) {
      const allRegions = regionsPluginRef.current.getRegions();
      const wsRegion = allRegions.find((r) => r.id === id);
      if (wsRegion) wsRegion.remove();
    }
    setShowRegionEditor(false);
  };

  const handleSaveRegionLabel = () => {
    const finalLabel = regionLabel.trim() || "unlabeled";
    const color = getRegionColor(finalLabel);

    if (editingRegionId) {
      setRegions((prev) =>
        prev.map((r) => (r.id === editingRegionId ? { ...r, label: finalLabel } : r))
      );
      if (regionsPluginRef.current) {
        const allRegions = regionsPluginRef.current.getRegions();
        const wsRegion = allRegions.find((r) => r.id === editingRegionId);
        if (wsRegion) {
          wsRegion.setOptions({
            color: color,
            data: { label: finalLabel },
          });
        }
      }
    } else if (tempNewRegion) {
      tempNewRegion.setOptions({
        color: color,
        data: { label: finalLabel },
      });
      setRegions((prev) => [
        ...prev,
        {
          id: tempNewRegion.id,
          start: tempNewRegion.start,
          end: tempNewRegion.end,
          label: finalLabel,
        },
      ]);
    }

    setShowRegionEditor(false);
    setTempNewRegion(null);
    setEditingRegionId(null);
    setRegionLabel("");
  };

  const handleCancelRegionLabel = () => {
    if (tempNewRegion) {
      tempNewRegion.remove();
    }
    setShowRegionEditor(false);
    setTempNewRegion(null);
    setEditingRegionId(null);
    setRegionLabel("");
  };

  const handlePlayPause = () => {
    if (!wavesurferRef.current) return;
    wavesurferRef.current.playPause();
  };

  return (
    <div className="annotator-page">
      {/* Header */}
      <header className="annotator-header">
        <div className="annotator-header__left">
          <button onClick={onBack} className="btn-back" id="btn-back-audio">
            ← Back
          </button>
          <span className="annotator-header__logo">IndiaAnnotate</span>
          <span className="annotator-header__badge">Audio</span>
        </div>
        <span className="annotator-header__subtitle">
          Smart Audio Waveform & Transcript Workspace
        </span>
      </header>

      <div className="annotator-body">
        {/* Sidebar */}
        <aside className="annotator-sidebar">
          <div className="sidebar-section">
            <div className="sidebar-title">
              Regions
              {regions.length > 0 && (
                <span className="sidebar-title__count">{regions.length}</span>
              )}
            </div>

            {regions.length === 0 ? (
              <div className="sidebar-empty">
                <span className="sidebar-empty__icon">🎧</span>
                Add regions to annotate audio segments
              </div>
            ) : (
              regions.map((r) => (
                <div
                  key={r.id}
                  className="annotation-card"
                  onClick={() => handleRegionClick(r.id)}
                  style={{ borderLeft: `4px solid ${getRegionColor(r.label).replace("0.25", "1")}` }}
                >
                  <div className="annotation-card__label">{r.label}</div>
                  <div className="annotation-card__meta">
                    {r.start.toFixed(2)}s → {r.end.toFixed(2)}s
                  </div>
                  <div className="annotation-card__actions">
                    <button
                      className="btn-icon"
                      onClick={(e) => {
                        e.stopPropagation();
                        renameRegion(r.id);
                      }}
                    >
                      ✏️ Rename
                    </button>
                    <button
                      className="btn-icon btn-icon--danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteRegion(r.id);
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
                accept="audio/*"
                onChange={handleFileChange}
                id="audio-upload"
              />
            </div>
            <button
              className="btn-secondary"
              onClick={handleAddRegion}
              disabled={!audioURL}
              id="btn-add-region"
            >
              ➕ Add Region
            </button>
            <button
              className="btn-primary"
              onClick={handleSave}
              disabled={regions.length === 0}
              id="btn-save-audio"
            >
              💾 Save Annotations
            </button>
          </div>
        </aside>

        {/* Workspace */}
        <main className="annotator-workspace">
          {audioURL ? (
            <>
              <div className="workspace-title">
                Waveform — click &amp; drag on the waveform to create regions.
              </div>
              <div className="waveform-container" style={{ position: "relative" }}>
                <div ref={waveformRef} id="waveform" />

                {/* Floating Region Editor */}
                {showRegionEditor && (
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
                      value={regionLabel}
                      onChange={(e) => setRegionLabel(e.target.value)}
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveRegionLabel();
                        if (e.key === "Escape") handleCancelRegionLabel();
                      }}
                    />
                    <div className="floating-tags-grid">
                      {["speech", "noise", "silence", "music", "laughter", "voice"].map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          className={`btn-tag-select ${regionLabel.toLowerCase() === tag ? "btn-tag-select--active" : ""}`}
                          onClick={() => setRegionLabel(tag)}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                    <div className="floating-editor-actions">
                      <button
                        type="button"
                        className="btn-floating-cancel"
                        onClick={handleCancelRegionLabel}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn-floating-save"
                        onClick={handleSaveRegionLabel}
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Advanced Audio Controls Toolbar */}
              <div className="audio-controls-panel">
                <div className="audio-controls-row">
                  <button
                    className="btn-play"
                    onClick={handlePlayPause}
                    id="btn-play-pause"
                  >
                    {isPlaying ? "⏸ Pause" : "▶ Play"}
                  </button>

                  <div className="audio-control-item">
                    <span className="control-label">🔊 Volume</span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={volume}
                      onChange={(e) => setVolume(parseFloat(e.target.value))}
                      className="volume-control-slider"
                    />
                    <span className="control-value">{Math.round(volume * 100)}%</span>
                  </div>

                  <div className="audio-control-item">
                    <span className="control-label">🔍 Zoom</span>
                    <input
                      type="range"
                      min="10"
                      max="150"
                      value={zoomPx}
                      onChange={(e) => setZoomPx(parseInt(e.target.value))}
                      className="volume-control-slider"
                    />
                    <span className="control-value">{zoomPx}px/s</span>
                  </div>
                </div>

                <div className="audio-controls-row speed-row">
                  <span className="control-label">Playback Speed:</span>
                  <div className="speed-controls-group">
                    {[0.5, 1.0, 1.5, 2.0].map((rate) => (
                      <button
                        key={rate}
                        className={`btn-speed-select ${playbackSpeed === rate ? "btn-speed-select--active" : ""}`}
                        onClick={() => setPlaybackSpeed(rate)}
                      >
                        {rate.toFixed(1)}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="workspace-empty">
              <span className="workspace-empty__icon">🎵</span>
              <div className="workspace-empty__title">No audio loaded</div>
              <div className="workspace-empty__desc">
                Upload an audio file from the sidebar or select a task to start annotating.
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default AudioAnnotator;

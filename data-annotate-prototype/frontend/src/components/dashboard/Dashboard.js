import React, { useState, useEffect } from "react";
import axios from "axios";
import TaskFilters from "../filters/TaskFilters";

function Dashboard({ onSelectTask, activeMode, showToast }) {
  const [stats, setStats] = useState({
    total_tasks: 0,
    completed: 0,
    pending: 0,
    in_review: 0,
    completion_rate: 0,
  });

  const [annotatorStats, setAnnotatorStats] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [totalTasksCount, setTotalTasksCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [filters, setFilters] = useState({
    query: "",
    type: "",
    status: "",
    priority: "",
    language: "",
    dataset_type: "",
  });

  // Task creation state
  const [showModal, setShowModal] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadPriority, setUploadPriority] = useState("medium");
  const [uploadAnnotator, setUploadAnnotator] = useState("");
  const [uploadLanguage, setUploadLanguage] = useState("English");
  const [uploadDatasetType, setUploadDatasetType] = useState("General");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMode, setUploadMode] = useState("single"); // "single" or "folder"
  const [uploadFolderFiles, setUploadFolderFiles] = useState([]);

  // Set default annotator when list is loaded
  useEffect(() => {
    if (annotatorStats.length > 0 && !uploadAnnotator) {
      setUploadAnnotator(annotatorStats[0].name);
    }
  }, [annotatorStats, uploadAnnotator]);

  // Fetch stats and tasks
  const fetchStats = async () => {
    try {
      const resOverview = await axios.get("http://127.0.0.1:5000/stats/overview");
      setStats(resOverview.data);

      const resAnn = await axios.get("http://127.0.0.1:5000/stats/annotator-progress");
      setAnnotatorStats(resAnn.data);
    } catch (err) {
      console.error("Error fetching stats:", err);
    }
  };

  const fetchTasks = async () => {
    try {
      const params = {
        query: filters.query,
        type: filters.type,
        status: filters.status,
        priority: filters.priority,
        language: filters.language,
        dataset_type: filters.dataset_type,
        page: page,
        limit: 5,
      };
      const res = await axios.get("http://127.0.0.1:5000/tasks/search", { params });
      setTasks(res.data.tasks);
      setTotalTasksCount(res.data.total);
      setTotalPages(res.data.total_pages);
    } catch (err) {
      console.error("Error fetching tasks:", err);
    }
  };

  useEffect(() => {
    fetchStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchTasks();
    // Reset to page 1 on filter changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, page]);

  const handleClearFilters = () => {
    setFilters({
      query: "",
      type: "",
      status: "",
      priority: "",
      language: "",
      dataset_type: "",
    });
    setPage(1);
    showToast("Filters cleared!", "success");
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (uploadMode === "single" && !uploadFile) {
      showToast("Please select a file to upload.", "warning");
      return;
    }
    if (uploadMode === "folder" && uploadFolderFiles.length === 0) {
      showToast("Please select a folder with valid images to upload.", "warning");
      return;
    }
    
    setIsUploading(true);
    showToast(
      uploadMode === "single" 
        ? "Uploading and preparing dataset..." 
        : `Uploading ${uploadFolderFiles.length} files... This might take a few moments.`, 
      "info"
    );
    
    const formData = new FormData();
    formData.append("priority", uploadPriority);
    formData.append("annotator", uploadAnnotator || (annotatorStats[0] ? annotatorStats[0].name : "Jane Doe"));
    formData.append("language", uploadLanguage);
    formData.append("dataset_type", uploadDatasetType);

    let isVideo = false;
    let endpoint = "http://127.0.0.1:5000/upload";

    if (uploadMode === "single") {
      formData.append("file", uploadFile);
      isVideo = uploadFile.type.startsWith("video/") || 
                /\.(mp4|webm|ogg|avi|mkv|mov|flv|wmv|3gp|mpg|mpeg)$/i.test(uploadFile.name);
      if (isVideo) {
        endpoint = "http://127.0.0.1:5000/upload/video";
      }
    } else {
      // Folder mode: upload as a single folder task
      endpoint = "http://127.0.0.1:5000/upload/folder";
      uploadFolderFiles.forEach(file => {
        formData.append("files", file, file.webkitRelativePath || file.name);
      });
    }
    
    try {
      const response = await axios.post(endpoint, formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      
      const successMsg = uploadMode === "folder" 
        ? `Folder task created! ${response.data.file_count} images in "${response.data.folder}"`
        : "Task created successfully!";
      showToast(successMsg, "success");
      setShowModal(false);
      
      // Reset form
      setUploadFile(null);
      setUploadFolderFiles([]);
      setUploadMode("single");
      setUploadPriority("medium");
      if (annotatorStats.length > 0) {
        setUploadAnnotator(annotatorStats[0].name);
      }
      setUploadLanguage("English");
      setUploadDatasetType("General");
      
      // Refresh statistics and list
      fetchStats();
      fetchTasks();
    } catch (err) {
      console.error(err);
      showToast("Failed to create task. Check connection or file formats.", "error");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteTask = async (task) => {
    const confirmMsg = `Are you sure you want to delete task "${task.id}"?\n\nFile: ${task.filename}\nThis will permanently remove the task, uploaded file, and any annotations.`;
    if (!window.confirm(confirmMsg)) return;

    try {
      await axios.delete(`http://127.0.0.1:5000/tasks/${task.id}`);
      showToast(`Task "${task.id}" deleted successfully!`, "success");
      fetchStats();
      fetchTasks();
    } catch (err) {
      console.error(err);
      showToast("Failed to delete task. Please try again.", "error");
    }
  };

  return (
    <div className="dashboard-container animate-fade-in">
      <div className="dashboard-header-section">
        <h2 className="dashboard-title">Annotation Progress Tracker</h2>
        <p className="dashboard-desc">Real-time statistics and workflow status oversight.</p>
      </div>

      {/* Progress Cards */}
      <div className="stats-cards-grid">
        <div className="stat-card stat-card--blue">
          <div className="stat-card__icon">📦</div>
          <div className="stat-card__content">
            <span className="stat-card__num">{stats.total_tasks}</span>
            <span className="stat-card__label">Total Tasks</span>
          </div>
        </div>

        <div className="stat-card stat-card--green">
          <div className="stat-card__icon">✅</div>
          <div className="stat-card__content">
            <span className="stat-card__num">{stats.completed}</span>
            <span className="stat-card__label">Completed Tasks</span>
          </div>
        </div>

        <div className="stat-card stat-card--amber">
          <div className="stat-card__icon">⌛</div>
          <div className="stat-card__content">
            <span className="stat-card__num">{stats.pending}</span>
            <span className="stat-card__label">Pending Tasks</span>
          </div>
        </div>

        <div className="stat-card stat-card--purple">
          <div className="stat-card__icon">📋</div>
          <div className="stat-card__content">
            <span className="stat-card__num">{stats.in_review}</span>
            <span className="stat-card__label">In Review</span>
          </div>
        </div>
      </div>

      {/* Progress Bar Component */}
      <div className="progress-section">
        <div className="progress-section__meta">
          <span className="progress-section__label">Global Completion Progress</span>
          <span className="progress-section__rate">{stats.completion_rate}%</span>
        </div>
        <div className="progress-bar-bg">
          <div
            className="progress-bar-fill"
            style={{ width: `${stats.completion_rate}%` }}
          />
        </div>
      </div>

      {/* Charts & Metrics Row */}
      <div className="dashboard-row">
        {/* Annotator Performance Chart */}
        <div className="dashboard-panel chart-panel">
          <h3 className="panel-title">Tasks Completed per Annotator</h3>
          <div className="chart-container">
            {annotatorStats.length === 0 ? (
              <div className="chart-empty">No annotator data found</div>
            ) : (
              <div className="svg-chart-wrapper">
                <svg viewBox="0 0 400 200" className="svg-chart">
                  {annotatorStats.map((ann, i) => {
                    const barWidth = 40;
                    const spacing = 65;
                    const x = 50 + i * spacing;
                    const maxVal = Math.max(...annotatorStats.map((a) => a.total), 5);
                    const completedHeight = (ann.completed / maxVal) * 120;
                    const inReviewHeight = (ann.in_review / maxVal) * 120;
                    const pendingHeight = (ann.pending / maxVal) * 120;

                    return (
                      <g key={ann.id}>
                        {/* Stacked Bar components */}
                        {/* Pending (bottom) */}
                        <rect
                          x={x}
                          y={160 - pendingHeight}
                          width={barWidth}
                          height={pendingHeight}
                          fill="#f59e0b"
                          opacity="0.85"
                          rx="3"
                        />
                        {/* In Review (middle) */}
                        <rect
                          x={x}
                          y={160 - pendingHeight - inReviewHeight}
                          width={barWidth}
                          height={inReviewHeight}
                          fill="#7c3aed"
                          opacity="0.85"
                          rx="3"
                        />
                        {/* Completed (top) */}
                        <rect
                          x={x}
                          y={160 - pendingHeight - inReviewHeight - completedHeight}
                          width={barWidth}
                          height={completedHeight}
                          fill="#22c55e"
                          opacity="0.85"
                          rx="3"
                        />
                        {/* Text Annotator Initial / Name */}
                        <text
                          x={x + barWidth / 2}
                          y="180"
                          textAnchor="middle"
                          fill="#94a3b8"
                          fontSize="10"
                          fontWeight="600"
                        >
                          {ann.name.split(" ")[0]}
                        </text>
                        {/* Value indicator */}
                        <text
                          x={x + barWidth / 2}
                          y={160 - pendingHeight - inReviewHeight - completedHeight - 8}
                          textAnchor="middle"
                          fill="#f1f5f9"
                          fontSize="9"
                          fontWeight="bold"
                        >
                          {ann.total}
                        </text>
                      </g>
                    );
                  })}
                  {/* Base axis line */}
                  <line x1="20" y1="162" x2="380" y2="162" stroke="#334155" strokeWidth="2" />
                </svg>
                <div className="chart-legend">
                  <span className="legend-item"><span className="legend-dot legend-dot--green" /> Completed</span>
                  <span className="legend-item"><span className="legend-dot legend-dot--purple" /> In Review</span>
                  <span className="legend-item"><span className="legend-dot legend-dot--amber" /> Pending</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Global overview summary details */}
        <div className="dashboard-panel summary-panel">
          <h3 className="panel-title">Quality & Accuracy Breakdown</h3>
          <div className="accuracy-breakdown-list">
            {annotatorStats.map((ann) => (
              <div key={ann.id} className="accuracy-bar-item">
                <div className="accuracy-bar-item__header">
                  <span className="ann-name">{ann.name}</span>
                  <span className={`ann-badge ${ann.accuracy < 80 ? "ann-badge--low" : "ann-badge--good"}`}>
                    {ann.accuracy}% Acc
                  </span>
                </div>
                <div className="accuracy-mini-track">
                  <div
                    className={`accuracy-mini-fill ${ann.accuracy < 80 ? "bg-danger" : "bg-success"}`}
                    style={{ width: `${ann.accuracy}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Advanced Task Search & Filter list */}
      <div className="dashboard-panel tasks-panel">
        <div className="panel-header-row">
          <h3 className="panel-title">Tasks Management Directory</h3>
          <button 
            className="btn-create-task"
            onClick={() => setShowModal(true)}
          >
            ➕ Create New Task
          </button>
        </div>

        <TaskFilters
          filters={filters}
          setFilters={setFilters}
          onClear={handleClearFilters}
        />

        <div className="tasks-table-wrapper">
          <table className="tasks-table">
            <thead>
              <tr>
                <th>Task ID</th>
                <th>Filename</th>
                <th>Type</th>
                <th>Priority</th>
                <th>Annotator</th>
                <th>Status</th>
                <th>Items</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tasks.length === 0 ? (
                <tr>
                  <td colSpan="8" className="table-empty">
                    No tasks match the active filter criteria.
                  </td>
                </tr>
              ) : (
                tasks.map((task) => (
                  <tr key={task.id}>
                    <td className="task-cell-id">{task.id}</td>
                    <td className="task-cell-name" title={task.filename}>
                      {task.filename.length > 25 ? task.filename.substring(0, 22) + "..." : task.filename}
                    </td>
                    <td>
                      <span className="task-type-indicator">
                        {task.type === "image_folder" 
                          ? `📁 Folder (${task.file_count || '?'})` 
                          : task.type === "image" 
                            ? "🖼️ Image" 
                            : task.type === "audio" 
                              ? "🎧 Audio" 
                              : "📹 Video"}
                      </span>
                    </td>
                    <td>
                      <span className={`priority-tag priority-tag--${task.priority}`}>
                        {task.priority}
                      </span>
                    </td>
                    <td className="task-cell-annotator">{task.annotator}</td>
                    <td>
                      <span className={`status-badge status-badge--${task.status}`}>
                        {task.status.replace("_", " ")}
                      </span>
                    </td>
                    <td className="text-center">{task.annotations_count}</td>
                    <td>
                      <div className="task-actions-group">
                        <button
                          onClick={() => onSelectTask(task)}
                          className="btn-action-annotate"
                        >
                          ⚡ Annotate
                        </button>
                        <button
                          onClick={() => handleDeleteTask(task)}
                          className="btn-action-delete"
                          title="Delete this task"
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination controls */}
        {totalPages > 1 && (
          <div className="pagination-bar">
            <button
              onClick={() => setPage((p) => Math.max(p - 1, 1))}
              disabled={page === 1}
              className="btn-paginator"
            >
              Prev
            </button>
            <span className="paginator-label">
              Page {page} of {totalPages} ({totalTasksCount} tasks)
            </span>
            <button
              onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
              disabled={page === totalPages}
              className="btn-paginator"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* Task Creation Modal */}
      {showModal && (
        <div className="modal-overlay animate-fade-in">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Create Annotation Task</h3>
              <button className="modal-close-btn" onClick={() => setShowModal(false)}>✕</button>
            </div>
            
            <form onSubmit={handleCreateTask} className="modal-form">
              <div className="form-group">
                <label className="form-label">Upload Mode</label>
                <div className="upload-mode-selector">
                  <button
                    type="button"
                    className={`btn-mode-select ${uploadMode === "single" ? "active" : ""}`}
                    onClick={() => {
                      setUploadMode("single");
                      setUploadFile(null);
                      setUploadFolderFiles([]);
                    }}
                  >
                    📄 Single File
                  </button>
                  <button
                    type="button"
                    className={`btn-mode-select ${uploadMode === "folder" ? "active" : ""}`}
                    onClick={() => {
                      setUploadMode("folder");
                      setUploadFile(null);
                      setUploadFolderFiles([]);
                      setUploadDatasetType("Object Detection");
                    }}
                  >
                    📁 Folder of Images
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">
                  {uploadMode === "single" ? "Media File" : "Select Folder of Images"}
                </label>
                <div className="file-dropzone">
                  {uploadMode === "single" ? (
                    <input 
                      type="file" 
                      onChange={(e) => {
                        const file = e.target.files[0];
                        setUploadFile(file);
                        if (file) {
                          // Auto-detect a sensible dataset type based on extension
                          const isVideo = file.type.startsWith("video/") || /\.(mp4|webm|ogg|avi|mkv|mov|flv|wmv|3gp|mpg|mpeg)$/i.test(file.name);
                          const isAudio = file.type.startsWith("audio/") || /\.(mp3|wav|ogg)$/i.test(file.name);
                          if (isVideo) setUploadDatasetType("Autonomous Driving");
                          else if (isAudio) setUploadDatasetType("Speech Transcription");
                          else setUploadDatasetType("Object Detection");
                        }
                      }} 
                      accept="image/*,audio/*,video/*,.mkv,.avi,.mov,.flv,.wmv,.3gp"
                      className="file-input"
                      id="modal-file-input"
                      required
                    />
                  ) : (
                    <input 
                      type="file" 
                      webkitdirectory="" 
                      directory="" 
                      multiple
                      onChange={(e) => {
                        const filesList = Array.from(e.target.files);
                        // Filter to include valid images/audio files
                        const mediaFiles = filesList.filter(file => 
                          /\.(png|jpg|jpeg|webp|gif|bmp|mp3|wav|ogg)$/i.test(file.name)
                        );
                        setUploadFolderFiles(mediaFiles);
                        if (mediaFiles.length > 0) {
                          setUploadDatasetType("Object Detection");
                        }
                      }} 
                      className="file-input"
                      id="modal-file-input"
                      required
                    />
                  )}
                  <div className="dropzone-text">
                    {uploadMode === "single" ? (
                      uploadFile ? (
                        <div className="selected-file-info">
                          <span className="file-icon">
                            {uploadFile.type.startsWith("video/") || /\.(mp4|webm|ogg|avi|mkv|mov|flv|wmv|3gp|mpg|mpeg)$/i.test(uploadFile.name) ? "📹" : 
                             uploadFile.type.startsWith("audio/") || /\.(mp3|wav|ogg)$/i.test(uploadFile.name) ? "🎧" : "🖼️"}
                          </span>
                          <div className="file-details">
                            <p className="file-name">{uploadFile.name}</p>
                            <p className="file-size">{(uploadFile.size / (1024 * 1024)).toFixed(2)} MB</p>
                          </div>
                        </div>
                      ) : (
                        <>
                          <span className="upload-cloud-icon">📤</span>
                          <p>Drag and drop or click to choose file</p>
                          <span className="file-types-hint">Supports Images, Audio, & Videos (MP4, MKV, AVI, MOV, etc.)</span>
                        </>
                      )
                    ) : (
                      uploadFolderFiles.length > 0 ? (
                        <div className="selected-file-info">
                          <span className="file-icon">📁</span>
                          <div className="file-details">
                            <p className="file-name">
                              Folder: {uploadFolderFiles[0].webkitRelativePath ? uploadFolderFiles[0].webkitRelativePath.split('/')[0] : "Uploaded Folder"}
                            </p>
                            <p className="file-size">
                              {uploadFolderFiles.length} media files (
                              {(uploadFolderFiles.reduce((acc, f) => acc + f.size, 0) / (1024 * 1024)).toFixed(2)} MB total)
                            </p>
                          </div>
                        </div>
                      ) : (
                        <>
                          <span className="upload-cloud-icon">📁</span>
                          <p>Click to choose a local folder containing images</p>
                          <span className="file-types-hint">All images in the directory structure will be imported as individual tasks</span>
                        </>
                      )
                    )}
                  </div>
                </div>
              </div>
              
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Priority</label>
                  <select 
                    value={uploadPriority} 
                    onChange={(e) => setUploadPriority(e.target.value)}
                    className="form-select"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
                
                <div className="form-group">
                  <label className="form-label">Assign Annotator</label>
                  <select 
                    value={uploadAnnotator} 
                    onChange={(e) => setUploadAnnotator(e.target.value)}
                    className="form-select"
                    required
                  >
                    {annotatorStats.map(ann => (
                      <option key={ann.id} value={ann.name}>{ann.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Language</label>
                  <input 
                    type="text" 
                    value={uploadLanguage} 
                    onChange={(e) => setUploadLanguage(e.target.value)}
                    className="form-input"
                    placeholder="e.g. English, Hindi, Tamil"
                    required
                  />
                </div>
                
                <div className="form-group">
                  <label className="form-label">Dataset Type</label>
                  <input 
                    type="text" 
                    value={uploadDatasetType} 
                    onChange={(e) => setUploadDatasetType(e.target.value)}
                    className="form-input"
                    placeholder="e.g. Autonomous Driving, OCR"
                    required
                  />
                </div>
              </div>
              
              <div className="modal-actions">
                <button 
                  type="button" 
                  onClick={() => setShowModal(false)} 
                  className="btn-modal-cancel"
                  disabled={isUploading}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn-modal-submit"
                  disabled={isUploading}
                >
                  {isUploading ? (
                    <>
                      <span className="spinner-mini"></span> Uploading...
                    </>
                  ) : "Create Task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Dashboard;

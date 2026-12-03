import React from "react";

function TaskFilters({ filters, setFilters, onClear }) {
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  return (
    <div className="filters-container">
      <div className="filters-search-wrapper">
        <span className="filters-search-icon">🔍</span>
        <input
          type="text"
          name="query"
          placeholder="Search by ID, filename, or annotator..."
          value={filters.query}
          onChange={handleChange}
          className="filter-search-input"
        />
      </div>

      <div className="filters-grid">
        <div className="filter-group">
          <label>Type</label>
          <select name="type" value={filters.type} onChange={handleChange}>
            <option value="">All Types</option>
            <option value="image">🖼️ Image</option>
            <option value="audio">🎧 Audio</option>
            <option value="video">📹 Video</option>
          </select>
        </div>

        <div className="filter-group">
          <label>Status</label>
          <select name="status" value={filters.status} onChange={handleChange}>
            <option value="">All Statuses</option>
            <option value="pending">⏳ Pending</option>
            <option value="in_review">📋 In Review</option>
            <option value="completed">✅ Completed</option>
          </select>
        </div>

        <div className="filter-group">
          <label>Priority</label>
          <select name="priority" value={filters.priority} onChange={handleChange}>
            <option value="">All Priorities</option>
            <option value="high">🔴 High</option>
            <option value="medium">🟡 Medium</option>
            <option value="low">🔵 Low</option>
          </select>
        </div>

        <div className="filter-group">
          <label>Language</label>
          <select name="language" value={filters.language} onChange={handleChange}>
            <option value="">All Languages</option>
            <option value="English">English</option>
            <option value="Hindi">Hindi</option>
            <option value="Kannada">Kannada</option>
          </select>
        </div>

        <div className="filter-group">
          <label>Dataset</label>
          <select name="dataset_type" value={filters.dataset_type} onChange={handleChange}>
            <option value="">All Datasets</option>
            <option value="Traffic">Traffic</option>
            <option value="Transit Audio">Transit Audio</option>
            <option value="Market Speech">Market Speech</option>
            <option value="Autonomous Driving">Autonomous Driving</option>
            <option value="General">General</option>
          </select>
        </div>
      </div>

      <button className="btn-clear-filters" onClick={onClear}>
        🧹 Clear Filters
      </button>
    </div>
  );
}

export default TaskFilters;

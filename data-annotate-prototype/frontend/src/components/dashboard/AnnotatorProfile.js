import React, { useState, useEffect } from "react";
import axios from "axios";

function AnnotatorProfile({ showToast }) {
  const [annotators, setAnnotators] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [profile, setProfile] = useState(null);
  const [pendingTasks, setPendingTasks] = useState([]);
  const [feedback, setFeedback] = useState("");
  const [reviewTaskId, setReviewTaskId] = useState("");
  const [reviewStatus, setReviewStatus] = useState("approved"); // approved / rejected

  const fetchAnnotators = async () => {
    try {
      const res = await axios.get("http://127.0.0.1:5000/stats/annotator-progress");
      setAnnotators(res.data);
      if (res.data.length > 0 && !selectedId) {
        setSelectedId(res.data[0].id);
      }
    } catch (err) {
      console.error("Error loading annotators list:", err);
    }
  };

  const fetchProfile = async (id) => {
    if (!id) return;
    try {
      const res = await axios.get(`http://127.0.0.1:5000/annotator/${id}/stats`);
      setProfile(res.data);
    } catch (err) {
      console.error("Error loading annotator profile:", err);
    }
  };

  const fetchPendingReviews = async (annName) => {
    if (!annName) return;
    try {
      const res = await axios.get("http://127.0.0.1:5000/tasks/filter", {
        params: { annotator: annName, status: "in_review" },
      });
      setPendingTasks(res.data.tasks);
      if (res.data.tasks.length > 0) {
        setReviewTaskId(res.data.tasks[0].id);
      } else {
        setReviewTaskId("");
      }
    } catch (err) {
      console.error("Error loading pending tasks:", err);
    }
  };

  useEffect(() => {
    fetchAnnotators();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedId) {
      fetchProfile(selectedId);
      const selAnn = annotators.find((a) => a.id === selectedId);
      if (selAnn) {
        fetchPendingReviews(selAnn.name);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, annotators]);

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewTaskId) return alert("Select a task to review");

    try {
      const res = await axios.post("http://127.0.0.1:5000/review/submit", {
        task_id: reviewTaskId,
        annotator_id: selectedId,
        status: reviewStatus,
        feedback: feedback,
      });

      showToast(
        `Review submitted! New Accuracy: ${res.data.accuracy_score}%`,
        reviewStatus === "approved" ? "success" : "warning"
      );

      // Reset state and reload
      setFeedback("");
      fetchAnnotators(); // Trigger profile update too
    } catch (err) {
      console.error("Review submission failed:", err);
      showToast("Submission failed. Try again.", "error");
    }
  };

  // Determine Badge Tier
  const getBadgeClass = (score) => {
    if (score >= 90) return "badge-gold";
    if (score >= 80) return "badge-silver";
    return "badge-warning";
  };

  const getBadgeText = (score) => {
    if (score >= 90) return "⭐ Expert Gold Tier";
    if (score >= 80) return "🥈 Specialist Silver Tier";
    return "⚠️ Action Required (Low accuracy)";
  };

  return (
    <div className="annotators-page-wrapper animate-fade-in">
      <div className="annotators-sidebar-panel">
        <h3 className="panel-title">Annotators Team</h3>
        <div className="annotators-team-list">
          {annotators.map((ann) => {
            const isLow = ann.accuracy < 80;
            return (
              <div
                key={ann.id}
                className={`annotator-team-card ${
                  selectedId === ann.id ? "annotator-team-card--active" : ""
                } ${isLow ? "annotator-team-card--low" : ""}`}
                onClick={() => setSelectedId(ann.id)}
              >
                <div className="team-card-header">
                  <span className="team-card-name">{ann.name}</span>
                  {isLow && <span className="warning-indicator">🔴 Warning</span>}
                </div>
                <div className="team-card-score">Accuracy: {ann.accuracy}%</div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="annotator-profile-workspace">
        {profile ? (
          <>
            {/* Header / Meta */}
            <div className="profile-hero-card">
              <div className="profile-hero-main">
                <span className="profile-avatar">🧑‍💻</span>
                <div>
                  <h2 className="profile-name">{profile.name}</h2>
                  <span className={`profile-badge ${getBadgeClass(profile.accuracy_score)}`}>
                    {getBadgeText(profile.accuracy_score)}
                  </span>
                </div>
              </div>

              <div className="profile-stats-dashboard">
                <div className="profile-stat-item">
                  <span className="profile-stat-label">Total Submissions</span>
                  <span className="profile-stat-val">{profile.total_annotations}</span>
                </div>
                <div className="profile-stat-item border-green">
                  <span className="profile-stat-label">Approved Annotations</span>
                  <span className="profile-stat-val text-green">{profile.correct_annotations}</span>
                </div>
                <div className="profile-stat-item border-red">
                  <span className="profile-stat-label">Rejected Annotations</span>
                  <span className="profile-stat-val text-red">{profile.rejected_annotations}</span>
                </div>
                <div className="profile-stat-item border-blue">
                  <span className="profile-stat-label">Accuracy Score</span>
                  <span className={`profile-stat-val ${profile.accuracy_score < 80 ? "text-red" : "text-blue"}`}>
                    {profile.accuracy_score}%
                  </span>
                </div>
              </div>
            </div>

            {/* Content Row: History vs Review Submit */}
            <div className="profile-content-row">
              {/* History Table */}
              <div className="dashboard-panel history-panel">
                <h3 className="panel-title">Quality Verification History</h3>
                <div className="history-table-wrapper">
                  <table className="history-table">
                    <thead>
                      <tr>
                        <th>Task ID</th>
                        <th>Decision</th>
                        <th>Reviewer Feedback</th>
                        <th>Timestamp</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profile.history && profile.history.length > 0 ? (
                        profile.history.map((record, index) => (
                          <tr key={index}>
                            <td className="task-cell-id">{record.task_id}</td>
                            <td>
                              <span
                                className={`review-status-tag status-${record.status}`}
                              >
                                {record.status}
                              </span>
                            </td>
                            <td className="feedback-text" title={record.feedback}>
                              {record.feedback || "No comments provided"}
                            </td>
                            <td className="timestamp-text">
                              {new Date(record.timestamp).toLocaleString()}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="4" className="table-empty">
                            No verification history records found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Review Panel */}
              <div className="dashboard-panel review-submit-panel">
                <h3 className="panel-title">Quality Assurance Review Console</h3>
                {pendingTasks.length > 0 ? (
                  <form onSubmit={handleReviewSubmit} className="review-form">
                    <div className="form-group">
                      <label>Task in Review</label>
                      <select
                        value={reviewTaskId}
                        onChange={(e) => setReviewTaskId(e.target.value)}
                        required
                      >
                        {pendingTasks.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.id} - {t.filename} ({t.type})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="form-group">
                      <label>Review Outcome</label>
                      <div className="radio-group">
                        <label className="radio-label">
                          <input
                            type="radio"
                            value="approved"
                            checked={reviewStatus === "approved"}
                            onChange={() => setReviewStatus("approved")}
                          />
                          <span className="radio-box text-green">🟢 Approve Task</span>
                        </label>
                        <label className="radio-label">
                          <input
                            type="radio"
                            value="rejected"
                            checked={reviewStatus === "rejected"}
                            onChange={() => setReviewStatus("rejected")}
                          />
                          <span className="radio-box text-red">🔴 Reject Task</span>
                        </label>
                      </div>
                    </div>

                    <div className="form-group">
                      <label>Reviewer Feedback</label>
                      <textarea
                        rows="3"
                        placeholder="Provide detailed quality feedback for the annotator..."
                        value={feedback}
                        onChange={(e) => setFeedback(e.target.value)}
                        required
                      />
                    </div>

                    <button type="submit" className="btn-primary">
                      ⚖️ Submit QA Verification
                    </button>
                  </form>
                ) : (
                  <div className="review-empty-state">
                    <span className="review-empty-icon">☕</span>
                    <h4>All Caught Up!</h4>
                    <p>There are no pending tasks in review for {profile.name} at this time.</p>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="profile-empty-state">Select an annotator to review their profile details.</div>
        )}
      </div>
    </div>
  );
}

export default AnnotatorProfile;

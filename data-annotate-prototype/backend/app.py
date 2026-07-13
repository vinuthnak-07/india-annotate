from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import os
import json
import time

app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_FOLDER = os.path.join(BASE_DIR, "uploads")
ANNOTATIONS_FOLDER = os.path.join(BASE_DIR, "annotations")
VIDEO_UPLOAD_FOLDER = os.path.join(UPLOAD_FOLDER, "videos")
VIDEO_ANNOTATIONS_FOLDER = os.path.join(ANNOTATIONS_FOLDER, "videos")

os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(ANNOTATIONS_FOLDER, exist_ok=True)
os.makedirs(VIDEO_UPLOAD_FOLDER, exist_ok=True)
os.makedirs(VIDEO_ANNOTATIONS_FOLDER, exist_ok=True)

app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER
app.config["ANNOTATIONS_FOLDER"] = ANNOTATIONS_FOLDER
app.config["VIDEO_UPLOAD_FOLDER"] = VIDEO_UPLOAD_FOLDER
app.config["VIDEO_ANNOTATIONS_FOLDER"] = VIDEO_ANNOTATIONS_FOLDER

# Paths to our local database files
TASKS_DB_PATH = os.path.join(BASE_DIR, "tasks.json")
ANNOTATORS_DB_PATH = os.path.join(BASE_DIR, "annotators.json")

# Helper function to load and save data helper
def load_db(path, default=[]):
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return default
    return default

def save_db(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)

# --- Existing Endpoints ---

@app.route("/upload", methods=["POST"])
def upload_file():
    if "file" not in request.files and "files" not in request.files:
        return jsonify({"error": "No file part"}), 400

    uploaded_files = request.files.getlist("file") + request.files.getlist("files")
    if not uploaded_files or (len(uploaded_files) == 1 and uploaded_files[0].filename == ""):
        return jsonify({"error": "No selected file"}), 400

    priority = request.form.get("priority", "medium").strip()
    annotator_name = request.form.get("annotator", "Jane Doe").strip()
    language = request.form.get("language", "English").strip()
    dataset_type = request.form.get("dataset_type", "General").strip()

    annotators = load_db(ANNOTATORS_DB_PATH)
    matched_ann = next((a for a in annotators if a["name"].lower() == annotator_name.lower()), None)
    if matched_ann:
        ann_id = matched_ann["id"]
        ann_name = matched_ann["name"]
    else:
        ann_id = "ann_01"
        ann_name = "Jane Doe"

    tasks = load_db(TASKS_DB_PATH)
    results = []
    base_time = int(time.time())

    for idx, file in enumerate(uploaded_files):
        raw_filename = file.filename
        if not raw_filename or raw_filename == "":
            continue

        # Sanitize filename / path to prevent directory traversal
        clean_path = os.path.normpath(raw_filename).replace("\\", "/")
        parts = clean_path.split("/")
        parts = [p for p in parts if p and p != ".."]
        filename = "/".join(parts)

        # Skip files that aren't typical image/audio formats
        if not filename.lower().endswith((".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".mp3", ".wav", ".ogg")):
            continue

        save_path = os.path.join(app.config["UPLOAD_FOLDER"], filename)
        # Create directories if they don't exist
        os.makedirs(os.path.dirname(save_path), exist_ok=True)
        file.save(save_path)

        task_id = f"task_{base_time}_{idx}"
        if not any(t["filename"] == filename for t in tasks):
            new_task = {
                "id": task_id,
                "filename": filename,
                "type": "audio" if filename.endswith((".mp3", ".wav", ".ogg")) else "image",
                "status": "pending",
                "annotator": ann_name,
                "annotator_id": ann_id,
                "priority": priority,
                "language": language,
                "dataset_type": dataset_type,
                "date_uploaded": time.strftime("%Y-%m-%d"),
                "annotations_count": 0
            }
            tasks.append(new_task)

            # Initialize empty annotations file if not exists
            ann_path = os.path.join(app.config["ANNOTATIONS_FOLDER"], f"{filename}.json")
            os.makedirs(os.path.dirname(ann_path), exist_ok=True)
            if not os.path.exists(ann_path):
                with open(ann_path, "w") as f:
                    json.dump({"filename": filename, "annotations": []}, f, indent=2)

        results.append(filename)

    save_db(TASKS_DB_PATH, tasks)
    return jsonify({"filenames": results}), 200

@app.route("/uploads/<path:filename>", methods=["GET"])
def serve_upload(filename):
    return send_from_directory(app.config["UPLOAD_FOLDER"], filename)

@app.route("/annotations/<path:filename>", methods=["GET"])
def get_annotations(filename):
    ann_path = os.path.join(app.config["ANNOTATIONS_FOLDER"], f"{filename}.json")
    if os.path.exists(ann_path):
        with open(ann_path, "r") as f:
            data = json.load(f)
        return jsonify(data), 200
    else:
        return jsonify({"filename": filename, "annotations": []}), 200

@app.route("/annotations", methods=["POST"])
def save_annotations():
    payload = request.get_json(force=True)
    filename = payload.get("filename")
    annotations = payload.get("annotations", [])
    if not filename:
        return jsonify({"error": "filename required"}), 400

    ann_path = os.path.join(app.config["ANNOTATIONS_FOLDER"], f"{filename}.json")
    os.makedirs(os.path.dirname(ann_path), exist_ok=True)
    with open(ann_path, "w") as f:
        json.dump({"filename": filename, "annotations": annotations}, f, indent=2)

    # Update tasks database
    tasks = load_db(TASKS_DB_PATH)
    updated = False
    for task in tasks:
        if task["filename"] == filename:
            task["annotations_count"] = len(annotations)
            # Auto-promote to in_review when annotations are saved
            if task["status"] == "pending":
                task["status"] = "in_review"
            updated = True
    if updated:
        save_db(TASKS_DB_PATH, tasks)

    return jsonify({"status": "ok"}), 200

# --- Annotation Progress Tracker APIs ---

@app.route("/stats/overview", methods=["GET"])
def get_stats_overview():
    tasks = load_db(TASKS_DB_PATH)
    total = len(tasks)
    completed = sum(1 for t in tasks if t["status"] == "completed")
    pending = sum(1 for t in tasks if t["status"] == "pending")
    in_review = sum(1 for t in tasks if t["status"] == "in_review")
    
    completion_rate = int((completed / total * 100)) if total > 0 else 0
    
    return jsonify({
        "total_tasks": total,
        "completed": completed,
        "pending": pending,
        "in_review": in_review,
        "completion_rate": completion_rate
    }), 200

@app.route("/stats/annotator-progress", methods=["GET"])
def get_annotator_progress():
    tasks = load_db(TASKS_DB_PATH)
    annotators = load_db(ANNOTATORS_DB_PATH)
    
    progress_map = {}
    for ann in annotators:
        progress_map[ann["name"]] = {
            "id": ann["id"],
            "name": ann["name"],
            "completed": 0,
            "pending": 0,
            "in_review": 0,
            "total": 0,
            "accuracy": ann["accuracy_score"]
        }
        
    for task in tasks:
        ann_name = task.get("annotator", "Unknown")
        if ann_name not in progress_map:
            progress_map[ann_name] = {
                "id": task.get("annotator_id", "unknown"),
                "name": ann_name,
                "completed": 0,
                "pending": 0,
                "in_review": 0,
                "total": 0,
                "accuracy": 0.0
            }
        
        progress_map[ann_name]["total"] += 1
        status = task.get("status")
        if status == "completed":
            progress_map[ann_name]["completed"] += 1
        elif status == "pending":
            progress_map[ann_name]["pending"] += 1
        elif status == "in_review":
            progress_map[ann_name]["in_review"] += 1
            
    return jsonify(list(progress_map.values())), 200

# --- Annotator Quality Score System APIs ---

@app.route("/annotator/<id>/stats", methods=["GET"])
def get_annotator_stats(id):
    annotators = load_db(ANNOTATORS_DB_PATH)
    annotator = next((a for a in annotators if a["id"] == id), None)
    if not annotator:
        return jsonify({"error": "Annotator not found"}), 404
        
    return jsonify(annotator), 200

@app.route("/review/submit", methods=["POST"])
def submit_review():
    payload = request.get_json(force=True)
    task_id = payload.get("task_id")
    annotator_id = payload.get("annotator_id")
    status = payload.get("status") # "approved" or "rejected"
    feedback = payload.get("feedback", "")
    
    if not task_id or not annotator_id or not status:
        return jsonify({"error": "task_id, annotator_id, and status are required"}), 400
        
    # Update task status
    tasks = load_db(TASKS_DB_PATH)
    task = next((t for t in tasks if t["id"] == task_id), None)
    if task:
        task["status"] = "completed" if status == "approved" else "pending"
        save_db(TASKS_DB_PATH, tasks)
        
    # Update annotator stats
    annotators = load_db(ANNOTATORS_DB_PATH)
    annotator = next((a for a in annotators if a["id"] == annotator_id), None)
    if annotator:
        annotator["total_annotations"] += 1
        if status == "approved":
            annotator["correct_annotations"] += 1
        else:
            annotator["rejected_annotations"] += 1
            
        # Recalculate score
        total = annotator["total_annotations"]
        correct = annotator["correct_annotations"]
        annotator["accuracy_score"] = round((correct / total) * 100, 1) if total > 0 else 0.0
        
        # Add to history
        annotator["history"].insert(0, {
            "task_id": task_id,
            "status": status,
            "feedback": feedback,
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        })
        save_db(ANNOTATORS_DB_PATH, annotators)
        
        return jsonify({
            "status": "ok", 
            "accuracy_score": annotator["accuracy_score"], 
            "total_annotations": annotator["total_annotations"]
        }), 200
        
    return jsonify({"error": "Annotator stats not found"}), 404

# --- Delete Task API ---

@app.route("/tasks/<task_id>", methods=["DELETE"])
def delete_task(task_id):
    tasks = load_db(TASKS_DB_PATH)
    task = next((t for t in tasks if t["id"] == task_id), None)
    if not task:
        return jsonify({"error": "Task not found"}), 404

    filename = task["filename"]
    task_type = task.get("type", "image")

    # Remove the uploaded file(s)
    if task_type == "video":
        file_path = os.path.join(app.config["VIDEO_UPLOAD_FOLDER"], filename)
        if os.path.exists(file_path):
            os.remove(file_path)
    elif task_type == "image_folder":
        import shutil
        folder_path = os.path.join(app.config["UPLOAD_FOLDER"], filename)
        if os.path.isdir(folder_path):
            shutil.rmtree(folder_path)
    else:
        file_path = os.path.join(app.config["UPLOAD_FOLDER"], filename)
        if os.path.exists(file_path):
            os.remove(file_path)

    # Remove the annotation file
    if task_type == "video":
        ann_path = os.path.join(app.config["VIDEO_ANNOTATIONS_FOLDER"], f"{filename}.json")
    else:
        ann_path = os.path.join(app.config["ANNOTATIONS_FOLDER"], f"{filename}.json")
    if os.path.exists(ann_path):
        os.remove(ann_path)

    # Remove the task from the database
    tasks = [t for t in tasks if t["id"] != task_id]
    save_db(TASKS_DB_PATH, tasks)

    return jsonify({"status": "ok", "message": f"Task {task_id} deleted successfully"}), 200

# --- Folder Upload (single task for entire folder) ---

@app.route("/upload/folder", methods=["POST"])
def upload_folder():
    uploaded_files = request.files.getlist("files")
    if not uploaded_files or (len(uploaded_files) == 1 and uploaded_files[0].filename == ""):
        return jsonify({"error": "No files uploaded"}), 400

    priority = request.form.get("priority", "medium").strip()
    annotator_name = request.form.get("annotator", "Jane Doe").strip()
    language = request.form.get("language", "English").strip()
    dataset_type = request.form.get("dataset_type", "General").strip()

    annotators = load_db(ANNOTATORS_DB_PATH)
    matched_ann = next((a for a in annotators if a["name"].lower() == annotator_name.lower()), None)
    if matched_ann:
        ann_id = matched_ann["id"]
        ann_name = matched_ann["name"]
    else:
        ann_id = "ann_01"
        ann_name = "Jane Doe"

    # Derive a folder name from the first file's relative path, or generate one
    first_path = uploaded_files[0].filename or ""
    clean_first = os.path.normpath(first_path).replace("\\", "/")
    parts = [p for p in clean_first.split("/") if p and p != ".."]
    folder_name = parts[0] if len(parts) > 1 else f"folder_{int(time.time())}"

    # Create destination folder
    folder_dest = os.path.join(app.config["UPLOAD_FOLDER"], folder_name)
    os.makedirs(folder_dest, exist_ok=True)

    saved_files = []
    for file in uploaded_files:
        raw_filename = file.filename
        if not raw_filename or raw_filename == "":
            continue

        # Only accept typical image formats
        if not raw_filename.lower().endswith((".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp")):
            continue

        # Use just the basename for saving (flatten into folder)
        basename = os.path.basename(raw_filename)
        save_path = os.path.join(folder_dest, basename)
        file.save(save_path)
        saved_files.append(basename)

    if not saved_files:
        return jsonify({"error": "No valid image files found in the upload"}), 400

    # Create ONE task entry for the entire folder
    tasks = load_db(TASKS_DB_PATH)
    task_id = f"task_{int(time.time())}"

    if not any(t.get("filename") == folder_name and t.get("type") == "image_folder" for t in tasks):
        new_task = {
            "id": task_id,
            "filename": folder_name,
            "type": "image_folder",
            "status": "pending",
            "annotator": ann_name,
            "annotator_id": ann_id,
            "priority": priority,
            "language": language,
            "dataset_type": dataset_type,
            "date_uploaded": time.strftime("%Y-%m-%d"),
            "annotations_count": 0,
            "files": sorted(saved_files),
            "file_count": len(saved_files)
        }
        tasks.append(new_task)
        save_db(TASKS_DB_PATH, tasks)

    # Initialize empty annotations file for the folder
    ann_path = os.path.join(app.config["ANNOTATIONS_FOLDER"], f"{folder_name}.json")
    os.makedirs(os.path.dirname(ann_path), exist_ok=True)
    if not os.path.exists(ann_path):
        per_file_anns = {fname: [] for fname in sorted(saved_files)}
        with open(ann_path, "w") as f:
            json.dump({"folder": folder_name, "files": sorted(saved_files), "annotations": per_file_anns}, f, indent=2)

    return jsonify({
        "folder": folder_name,
        "task_id": task_id,
        "file_count": len(saved_files),
        "files": sorted(saved_files)
    }), 200

# --- Folder Annotations API ---

@app.route("/annotations/folder/<folder_name>", methods=["GET"])
def get_folder_annotations(folder_name):
    ann_path = os.path.join(app.config["ANNOTATIONS_FOLDER"], f"{folder_name}.json")
    if os.path.exists(ann_path):
        with open(ann_path, "r") as f:
            data = json.load(f)
        return jsonify(data), 200
    else:
        return jsonify({"folder": folder_name, "files": [], "annotations": {}}), 200

@app.route("/annotations/folder/<folder_name>", methods=["POST"])
def save_folder_annotations(folder_name):
    payload = request.get_json(force=True)
    annotations = payload.get("annotations", {})

    ann_path = os.path.join(app.config["ANNOTATIONS_FOLDER"], f"{folder_name}.json")
    os.makedirs(os.path.dirname(ann_path), exist_ok=True)

    # Load existing to preserve file list
    existing = {}
    if os.path.exists(ann_path):
        with open(ann_path, "r") as f:
            existing = json.load(f)

    files_list = existing.get("files", list(annotations.keys()))
    with open(ann_path, "w") as f:
        json.dump({"folder": folder_name, "files": files_list, "annotations": annotations}, f, indent=2)

    # Update task annotations count
    tasks = load_db(TASKS_DB_PATH)
    total_ann = sum(len(v) for v in annotations.values())
    for task in tasks:
        if task.get("filename") == folder_name and task.get("type") == "image_folder":
            task["annotations_count"] = total_ann
            if task["status"] == "pending" and total_ann > 0:
                task["status"] = "in_review"
            break
    save_db(TASKS_DB_PATH, tasks)

    return jsonify({"status": "ok", "total_annotations": total_ann}), 200

# --- List files in a folder task ---

@app.route("/folder/<folder_name>/files", methods=["GET"])
def list_folder_files(folder_name):
    folder_path = os.path.join(app.config["UPLOAD_FOLDER"], folder_name)
    if not os.path.isdir(folder_path):
        return jsonify({"error": "Folder not found"}), 404
    files = sorted([
        f for f in os.listdir(folder_path)
        if f.lower().endswith((".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"))
    ])
    return jsonify({"folder": folder_name, "files": files, "count": len(files)}), 200

# --- Search + Filter Tasks APIs ---

@app.route("/tasks/search", methods=["GET"])
@app.route("/tasks/filter", methods=["GET"])
def search_and_filter_tasks():
    tasks = load_db(TASKS_DB_PATH)
    
    # Extract query params
    search_q = request.args.get("query", "").lower()
    task_type = request.args.get("type", "") # "image", "audio", "video"
    status = request.args.get("status", "") # "completed", "pending", "in_review"
    priority = request.args.get("priority", "") # "low", "medium", "high"
    annotator = request.args.get("annotator", "")
    language = request.args.get("language", "")
    dataset_type = request.args.get("dataset_type", "")
    
    filtered_tasks = []
    for task in tasks:
        # Search match (ID, filename, or annotator)
        if search_q:
            match_id = search_q in task["id"].lower()
            match_file = search_q in task["filename"].lower()
            match_ann = search_q in task["annotator"].lower()
            if not (match_id or match_file or match_ann):
                continue
                
        # Dropdown filters
        if task_type and task["type"] != task_type:
            continue
        if status and task["status"] != status:
            continue
        if priority and task["priority"] != priority:
            continue
        if annotator and task["annotator"] != annotator:
            continue
        if language and task["language"] != language:
            continue
        if dataset_type and task["dataset_type"] != dataset_type:
            continue
            
        filtered_tasks.append(task)
        
    # Implement basic pagination
    page = int(request.args.get("page", 1))
    limit = int(request.args.get("limit", 10))
    start_idx = (page - 1) * limit
    end_idx = start_idx + limit
    
    paginated_tasks = filtered_tasks[start_idx:end_idx]
    
    return jsonify({
        "tasks": paginated_tasks,
        "total": len(filtered_tasks),
        "page": page,
        "limit": limit,
        "total_pages": (len(filtered_tasks) + limit - 1) // limit
    }), 200

# --- Video Annotation Module APIs ---

@app.route("/upload/video", methods=["POST"])
def upload_video():
    if "file" not in request.files:
        return jsonify({"error": "No file part"}), 400
    file = request.files["file"]
    if file.filename == "":
        return jsonify({"error": "No selected file"}), 400

    filename = file.filename
    _, ext = os.path.splitext(filename)
    ext = ext.lower()
    
    is_browser_supported = ext in (".mp4", ".webm", ".ogg")
    
    if not is_browser_supported:
        base_name, _ = os.path.splitext(filename)
        target_filename = f"{base_name}_converted.mp4"
    else:
        target_filename = filename

    temp_filename = f"temp_{int(time.time())}_{filename}" if not is_browser_supported else target_filename
    save_path = os.path.join(app.config["VIDEO_UPLOAD_FOLDER"], temp_filename)
    file.save(save_path)

    final_path = os.path.join(app.config["VIDEO_UPLOAD_FOLDER"], target_filename)

    if not is_browser_supported:
        try:
            import imageio_ffmpeg
            import subprocess
            ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
            
            cmd = [
                ffmpeg_exe,
                "-y",
                "-i", save_path,
                "-c:v", "libx264",
                "-profile:v", "baseline",
                "-level", "3.0",
                "-pix_fmt", "yuv420p",
                "-c:a", "aac",
                "-strict", "experimental",
                final_path
            ]
            
            subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True, timeout=60)
            
            if os.path.exists(save_path):
                os.remove(save_path)
        except Exception as e:
            print("Transcoding failed, falling back to original:", str(e))
            fallback_path = os.path.join(app.config["VIDEO_UPLOAD_FOLDER"], filename)
            if os.path.exists(save_path):
                os.rename(save_path, fallback_path)
            target_filename = filename

    priority = request.form.get("priority", "high").strip()
    annotator_name = request.form.get("annotator", "Rahul Kumar").strip()
    language = request.form.get("language", "English").strip()
    dataset_type = request.form.get("dataset_type", "Autonomous Driving").strip()

    annotators = load_db(ANNOTATORS_DB_PATH)
    matched_ann = next((a for a in annotators if a["name"].lower() == annotator_name.lower()), None)
    if matched_ann:
        ann_id = matched_ann["id"]
        ann_name = matched_ann["name"]
    else:
        ann_id = "ann_03"
        ann_name = "Rahul Kumar"

    # Add to tasks.json db
    tasks = load_db(TASKS_DB_PATH)
    task_id = f"task_{int(time.time())}"
    if not any(t["filename"] == target_filename for t in tasks):
        new_task = {
            "id": task_id,
            "filename": target_filename,
            "video_file": target_filename,
            "type": "video",
            "status": "pending",
            "annotator": ann_name,
            "annotator_id": ann_id,
            "priority": priority,
            "language": language,
            "dataset_type": dataset_type,
            "date_uploaded": time.strftime("%Y-%m-%d"),
            "annotations_count": 0
        }
        tasks.append(new_task)
        save_db(TASKS_DB_PATH, tasks)

    # Initialize empty annotations file if not exists
    ann_path = os.path.join(app.config["VIDEO_ANNOTATIONS_FOLDER"], f"{target_filename}.json")
    if not os.path.exists(ann_path):
        with open(ann_path, "w") as f:
            json.dump({"video_id": task_id, "frames": []}, f, indent=2)

    return jsonify({"filename": target_filename, "video_id": task_id}), 200

@app.route("/video/<id>/frames", methods=["GET"])
def get_video_frames(id):
    # Find video task
    tasks = load_db(TASKS_DB_PATH)
    task = next((t for t in tasks if t["id"] == id), None)
    if not task:
        return jsonify({"error": "Video task not found"}), 404
        
    # Since we extract frames on the client side, we send back details
    # to let the client load the video file.
    video_filename = task.get("video_file", task.get("filename"))
    video_url = f"http://127.0.0.1:5000/uploads/videos/{video_filename}"
    
    # Return video details (mock default metadata, client will determine duration)
    return jsonify({
        "video_id": id,
        "filename": task.get("filename", video_filename),
        "video_url": video_url,
        "estimated_fps": 30,
        "message": "Dynamic client-side decoding enabled. Please load the video_url directly."
    }), 200

@app.route("/uploads/videos/<path:filename>", methods=["GET"])
def serve_video_upload(filename):
    return send_from_directory(app.config["VIDEO_UPLOAD_FOLDER"], filename)

@app.route("/video/<id>/annotations", methods=["GET", "POST"])
def video_annotations(id):
    # Find video task
    tasks = load_db(TASKS_DB_PATH)
    task = next((t for t in tasks if t["id"] == id), None)
    if not task:
        return jsonify({"error": "Video task not found"}), 404
        
    filename = task.get("video_file", task.get("filename"))
    ann_path = os.path.join(app.config["VIDEO_ANNOTATIONS_FOLDER"], f"{filename}.json")
    
    if request.method == "POST":
        payload = request.get_json(force=True)
        frames = payload.get("frames", [])
        
        # Save annotations
        with open(ann_path, "w") as f:
            json.dump({"video_id": id, "frames": frames}, f, indent=2)
            
        # Update tasks count
        total_boxes = sum(len(f.get("annotations", [])) for f in frames)
        task["annotations_count"] = total_boxes
        if task["status"] == "pending":
            task["status"] = "in_review"
        save_db(TASKS_DB_PATH, tasks)
        
        return jsonify({"status": "ok", "saved_boxes": total_boxes}), 200
    else:
        if os.path.exists(ann_path):
            with open(ann_path, "r") as f:
                data = json.load(f)
            return jsonify(data), 200
        else:
            return jsonify({"video_id": id, "frames": []}), 200

if __name__ == "__main__":
    app.run(debug=True, port=5000)

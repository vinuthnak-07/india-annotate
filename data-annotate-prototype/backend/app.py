from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import os
import json

app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_FOLDER = os.path.join(BASE_DIR, "uploads")
ANNOTATIONS_FOLDER = os.path.join(BASE_DIR, "annotations")

os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(ANNOTATIONS_FOLDER, exist_ok=True)

app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER
app.config["ANNOTATIONS_FOLDER"] = ANNOTATIONS_FOLDER


@app.route("/upload", methods=["POST"])
def upload_file():
    if "file" not in request.files:
        return jsonify({"error": "No file part"}), 400
    file = request.files["file"]
    if file.filename == "":
        return jsonify({"error": "No selected file"}), 400

    filename = file.filename
    save_path = os.path.join(app.config["UPLOAD_FOLDER"], filename)
    file.save(save_path)

    # initialize empty annotations file if not exists
    ann_path = os.path.join(app.config["ANNOTATIONS_FOLDER"], f"{filename}.json")
    if not os.path.exists(ann_path):
        with open(ann_path, "w") as f:
            json.dump({"filename": filename, "annotations": []}, f, indent=2)

    return jsonify({"filename": filename}), 200


@app.route("/uploads/<path:filename>", methods=["GET"])
def serve_upload(filename):
    # serve uploaded image
    return send_from_directory(app.config["UPLOAD_FOLDER"], filename)


@app.route("/annotations/<path:filename>", methods=["GET"])
def get_annotations(filename):
    ann_path = os.path.join(app.config["ANNOTATIONS_FOLDER"], f"{filename}.json")
    if os.path.exists(ann_path):
        with open(ann_path, "r") as f:
            data = json.load(f)
        return jsonify(data), 200
    else:
        # return empty structure if not found
        return jsonify({"filename": filename, "annotations": []}), 200


@app.route("/annotations", methods=["POST"])
def save_annotations():
    payload = request.get_json(force=True)
    filename = payload.get("filename")
    annotations = payload.get("annotations", [])
    if not filename:
        return jsonify({"error": "filename required"}), 400

    ann_path = os.path.join(app.config["ANNOTATIONS_FOLDER"], f"{filename}.json")
    with open(ann_path, "w") as f:
        json.dump({"filename": filename, "annotations": annotations}, f, indent=2)
    return jsonify({"status": "ok"}), 200


if __name__ == "__main__":
    app.run(debug=True, port=5000)

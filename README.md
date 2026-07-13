IndiaAnnotate --> A crowdsourced data annotation platform designed for Indian image and audio datasets.
IndiaAnnotate is a full-stack web application that enables organizations, researchers, and AI developers to create high-quality annotated datasets through a crowdsourced workforce. The platform focuses on India's linguistic and visual diversity by supporting regional languages, accents, and real-world Indian datasets.
It provides annotation tools for both **images** and **audio**, while maintaining annotation quality through multi-level validation and reviewer verification.

Features
Image annotation using bounding boxes
Audio annotation with timestamp-based labeling
Crowdsourced task allocation
Multi-annotator validation for improved quality
Reviewer-based quality assurance
Structured JSON annotation output
REST API-based architecture
Organized media storage for images and audio
Scalable backend suitable for large annotation projects


## Problem Statement
Most existing annotation platforms are:
* Expensive
* Not designed for Indian datasets
* Limited in supporting regional languages and accents
* Difficult for startups and students to access

IndiaAnnotate addresses these challenges by providing a cost-effective platform where organizations can distribute annotation tasks while students gain practical experience and earn through crowdsourced work.

---

## Tech Stack

### Frontend

* React.js

### Backend

* Flask
* REST APIs

### Data Storage

* JSON Annotation Files
* Organized Image & Audio Directories

---

## System Architecture

```
             React Frontend
                    │
          REST API Communication
                    │
              Flask Backend
                    │
        ┌───────────┴───────────┐
        │                       │
 Image Storage           Audio Storage
        │                       │
        └───────────┬───────────┘
                    │
          JSON Annotation Files
```

---

## Annotation Workflow

1. User uploads image or audio.
2. Backend creates an annotation task.
3. Task is assigned to multiple annotators.
4. Annotators complete the task.
5. Reviewer validates annotations.
6. Consensus is generated.
7. Final annotations are exported as JSON.

---

## Image Annotation

The platform allows annotators to:

* Draw bounding boxes
* Assign object labels
* Edit annotations
* Store coordinates in JSON format

Example JSON:

```json
{
  "label": "Traffic Signal",
  "x": 120,
  "y": 80,
  "width": 55,
  "height": 140
}
```

---

## Audio Annotation

Features include:

* Waveform visualization
* Timestamp selection
* Segment labeling
* Audio transcription support

Example JSON:

```json
{
  "start_time": 3.2,
  "end_time": 5.7,
  "label": "Hello IndiaAnnotate"
}
```

## Results
The platform successfully:
* Supports multimodal annotation (Image + Audio)
* Produces machine-learning-ready JSON datasets
* Handles media uploads efficiently
* Maintains annotation quality through validation
* Provides a scalable client-server architecture

Survey findings highlighted the need for:

* India-specific annotation platforms
* Better annotation quality
* Lower annotation costs
* Improved collaboration between academia and industry



 **Mr. Hemant Nagalkar**, our faculty guide **Prof. Ganesh Ubale**, and everyone who contributed to the development, evaluation, and research of the IndiaAnnotate platform.

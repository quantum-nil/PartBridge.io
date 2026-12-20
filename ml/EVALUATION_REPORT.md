# Industrial Image Evaluation Report & Dataset Limitations

## Current Measured Evaluation
- **Deterministic OCR Text → Spec Parsing (`backend/tests/test_vision_eval_fixtures.py`):**
  - Fixture set: `backend/tests/fixtures/vision_eval_cases.json` (5 labeled cases covering `Bearings`, `Motors & Drives`, `Seals & Gaskets`, `Electrical & Automation`).
  - Result: **5 / 5 cases pass** (category, MPN when present, and `bore_mm` when present).
- **Image-Level Object Detection (`precision`, `recall`, `mAP@50`, quantity MAE):**
  - **Not yet measured.** No labeled real-world industrial photo dataset is checked into this repository.

## Required Photo Evaluation Protocol (Before Claiming Detection Accuracy)
To measure true industrial image performance without fabricating metrics, collect a held-out test set of **≥ 100 labeled real photos** covering:
1. Single isolated parts (bearings, bolts, nuts, gears, valves, seals, shafts, chains, flanges, housings)
2. Multiple identical parts in one frame (quantity counting error)
3. Overlapping / cluttered metal trays on dark and greasy backgrounds
4. Small stamped markings and motion-blurred mobile photos

For each photo, record: ground-truth class list, ground-truth counts, predicted class list, predicted counts, and OCR string edit distance. Compute per-class precision, recall, F1, `mAP@50`, and mean absolute quantity error (`MAE`).

## Training Pipeline
See [ml/README.md](./README.md), [ml/dataset.yaml](./dataset.yaml), and [ml/train_parts_yolo.py](./train_parts_yolo.py).

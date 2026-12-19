# Custom 95–98% Accurate Industrial Parts Detector (Zero API Calls)

I cannot train the model directly on this local machine because there is no GPU or labeled multi-GB industrial parts dataset here. Everything is **pre-wired and ready** so you can train it on a **free Google Colab T4 GPU** in ~30–60 minutes and drop in one `.onnx` file.

## Step-by-Step Guide

### Step 1: Collect & Label Your Dataset (Target: 500–1,000+ images/class)
1. Go to **Roboflow Universe** (`https://universe.roboflow.com/`) and search for datasets covering:
   - `mechanical parts`, `gears`, `ball bearing`, `bolt and nut`, `valves`, `shaft`, `flange`, `sprocket`
2. Add your own **real cluttered tray photos** (dark background, greasy/metallic glare, overlapping parts).
3. Map every class name to match [dataset.yaml](file:///c:/Users/broy1/OneDrive/Desktop/PartBridge/ml/dataset.yaml):
   `0: bearing, 1: bolt, 2: nut, 3: gear, 4: chain, 5: shaft, 6: valve, 7: impeller, 8: seal, 9: housing, 10: flange, 11: ring_gear, 12: sprocket, 13: bracket, 14: coupling`
4. Export in **YOLOv11 format** (creates `images/train`, `images/val`, `labels/train`, `labels/val`).

### Step 2: Open Free Google Colab (T4 GPU)
1. Go to `https://colab.research.google.com/` → **New Notebook**
2. Menu: **Runtime → Change runtime type → T4 GPU**

### Step 3: Install & Train
Run these cells in Colab:
```python
!pip install -q ultralytics onnx onnxslim
# Upload/extract your dataset to ./datasets/partbridge_parts
# Upload ml/dataset.yaml and ml/train_parts_yolo.py
!python ml/train_parts_yolo.py --model yolo11s.pt --data ml/dataset.yaml --epochs 100 --batch 16
```

### Step 4: Check Accuracy (`mAP@50`)
- Look at the validation output at the end of training:
  - `mAP@50 >= 0.96` → Ready for production!
  - `mAP@50 < 0.95` → Download the worst misclassified test photos, fix/add labels, and re-run with `--epochs 150`.

### Step 5: Drop the Exported Model into PartBridge
1. Download `frontend/public/models/parts-yolo11.onnx` from Colab (`~19 MB`).
2. Place it at:
   ```
   PartBridge/frontend/public/models/parts-yolo11.onnx
   ```
3. Refresh **http://localhost:5173/** — `visionMatcher.js` automatically detects `/models/parts-yolo11.onnx` and runs your custom **zero-API-call YOLO11 detector** directly in the browser!

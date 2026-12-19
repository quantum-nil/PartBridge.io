"""
PartBridge — Custom YOLO11s Industrial Parts Detector Training & ONNX Export
============================================================================
Trains a superlight, zero-API-call object detector on your labeled industrial
spare parts dataset and exports `parts-yolo11.onnx` ready for PartBridge's
browser/GitHub Pages scanner (`frontend/public/models/parts-yolo11.onnx`).

Run on a FREE Google Colab T4 GPU (recommended, ~30–60 min for 100 epochs):
    pip install ultralytics onnx onnxslim
    python ml/train_parts_yolo.py --data ml/dataset.yaml --epochs 100
"""

from __future__ import annotations

import argparse
import shutil
from pathlib import Path


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train YOLO11 for PartBridge spare parts")
    parser.add_argument("--model", default="yolo11s.pt", help="Base model (yolo11n.pt or yolo11s.pt)")
    parser.add_argument("--data", default="ml/dataset.yaml", help="Path to dataset.yaml")
    parser.add_argument("--epochs", type=int, default=100, help="Training epochs")
    parser.add_argument("--imgsz", type=int, default=640, help="Input resolution")
    parser.add_argument("--batch", type=int, default=16, help="Batch size (-1 for auto)")
    parser.add_argument("--device", default="0", help="GPU device id (0) or 'cpu'")
    parser.add_argument(
        "--out",
        default="frontend/public/models/parts-yolo11.onnx",
        help="Destination path for exported ONNX model",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    from ultralytics import YOLO

    print(f"[1/4] Loading base model: {args.model}")
    model = YOLO(args.model)

    print(f"[2/4] Training on {args.data} for {args.epochs} epochs (imgsz={args.imgsz})...")
    train_results = model.train(
        data=args.data,
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        device=args.device,
        patience=25,
        optimizer="AdamW",
        lr0=0.001,
        cos_lr=True,
        # Industrial metal / cluttered tray augmentations
        hsv_h=0.015,
        hsv_s=0.5,
        hsv_v=0.45,
        degrees=180.0,
        translate=0.1,
        scale=0.5,
        fliplr=0.5,
        flipud=0.2,
        mosaic=1.0,
        mixup=0.1,
        project="ml/runs",
        name="partbridge_yolo11",
        exist_ok=True,
    )

    best_pt = Path(train_results.save_dir) / "weights" / "best.pt"
    print(f"[3/4] Validating best checkpoint: {best_pt}")
    best_model = YOLO(str(best_pt))
    metrics = best_model.val(data=args.data, imgsz=args.imgsz)
    print(f"      mAP@50:    {metrics.box.map50:.4f}")
    print(f"      mAP@50-95: {metrics.box.map:.4f}")

    print("[4/4] Exporting simplified ONNX model for browser inference...")
    exported_path = Path(
        best_model.export(
            format="onnx",
            imgsz=args.imgsz,
            simplify=True,
            dynamic=False,
            opset=12,
        )
    )

    dest = Path(args.out)
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(exported_path, dest)
    size_mb = dest.stat().st_size / (1024 * 1024)
    print(f"DONE! Saved {dest} ({size_mb:.1f} MB). Refresh PartBridge to use it automatically.")


if __name__ == "__main__":
    main()

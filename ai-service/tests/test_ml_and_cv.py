from pathlib import Path
import cv2
import numpy as np

from app.computer_vision.running_analysis import analyze_running_video
from app.models.ml_pipeline import (
    load_model_card,
    predict_next_cycle_with_shap,
    train_and_register_model,
)


def test_ml_pipeline_training_and_shap(tmp_path: Path):
    card = train_and_register_model(registry_dir=tmp_path)
    assert card["datasetDetails"]["isSynthetic"] is True
    assert card["testMetrics"]["testMAE"] >= 0.0

    loaded = load_model_card(registry_dir=tmp_path)
    assert loaded["selectedModel"] == card["selectedModel"]

    pred = predict_next_cycle_with_shap(
        {
            "performance_score": 76.0,
            "consistency_score": 84.0,
            "improvement_score": 62.0,
            "observation_count": 8,
            "metric_coverage": 0.9,
        },
        registry_dir=tmp_path,
    )
    assert pred["available"] is True
    assert pred["isSyntheticModel"] is True
    assert len(pred["shapValues"]) == 5
    assert 0.0 <= pred["predictedNextCyclePerformance"] <= 100.0


def test_cv_running_analysis_on_synthesized_video_and_corrupted(tmp_path: Path):
    # Create an actual MP4 video with a moving runner silhouette oscillating stride width
    video_path = tmp_path / "runner_test.mp4"
    overlay_path = tmp_path / "overlay.png"
    fps = 30.0
    width, height = 320, 240
    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(str(video_path), fourcc, fps, (width, height))
    assert writer.isOpened()

    for i in range(90):  # 3 seconds at 30fps
        frame = np.full((height, width, 3), 210, dtype=np.uint8)
        cx = int(40 + i * 2.4)
        # Oscillate stride spread at ~3 steps/sec (180 spm)
        phase = abs(np.sin(2 * np.pi * 1.5 * (i / fps)))
        leg_spread = int(8 + phase * 24)
        cy = int(130 - phase * 6)
        # Torso
        cv2.rectangle(frame, (cx - 10, cy - 40), (cx + 10, cy + 10), (20, 40, 80), -1)
        # Head
        cv2.circle(frame, (cx, cy - 52), 10, (20, 40, 80), -1)
        # Legs oscillating
        cv2.line(frame, (cx, cy + 10), (cx - leg_spread, cy + 55), (20, 40, 80), 5)
        cv2.line(frame, (cx, cy + 10), (cx + leg_spread, cy + 55), (20, 40, 80), 5)
        writer.write(frame)
    writer.release()

    res = analyze_running_video(
        video_path=str(video_path),
        analysis_type="athletics_running_form",
        output_overlay_path=str(overlay_path),
    )
    assert res["status"] == "completed"
    assert res["overlayGenerated"] is True
    assert overlay_path.exists()
    assert res["indicators"]["detectedStridePeaks"] >= 4
    assert res["indicators"]["estimatedCadenceSpm"] is not None

    # Corrupted video handling
    bad_file = tmp_path / "corrupt.mp4"
    bad_file.write_bytes(b"not a real video")
    bad_res = analyze_running_video(str(bad_file))
    assert bad_res["status"] == "failed"

    # Unsupported pipeline
    unsup = analyze_running_video(str(video_path), analysis_type="cricket_batting")
    assert unsup["status"] == "unsupported"

from pathlib import Path
from typing import Any, Dict, List, Optional
import cv2
import numpy as np

from app.config import settings


SUPPORTED_CV_PIPELINES = {
    "athletics_running_form": {
        "supported": True,
        "label": "Athletics Running-Form Motion & Cadence Analysis",
    },
    "cricket_batting": {"supported": False, "label": "Future Scope"},
    "football_dribbling": {"supported": False, "label": "Future Scope"},
    "basketball_shooting": {"supported": False, "label": "Future Scope"},
}


def analyze_running_video(
    video_path: str,
    analysis_type: str = "athletics_running_form",
    output_overlay_path: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Analyzes an athletics running video using OpenCV foreground segmentation & motion kinematics.
    Explicitly avoids estimating calibrated physical speed/distance from uncalibrated pixels,
    and avoids generating synthetic skeleton keypoints.
    """
    if analysis_type not in SUPPORTED_CV_PIPELINES or not SUPPORTED_CV_PIPELINES[analysis_type]["supported"]:
        return {
            "status": "unsupported",
            "analysisType": analysis_type,
            "message": f"Analysis type '{analysis_type}' is marked as future scope and not currently available.",
            "supportedTypes": [k for k, v in SUPPORTED_CV_PIPELINES.items() if v["supported"]],
            "indicators": None,
            "limitations": ["Requested sport-specific CV pipeline is not implemented in this release."],
        }

    path = Path(video_path)
    if not path.exists() or path.stat().st_size == 0:
        return {
            "status": "failed",
            "analysisType": analysis_type,
            "errorCode": "VIDEO_NOT_FOUND_OR_EMPTY",
            "message": "Video file is missing or empty.",
            "indicators": None,
            "limitations": [],
        }

    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        return {
            "status": "failed",
            "analysisType": analysis_type,
            "errorCode": "CORRUPTED_OR_UNSUPPORTED_VIDEO",
            "message": "OpenCV could not open the uploaded video stream.",
            "indicators": None,
            "limitations": ["Video container or codec may be corrupted or unsupported."],
        }

    fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
    frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)

    if fps <= 0 or fps > 240:
        fps = 30.0
        fps_assumed = True
    else:
        fps_assumed = False

    duration_sec = frame_count / fps if frame_count > 0 else 0.0
    if duration_sec > settings.max_video_duration_sec:
        cap.release()
        return {
            "status": "failed",
            "analysisType": analysis_type,
            "errorCode": "VIDEO_DURATION_EXCEEDED",
            "message": f"Video duration ({duration_sec:.1f}s) exceeds maximum allowed {settings.max_video_duration_sec}s.",
            "indicators": None,
            "limitations": [],
        }

    bg_subtractor = cv2.createBackgroundSubtractorMOG2(
        history=30, varThreshold=28, detectShadows=False
    )

    timestamps: List[float] = []
    vertical_oscillations: List[float] = []
    stride_widths: List[float] = []
    torso_aspect_ratios: List[float] = []
    luma_values: List[float] = []
    multi_subject_frames = 0
    tracked_frames = 0
    total_read_frames = 0
    best_overlay_frame: Optional[np.ndarray] = None
    best_bbox = None
    best_area = 0

    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    max_process_frames = min(frame_count if frame_count > 0 else 1800, 1800)

    while total_read_frames < max_process_frames:
        ok, frame = cap.read()
        if not ok or frame is None:
            break

        total_read_frames += 1
        t_sec = (total_read_frames - 1) / fps
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        luma_values.append(float(np.mean(gray)))

        fg_mask = bg_subtractor.apply(gray)
        # Skip first 3 warmup frames for background model
        if total_read_frames <= 3:
            continue

        fg_clean = cv2.morphologyEx(fg_mask, cv2.MORPH_OPEN, kernel)
        fg_clean = cv2.morphologyEx(fg_clean, cv2.MORPH_CLOSE, kernel)

        contours, _ = cv2.findContours(fg_clean, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        min_area = max(150.0, (width * height) * 0.003)
        significant = [c for c in contours if cv2.contourArea(c) >= min_area]

        if len(significant) > 1:
            # Check if secondary contours are substantial (>= 35% of primary)
            areas = sorted([cv2.contourArea(c) for c in significant], reverse=True)
            if len(areas) >= 2 and areas[1] >= 0.35 * areas[0]:
                multi_subject_frames += 1

        if significant:
            primary = max(significant, key=cv2.contourArea)
            area = cv2.contourArea(primary)
            x, y, w, h = cv2.boundingRect(primary)
            if w > 5 and h > 10:
                tracked_frames += 1
                timestamps.append(t_sec)
                # Normalized vertical center and lower-body horizontal spread
                cy_norm = (y + h * 0.5) / float(max(1, height))
                vertical_oscillations.append(cy_norm)

                # Lower 40% of bounding box represents leg swing span
                lower_y = int(y + 0.6 * h)
                lower_roi = fg_clean[lower_y : y + h, x : x + w]
                if lower_roi.size > 0:
                    cols = np.where(np.any(lower_roi > 0, axis=0))[0]
                    leg_span_norm = (
                        float(cols[-1] - cols[0]) / float(max(1, h))
                        if len(cols) >= 2
                        else float(w) / float(max(1, h))
                    )
                else:
                    leg_span_norm = float(w) / float(max(1, h))
                stride_widths.append(leg_span_norm)
                torso_aspect_ratios.append(float(h) / float(max(1, w)))

                if area > best_area:
                    best_area = area
                    best_bbox = (x, y, w, h)
                    best_overlay_frame = frame.copy()

    cap.release()

    if total_read_frames < 10:
        return {
            "status": "failed",
            "analysisType": analysis_type,
            "errorCode": "INSUFFICIENT_VIDEO_FRAMES",
            "message": f"Video contains too few readable frames ({total_read_frames}) for motion analysis.",
            "indicators": None,
            "limitations": ["Minimum 10 readable frames required."],
        }

    mean_luma = float(np.mean(luma_values)) if luma_values else 0.0
    visibility_ratio = tracked_frames / float(max(1, total_read_frames - 3))
    limitations: List[str] = [
        "Uncalibrated monocular video: physical sprint speed (m/s), absolute stride length (m), and joint force are NOT measured.",
        "Indicators reflect silhouette motion and pixel-oscillation dynamics rather than 3D skeletal joint angles.",
    ]
    if fps_assumed:
        limitations.append("Container did not report FPS reliably; 30 FPS assumed, reducing cadence precision.")
    if mean_luma < 40.0:
        limitations.append(f"Low scene brightness detected (mean luma {mean_luma:.1f}/255); silhouette tracking may be noisy.")
    if multi_subject_frames > max(3, int(0.2 * tracked_frames)):
        limitations.append("Multiple moving subjects detected in frame; primary largest-contour tracking may switch targets.")

    if tracked_frames < 8 or visibility_ratio < 0.25:
        return {
            "status": "completed_low_visibility",
            "analysisType": analysis_type,
            "message": "Insufficient moving subject visibility to reliably extract running cadence.",
            "videoMetadata": {
                "width": width,
                "height": height,
                "fps": round(fps, 2),
                "frameCount": total_read_frames,
                "durationSec": round(total_read_frames / fps, 2),
                "meanBrightness": round(mean_luma, 1),
                "subjectVisibilityRatio": round(visibility_ratio, 3),
            },
            "indicators": None,
            "limitations": limitations,
        }

    # Estimate step cadence from oscillation peaks in stride_widths (normalized leg spread)
    signal = np.array(stride_widths, dtype=float)
    if len(signal) >= 5:
        kernel_smooth = np.ones(3) / 3.0
        smoothed = np.convolve(signal, kernel_smooth, mode="same")
    else:
        smoothed = signal

    # Peak detection on leg-spread oscillation (each peak corresponds to max stride extension = 1 step)
    peaks: List[int] = []
    min_peak_dist = max(2, int(0.18 * fps))  # human max ~5.5 steps/sec
    threshold = float(np.mean(smoothed) + 0.15 * np.std(smoothed))
    for i in range(1, len(smoothed) - 1):
        if smoothed[i] > smoothed[i - 1] and smoothed[i] >= smoothed[i + 1] and smoothed[i] >= threshold:
            if not peaks or (i - peaks[-1]) >= min_peak_dist:
                peaks.append(i)

    cadence_spm: Optional[float] = None
    stride_symmetry_pct: Optional[float] = None
    if len(peaks) >= 4:
        peak_times = [timestamps[idx] for idx in peaks]
        intervals = np.diff(peak_times)
        valid_intervals = intervals[(intervals >= 0.18) & (intervals <= 1.2)]
        if len(valid_intervals) >= 2:
            mean_step_sec = float(np.mean(valid_intervals))
            cadence_spm = 60.0 / mean_step_sec
            # Alternating odd vs even step durations / amplitudes measure symmetry
            odd_int = valid_intervals[0::2]
            even_int = valid_intervals[1::2]
            if len(odd_int) > 0 and len(even_int) > 0:
                diff = abs(float(np.mean(odd_int)) - float(np.mean(even_int)))
                stride_symmetry_pct = max(0.0, min(100.0, (1.0 - diff / mean_step_sec) * 100.0))

    if cadence_spm is None:
        limitations.append("Fewer than 4 distinct stride oscillation peaks detected; cadence estimation unavailable.")

    vert_arr = np.array(vertical_oscillations, dtype=float)
    vertical_oscillation_std_pct = float(np.std(vert_arr) * 100.0)
    posture_stability_score = max(0.0, min(100.0, 100.0 - vertical_oscillation_std_pct * 8.0))

    overlay_written = False
    if output_overlay_path and best_overlay_frame is not None and best_bbox is not None:
        x, y, w, h = best_bbox
        annotated = best_overlay_frame.copy()
        cv2.rectangle(annotated, (x, y), (x + w, y + h), (16, 185, 129), 2)
        split_y = int(y + 0.55 * h)
        cv2.line(annotated, (x, split_y), (x + w, split_y), (59, 130, 246), 2)
        banner = f"AthletiQ CV | Visibility {visibility_ratio:.0%} | Peaks {len(peaks)}"
        if cadence_spm is not None:
            banner += f" | Est. Cadence {cadence_spm:.0f} spm"
        cv2.rectangle(annotated, (0, 0), (annotated.shape[1], 34), (11, 17, 32), -1)
        cv2.putText(
            annotated,
            banner,
            (10, 23),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.55,
            (248, 250, 252),
            1,
            cv2.LINE_AA,
        )
        out_p = Path(output_overlay_path)
        out_p.parent.mkdir(parents=True, exist_ok=True)
        overlay_written = bool(cv2.imwrite(str(out_p), annotated))

    confidence_level = (
        "Moderate"
        if visibility_ratio >= 0.65 and mean_luma >= 45.0 and not fps_assumed and cadence_spm is not None
        else "Low"
    )

    return {
        "status": "completed",
        "analysisType": analysis_type,
        "message": "Running-form silhouette and oscillation analysis completed.",
        "videoMetadata": {
            "width": width,
            "height": height,
            "fps": round(fps, 2),
            "frameCount": total_read_frames,
            "durationSec": round(total_read_frames / fps, 2),
            "meanBrightness": round(mean_luma, 1),
            "subjectVisibilityRatio": round(visibility_ratio, 3),
            "multiSubjectFrames": multi_subject_frames,
        },
        "indicators": {
            "estimatedCadenceSpm": round(cadence_spm, 1) if cadence_spm is not None else None,
            "strideSymmetryPct": round(stride_symmetry_pct, 1) if stride_symmetry_pct is not None else None,
            "verticalOscillationIndexPct": round(vertical_oscillation_std_pct, 2),
            "posturalStabilityIndex": round(posture_stability_score, 1),
            "detectedStridePeaks": len(peaks),
        },
        "overlayGenerated": overlay_written,
        "confidence": confidence_level,
        "limitations": limitations,
        "disclaimer": "Computer vision outputs provide movement indicators only and do not constitute biomechanical certification or medical diagnosis.",
    }

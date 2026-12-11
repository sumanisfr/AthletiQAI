from typing import Any, Dict, List, Optional
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from app.computer_vision.running_analysis import (
    SUPPORTED_CV_PIPELINES,
    analyze_running_video,
)
from app.config import settings
from app.explainability.explainer import build_explanation, classify_emerging_talent
from app.models.ml_pipeline import (
    load_model_card,
    predict_next_cycle_with_shap,
    train_and_register_model,
)
from app.scoring.engine import evaluate_athlete_history
from app.sports.derived_metrics import compute_and_validate_metrics
from app.sports.schema_loader import load_constants, load_sport_schemas
from app.validation.anomaly_detector import detect_anomalies

app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="Deterministic sport-specific scoring, explainable AI, anomaly detection, ML trend pipeline, and OpenCV running-form analysis.",
)


def _verify_internal_secret(x_ai_secret: Optional[str]) -> None:
    expected = settings.ai_service_shared_secret
    if expected and x_ai_secret != expected:
        raise HTTPException(status_code=401, detail="Unauthorized internal AI service call")


class RecordInput(BaseModel):
    id: Optional[str] = ""
    sport: str
    position: str
    performedAt: str
    metrics: Dict[str, Any]
    version: int = 1
    status: str = "active"
    verificationCategory: str = "self_reported"
    verificationStatus: str = "pending_review"


class ValidateRecordRequest(BaseModel):
    sport: str
    position: str
    metrics: Dict[str, Any]
    performedAt: str
    dateOfBirth: Optional[str] = None
    existingRecords: List[Dict[str, Any]] = Field(default_factory=list)


class EvaluateRequest(BaseModel):
    athleteId: Optional[str] = None
    sport: str
    position: str
    records: List[RecordInput]
    exposure: Dict[str, Any] = Field(default_factory=dict)
    includeMlTrend: bool = True


class VideoAnalyzeRequest(BaseModel):
    videoPath: str
    analysisType: str = "athletics_running_form"
    outputOverlayPath: Optional[str] = None


class PredictRequest(BaseModel):
    performance_score: float
    consistency_score: float
    improvement_score: float
    observation_count: int
    metric_coverage: float


@app.get("/health")
def health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "service": "athletiq-ai-service",
        "cvPipelines": SUPPORTED_CV_PIPELINES,
    }


@app.get("/schemas")
def get_schemas() -> Dict[str, Any]:
    return {
        "sportSchemas": load_sport_schemas(),
        "constants": load_constants(),
    }


@app.post("/validate-record")
def validate_record(
    payload: ValidateRecordRequest,
    x_ai_secret: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    _verify_internal_secret(x_ai_secret)
    enriched, errors = compute_and_validate_metrics(
        payload.sport, payload.position, payload.metrics
    )
    anomalies = detect_anomalies(
        payload.sport,
        payload.position,
        payload.metrics,
        payload.performedAt,
        payload.dateOfBirth,
        payload.existingRecords,
    )
    return {
        "valid": len(errors) == 0,
        "errors": errors,
        "enrichedMetrics": enriched,
        "anomalyCheck": anomalies,
    }


@app.post("/evaluate")
def evaluate(
    payload: EvaluateRequest,
    x_ai_secret: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    _verify_internal_secret(x_ai_secret)
    raw_records = [r.model_dump() for r in payload.records]
    eval_result = evaluate_athlete_history(
        sport=payload.sport,
        position=payload.position,
        records=raw_records,
    )
    explanation = build_explanation(eval_result)
    emerging = classify_emerging_talent(eval_result, payload.exposure)

    ml_trend: Dict[str, Any] = {
        "available": False,
        "reason": "Requires complete Performance, Consistency, and Improvement scores.",
    }
    if (
        payload.includeMlTrend
        and eval_result.get("performanceScore") is not None
        and eval_result.get("consistencyScore") is not None
        and eval_result.get("improvementScore") is not None
    ):
        ml_trend = predict_next_cycle_with_shap(
            {
                "performance_score": float(eval_result["performanceScore"]),
                "consistency_score": float(eval_result["consistencyScore"]),
                "improvement_score": float(eval_result["improvementScore"]),
                "observation_count": int(eval_result["observationCount"]),
                "metric_coverage": float(
                    eval_result["confidence"]["factors"]["metricCoverage"]
                ),
            }
        )

    return {
        "evaluation": eval_result,
        "explanation": explanation,
        "emergingClassification": emerging,
        "mlTrendPrediction": ml_trend,
    }


@app.get("/ml/model-card")
def get_model_card() -> Dict[str, Any]:
    return load_model_card()


@app.post("/ml/train")
def trigger_training(
    x_ai_secret: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    _verify_internal_secret(x_ai_secret)
    return train_and_register_model()


@app.post("/ml/predict")
def predict(
    payload: PredictRequest,
    x_ai_secret: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    _verify_internal_secret(x_ai_secret)
    return predict_next_cycle_with_shap(payload.model_dump())


@app.post("/cv/analyze-video")
def analyze_video(
    payload: VideoAnalyzeRequest,
    x_ai_secret: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    _verify_internal_secret(x_ai_secret)
    return analyze_running_video(
        video_path=payload.videoPath,
        analysis_type=payload.analysisType,
        output_overlay_path=payload.outputOverlayPath,
    )

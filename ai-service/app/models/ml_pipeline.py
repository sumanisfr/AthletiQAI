import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional
import joblib
import numpy as np
import pandas as pd
import shap
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from app.config import settings


FEATURE_COLUMNS = [
    "performance_score",
    "consistency_score",
    "improvement_score",
    "observation_count",
    "metric_coverage",
]
TARGET_COLUMN = "next_cycle_performance"
MODEL_ARTIFACT_NAME = "athletiq_trend_regressor_v1.joblib"
MODEL_CARD_NAME = "model_card_v1.json"


def generate_synthetic_training_dataset(
    n_athletes: int = 120, obs_per_athlete: int = 4, seed: int = 42
) -> pd.DataFrame:
    """
    Generates an explicitly labeled SYNTHETIC dataset for ML pipeline training/testing.
    Never represented as real-world empirical validation data.
    """
    rng = np.random.default_rng(seed)
    rows: List[Dict[str, Any]] = []
    for athlete_idx in range(n_athletes):
        base_ability = rng.uniform(42.0, 88.0)
        trend_slope = rng.normal(1.2, 2.5)
        consistency = rng.uniform(55.0, 96.0)
        for step in range(obs_per_athlete):
            perf = float(np.clip(base_ability + step * trend_slope + rng.normal(0, 3.0), 15.0, 99.0))
            imp = float(np.clip(50.0 + 2.0 * trend_slope + rng.normal(0, 4.0), 10.0, 98.0))
            obs_count = 6 + step * 2
            coverage = float(np.clip(rng.uniform(0.65, 1.0), 0.5, 1.0))
            next_perf = float(
                np.clip(
                    0.72 * perf + 0.18 * (imp - 50.0) + 0.12 * consistency + 12.0 + rng.normal(0, 2.8),
                    15.0,
                    99.0,
                )
            )
            rows.append(
                {
                    "athlete_group": f"syn_athlete_{athlete_idx}",
                    "cycle_step": step,
                    "performance_score": perf,
                    "consistency_score": consistency,
                    "improvement_score": imp,
                    "observation_count": obs_count,
                    "metric_coverage": coverage,
                    TARGET_COLUMN: next_perf,
                }
            )
    return pd.DataFrame(rows)


def train_and_register_model(registry_dir: Optional[Path] = None) -> Dict[str, Any]:
    """
    Trains candidate Scikit-learn regressors using athlete-grouped train/val/test splits
    (preventing athlete data leakage and fitting scalers strictly on training data),
    selects the best model by validation RMSE, computes test metrics and SHAP explainer metadata,
    and saves the model artifact + honest Model Card.
    """
    reg_dir = registry_dir or settings.model_registry_dir
    reg_dir.mkdir(parents=True, exist_ok=True)

    df = generate_synthetic_training_dataset(n_athletes=150, obs_per_athlete=4, seed=2026)

    # Hold out 20% athletes for final untouched test set
    gss_test = GroupShuffleSplit(n_splits=1, test_size=0.20, random_state=42)
    trainval_idx, test_idx = next(gss_test.split(df, groups=df["athlete_group"]))
    trainval_df = df.iloc[trainval_idx].reset_index(drop=True)
    test_df = df.iloc[test_idx].reset_index(drop=True)

    # Split remaining athletes 75/25 into train and validation
    gss_val = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=42)
    train_idx, val_idx = next(gss_val.split(trainval_df, groups=trainval_df["athlete_group"]))
    train_df = trainval_df.iloc[train_idx].reset_index(drop=True)
    val_df = trainval_df.iloc[val_idx].reset_index(drop=True)

    X_train, y_train = train_df[FEATURE_COLUMNS], train_df[TARGET_COLUMN]
    X_val, y_val = val_df[FEATURE_COLUMNS], val_df[TARGET_COLUMN]
    X_test, y_test = test_df[FEATURE_COLUMNS], test_df[TARGET_COLUMN]

    candidates = {
        "ridge_regression": Pipeline(
            [("scaler", StandardScaler()), ("regressor", Ridge(alpha=1.0, random_state=42))]
        ),
        "random_forest": Pipeline(
            [
                ("scaler", StandardScaler()),
                ("regressor", RandomForestRegressor(n_estimators=80, max_depth=6, random_state=42)),
            ]
        ),
        "gradient_boosting": Pipeline(
            [
                ("scaler", StandardScaler()),
                ("regressor", GradientBoostingRegressor(n_estimators=80, max_depth=3, random_state=42)),
            ]
        ),
    }

    comparison: List[Dict[str, Any]] = []
    best_name = ""
    best_pipeline = None
    best_val_rmse = float("inf")

    for name, pipe in candidates.items():
        pipe.fit(X_train, y_train)
        val_preds = pipe.predict(X_val)
        mae = float(mean_absolute_error(y_val, val_preds))
        rmse = float(root_mean_squared_error(y_val, val_preds))
        r2 = float(r2_score(y_val, val_preds))
        comparison.append(
            {"modelName": name, "valMAE": round(mae, 4), "valRMSE": round(rmse, 4), "valR2": round(r2, 4)}
        )
        if rmse < best_val_rmse:
            best_val_rmse = rmse
            best_name = name
            best_pipeline = pipe

    assert best_pipeline is not None
    test_preds = best_pipeline.predict(X_test)
    test_metrics = {
        "testMAE": round(float(mean_absolute_error(y_test, test_preds)), 4),
        "testRMSE": round(float(root_mean_squared_error(y_test, test_preds)), 4),
        "testR2": round(float(r2_score(y_test, test_preds)), 4),
    }

    artifact_path = reg_dir / MODEL_ARTIFACT_NAME
    joblib.dump(
        {
            "pipeline": best_pipeline,
            "model_name": best_name,
            "feature_columns": FEATURE_COLUMNS,
            "background_sample": X_train.iloc[:50].to_dict(orient="records"),
        },
        artifact_path,
    )

    model_card = {
        "modelVersion": "1.0.0-synthetic-prototype",
        "selectedModel": best_name,
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "datasetDetails": {
            "isSynthetic": True,
            "totalRows": len(df),
            "uniqueAthletes": int(df["athlete_group"].nunique()),
            "trainRows": len(train_df),
            "validationRows": len(val_df),
            "testRows": len(test_df),
            "splitStrategy": "Athlete-grouped shuffle split (GroupShuffleSplit) to prevent athlete leakage; StandardScaler fit exclusively on training partition.",
            "note": "Trained on synthetic demonstration data for pipeline validation. Not evidence of real-world predictive accuracy.",
        },
        "validationComparison": comparison,
        "testMetrics": test_metrics,
        "explainabilityMethod": "SHAP (TreeExplainer for tree ensembles, LinearExplainer for Ridge) computed on scaled feature inputs.",
        "intendedUse": "Prototype next-cycle performance trend estimation in academic demonstration mode.",
        "limitations": [
            "Model is trained on synthetic data rather than longitudinal verified athlete datasets.",
            "Must not be used for high-stakes selection decisions or presented as certified predictive accuracy.",
        ],
    }
    card_path = reg_dir / MODEL_CARD_NAME
    card_path.write_text(json.dumps(model_card, indent=2), encoding="utf-8")
    return model_card


def load_model_card(registry_dir: Optional[Path] = None) -> Dict[str, Any]:
    reg_dir = registry_dir or settings.model_registry_dir
    card_path = reg_dir / MODEL_CARD_NAME
    if not card_path.exists():
        return train_and_register_model(reg_dir)
    return json.loads(card_path.read_text(encoding="utf-8"))


def predict_next_cycle_with_shap(
    features: Dict[str, float], registry_dir: Optional[Path] = None
) -> Dict[str, Any]:
    reg_dir = registry_dir or settings.model_registry_dir
    artifact_path = reg_dir / MODEL_ARTIFACT_NAME
    if not artifact_path.exists():
        train_and_register_model(reg_dir)

    bundle = joblib.load(artifact_path)
    pipe: Pipeline = bundle["pipeline"]
    model_name: str = bundle["model_name"]
    cols: List[str] = bundle["feature_columns"]

    X_row = pd.DataFrame([{c: float(features[c]) for c in cols}])
    prediction = float(np.clip(pipe.predict(X_row)[0], 0.0, 100.0))

    scaler: StandardScaler = pipe.named_steps["scaler"]
    regressor = pipe.named_steps["regressor"]
    X_scaled = scaler.transform(X_row)

    bg_df = pd.DataFrame(bundle["background_sample"])[cols]
    bg_scaled = scaler.transform(bg_df)

    if model_name in ("random_forest", "gradient_boosting"):
        explainer = shap.TreeExplainer(regressor)
        shap_vals = explainer.shap_values(X_scaled)[0]
        base_value = float(np.atleast_1d(explainer.expected_value)[0])
    else:
        explainer = shap.LinearExplainer(regressor, bg_scaled)
        shap_vals = explainer.shap_values(X_scaled)[0]
        base_value = float(np.atleast_1d(explainer.expected_value)[0])

    return {
        "available": True,
        "isSyntheticModel": True,
        "modelName": model_name,
        "modelVersion": "1.0.0-synthetic-prototype",
        "predictedNextCyclePerformance": round(prediction, 2),
        "shapBaseValue": round(base_value, 4),
        "shapValues": [
            {
                "feature": col,
                "rawValue": float(features[col]),
                "shapValue": round(float(val), 4),
            }
            for col, val in zip(cols, shap_vals)
        ],
        "disclaimer": "Prototype trend prediction trained on synthetic data; not a validated real-world forecast.",
    }

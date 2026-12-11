# Model Card — AthletiQ AI Trend Regressor (`v1.0.0-synthetic-prototype`)

## Model Details
- **Model Family:** Scikit-learn candidate comparison (`Ridge`, `RandomForestRegressor`, `GradientBoostingRegressor`), selecting the lowest validation RMSE.
- **Inputs:** `performance_score`, `consistency_score`, `improvement_score`, `observation_count`, `metric_coverage`.
- **Output:** Estimated next-cycle performance score (`0–100`) with exact SHAP feature attributions (`TreeExplainer` or `LinearExplainer`).

## Training & Evaluation Protocol
- **Dataset:** Explicitly synthetic dataset (`150` simulated athletes × `4` cycles = `600` rows) generated exclusively for pipeline verification.
- **Leakage Prevention:** `GroupShuffleSplit` grouped by `athlete_group` into 80% train-val / 20% test, and 75/25 train/val. `StandardScaler` is fit strictly on the training split.
- **Reported Metrics:** Computed dynamically per training run and exposed via `GET /ml/model-card` (e.g., MAE, RMSE, R² on the held-out synthetic test split).

## Intended Use & Limitations
- **Intended Use:** Academic demonstration of ML pipeline engineering, model versioning, and SHAP explainability.
- **Out-of-Scope / Limitations:** Not trained on longitudinal empirical athlete datasets. Never claim real-world predictive accuracy or replace deterministic scoring and human coaching judgment.

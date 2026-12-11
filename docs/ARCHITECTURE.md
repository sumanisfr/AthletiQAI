# System Architecture — AthletiQ AI

## Overview

AthletiQ AI follows a modular, service-oriented architecture separating presentation, API orchestration, persistence, background job processing, and scientific/AI computation.

```
┌──────────────────────────────────────────────────────────┐
│                 Frontend (React + Vite)                  │
│  Tailwind CSS • TanStack Query • Recharts • Socket.IO    │
└───────────────────────────┬──────────────────────────────┘
                            │ HTTPS / REST (/api/v1) + WS
                            ▼
┌──────────────────────────────────────────────────────────┐
│           Backend API (Node.js + Express + TS)           │
│  JWT Auth • RBAC • Zod • Helmet • Multer • PDFKit        │
├──────────────────┬────────────────────┬──────────────────┤
│  MongoDB (33     │ Private Storage    │ Background Queue │
│  collections)    │ (MinIO S3 / Local) │ (BullMQ / Inline)│
└──────────────────┴────────────────────┴─────────┬────────┘
                                                  │ HTTP + X-AI-Secret
                                                  ▼
┌──────────────────────────────────────────────────────────┐
│           AI Microservice (Python + FastAPI)             │
│  Sport Normalizer • Scoring Engine • Explainable AI      │
│  Anomaly Detector • Scikit-learn + SHAP • OpenCV CV      │
└──────────────────────────────────────────────────────────┘
```

## Module Boundaries

- **`shared/`**: Single-source-of-truth `sport-schemas.json` and `constants.json` consumed by Python, Backend TS, and Frontend UI.
- **`backend/src/models/`**: Mongoose schemas, compound indexes, and unique constraints across 33 collections.
- **`backend/src/middleware/`**: Correlation IDs, Helmet/CORS, NoSQL key sanitization, rate limiters, CSRF cookie protection, JWT auth & RBAC.
- **`backend/src/services/`**: Storage adapter (S3/MinIO + local signed URLs), AI HTTP client with graceful degradation, PDFKit report generator, audit logger, background job worker.
- **`ai-service/app/`**: Deterministic scoring (`scoring/`), sport invariants (`sports/`), explainability (`explainability/`), anomaly flags (`validation/`), ML + SHAP (`models/`), OpenCV video kinematics (`computer_vision/`).

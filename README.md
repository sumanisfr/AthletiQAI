# AthletiQ AI — Explainable AI-Powered Multi-Sport Athlete Performance Analysis and Talent Discovery Platform

**Tagline:** *Discover Talent. Measure Performance. Unlock Potential.*

**Academic Project Attribution:**
- **Institution:** Indira Gandhi Institute of Technology, Sarang
- **Department:** CSEA (B.Tech Computer Science and Engineering)
- **Project Group:** G4
- **Project Guide:** Dr. Biswanath Sethi

---

## 1. Project Introduction

AthletiQ AI is a full-stack, service-oriented sports analytics and talent discovery ecosystem designed to bridge the visibility gap for athletes from villages, schools, colleges, and local competitions. Rather than ranking athletes by popularity, social reach, or institutional prestige, AthletiQ AI evaluates measurable sport-specific performance, consistency, and progression using deterministic explainable scoring and optional ML trend modeling—serving strictly as a transparent decision-support tool for coaches, scouts, and sports organizations.

## 2. Core Features

- **5 Primary Roles with Server-Side RBAC:** Athlete, Coach, Scout, Academy/Sports Organization, and Administrator.
- **4 Sport-Specific Versioned Schemas:** Cricket (batting/bowling/fielding + 6-ball integer deliveries), Football (per-90 & position-fair templates including Goalkeeper/Defender), Basketball (per-36, TS%, attempt invariants), and Athletics (14 track & field events with event-isolated lower/higher-is-better benchmarks).
- **Explainable AI Scoring Engine (0–100):** Performance Score, Consistency Score (MAD over >= 5 observations), Improvement Score (>= 3 observations per period), Talent Discovery Score (50/30/20 composite), independent Data Confidence indicator, and exact metric contribution breakdowns.
- **ML Pipeline & SHAP:** Scikit-learn candidate regression comparison with athlete-grouped splits, honest synthetic prototype labeling, and real SHAP attributions.
- **Computer Vision Running-Form Pipeline:** OpenCV foreground segmentation & motion oscillation cadence/stability analysis for MP4/MOV/WebM clips with annotated frame overlays and explicit uncalibrated-camera limitations.
- **5-Tier Evidence Verification & Anomaly Detection:** Self-Reported, Coach-Verified, Academy-Verified, Tournament-Verified, and Admin-Verified provenance, SHA-256 duplicate detection, self-verification prevention, and human-reviewed anomaly flags.
- **Discovery, Comparisons, Shortlists, Networking & PDF Reports:** Paginated search, Emerging Talent feed, 2–4 athlete comparison radar, consent-based connections, real-time Socket.IO messaging, opportunities/applications pipeline, and 19-section downloadable PDF scouting reports.

## 3. Architecture

```
User (React 19 + TypeScript + Vite + Tailwind)
  │  REST (/api/v1) + Socket.IO (/socket.io)
  ▼
Backend API (Node.js + Express + TypeScript + Mongoose)
  ├──► MongoDB (33 validated collections + indexes)
  ├──► Private Object Storage (MinIO S3 or signed local storage)
  ├──► Background Worker (BullMQ + Redis or persistent inline queue)
  └──► Python AI Microservice (FastAPI + NumPy + Pandas + Scikit-learn + SHAP + OpenCV)
```

Detailed architectural diagrams and module boundaries are documented in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 4. Prerequisites

- **Option A (Docker Compose — full stack with MongoDB, Redis, MinIO):** Docker Engine 24+ and Docker Compose v2.
- **Option B (Local Zero-Dependency Development):** Node.js 22+, npm 10+, Python 3.11–3.13. (Uses built-in `mongodb-memory-server`, local private storage, and persistent Mongo-backed async worker when external MongoDB/Redis/MinIO are not installed.)

## 5. Installation

```bash
# 1. Copy environment template
cp .env.example .env

# 2. Install backend & frontend dependencies
npm --prefix backend install
npm --prefix frontend install

# 3. Create Python virtual environment & install AI service dependencies
python -m venv ai-service/.venv
# Windows PowerShell:
ai-service\.venv\Scripts\python.exe -m pip install -r ai-service/requirements.txt
# Linux/macOS:
# ai-service/.venv/bin/pip install -r ai-service/requirements.txt
```

## 6. Environment Variables

See [.env.example](.env.example) for all configuration options:
- `USE_IN_MEMORY_DB`: `true` for local zero-dependency MongoDB (`mongodb-memory-server`), `false` when connecting to external MongoDB/Docker/Atlas (`MONGODB_URI`).
- `QUEUE_DRIVER`: `inline` or `redis` (`REDIS_URL`).
- `STORAGE_DRIVER`: `local` or `s3` (`S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`).
- `AI_SERVICE_URL` & `AI_SERVICE_SHARED_SECRET`: Shared secret authenticating backend-to-AI calls.
- `ENABLE_DEMO_ACCOUNTS` & `ALLOW_DEMO_SEED`: Must be `false` in production.

## 7. Database Initialization & Seeding

```bash
# Synchronize sport schemas & scoring config (with external MongoDB)
npm --prefix backend run migrate

# Seed 48 synthetic adult athletes (12 per sport), coaches, scouts, academies, opportunities & reports
npm --prefix backend run seed
```
*(When `USE_IN_MEMORY_DB=true`, the backend automatically runs migrations and seeds synthetic demo data at startup.)*

## 8. Starting the Application

### Local Development (3 terminals)
```bash
# Terminal 1 — Python AI Microservice (http://localhost:8000)
cd ai-service
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000

# Terminal 2 — Express Backend API (http://localhost:4000, Swagger: /api/v1/docs)
npm --prefix backend run dev

# Terminal 3 — React Frontend (http://localhost:5173)
npm --prefix frontend run dev
```

### Docker Compose (All 6 services)
```bash
docker compose up --build
```

## 9. Demo Accounts (Local / Non-Production Only)

Default password from `.env.example`: `DemoPass@2026!`
- **Athlete:** `arjun.athlete@demo.athletiq.local`
- **Coach (Verified):** `meera.coach@demo.athletiq.local`
- **Scout (Verified):** `vikram.scout@demo.athletiq.local`
- **Organization (Verified):** `kalinga.academy@demo.athletiq.local`
- **Administrator:** `admin@demo.athletiq.local`

## 10. Running Automated Tests

```bash
# Python AI & CV tests (Pytest)
cd ai-service && .\.venv\Scripts\python.exe -m pytest -v

# Backend API integration & security tests (Vitest + Supertest)
npm --prefix backend test

# Frontend component & routing tests (Vitest + React Testing Library)
npm --prefix frontend test

# End-to-End Playwright tests (requires running app servers)
npx playwright test
```

## 11. Troubleshooting & Known Limitations

- **AI Service Unavailable:** If port 8000 is stopped, the Express API continues serving profiles, records (with local TypeScript invariant validation), discovery, connections, and reports while returning a clear retryable `503 AI_SERVICE_UNAVAILABLE` status on evaluation requests.
- **Computer Vision Scope:** Only `athletics_running_form` (silhouette cadence & postural stability) is active. Uncalibrated pixel video cannot measure true physical speed (m/s) or bowling velocity; other sport CV modes are explicitly labeled as future scope.
- **ML Model Scope:** The Scikit-learn + SHAP trend regressor is trained on explicitly labeled synthetic prototype data and must not be represented as validated real-world predictive accuracy.
- **Minor Accounts:** Registration is restricted to adults (18+) until verified guardian-consent workflows are implemented.

## 12. Production Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and [docs/SECURITY_AND_PRIVACY.md](docs/SECURITY_AND_PRIVACY.md).

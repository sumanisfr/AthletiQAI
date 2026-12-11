# Deployment Guide — AthletiQ AI

## 1. Docker Compose Deployment (Recommended)
1. Copy `.env.example` to `.env` and replace all `JWT_*`, `CSRF_SECRET`, `MEDIA_SIGNING_SECRET`, and `AI_SERVICE_SHARED_SECRET` values with cryptographically random 32+ character secrets.
2. Set `NODE_ENV=production`, `ENABLE_DEMO_ACCOUNTS=false`, and `ALLOW_DEMO_SEED=false` for production deployments.
3. Build and launch all 6 services:
   ```bash
   docker compose up -d --build
   ```
4. Run initial schema migration inside the backend container:
   ```bash
   docker compose exec backend npm --prefix backend run migrate
   ```

## 2. Production Hardening Checklist
- Terminate TLS (HTTPS) at a reverse proxy (Nginx / Caddy / Cloud Load Balancer).
- Use MongoDB Atlas or replica-set MongoDB with TLS and network allowlisting.
- Use managed Redis with password auth and private S3 bucket encryption at rest.
- Verify health endpoints:
  - Backend + DB + AI readiness: `GET /api/v1/health`
  - AI Microservice readiness: `GET http://ai-service:8000/health`

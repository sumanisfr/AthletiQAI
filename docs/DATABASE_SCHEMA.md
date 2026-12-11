# Database Schema & Relationships (MongoDB)

All 33 collections are implemented in `backend/src/models/` with UTC timestamps, ownership references, and compound search indexes.

## Core Collection Groups

1. **Identity & Security (`User.ts`):**
   - `users` (unique `email`, hashed `passwordHash`, `role`, `status`, `isAdultConfirmed`, lockout counters)
   - `refresh_sessions` (unique `tokenHash`, `familyId` for rotation reuse detection, `revokedAt`)
   - `consent_records` (`terms_privacy`, `data_processing`, `professional_discovery`)
   - `audit_logs` (append-only privileged action log)
2. **Profiles & Organizations (`Profiles.ts`):**
   - `athlete_profiles` (unique `userId`, compound index `{ visibility, sports, state, "latestScores.talentDiscoveryScore": -1 }`, text search index)
   - `professional_profiles` (`verificationStatus`, `canVerifyEvidence`)
   - `organizations` & `organization_memberships` (unique `{ organizationId, userId }`)
3. **Sport Schemas & Configurations (`SportsAndScoring.ts`):**
   - `sports`, `sport_metric_definitions`, `benchmark_versions`, `scoring_configurations`, `model_registry`
4. **Performance & AI Evaluations (`Performance.ts`):**
   - `performance_records` (compound index `{ athleteId, sport, position, performedAt }`, partial unique index `{ userId, idempotencyKey }`)
   - `achievements`, `ai_evaluations` (stores input record versions, exact metric contributions, confidence, and formulas for full reproducibility)
5. **Evidence, Verification, Video & Reports (`VerificationAndMedia.ts`):**
   - `evidence_documents` (indexed `sha256Hash`, private `storageKey`), `verification_requests`, `verification_events`, `video_uploads`, `analysis_jobs`, `scouting_reports`
6. **Discovery, Networking & Moderation (`DiscoveryAndNetworking.ts`):**
   - `shortlists`, `shortlist_items` (unique `{ shortlistId, athleteId }`), `saved_searches`, `scouting_notes` (private to `authorUserId`), `connections` (unique `{ requesterId, recipientId }`), `conversations`, `messages`, `opportunities`, `applications` (unique `{ opportunityId, athleteUserId }`), `notifications`, `user_reports`

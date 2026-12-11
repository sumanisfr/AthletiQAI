# Security, Privacy & Data Retention Policy

## Implemented Security Controls
- **Authentication:** Short-lived JWT access tokens (15m) + rotating refresh tokens stored as SHA-256 hashes in `refresh_sessions` with reuse detection and family revocation.
- **Passwords:** Bcrypt hashing (`saltRounds = 12`), lockout after 5 failed attempts.
- **Transport & Headers:** Helmet CSP/security headers, strict CORS origin policy, HttpOnly + SameSite cookies, double-submit CSRF token check.
- **Input & Query Safety:** Zod schema validation, recursive NoSQL `$`/`.` key sanitization, integer/bounds enforcement, Idempotency-Key deduplication.
- **Uploads & Media:** Magic-byte signature verification (PDF, PNG, JPEG, MP4, MOV, WebM), SHA-256 file hashing, path traversal sanitization, private storage with 300-second HMAC-signed or S3 presigned URLs.
- **Authorization:** Server-side RBAC on every protected endpoint; self-verification strictly forbidden (`403 SELF_VERIFICATION_FORBIDDEN`); private scouting notes scoped strictly to author; admin accounts blocked from public registration.

## Privacy & Indian DPDP Alignment
- Adult-only (18+) registration enforced until guardian-consent workflows are enabled.
- National ID numbers (e.g., Aadhaar/PAN) are never requested.
- Athletes control visibility (`public_summary`, `professionals_only`, `private`), field redaction, JSON data export (`/athletes/me/export`), document share revocation, and account deletion requests.

## Data Retention Rules
- **Evidence Documents & Videos:** Retained privately while account is active; purged on finalized deletion.
- **Scouting Reports & Messages:** Retained for auditability of issued evaluations and conversations; anonymized or purged upon account deletion subject to moderation holds.
- **Audit Logs:** Append-only privileged audit trail retained for security accountability.

import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import { seedDatabase } from "../src/scripts/seed.js";

process.env.USE_IN_MEMORY_DB = "true";
process.env.NODE_ENV = "test";
env.useInMemoryDb = true;
env.nodeEnv = "test";
env.allowDemoSeed = true;
env.enableDemoAccounts = true;

const app = createApp();

describe("AthletiQ AI Backend API Integration & Security Suite", () => {
  let athleteToken = "";
  let athleteUserId = "";
  let athleteProfileId = "";
  let coachToken = "";
  let scoutToken = "";
  let adminToken = "";
  let pendingCoachToken = "";

  beforeAll(async () => {
    await connectDatabase();
    await seedDatabase({ silent: true });

    const login = async (email: string) => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({ email, password: env.demoSeedPassword });
      expect(res.status).toBe(200);
      return res.body.data;
    };

    const ath = await login("arjun.athlete@demo.athletiq.local");
    athleteToken = ath.accessToken;
    athleteUserId = ath.user.id;

    const meRes = await request(app)
      .get("/api/v1/athletes/me")
      .set("Authorization", `Bearer ${athleteToken}`);
    if (meRes.status !== 200) {
      throw new Error(`GET /athletes/me failed ${meRes.status}: ${JSON.stringify(meRes.body)}`);
    }
    expect(meRes.status).toBe(200);
    athleteProfileId = meRes.body.data.profile._id;

    coachToken = (await login("meera.coach@demo.athletiq.local")).accessToken;
    scoutToken = (await login("vikram.scout@demo.athletiq.local")).accessToken;
    adminToken = (await login("admin@demo.athletiq.local")).accessToken;
    pendingCoachToken = (await login("pending.coach@demo.athletiq.local")).accessToken;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it("rejects admin registration publicly and blocks underage DOB", async () => {
    const adminReg = await request(app).post("/api/v1/auth/register").send({
      email: "rogue@example.com",
      password: "Password1",
      fullName: "Rogue Admin",
      role: "admin",
      isAdultConfirmed: true,
      consentAccepted: true,
    });
    expect(adminReg.status).toBe(400);

    const minorReg = await request(app).post("/api/v1/auth/register").send({
      email: "minor@example.com",
      password: "Password1",
      fullName: "Young Athlete",
      role: "athlete",
      dateOfBirth: "2015-01-01",
      isAdultConfirmed: true,
      consentAccepted: true,
    });
    expect(minorReg.status).toBe(403);
  });

  it("rotates refresh tokens and revokes family on reuse", async () => {
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "arjun.athlete@demo.athletiq.local", password: env.demoSeedPassword });
    const rt1 = loginRes.body.data.refreshToken;
    expect(rt1).toBeTruthy();

    const ref1 = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: rt1 });
    expect(ref1.status).toBe(200);
    const rt2 = ref1.body.data.refreshToken;
    expect(rt2).not.toBe(rt1);

    // Reusing already-rotated rt1 must fail and revoke family
    const reuse = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: rt1 });
    expect(reuse.status).toBe(401);

    const afterRevoke = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: rt2 });
    expect(afterRevoke.status).toBe(401);
  });

  it("validates sport metrics, supports idempotency keys, and enforces self-verification block", async () => {
    // Reject impossible basketball stats
    const badBball = await request(app)
      .post("/api/v1/performance")
      .set("Authorization", `Bearer ${athleteToken}`)
      .send({
        sport: "basketball",
        position: "point_guard",
        performedAt: "2026-08-01T10:00:00Z",
        competitionName: "Test Game",
        metrics: {
          games: 1,
          minutes: 30,
          points: 20,
          assists: 5,
          rebounds: 3,
          field_goals_attempted: 8,
          field_goals_made: 10,
        },
      });
    expect(badBball.status).toBe(400);

    // Valid athletics submission with idempotency key
    const idemKey = "test-idem-key-100m-001";
    const payload = {
      sport: "athletics",
      position: "100m",
      performedAt: "2026-08-10T10:00:00Z",
      competitionName: "Odisha State Trial Heat",
      competitionLevel: "state",
      location: "Bhubaneswar",
      metrics: { completion_time: 11.45, sprint_speed: 8.5, technique_assessment: 8.0 },
    };

    const first = await request(app)
      .post("/api/v1/performance")
      .set("Authorization", `Bearer ${athleteToken}`)
      .set("Idempotency-Key", idemKey)
      .send(payload);
    expect(first.status).toBe(201);
    const recId = first.body.data.record._id;

    const replay = await request(app)
      .post("/api/v1/performance")
      .set("Authorization", `Bearer ${athleteToken}`)
      .set("Idempotency-Key", idemKey)
      .send(payload);
    expect(replay.status).toBe(200);
    expect(replay.body.data.idempotentReplay).toBe(true);

    // Request verification
    const vrRes = await request(app)
      .post("/api/v1/verifications")
      .set("Authorization", `Bearer ${athleteToken}`)
      .send({
        targetType: "performance_record",
        targetId: recId,
        requestedCategory: "coach_verified",
      });
    expect(vrRes.status).toBe(201);
    const vrId = vrRes.body.data.verificationRequest._id;

    // Athlete cannot verify own record
    const selfVerify = await request(app)
      .post(`/api/v1/verifications/${vrId}/decision`)
      .set("Authorization", `Bearer ${athleteToken}`)
      .send({ decision: "approved" });
    expect(selfVerify.status).toBe(403);

    // Pending (unapproved) coach cannot verify
    const unapprovedCoachVerify = await request(app)
      .post(`/api/v1/verifications/${vrId}/decision`)
      .set("Authorization", `Bearer ${pendingCoachToken}`)
      .send({ decision: "approved" });
    expect(unapprovedCoachVerify.status).toBe(403);

    // Approved coach verifies successfully
    const approvedVerify = await request(app)
      .post(`/api/v1/verifications/${vrId}/decision`)
      .set("Authorization", `Bearer ${coachToken}`)
      .send({ decision: "approved", notes: "Verified against official meet timing log." });
    expect(approvedVerify.status).toBe(200);
    expect(approvedVerify.body.data.verificationRequest.status).toBe("approved");

    // Material update invalidates verification
    const editRes = await request(app)
      .patch(`/api/v1/performance/${recId}`)
      .set("Authorization", `Bearer ${athleteToken}`)
      .send({ metrics: { completion_time: 11.2, sprint_speed: 8.8, technique_assessment: 8.5 } });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.record.verificationStatus).toBe("pending_review");
    expect(editRes.body.data.record.version).toBe(2);
  });

  it("blocks malicious upload MIME spoofing & path traversal, and generates valid PDF reports", async () => {
    const spoofed = await request(app)
      .post("/api/v1/evidence")
      .set("Authorization", `Bearer ${athleteToken}`)
      .field("title", "Fake PDF")
      .field("documentType", "certificate")
      .field("sport", "athletics")
      .attach("file", Buffer.from("MZ_FAKE_EXE_PAYLOAD_BYTES"), {
        filename: "../../evil.pdf",
        contentType: "application/pdf",
      });
    expect(spoofed.status).toBe(400);

    // Download existing scouting report PDF
    const reportsRes = await request(app)
      .get("/api/v1/reports")
      .set("Authorization", `Bearer ${athleteToken}`);
    expect(reportsRes.status).toBe(200);
    expect(reportsRes.body.data.reports.length).toBeGreaterThan(0);
    const reportId = reportsRes.body.data.reports[0]._id;

    const pdfRes = await request(app)
      .get(`/api/v1/reports/${reportId}/download`)
      .set("Authorization", `Bearer ${athleteToken}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers["content-type"]).toContain("application/pdf");
    expect(pdfRes.body.subarray(0, 4).toString("ascii")).toBe("%PDF");
  });

  it("enforces discovery permissions, shortlists, opportunities, and admin controls", async () => {
    // Pending coach blocked from discovery
    const blockedDiscovery = await request(app)
      .get("/api/v1/discovery/athletes")
      .set("Authorization", `Bearer ${pendingCoachToken}`);
    expect(blockedDiscovery.status).toBe(403);

    // Approved scout can discover athletes with pagination
    const disc = await request(app)
      .get("/api/v1/discovery/athletes?sport=athletics&limit=5")
      .set("Authorization", `Bearer ${scoutToken}`);
    expect(disc.status).toBe(200);
    expect(disc.body.data.length).toBeGreaterThan(0);

    // Scout shortlist creation & duplicate item guard
    const sl = await request(app)
      .post("/api/v1/shortlists")
      .set("Authorization", `Bearer ${scoutToken}`)
      .send({ name: "Odisha Sprint Watchlist", sport: "athletics" });
    expect(sl.status).toBe(201);
    const slId = sl.body.data.shortlist._id;

    const addItem = await request(app)
      .post(`/api/v1/shortlists/${slId}/items`)
      .set("Authorization", `Bearer ${scoutToken}`)
      .send({ athleteId: athleteProfileId });
    expect(addItem.status).toBe(201);

    const dupItem = await request(app)
      .post(`/api/v1/shortlists/${slId}/items`)
      .set("Authorization", `Bearer ${scoutToken}`)
      .send({ athleteId: athleteProfileId });
    expect(dupItem.status).toBe(409);

    // Athlete cannot access admin dashboard
    const forbiddenAdmin = await request(app)
      .get("/api/v1/admin/dashboard")
      .set("Authorization", `Bearer ${athleteToken}`);
    expect(forbiddenAdmin.status).toBe(403);

    // Admin dashboard returns real counts
    const adminDash = await request(app)
      .get("/api/v1/admin/dashboard")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(adminDash.status).toBe(200);
    expect(adminDash.body.data.metrics.athleteCount).toBeGreaterThanOrEqual(48);

    // Athlete applies to open opportunity and cannot apply twice
    const opps = await request(app).get("/api/v1/opportunities");
    expect(opps.status).toBe(200);
    const oppId = opps.body.data.opportunities[0]._id;

    const apply1 = await request(app)
      .post(`/api/v1/opportunities/${oppId}/applications`)
      .set("Authorization", `Bearer ${athleteToken}`)
      .send({ coverNote: "Excited to attend the trial." });
    expect(apply1.status).toBe(201);

    const applyDup = await request(app)
      .post(`/api/v1/opportunities/${oppId}/applications`)
      .set("Authorization", `Bearer ${athleteToken}`)
      .send({ coverNote: "Duplicate attempt." });
    expect(applyDup.status).toBe(409);

    // Check existing conversation messaging
    const convs = await request(app)
      .get("/api/v1/conversations")
      .set("Authorization", `Bearer ${athleteToken}`);
    expect(convs.status).toBe(200);
    expect(convs.body.data.conversations.length).toBeGreaterThan(0);
    const convId = convs.body.data.conversations[0]._id;

    const msgRes = await request(app)
      .post(`/api/v1/conversations/${convId}/messages`)
      .set("Authorization", `Bearer ${athleteToken}`)
      .send({ content: "Thank you for reaching out!" });
    expect(msgRes.status).toBe(201);
    expect(athleteUserId).toBeTruthy();
  });

  it("enforces strict role isolation, ReDoS protection, privacy redaction, and coach feedback", async () => {
    // Scout cannot inspect verification queue
    const scoutVer = await request(app)
      .get("/api/v1/verifications")
      .set("Authorization", `Bearer ${scoutToken}`);
    expect(scoutVer.status).toBe(403);

    // Pending coach blocked from global evidence & videos lists
    const pendEv = await request(app)
      .get("/api/v1/evidence")
      .set("Authorization", `Bearer ${pendingCoachToken}`);
    expect(pendEv.status).toBe(403);

    const pendVid = await request(app)
      .get("/api/v1/videos")
      .set("Authorization", `Bearer ${pendingCoachToken}`);
    expect(pendVid.status).toBe(403);

    // Discovery safely escapes invalid regex metacharacters without 500/ReDoS
    const regexTest = await request(app)
      .get("/api/v1/discovery/athletes?q=[(((")
      .set("Authorization", `Bearer ${scoutToken}`);
    expect(regexTest.status).toBe(200);

    // Connections never leak participant private email addresses
    const conns = await request(app)
      .get("/api/v1/connections")
      .set("Authorization", `Bearer ${athleteToken}`);
    expect(conns.status).toBe(200);
    if (conns.body.data.connections.length > 0) {
      expect(conns.body.data.connections[0].requesterId?.email).toBeUndefined();
      expect(conns.body.data.connections[0].recipientId?.email).toBeUndefined();
    }

    // Coach shared feedback visible on athlete profile; scout private note remains hidden
    await request(app)
      .post("/api/v1/scouting-notes")
      .set("Authorization", `Bearer ${coachToken}`)
      .send({ athleteId: athleteProfileId, content: "Strong block clearance mechanics.", isPrivate: false });

    await request(app)
      .post("/api/v1/scouting-notes")
      .set("Authorization", `Bearer ${scoutToken}`)
      .send({ athleteId: athleteProfileId, content: "Private scout internal ranking.", isPrivate: true });

    const athMe = await request(app)
      .get("/api/v1/athletes/me")
      .set("Authorization", `Bearer ${athleteToken}`);
    expect(athMe.status).toBe(200);
    const fbTexts = (athMe.body.data.coachFeedback as Array<{ content: string }>).map((f) => f.content);
    expect(fbTexts).toContain("Strong block clearance mechanics.");
    expect(fbTexts).not.toContain("Private scout internal ranking.");

    // Admin configuration endpoint accessible to admin and forbidden for coach
    const coachCfg = await request(app)
      .get("/api/v1/admin/config")
      .set("Authorization", `Bearer ${coachToken}`);
    expect(coachCfg.status).toBe(403);

    const adminCfg = await request(app)
      .get("/api/v1/admin/config")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(adminCfg.status).toBe(200);
    expect(adminCfg.body.data.sports.length).toBeGreaterThanOrEqual(4);
  });
});

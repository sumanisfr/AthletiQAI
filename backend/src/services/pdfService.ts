import PDFDocument from "pdfkit";

export async function generateScoutingReportPdfBuffer(
  snapshot: Record<string, unknown>
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const athlete = (snapshot.athlete as Record<string, unknown>) ?? {};
    const evaluation = (snapshot.evaluation as Record<string, unknown>) ?? {};
    const explanation = (snapshot.explanation as Record<string, unknown>) ?? {};
    const confidence = (evaluation.confidence as Record<string, unknown>) ?? {};
    const contribs = (evaluation.metricContributions as Array<Record<string, unknown>>) ?? [];
    const strengths = (explanation.topStrengths as Array<Record<string, unknown>>) ?? [];
    const areas = (explanation.improvementAreas as Array<Record<string, unknown>>) ?? [];
    const roadmap = (explanation.developmentRoadmap as string[]) ?? [];

    // Header Banner
    doc.rect(0, 0, doc.page.width, 82).fill("#0B1120");
    doc
      .fillColor("#10B981")
      .fontSize(20)
      .font("Helvetica-Bold")
      .text("ATHLETIQ AI — SCOUTING & PERFORMANCE REPORT", 48, 24);
    doc
      .fillColor("#E2E8F0")
      .fontSize(10)
      .font("Helvetica")
      .text(
        "Discover Talent. Measure Performance. Unlock Potential. | Decision-Support Summary",
        48,
        52
      );

    doc.moveDown(3.2);
    doc.fillColor("#0F172A");

    // 1 & 2: Athlete Info & Sport/Position
    doc.fontSize(13).font("Helvetica-Bold").text("1. Athlete & Discipline Overview");
    doc.moveDown(0.3);
    doc.fontSize(10).font("Helvetica");
    doc.text(`Athlete Name: ${athlete.fullName ?? "N/A"}`);
    doc.text(
      `Location: ${[athlete.city, athlete.district, athlete.state].filter(Boolean).join(", ") || "Not specified"}`
    );
    doc.text(`Age Group: ${athlete.ageGroup ?? "Adult"} | Level: ${athlete.competitionLevel ?? "N/A"}`);
    doc.text(`Sport & Role/Event: ${String(evaluation.sport ?? "").toUpperCase()} — ${evaluation.position ?? ""}`);
    doc.text(`Report Generated: ${new Date(String(snapshot.generatedAt ?? Date.now())).toUTCString()}`);
    doc.moveDown(0.8);

    // 3–7: Principal Scores
    doc.fontSize(13).font("Helvetica-Bold").text("2. Principal Evaluation Scores (0–100)");
    doc.moveDown(0.3);
    doc.fontSize(10).font("Helvetica");
    const fmt = (v: unknown) => (typeof v === "number" ? v.toFixed(1) : "Insufficient Data");
    doc.text(`• Performance Score: ${fmt(evaluation.performanceScore)}`);
    doc.text(`• Consistency Score: ${fmt(evaluation.consistencyScore)}`);
    doc.text(`• Improvement Score: ${fmt(evaluation.improvementScore)}`);
    doc.text(`• Talent Discovery Score (50/30/20): ${fmt(evaluation.talentDiscoveryScore)}`);
    doc.text(
      `• Data Confidence: ${confidence.level ?? "Low"} (${fmt(confidence.score)}/100) across ${evaluation.observationCount ?? 0} observation(s)`
    );
    doc.moveDown(0.8);

    // 8 & 12: Explainable Summary & Metric Contributions
    doc.fontSize(13).font("Helvetica-Bold").text("3. Explainable Evaluation Summary");
    doc.moveDown(0.3);
    doc.fontSize(10).font("Helvetica").text(String(explanation.summary ?? "No summary available."), {
      align: "left",
    });
    doc.moveDown(0.6);

    if (contribs.length > 0) {
      doc.fontSize(12).font("Helvetica-Bold").text("4. Metric Contributions");
      doc.moveDown(0.3);
      doc.fontSize(9.5).font("Helvetica");
      for (const c of contribs) {
        const avgVal = typeof c.averageEvaluatedValue === "number" ? c.averageEvaluatedValue.toFixed(2) : "-";
        const norm = typeof c.averageNormalizedScore === "number" ? c.averageNormalizedScore.toFixed(1) : "-";
        const wt = typeof c.averageWeight === "number" ? (c.averageWeight * 100).toFixed(1) : "-";
        const contrib = typeof c.contribution === "number" ? c.contribution.toFixed(2) : "-";
        doc.text(
          `• ${c.label}: Avg ${avgVal} ${c.unit ?? ""} | Normalized ${norm}/100 | Weight ${wt}% | Contribution +${contrib}`
        );
      }
      doc.moveDown(0.7);
    }

    // 10 & 11: Strengths & Improvement Areas
    if (strengths.length > 0) {
      doc.fontSize(12).font("Helvetica-Bold").text("5. Key Strengths");
      doc.moveDown(0.2);
      doc.fontSize(9.5).font("Helvetica");
      for (const s of strengths) {
        doc.text(`• ${s.label}: ${s.reason}`);
      }
      doc.moveDown(0.6);
    }

    if (areas.length > 0) {
      doc.fontSize(12).font("Helvetica-Bold").text("6. Priority Improvement Areas");
      doc.moveDown(0.2);
      doc.fontSize(9.5).font("Helvetica");
      for (const a of areas) {
        doc.text(`• ${a.label}: ${a.reason}`);
      }
      doc.moveDown(0.6);
    }

    // 13 & 14: Evidence Verification & Limitations
    doc.fontSize(12).font("Helvetica-Bold").text("7. Evidence Provenance & Data Confidence");
    doc.moveDown(0.2);
    doc.fontSize(9.5).font("Helvetica");
    doc.text(
      `Verified Records: ${snapshot.verifiedRecordsCount ?? 0} of ${snapshot.totalRecordsCount ?? 0}`
    );
    const confReasons = (confidence.reasons as string[]) ?? [];
    for (const r of confReasons) {
      doc.text(`• ${r}`);
    }
    doc.moveDown(0.6);

    // 16: Suggested Development Roadmap
    if (roadmap.length > 0) {
      doc.fontSize(12).font("Helvetica-Bold").text("8. Suggested Non-Medical Development Roadmap");
      doc.moveDown(0.2);
      doc.fontSize(9.5).font("Helvetica");
      for (const step of roadmap) {
        doc.text(`• ${step}`);
      }
      doc.moveDown(0.7);
    }

    // 17–19: Versions & Human Judgment Disclaimer
    doc.fontSize(11).font("Helvetica-Bold").text("9. Methodology Versioning & Disclaimer");
    doc.moveDown(0.2);
    doc.fontSize(9).font("Helvetica").fillColor("#475569");
    doc.text(
      `Formula Version: ${evaluation.formulaVersion ?? "1.0.0"} | Benchmark Version: ${evaluation.benchmarkVersion ?? "2026.1-demo"}`
    );
    doc.text(
      "Human-Judgment Disclaimer: This report is generated by AthletiQ AI strictly as a decision-support summary using prototype demonstration benchmarks. It does NOT constitute official sporting certification, medical advice, or a replacement for coach and scout evaluation."
    );

    doc.end();
  });
}

export async function generateAthleteProfilePdfBuffer(
  profile: Record<string, unknown>,
  records: Array<Record<string, unknown>>,
  achievements: Array<Record<string, unknown>>
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.rect(0, 0, doc.page.width, 74).fill("#0B1120");
    doc
      .fillColor("#3B82F6")
      .fontSize(19)
      .font("Helvetica-Bold")
      .text("ATHLETIQ AI — DIGITAL ATHLETE PORTFOLIO", 48, 22);
    doc
      .fillColor("#CBD5E1")
      .fontSize(9.5)
      .font("Helvetica")
      .text("Verified Sports Portfolio & Performance Summary", 48, 48);

    doc.moveDown(3);
    doc.fillColor("#0F172A");

    doc.fontSize(16).font("Helvetica-Bold").text(String(profile.fullName ?? "Athlete"));
    doc.fontSize(10).font("Helvetica").fillColor("#475569");
    doc.text(
      `${[profile.city, profile.district, profile.state].filter(Boolean).join(", ")} | Age Group: ${profile.ageGroup ?? "Adult"} | Level: ${profile.competitionLevel ?? "N/A"}`
    );
    if (profile.institution) {
      doc.text(`Institution / Academy: ${profile.institution}`);
    }
    doc.text(`Sports: ${((profile.sports as string[]) ?? []).join(", ").toUpperCase()}`);
    doc.moveDown(0.8);

    doc.fillColor("#0F172A").fontSize(12).font("Helvetica-Bold").text("Biography");
    doc.fontSize(10).font("Helvetica").text(String(profile.bio || "No biography provided."));
    doc.moveDown(0.8);

    const scores = (profile.latestScores as Record<string, unknown>) ?? {};
    doc.fontSize(12).font("Helvetica-Bold").text("Latest Evaluation Snapshot");
    doc.fontSize(10).font("Helvetica");
    doc.text(
      `Performance: ${scores.performanceScore ?? "N/A"} | Consistency: ${scores.consistencyScore ?? "N/A"} | Improvement: ${scores.improvementScore ?? "N/A"} | Talent Discovery: ${scores.talentDiscoveryScore ?? "N/A"}`
    );
    doc.moveDown(0.8);

    if (achievements.length > 0) {
      doc.fontSize(12).font("Helvetica-Bold").text("Achievements");
      doc.fontSize(9.5).font("Helvetica");
      for (const ach of achievements.slice(0, 10)) {
        doc.text(
          `• ${ach.title} (${ach.sport}, ${ach.level}) — ${ach.verificationCategory} [${ach.verificationStatus}]`
        );
      }
      doc.moveDown(0.8);
    }

    if (records.length > 0) {
      doc.fontSize(12).font("Helvetica-Bold").text("Recent Performance Records");
      doc.fontSize(9.5).font("Helvetica");
      for (const r of records.slice(0, 12)) {
        doc.text(
          `• ${new Date(String(r.performedAt)).toISOString().slice(0, 10)} | ${String(r.sport).toUpperCase()} (${r.position}) | ${r.competitionName} [${r.verificationCategory}: ${r.verificationStatus}]`
        );
      }
    }

    doc.moveDown(1);
    doc.fontSize(8.5).fillColor("#64748B").text(
      "Generated by AthletiQ AI. Sensitive contact fields and raw identity details are omitted from shareable exports."
    );
    doc.end();
  });
}

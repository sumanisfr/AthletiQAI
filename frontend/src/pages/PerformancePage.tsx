import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, PlusCircle, Sparkles, Upload } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  MetricTile,
  PageTransition,
  VerificationBadge,
} from "@/components/ui/Primitives";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { api, extractApiError } from "@/services/api";
import type { AiEvaluation, PerformanceRecord, SportId } from "@/types";

type FilterTab = "all" | "verified" | "pending" | "archived";

export function PerformancePage() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [evalSport, setEvalSport] = useState<SportId>("athletics");
  const [evalPosition, setEvalPosition] = useState("100m");
  const [csvText, setCsvText] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [evaluating, setEvaluating] = useState(false);

  const schemasQuery = useQuery({
    queryKey: ["schemas"],
    queryFn: async () => (await api.get("/schemas")).data.data,
  });

  const meQuery = useQuery({
    queryKey: ["athlete-me"],
    queryFn: async () => (await api.get("/athletes/me")).data.data,
  });

  const records: PerformanceRecord[] = meQuery.data?.records ?? [];
  const evaluations: AiEvaluation[] = meQuery.data?.evaluations ?? [];

  const positions: Array<{ id: string; label: string }> =
    schemasQuery.data?.sportSchemas?.sports?.[evalSport]?.positions ?? [];

  const verifiedCount = records.filter(
    (r) => r.verificationCategory !== "self_reported" && r.verificationStatus === "approved"
  ).length;
  const needsReviewCount = records.filter(
    (r) =>
      r.verificationStatus === "pending_review" ||
      (r.anomalyFlags && r.anomalyFlags.length > 0)
  ).length;

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (filterTab === "verified") {
        return r.verificationCategory !== "self_reported" && r.verificationStatus === "approved";
      }
      if (filterTab === "pending") {
        return r.verificationStatus === "pending_review" || r.verificationCategory === "self_reported";
      }
      if (filterTab === "archived") {
        return r.recordStatus === "archived";
      }
      return r.recordStatus !== "archived";
    });
  }, [records, filterTab]);

  const handleRunEvaluation = async () => {
    setError("");
    setSuccess("");
    setEvaluating(true);
    try {
      const res = await api.post("/evaluations", { sport: evalSport, position: evalPosition });
      const ev: AiEvaluation = res.data.data.evaluation;
      setSuccess("Explainable AI evaluation generated!");
      await qc.invalidateQueries({ queryKey: ["athlete-me"] });
      navigate(`/evaluations/${ev._id}`);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setEvaluating(false);
    }
  };

  const handleCsvImport = async () => {
    setError("");
    setSuccess("");
    try {
      const res = await api.post("/performance/import", {
        sport: evalSport,
        position: evalPosition,
        csvContent: csvText,
      });
      const d = res.data.data;
      setSuccess(`Imported ${d.insertedCount} of ${d.totalRows} rows (${d.errorCount} errors).`);
      setCsvText("");
      await qc.invalidateQueries({ queryKey: ["athlete-me"] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleRequestVerification = async (recordId: string) => {
    setError("");
    setSuccess("");
    try {
      await api.post("/verifications", {
        targetType: "performance_record",
        targetId: recordId,
        requestedCategory: "coach_verified",
      });
      setSuccess("Verification request queued for authorized review.");
      await qc.invalidateQueries({ queryKey: ["athlete-me"] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleArchive = async (recordId: string) => {
    setError("");
    setSuccess("");
    try {
      await api.delete(`/performance/${recordId}`);
      setSuccess("Record archived.");
      await qc.invalidateQueries({ queryKey: ["athlete-me"] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <DashboardLayout>
      <PageTransition className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">Performance history</h1>
            <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
              Manage multi-sport entries, run deterministic AI evaluations, or import CSV sheets.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to={`/performance/new?sport=${evalSport}`}>
              <Button>
                <PlusCircle className="h-4 w-4" /> Log new record
              </Button>
            </Link>
          </div>
        </div>

        {/* 3 Blueprint Summary KPIs */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <MetricTile label="Records" value={records.length} subtitle="Documented observations" />
          <MetricTile
            label="Verified"
            value={verifiedCount}
            tone="emerald"
            subtitle="Coach, academy, or tournament approved"
          />
          <MetricTile
            label="Needs review"
            value={needsReviewCount}
            tone="amber"
            subtitle="Pending or flagged records"
          />
        </div>

        {error && <AlertBanner type="error" message={error} />}
        {success && <AlertBanner type="success" message={success} />}

        {/* AI Evaluation Trigger Bar */}
        <Card className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-medium text-[#64748B] dark:text-[#A4B7CE]">
                Evaluation Sport
              </label>
              <select
                value={evalSport}
                onChange={(e) => {
                  const s = e.target.value as SportId;
                  setEvalSport(s);
                  const nextPos =
                    schemasQuery.data?.sportSchemas?.sports?.[s]?.positions?.[0]?.id ?? "";
                  setEvalPosition(nextPos);
                }}
                className="mt-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm dark:border-[#2C4057] dark:bg-[#0B1322]"
              >
                <option value="cricket">Cricket</option>
                <option value="football">Football</option>
                <option value="basketball">Basketball</option>
                <option value="athletics">Athletics</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] dark:text-[#A4B7CE]">
                Position / Event
              </label>
              <select
                value={evalPosition}
                onChange={(e) => setEvalPosition(e.target.value)}
                className="mt-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm dark:border-[#2C4057] dark:bg-[#0B1322]"
              >
                {positions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {evaluations[0] && (
              <Link to={`/evaluations/${evaluations[0]._id}`}>
                <Button variant="outline">View latest AI evaluation</Button>
              </Link>
            )}
            <Button onClick={handleRunEvaluation} disabled={evaluating}>
              <Sparkles className="h-4 w-4" />
              {evaluating ? "Evaluating..." : "Run AI evaluation"}
            </Button>
          </div>
        </Card>

        {/* Filter Chips & Table */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold">Recent records</h2>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["all", "All records"],
                  ["verified", "Verified"],
                  ["pending", "Pending"],
                  ["archived", "Archived"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilterTab(key)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    filterTab === key
                      ? "bg-[#087E59] text-white dark:bg-[#44E6B3] dark:text-[#0B1322]"
                      : "bg-slate-100 text-[#64748B] dark:bg-[#0B1322] dark:text-[#A4B7CE]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#CBD5E1] text-xs uppercase text-[#64748B] dark:border-[#2C4057] dark:text-[#A4B7CE]">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Sport / Role</th>
                  <th className="py-2 pr-3">Competition</th>
                  <th className="py-2 pr-3">Derived / Key Stats</th>
                  <th className="py-2 pr-3">Verification</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((r) => (
                  <tr
                    key={r._id}
                    className="border-b border-slate-200/70 dark:border-[#2C4057]/60"
                  >
                    <td className="whitespace-nowrap py-2.5 pr-3 text-xs">
                      {new Date(r.performedAt).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 pr-3 font-medium">
                      {r.sport.toUpperCase()} ({r.position})
                    </td>
                    <td className="py-2.5 pr-3">{r.competitionName}</td>
                    <td className="py-2.5 pr-3 text-xs text-[#64748B] dark:text-[#A4B7CE]">
                      {r.sport === "cricket" && r.derivedMetrics?.overs_display
                        ? `Overs: ${r.derivedMetrics.overs_display} | Econ: ${
                            typeof r.derivedMetrics.bowling_economy === "number"
                              ? r.derivedMetrics.bowling_economy.toFixed(2)
                              : "Unavailable"
                          }`
                        : r.sport === "athletics"
                          ? `${r.metrics.completion_time ? `${r.metrics.completion_time}s` : `${r.metrics.distance}m`}`
                          : Object.entries(r.metrics)
                              .slice(0, 3)
                              .map(([k, v]) => `${k}: ${v}`)
                              .join(" • ")}
                    </td>
                    <td className="py-2.5 pr-3">
                      <VerificationBadge
                        category={r.verificationCategory}
                        status={r.verificationStatus}
                      />
                    </td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {r.verificationCategory === "self_reported" &&
                          r.verificationStatus !== "approved" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleRequestVerification(r._id)}
                            >
                              Request Verify
                            </Button>
                          )}
                        {r.recordStatus !== "archived" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleArchive(r._id)}
                            title="Archive record"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* CSV Import Card */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Upload className="h-4 w-4 text-[#087E59] dark:text-[#44E6B3]" />
              <h2 className="font-display text-base font-bold">
                Import records ({evalSport} / {evalPosition})
              </h2>
            </div>
            <Badge tone="neutral">Row-level validation</Badge>
          </div>
          <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
            Paste CSV rows with <code>performedAt,competitionName</code> and applicable metric keys.
          </p>
          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={
              "performedAt,competitionName,completion_time,sprint_speed,technique_assessment\n2026-06-01,District Heat 1,12.40,7.5,7.5"
            }
            className="w-full rounded-xl border border-[#CBD5E1] bg-white p-3 font-mono text-xs dark:border-[#2C4057] dark:bg-[#0B1322]"
          />
          <Button size="sm" onClick={handleCsvImport} disabled={!csvText.trim()}>
            Import CSV rows
          </Button>
        </Card>
      </PageTransition>
    </DashboardLayout>
  );
}

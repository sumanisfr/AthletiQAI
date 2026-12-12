import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, FileText, ShieldCheck, Sparkles } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  MetricTile,
  PageTransition,
  ProgressBar,
  Skeleton,
} from "@/components/ui/Primitives";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { api, extractApiError } from "@/services/api";
import type { AiEvaluation } from "@/types";

export function EvaluationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [reportError, setReportError] = useState("");
  const [generating, setGenerating] = useState(false);

  const meQuery = useQuery({
    queryKey: ["athlete-me"],
    queryFn: async () => (await api.get("/athletes/me")).data.data,
    enabled: !id || id === "latest",
  });

  const specificQuery = useQuery({
    queryKey: ["evaluation", id],
    queryFn: async () => (await api.get(`/evaluations/${id}`)).data.data.evaluation,
    enabled: Boolean(id && id !== "latest"),
  });

  const isLoading = id && id !== "latest" ? specificQuery.isLoading : meQuery.isLoading;
  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </DashboardLayout>
    );
  }

  if (id && id !== "latest" && specificQuery.isError) {
    return (
      <DashboardLayout>
        <AlertBanner type="error" message={extractApiError(specificQuery.error)} />
      </DashboardLayout>
    );
  }

  const evaluations: AiEvaluation[] = meQuery.data?.evaluations ?? [];
  const evalDoc: AiEvaluation | null =
    id && id !== "latest" ? specificQuery.data : (evaluations[0] ?? null);

  if (!evalDoc) {
    return (
      <DashboardLayout>
        <EmptyState
          title="No AI evaluation snapshot yet"
          description="Submit performance records first and run a deterministic evaluation to see exact metric contributions."
          action={
            <Link to="/performance">
              <Button>Open Performance & Run Evaluation</Button>
            </Link>
          }
        />
      </DashboardLayout>
    );
  }

  const perf = evalDoc.performanceScore;
  const imp = evalDoc.improvementScore;
  const cons = evalDoc.consistencyScore;
  const tds = evalDoc.talentDiscoveryScore;

  const eqReady =
    typeof perf === "number" && typeof imp === "number" && typeof cons === "number";
  const eqTermPerf = eqReady ? (perf * 0.5).toFixed(1) : "—";
  const eqTermImp = eqReady ? (imp * 0.3).toFixed(1) : "—";
  const eqTermCons = eqReady ? (cons * 0.2).toFixed(1) : "—";

  const handleGenerateReport = async () => {
    setReportError("");
    setGenerating(true);
    try {
      const res = await api.post("/reports", {
        evaluationId: evalDoc._id,
        athleteId: evalDoc.athleteId,
      });
      const reportId = res.data?.data?.report?._id;
      navigate(reportId ? `/reports/${reportId}` : "/reports");
    } catch (err) {
      setReportError(extractApiError(err));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <DashboardLayout>
      <PageTransition className="space-y-6">
        {reportError && <AlertBanner type="error" message={reportError} />}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="emerald">
                Formula v{evalDoc.formulaVersion} • {evalDoc.benchmarkVersion}
              </Badge>
              <Badge tone="blue">
                Confidence: {evalDoc.confidence?.level ?? "Unknown"}
              </Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold capitalize">
              Explainable AI Evaluation — {evalDoc.sport} ({evalDoc.position})
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
              Evaluated {new Date(evalDoc.evaluatedAt).toLocaleString()} • Observations:{" "}
              {evalDoc.sessionHistory?.length ?? 0}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/performance">
              <Button variant="outline">Back to history</Button>
            </Link>
            <Button onClick={handleGenerateReport} disabled={generating}>
              <FileText className="h-4 w-4" />{" "}
              {generating ? "Generating..." : "Generate report"}
            </Button>
          </div>
        </div>

        {/* 4 Score Cards */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <MetricTile
            label="Performance"
            value={typeof perf === "number" ? perf.toFixed(1) : "Unavailable"}
            progress={typeof perf === "number" ? perf : 0}
            subtitle="Weight 0.50 in discovery"
          />
          <MetricTile
            label="Consistency"
            value={typeof cons === "number" ? cons.toFixed(1) : "Unavailable"}
            progress={typeof cons === "number" ? cons : 0}
            tone="blue"
            subtitle="Weight 0.20 in discovery"
          />
          <MetricTile
            label="Improvement"
            value={typeof imp === "number" ? imp.toFixed(1) : "Unavailable"}
            progress={typeof imp === "number" ? imp : 0}
            tone="amber"
            subtitle="Weight 0.30 in discovery"
          />
          <MetricTile
            label="Talent discovery"
            value={typeof tds === "number" ? tds.toFixed(1) : "Unavailable"}
            progress={typeof tds === "number" ? tds : 0}
            subtitle={eqReady ? "Composite computed" : "Insufficient components"}
          />
        </div>

        {/* Exact Contributions + Equation Footer */}
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="space-y-4 lg:col-span-7">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#087E59] dark:text-[#44E6B3]" />
                <h2 className="font-display text-lg font-bold">Exact contributions</h2>
              </div>
              <Badge tone="neutral">Deterministic baseline</Badge>
            </div>

            <p className="text-sm leading-relaxed text-[#64748B] dark:text-[#A4B7CE]">
              {evalDoc.explanation?.summary}
            </p>

            {evalDoc.metricContributions?.length > 0 && (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={evalDoc.metricContributions.map((c) => ({
                      name: c.label.length > 15 ? `${c.label.slice(0, 14)}…` : c.label,
                      contribution: Number(c.contribution.toFixed(2)),
                      normalized: Number(c.averageNormalizedScore.toFixed(1)),
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#2C405744" />
                    <XAxis dataKey="name" interval={0} tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar
                      dataKey="contribution"
                      name="Weighted Contribution"
                      fill="#44E6B3"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="normalized"
                      name="Normalized (0-100)"
                      fill="#3B82F6"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Formula Equation Card matching Blueprint Screen 11 */}
            <div className="rounded-xl border border-[#CBD5E1] bg-slate-50 p-3.5 text-xs dark:border-[#2C4057] dark:bg-[#0B1322]">
              <p className="font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#A4B7CE]">
                Composite equation
              </p>
              {eqReady && typeof tds === "number" ? (
                <p className="mt-1 font-mono text-sm font-bold text-[#087E59] dark:text-[#44E6B3]">
                  {eqTermPerf} (Perf × 0.5) + {eqTermImp} (Imp × 0.3) + {eqTermCons} (Cons × 0.2) ={" "}
                  {tds.toFixed(1)} / 100
                </p>
              ) : (
                <p className="mt-1 text-[#64748B] dark:text-[#A4B7CE]">
                  Talent Discovery Score remains Unavailable until Performance, Improvement (&gt;=6
                  records), and Consistency (&gt;=5 records) are all computed.
                </p>
              )}
            </div>
          </Card>

          <div className="space-y-4 lg:col-span-5">
            <Card className="space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#087E59] dark:text-[#44E6B3]" />
                <h2 className="font-display text-base font-bold">Evidence confidence</h2>
              </div>
              <Badge tone="blue">{evalDoc.confidence?.level ?? "Unknown"}</Badge>
              <ProgressBar
                value={
                  evalDoc.confidence?.level === "High"
                    ? 90
                    : evalDoc.confidence?.level === "Moderate"
                      ? 60
                      : 30
                }
                tone="blue"
              />
              <ul className="space-y-1 text-xs text-[#64748B] dark:text-[#A4B7CE]">
                {(evalDoc.confidence?.reasons ?? []).map((reason, i) => (
                  <li key={i}>• {reason}</li>
                ))}
              </ul>
            </Card>

            <Card className="space-y-3">
              <h2 className="font-display text-base font-bold">Strengths</h2>
              <ul className="space-y-1.5 text-xs">
                {(evalDoc.explanation?.topStrengths ?? []).length > 0 ? (
                  evalDoc.explanation.topStrengths.map((s) => (
                    <li key={s.key} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087E59] dark:text-[#44E6B3]" />
                      <span>
                        <strong>{s.label}:</strong> {s.reason}
                      </span>
                    </li>
                  ))
                ) : (
                  <li className="text-[#64748B] dark:text-[#A4B7CE]">
                    Insufficient observations yet.
                  </li>
                )}
              </ul>
            </Card>

            <Card className="space-y-3">
              <h2 className="font-display text-base font-bold">Development roadmap</h2>
              <ul className="list-disc space-y-1.5 pl-4 text-xs text-[#64748B] dark:text-[#A4B7CE]">
                {(evalDoc.explanation?.developmentRoadmap ?? []).map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
              <Link
                to="/methodology"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#3B82F6] hover:underline"
              >
                Inspect formula & limitations <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Card>
          </div>
        </div>

        <p className="text-xs italic text-[#64748B] dark:text-[#A4B7CE]">
          {evalDoc.explanation?.humanJudgmentDisclaimer}
        </p>
      </PageTransition>
    </DashboardLayout>
  );
}

import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Compass,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  MetricTile,
  PageTransition,
  ProgressBar,
  Skeleton,
  VerificationBadge,
} from "@/components/ui/Primitives";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/services/api";
import type { AiEvaluation, AthleteProfile, PerformanceRecord } from "@/types";

function AthleteDashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ["athlete-me"],
    queryFn: async () => (await api.get("/athletes/me")).data.data,
  });

  const oppsQuery = useQuery({
    queryKey: ["opportunities"],
    queryFn: async () => (await api.get("/opportunities")).data.data.opportunities,
  });

  const connQuery = useQuery({
    queryKey: ["connections"],
    queryFn: async () => (await api.get("/connections")).data.data.connections,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      </div>
    );
  }

  const profile: AthleteProfile = data.profile;
  const records: PerformanceRecord[] = data.records ?? [];
  const achievements: Array<{ _id: string; title: string; sport: string; level: string }> =
    data.achievements ?? [];
  const evaluations: AiEvaluation[] = data.evaluations ?? [];
  const latestEval = evaluations[0];

  const verifiedCount = records.filter(
    (r) => r.verificationCategory !== "self_reported" && r.verificationStatus === "approved"
  ).length;
  const selfReportedCount = records.length - verifiedCount;

  const trendData =
    latestEval?.sessionHistory?.map((s) => ({
      date: new Date(s.performedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      score: Number(s.score.toFixed(1)),
    })) ?? [];

  const pendingConnCount = (connQuery.data ?? []).filter(
    (c: { status: string }) => c.status === "pending"
  ).length;

  const perfVal = latestEval?.performanceScore ?? profile.latestScores?.performanceScore;
  const consVal = latestEval?.consistencyScore ?? profile.latestScores?.consistencyScore;
  const impVal = latestEval?.improvementScore ?? profile.latestScores?.improvementScore;
  const tdsVal = latestEval?.talentDiscoveryScore ?? profile.latestScores?.talentDiscoveryScore;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="emerald">Profile {profile.profileCompletionPct}% complete</Badge>
              {profile.latestScores?.confidenceLevel && (
                <Badge tone="blue">Confidence: {profile.latestScores.confidenceLevel}</Badge>
              )}
              {profile.primarySport && (
                <Badge tone="neutral">
                  {profile.primarySport.toUpperCase()} •{" "}
                  {profile.rolesBySport?.[profile.primarySport] ?? "Athlete"}
                </Badge>
              )}
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold">
              Welcome back, {profile.fullName}
            </h1>
            <p className="mt-1 text-sm text-[#64748B] dark:text-[#A4B7CE]">
              {verifiedCount} verified / {records.length} documented records across{" "}
              {profile.sports?.length ? profile.sports.join(", ").toUpperCase() : "selected sports"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to={`/performance/new?sport=${profile.primarySport ?? "athletics"}`}>
              <Button variant="primary">
                <PlusCircle className="h-4 w-4" />
                Log performance
              </Button>
            </Link>
            <Link to="/profile">
              <Button variant="outline">View portfolio</Button>
            </Link>
          </div>
        </div>
      </Card>

      {/* Principal 4 KPI Cards (2x2 on mobile, 4-col on desktop) */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricTile
          label="Performance"
          value={typeof perfVal === "number" ? perfVal.toFixed(1) : "Unavailable"}
          progress={typeof perfVal === "number" ? perfVal : 0}
          subtitle="Sport-specific weighted score"
        />
        <MetricTile
          label="Consistency"
          value={typeof consVal === "number" ? consVal.toFixed(1) : "Unavailable"}
          progress={typeof consVal === "number" ? consVal : 0}
          tone="blue"
          subtitle="Requires >= 5 comparable records"
        />
        <MetricTile
          label="Improvement"
          value={typeof impVal === "number" ? impVal.toFixed(1) : "Unavailable"}
          progress={typeof impVal === "number" ? impVal : 0}
          tone="amber"
          subtitle="50 = baseline; >= 6 records"
        />
        <MetricTile
          label="Talent discovery"
          value={typeof tdsVal === "number" ? tdsVal.toFixed(1) : "Unavailable"}
          progress={typeof tdsVal === "number" ? tdsVal : 0}
          subtitle="50% Perf • 30% Imp • 20% Cons"
        />
      </div>

      {records.length === 0 ? (
        <EmptyState
          title="No performance records yet"
          description="Complete your athlete onboarding and submit your first performance record to unlock deterministic AI scoring, trend charts, and scouting reports."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/onboarding">
                <Button variant="outline">Resume Wizard</Button>
              </Link>
              <Link to="/performance/new">
                <Button>Add First Record</Button>
              </Link>
            </div>
          }
        />
      ) : (
        <>
          {/* Performance Trajectory + AI Insights */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-bold">Performance trajectory</h2>
                  <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                    Session normalized progression ({trendData.length} observations)
                  </p>
                </div>
                {latestEval && (
                  <Link
                    to={`/evaluations/${latestEval._id}`}
                    className="text-xs font-semibold text-[#087E59] hover:underline dark:text-[#44E6B3]"
                  >
                    Open explanation
                  </Link>
                )}
              </div>
              {trendData.length >= 2 ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#2C405744" />
                      <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="score"
                        stroke="#44E6B3"
                        strokeWidth={2.5}
                        dot={{ r: 4 }}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[
                        { name: "Verified", count: verifiedCount },
                        { name: "Self-Reported", count: selfReportedCount },
                      ]}
                    >
                      <XAxis dataKey="name" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#44E6B3" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card className="space-y-4 lg:col-span-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#087E59] dark:text-[#44E6B3]" />
                  <h2 className="font-display text-base font-bold">AI insights</h2>
                </div>
                {latestEval && (
                  <Link
                    to={`/evaluations/${latestEval._id}`}
                    className="text-xs font-semibold text-[#3B82F6] hover:underline"
                  >
                    Full breakdown
                  </Link>
                )}
              </div>

              {latestEval ? (
                <>
                  <p className="text-xs leading-relaxed text-[#64748B] dark:text-[#A4B7CE]">
                    {latestEval.explanation?.summary}
                  </p>
                  <div className="space-y-2.5">
                    {latestEval.metricContributions.slice(0, 5).map((m) => (
                      <div key={m.key} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium">{m.label}</span>
                          <span className="font-semibold text-[#087E59] dark:text-[#44E6B3]">
                            {m.averageNormalizedScore.toFixed(1)}
                          </span>
                        </div>
                        <ProgressBar value={m.averageNormalizedScore} />
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="space-y-3 py-4">
                  <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
                    No evaluation generated yet. Run your first deterministic evaluation to inspect
                    metric contributions.
                  </p>
                  <Link to="/performance">
                    <Button size="sm">Run AI Evaluation</Button>
                  </Link>
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      {/* Recent Activity + Next Actions / Opportunities */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-bold">Recent activity</h2>
            <Link
              to="/performance"
              className="text-xs font-semibold text-[#087E59] hover:underline dark:text-[#44E6B3]"
            >
              All records
            </Link>
          </div>
          <div className="space-y-2">
            {records.slice(0, 4).map((r) => (
              <div
                key={r._id}
                className="flex items-center justify-between rounded-xl border border-[#CBD5E1] p-3 text-sm dark:border-[#2C4057] dark:bg-[#0B1322]"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.competitionName}</p>
                  <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                    {r.sport.toUpperCase()} ({r.position}) • {new Date(r.performedAt).toLocaleDateString()}
                  </p>
                </div>
                <VerificationBadge
                  category={r.verificationCategory}
                  status={r.verificationStatus}
                />
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-4 lg:col-span-5">
          <h2 className="font-display text-base font-bold">Next actions & opportunities</h2>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl border border-[#CBD5E1] p-3 dark:border-[#2C4057] dark:bg-[#0B1322]">
              <p className="text-[#64748B] dark:text-[#A4B7CE]">Verified / Self</p>
              <p className="mt-1 font-bold text-[#087E59] dark:text-[#44E6B3]">
                {verifiedCount} / {selfReportedCount}
              </p>
            </div>
            <div className="rounded-xl border border-[#CBD5E1] p-3 dark:border-[#2C4057] dark:bg-[#0B1322]">
              <p className="text-[#64748B] dark:text-[#A4B7CE]">Achievements / Req</p>
              <p className="mt-1 font-bold text-[#3B82F6]">
                {achievements.length} / {pendingConnCount}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {(oppsQuery.data ?? []).slice(0, 2).map(
              (o: { _id: string; title: string; sport: string; city: string; deadline: string }) => (
                <div
                  key={o._id}
                  className="rounded-xl border border-[#CBD5E1] p-3 text-xs dark:border-[#2C4057] dark:bg-[#0B1322]"
                >
                  <p className="font-semibold">{o.title}</p>
                  <p className="text-[#64748B] dark:text-[#A4B7CE]">
                    {o.sport.toUpperCase()} • {o.city} • Due {new Date(o.deadline).toLocaleDateString()}
                  </p>
                </div>
              )
            )}
          </div>
          <div className="flex flex-wrap gap-3 text-xs font-semibold">
            <Link to="/evidence" className="inline-flex items-center gap-1 text-[#087E59] hover:underline dark:text-[#44E6B3]">
              Request verification <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link to="/opportunities" className="inline-flex items-center gap-1 text-[#3B82F6] hover:underline">
              Browse trials <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}

function ProfessionalDashboard() {
  const { user, profile } = useAuth();
  const prof = profile as Record<string, unknown> | null;
  const verStatus = String(prof?.verificationStatus ?? "pending_review");

  const emergingQuery = useQuery({
    queryKey: ["emerging-feed"],
    queryFn: async () => (await api.get("/discovery/emerging")).data.data.feed,
    enabled: verStatus === "approved" || user?.role === "admin",
  });

  const shortlistsQuery = useQuery({
    queryKey: ["shortlists"],
    queryFn: async () => (await api.get("/shortlists")).data.data.shortlists,
  });

  const connQuery = useQuery({
    queryKey: ["connections"],
    queryFn: async () => (await api.get("/connections")).data.data.connections,
  });

  const savedSearchesQuery = useQuery({
    queryKey: ["saved-searches"],
    queryFn: async () => (await api.get("/saved-searches")).data.data.savedSearches,
  });

  const savedAthletesCount = (shortlistsQuery.data ?? []).reduce(
    (sum: number, s: { items?: unknown[] }) => sum + (s.items?.length ?? 0),
    0
  );
  const openConnectionsCount = (connQuery.data ?? []).length;

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Badge tone={verStatus === "approved" || user?.role === "admin" ? "emerald" : "amber"}>
              {user?.role === "admin" ? "Administrator" : `Verification: ${verStatus.replace("_", " ")}`}
            </Badge>
            <h1 className="mt-2 font-display text-2xl font-bold">
              {user?.fullName} — {user?.role?.toUpperCase()} Workspace
            </h1>
            <p className="mt-1 text-sm text-[#64748B] dark:text-[#A4B7CE]">
              Discover emerging athletes using transparent, exposure-independent performance metrics.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/discovery">
              <Button>Discover athletes</Button>
            </Link>
            <Link to="/compare">
              <Button variant="outline">Compare & shortlists</Button>
            </Link>
          </div>
        </div>
      </Card>

      {verStatus !== "approved" && user?.role !== "admin" ? (
        <Card className="border-amber-300 dark:border-amber-500/40">
          <h2 className="font-display text-base font-bold text-amber-700 dark:text-amber-300">
            Professional Verification Pending
          </h2>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#A4B7CE]">
            An administrator must approve your coaching/scouting credentials before you can inspect
            restricted athlete profiles or verify evidence.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <MetricTile
            label="Saved athletes"
            value={savedAthletesCount}
            subtitle={`Across ${(shortlistsQuery.data ?? []).length} shortlists`}
          />
          <MetricTile
            label="Emerging profiles"
            value={(emergingQuery.data ?? []).length}
            tone="blue"
            subtitle="Transparent improvement + ability"
          />
          <MetricTile
            label="Open connections"
            value={openConnectionsCount}
            tone="amber"
            subtitle="Consent-verified threads"
          />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[#087E59] dark:text-[#44E6B3]" />
              <h2 className="font-display text-lg font-bold">Emerging athletes</h2>
            </div>
            <Link
              to="/discovery/emerging"
              className="text-xs font-semibold text-[#087E59] hover:underline dark:text-[#44E6B3]"
            >
              Open emerging talent
            </Link>
          </div>
          {(emergingQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
              No qualifying emerging profiles in current filter scope.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {(emergingQuery.data ?? []).slice(0, 6).map(
                (item: {
                  athlete: AthleteProfile;
                  emergingClassification: { label?: string };
                }) => (
                  <Link
                    key={item.athlete._id}
                    to={`/athletes/${item.athlete._id}`}
                    className="rounded-xl border border-[#CBD5E1] p-4 transition hover:border-[#087E59] dark:border-[#2C4057] dark:bg-[#0B1322] dark:hover:border-[#44E6B3]"
                  >
                    <div className="flex items-center justify-between">
                      <Badge tone="emerald">
                        {item.emergingClassification?.label ?? "Emerging"}
                      </Badge>
                      <span className="text-xs font-bold text-[#3B82F6]">
                        TDS {item.athlete.latestScores?.talentDiscoveryScore?.toFixed(1) ?? "—"}
                      </span>
                    </div>
                    <p className="mt-2 font-semibold">{item.athlete.fullName}</p>
                    <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                      {item.athlete.sports.join(", ").toUpperCase()} • {item.athlete.city},{" "}
                      {item.athlete.state}
                    </p>
                  </Link>
                )
              )}
            </div>
          )}
        </Card>

        <div className="space-y-4 lg:col-span-4">
          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-[#3B82F6]" />
              <h2 className="font-display text-base font-bold">Saved searches</h2>
            </div>
            {(savedSearchesQuery.data ?? []).length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                Save filter presets from Athlete Discovery to revisit matching cohorts quickly.
              </p>
            ) : (
              <div className="space-y-2">
                {(savedSearchesQuery.data ?? []).slice(0, 5).map(
                  (s: { _id: string; name: string }) => (
                    <Link
                      key={s._id}
                      to="/discovery"
                      className="block rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs font-medium hover:border-[#087E59] dark:border-[#2C4057] dark:bg-[#0B1322] dark:hover:border-[#44E6B3]"
                    >
                      {s.name}
                    </Link>
                  )
                )}
              </div>
            )}
          </Card>

          <Card className="space-y-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#087E59] dark:text-[#44E6B3]" />
              <h2 className="font-display text-base font-bold">Verification privileges</h2>
            </div>
            <p className="text-sm font-semibold">
              {prof?.canVerifyEvidence || user?.role === "admin"
                ? "Authorized to verify scoped evidence"
                : "Discovery & Scouting Mode"}
            </p>
            <Link
              to="/evidence"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#087E59] hover:underline dark:text-[#44E6B3]"
            >
              Open verification tasks <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  return (
    <DashboardLayout>
      <PageTransition>
        {user?.role === "athlete" ? <AthleteDashboard /> : <ProfessionalDashboard />}
      </PageTransition>
    </DashboardLayout>
  );
}

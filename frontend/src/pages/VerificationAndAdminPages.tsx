import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, PlusCircle, ShieldAlert, XCircle } from "lucide-react";
import { Link } from "react-router-dom";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  MetricTile,
  PageTransition,
  inputClassName,
} from "@/components/ui/Primitives";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { api, extractApiError } from "@/services/api";

const PROVENANCE_TIERS = [
  "Self-reported",
  "Coach-verified",
  "Academy-verified",
  "Tournament-verified",
  "Admin-verified",
];

export function VerificationQueuePage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const verQuery = useQuery({
    queryKey: ["verifications"],
    queryFn: async () => (await api.get("/verifications")).data.data.verifications,
  });

  const handleDecision = async (
    id: string,
    decision: "approved" | "rejected" | "changes_requested"
  ) => {
    setError("");
    setMsg("");
    try {
      await api.post(`/verifications/${id}/decision`, {
        decision,
        notes: notesById[id] || "",
      });
      setMsg(`Verification request marked as ${decision}.`);
      await qc.invalidateQueries({ queryKey: ["verifications"] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const canReview = ["coach", "organization", "admin"].includes(user?.role ?? "");
  const items: Array<{
    _id: string;
    targetType: string;
    requestedCategory: string;
    status: string;
    reviewNotes?: string;
    athleteId?: { fullName?: string; sports?: string[]; city?: string; state?: string };
  }> = verQuery.data ?? [];

  const verifiedCount = items.filter((v) => v.status === "approved").length;
  const pendingCount = items.filter((v) => v.status === "pending_review").length;

  return (
    <DashboardLayout>
      <PageTransition className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold">Evidence & verification</h1>
            <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
              Five independent provenance tiers tracked with immutable versions and human review.
            </p>
          </div>
          {user?.role === "athlete" && (
            <Link to="/profile">
              <Button variant="outline">Upload certificates in portfolio</Button>
            </Link>
          )}
        </div>

        {/* 3 Blueprint Summary KPIs */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <MetricTile label="Submitted" value={items.length} subtitle="Total verification items" />
          <MetricTile label="Verified" value={verifiedCount} tone="emerald" subtitle="Approved provenance" />
          <MetricTile label="Pending" value={pendingCount} tone="amber" subtitle="Awaiting reviewer decision" />
        </div>

        {/* 5 Verification Categories Strip */}
        <Card className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#A4B7CE]">
            Verification categories
          </p>
          <div className="flex flex-wrap gap-2">
            {PROVENANCE_TIERS.map((tier) => (
              <Badge key={tier} tone="neutral">
                {tier}
              </Badge>
            ))}
          </div>
        </Card>

        {error && <AlertBanner type="error" message={error} />}
        {msg && <AlertBanner type="success" message={msg} />}

        {verQuery.isError ? (
          <AlertBanner type="error" message={extractApiError(verQuery.error)} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No verification requests"
            description="Pending evidence and performance verification submissions will appear here."
          />
        ) : (
          <Card className="space-y-3">
            <h2 className="font-display text-lg font-bold">Evidence records</h2>
            <div className="space-y-3">
              {items.map((v) => (
                <div
                  key={v._id}
                  className="space-y-3 rounded-xl border border-[#CBD5E1] p-4 dark:border-[#2C4057] dark:bg-[#0B1322]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold">
                        {v.athleteId?.fullName ?? "Athlete"} — {v.targetType.replace("_", " ")}
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                        Requested: {v.requestedCategory.replace("_", " ")} • {v.athleteId?.city},{" "}
                        {v.athleteId?.state}
                      </p>
                    </div>
                    <Badge
                      tone={
                        v.status === "approved"
                          ? "emerald"
                          : v.status === "rejected"
                            ? "red"
                            : "amber"
                      }
                    >
                      {v.status.replace("_", " ")}
                    </Badge>
                  </div>

                  {v.reviewNotes && (
                    <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                      Review notes: {v.reviewNotes}
                    </p>
                  )}

                  {canReview && v.status === "pending_review" && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        placeholder="Review notes..."
                        value={notesById[v._id] ?? ""}
                        onChange={(e) =>
                          setNotesById((prev) => ({ ...prev, [v._id]: e.target.value }))
                        }
                        className="min-w-[200px] flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs dark:border-[#2C4057] dark:bg-[#142235]"
                      />
                      <Button size="sm" onClick={() => handleDecision(v._id, "approved")}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDecision(v._id, "changes_requested")}
                      >
                        Request Changes
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => handleDecision(v._id, "rejected")}
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )}
      </PageTransition>
    </DashboardLayout>
  );
}

export function OrganizationDashboardPage() {
  const qc = useQueryClient();
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const summaryQuery = useQuery({
    queryKey: ["organizer-summary"],
    queryFn: async () => (await api.get("/opportunities/organizer/summary")).data.data,
  });

  const handleStageChange = async (appId: string, status: string) => {
    setError("");
    setMsg("");
    try {
      await api.patch(`/applications/${appId}`, { status });
      setMsg(`Applicant moved to '${status.replace("_", " ")}'.`);
      await qc.invalidateQueries({ queryKey: ["organizer-summary"] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const data = summaryQuery.data ?? {};
  const pipeline = data.pipelineCounts ?? {};
  const applications: Array<{
    _id: string;
    status: string;
    createdAt: string;
    athleteId?: { _id: string; fullName: string; sports?: string[]; state?: string; latestScores?: { talentDiscoveryScore?: number | null } };
    opportunityId?: { title?: string; sport?: string };
  }> = data.applications ?? [];

  const stages = [
    ["applied", "Applied"],
    ["under_review", "Under review"],
    ["shortlisted", "Shortlisted"],
    ["trial_invited", "Trial invited"],
    ["selected", "Selected"],
  ] as const;

  return (
    <DashboardLayout>
      <PageTransition className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge tone="emerald">
              {data.organization?.verificationStatus ?? "Organization workspace"}
            </Badge>
            <h1 className="mt-2 font-display text-2xl font-bold">
              {data.organization?.name ?? "Academy & organization dashboard"}
            </h1>
            <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
              Publish selection trials, inspect applicant analytics, and manage human recruitment
              stages.
            </p>
          </div>
          <Link to="/opportunities">
            <Button>
              <PlusCircle className="h-4 w-4" /> + Publish trial
            </Button>
          </Link>
        </div>

        {error && <AlertBanner type="error" message={error} />}
        {msg && <AlertBanner type="success" message={msg} />}

        {/* 3 Blueprint KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <MetricTile
            label="Open trials"
            value={data.openTrialsCount ?? 0}
            subtitle="Active selection & camp listings"
          />
          <MetricTile
            label="Applicants"
            value={data.totalApplicants ?? 0}
            tone="blue"
            subtitle="Across published opportunities"
          />
          <MetricTile
            label="Pending reviews"
            value={data.pendingReviewsCount ?? 0}
            tone="amber"
            subtitle="Requires human selection review"
          />
        </div>

        {/* 5-Stage Applicant Pipeline Strip */}
        <Card className="space-y-3">
          <h2 className="font-display text-base font-bold">Applicant pipeline</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {stages.map(([key, label]) => (
              <div
                key={key}
                className="rounded-xl border border-[#CBD5E1] p-3 text-center dark:border-[#2C4057] dark:bg-[#0B1322]"
              >
                <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">{label}</p>
                <p className="mt-1 font-display text-xl font-bold">{pipeline[key] ?? 0}</p>
              </div>
            ))}
          </div>
        </Card>

        {/* Recent Applicants Table */}
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold">Recent applicants</h2>
            <span className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
              AI assists sorting only; humans make selection decisions.
            </span>
          </div>

          {applications.length === 0 ? (
            <EmptyState
              title="No trial applicants yet"
              description="Publish an opportunity or trial to receive verified athlete applications."
              action={
                <Link to="/opportunities">
                  <Button size="sm">Open Opportunities</Button>
                </Link>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#CBD5E1] text-[#64748B] dark:border-[#2C4057] dark:text-[#A4B7CE]">
                    <th className="py-2 pr-3">Athlete</th>
                    <th className="py-2 pr-3">Opportunity</th>
                    <th className="py-2 pr-3">TDS</th>
                    <th className="py-2 pr-3">Stage</th>
                    <th className="py-2">Human decision</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((app) => (
                    <tr
                      key={app._id}
                      className="border-b border-slate-200/70 dark:border-[#2C4057]/60"
                    >
                      <td className="py-2.5 pr-3 font-semibold">
                        <Link
                          to={`/athletes/${app.athleteId?._id}`}
                          className="text-[#3B82F6] hover:underline"
                        >
                          {app.athleteId?.fullName ?? "Athlete"}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-3">{app.opportunityId?.title ?? "Trial"}</td>
                      <td className="py-2.5 pr-3 font-semibold">
                        {app.athleteId?.latestScores?.talentDiscoveryScore?.toFixed(1) ?? "—"}
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={app.status === "selected" ? "emerald" : "blue"}>
                          {app.status.replace("_", " ")}
                        </Badge>
                      </td>
                      <td className="py-2.5">
                        <select
                          aria-label={`Stage for ${app.athleteId?.fullName ?? "applicant"}`}
                          value={app.status}
                          onChange={(e) => handleStageChange(app._id, e.target.value)}
                          className={`max-w-[160px] ${inputClassName}`}
                        >
                          <option value="applied">Applied</option>
                          <option value="under_review">Under review</option>
                          <option value="shortlisted">Shortlisted</option>
                          <option value="trial_invited">Trial invited</option>
                          <option value="selected">Selected</option>
                          <option value="rejected">Rejected</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </PageTransition>
    </DashboardLayout>
  );
}

export function AdminConsolePage() {
  const qc = useQueryClient();
  const [confirmSuspendId, setConfirmSuspendId] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const dashQuery = useQuery({
    queryKey: ["admin-dash"],
    queryFn: async () => (await api.get("/admin/dashboard")).data.data,
  });

  const usersQuery = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => (await api.get("/admin/users")).data.data.users,
  });

  const pendingProfQuery = useQuery({
    queryKey: ["admin-pending-profs"],
    queryFn: async () => (await api.get("/admin/professionals/pending")).data.data,
  });

  const suspiciousQuery = useQuery({
    queryKey: ["admin-suspicious"],
    queryFn: async () => (await api.get("/admin/suspicious-records")).data.data.records,
  });

  const healthQuery = useQuery({
    queryKey: ["admin-health"],
    queryFn: async () => (await api.get("/admin/system-health")).data.data,
  });

  const auditQuery = useQuery({
    queryKey: ["admin-audit"],
    queryFn: async () => (await api.get("/admin/audit-logs")).data.data.logs,
  });

  const configQuery = useQuery({
    queryKey: ["admin-config"],
    queryFn: async () => (await api.get("/admin/config")).data.data,
  });

  const handleToggleUserStatus = async (userId: string, nextStatus: "active" | "suspended") => {
    setError("");
    setMsg("");
    try {
      await api.patch(`/admin/users/${userId}/status`, {
        status: nextStatus,
        reason: "Administrative moderation action",
      });
      setMsg(`User status updated to ${nextStatus}.`);
      setConfirmSuspendId(null);
      await qc.invalidateQueries({ queryKey: ["admin-users"] });
      await qc.invalidateQueries({ queryKey: ["admin-audit"] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleProfDecision = async (
    id: string,
    kind: "professional" | "organization",
    decision: "approved" | "rejected"
  ) => {
    setError("");
    setMsg("");
    try {
      await api.post(`/admin/professionals/${id}/decision`, {
        kind,
        decision,
        canVerifyEvidence: decision === "approved",
      });
      setMsg(`${kind} verification ${decision}.`);
      await qc.invalidateQueries({ queryKey: ["admin-pending-profs"] });
      await qc.invalidateQueries({ queryKey: ["admin-dash"] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const metrics = dashQuery.data?.metrics ?? {};

  return (
    <DashboardLayout>
      <PageTransition className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-display text-2xl font-bold">Administrator & moderation</h1>
          <div className="flex gap-2">
            <Badge
              tone={
                healthQuery.isLoading
                  ? "neutral"
                  : healthQuery.data?.database?.connected
                    ? "emerald"
                    : "red"
              }
            >
              DB:{" "}
              {healthQuery.isLoading
                ? "Checking..."
                : healthQuery.data?.database?.connected
                  ? "Connected"
                  : "Offline"}
            </Badge>
            <Badge
              tone={
                healthQuery.isLoading
                  ? "neutral"
                  : healthQuery.data?.aiService?.healthy
                    ? "emerald"
                    : "amber"
              }
            >
              AI Service:{" "}
              {healthQuery.isLoading
                ? "Checking..."
                : healthQuery.data?.aiService?.healthy
                  ? "Healthy"
                  : "Standby/Offline"}
            </Badge>
          </div>
        </div>

        {error && <AlertBanner type="error" message={error} />}
        {msg && <AlertBanner type="success" message={msg} />}

        {/* 4 Blueprint KPI Cards */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <MetricTile label="Users" value={metrics.totalUsers ?? "—"} subtitle="Registered accounts" />
          <MetricTile
            label="Review queue"
            value={metrics.pendingProfessionals ?? "—"}
            tone="amber"
            subtitle="Pending professional approvals"
          />
          <MetricTile
            label="Flagged records"
            value={metrics.flaggedRecords ?? "—"}
            tone="amber"
            subtitle="Anomaly flags needing review"
          />
          <MetricTile
            label="Services"
            value={healthQuery.data?.aiService?.healthy ? "2 / 2 OK" : "API Only"}
            tone="blue"
            subtitle="Database & AI runtime"
          />
        </div>

        {/* Verification Queue / Pending Approvals */}
        <Card className="space-y-3">
          <h2 className="font-display text-lg font-bold">Verification queue & professional approvals</h2>
          {(pendingProfQuery.data?.professionals ?? []).length === 0 &&
          (pendingProfQuery.data?.organizations ?? []).length === 0 ? (
            <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">No pending approvals.</p>
          ) : (
            <div className="space-y-2">
              {(pendingProfQuery.data?.professionals ?? []).map(
                (p: {
                  _id: string;
                  fullName: string;
                  role: string;
                  organizationName: string;
                  credentials: string;
                }) => (
                  <div
                    key={p._id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CBD5E1] p-3 text-sm dark:border-[#2C4057] dark:bg-[#0B1322]"
                  >
                    <div>
                      <p className="font-bold">
                        {p.fullName} ({p.role})
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                        {p.organizationName} • {p.credentials}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => handleProfDecision(p._id, "professional", "approved")}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => handleProfDecision(p._id, "professional", "rejected")}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                )
              )}
              {(pendingProfQuery.data?.organizations ?? []).map(
                (o: { _id: string; name: string; organizationType: string; city: string }) => (
                  <div
                    key={o._id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CBD5E1] p-3 text-sm dark:border-[#2C4057] dark:bg-[#0B1322]"
                  >
                    <div>
                      <p className="font-bold">
                        {o.name} ({o.organizationType})
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">{o.city}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => handleProfDecision(o._id, "organization", "approved")}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => handleProfDecision(o._id, "organization", "rejected")}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </Card>

        {/* Flagged Performance Records */}
        <Card className="space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-500" />
            <h2 className="font-display text-lg font-bold">Flagged performance records</h2>
          </div>
          {(suspiciousQuery.data ?? []).map(
            (r: {
              _id: string;
              sport: string;
              position: string;
              recordStatus: string;
              athleteId?: { fullName?: string };
              anomalyFlags?: Array<{ message: string }>;
            }) => (
              <div
                key={r._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CBD5E1] p-3 text-xs dark:border-[#2C4057] dark:bg-[#0B1322]"
              >
                <div>
                  <p className="font-bold">
                    {r.athleteId?.fullName ?? "Athlete"} — {r.sport.toUpperCase()} ({r.position})
                  </p>
                  <p className="text-amber-600 dark:text-amber-300">
                    {r.anomalyFlags?.map((f) => f.message).join("; ")}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="amber">{r.recordStatus}</Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await api.post(`/admin/suspicious-records/${r._id}/review`, {
                        action: "clear_flag",
                      });
                      await qc.invalidateQueries({ queryKey: ["admin-suspicious"] });
                    }}
                  >
                    Clear Flag
                  </Button>
                </div>
              </div>
            )
          )}
        </Card>

        {/* User Accounts */}
        <Card className="space-y-3">
          <h2 className="font-display text-lg font-bold">User accounts</h2>
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#CBD5E1] text-[#64748B] dark:border-[#2C4057] dark:text-[#A4B7CE]">
                  <th className="py-2">Name</th>
                  <th className="py-2">Email</th>
                  <th className="py-2">Role</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {(usersQuery.data ?? []).slice(0, 25).map(
                  (u: {
                    _id: string;
                    fullName: string;
                    email: string;
                    role: string;
                    status: string;
                  }) => (
                    <tr
                      key={u._id}
                      className="border-b border-slate-200/60 dark:border-[#2C4057]/50"
                    >
                      <td className="py-2 font-medium">{u.fullName}</td>
                      <td className="py-2">{u.email}</td>
                      <td className="py-2">
                        <Badge tone="blue">{u.role}</Badge>
                      </td>
                      <td className="py-2">
                        <Badge tone={u.status === "active" ? "emerald" : "red"}>{u.status}</Badge>
                      </td>
                      <td className="py-2">
                        {u.role !== "admin" &&
                          (u.status === "active" ? (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => setConfirmSuspendId(u._id)}
                            >
                              Suspend
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleToggleUserStatus(u._id, "active")}
                            >
                              Restore
                            </Button>
                          ))}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Sport & Scoring Configuration */}
        <Card className="space-y-3">
          <h2 className="font-display text-lg font-bold">Sport schemas & scoring configuration</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(configQuery.data?.sports ?? []).map(
              (s: { id: string; name: string; schemaVersion: string; active: boolean }) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-[#CBD5E1] p-3 text-xs dark:border-[#2C4057] dark:bg-[#0B1322]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold">{s.name}</span>
                    <Badge tone={s.active ? "emerald" : "neutral"}>
                      {s.active ? "Active" : "Paused"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[#64748B] dark:text-[#A4B7CE]">
                    Schema v{s.schemaVersion}
                  </p>
                </div>
              )
            )}
          </div>
          {(configQuery.data?.scoringConfigs ?? []).slice(0, 1).map(
            (cfg: { formulaVersion: string; minConsistencyObservations?: number }) => (
              <p key={cfg.formulaVersion} className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                Active Formula: <strong>v{cfg.formulaVersion}</strong> • Consistency min observations:{" "}
                {cfg.minConsistencyObservations ?? 5}
              </p>
            )
          )}
        </Card>

        {/* Append-only Audit Trail */}
        <Card className="space-y-3">
          <h2 className="font-display text-lg font-bold">Audit events</h2>
          <div className="max-h-56 space-y-1.5 overflow-y-auto text-xs">
            {(auditQuery.data ?? []).slice(0, 15).map(
              (log: {
                _id: string;
                action: string;
                actorRole: string;
                targetType: string;
                createdAt: string;
              }) => (
                <div
                  key={log._id}
                  className="flex justify-between rounded-xl border border-[#CBD5E1] px-3 py-2 dark:border-[#2C4057] dark:bg-[#0B1322]"
                >
                  <span>
                    <strong>{log.action}</strong> ({log.actorRole} → {log.targetType})
                  </span>
                  <span className="text-[#64748B] dark:text-[#A4B7CE]">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              )
            )}
          </div>
        </Card>

        <ConfirmDialog
          open={Boolean(confirmSuspendId)}
          title="Confirm Account Suspension"
          description="Suspending this account will immediately revoke active refresh sessions and prevent sign-in."
          confirmLabel="Suspend Account"
          onConfirm={() => {
            if (confirmSuspendId) void handleToggleUserStatus(confirmSuspendId, "suspended");
          }}
          onCancel={() => setConfirmSuspendId(null)}
        />
      </PageTransition>
    </DashboardLayout>
  );
}

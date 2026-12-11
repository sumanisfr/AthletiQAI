import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Link } from "react-router-dom";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  PageTransition,
  inputClassName,
} from "@/components/ui/Primitives";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { api, extractApiError } from "@/services/api";

export function MethodologyPage() {
  const cardQuery = useQuery({
    queryKey: ["ml-model-card"],
    queryFn: async () => (await api.get("/evaluations/ml/model-card")).data.data.modelCard,
    retry: false,
  });

  return (
    <div className="min-h-screen bg-[#EAF0F6] px-4 py-10 text-[#15283B] dark:bg-[#0B1322] dark:text-[#EAF1FA] sm:px-6">
      <PageTransition className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Badge tone="emerald">Academic Demonstration & Model Transparency</Badge>
            <h1 className="mt-2 font-display text-3xl font-bold">
              AthletiQ AI Methodology & Model Card
            </h1>
            <p className="mt-1 text-sm text-[#64748B] dark:text-[#A4B7CE]">
              Indira Gandhi Institute of Technology, Sarang • Department of CSEA • Group G4 • Guide:
              Dr. Biswanath Sethi
            </p>
          </div>
          <Link to="/dashboard">
            <Button variant="outline">Back to App</Button>
          </Link>
        </div>

        <Card className="space-y-3 text-sm leading-relaxed">
          <h2 className="font-display text-lg font-bold">
            1. Deterministic Multi-Sport Scoring Baseline
          </h2>
          <p>
            <strong>Normalization:</strong> Higher-is-better metrics use{" "}
            <code>100 × (Value − Lower) / (Upper − Lower)</code>; lower-is-better metrics (sprint
            times, bowling economy) use <code>100 × (Upper − Value) / (Upper − Lower)</code>,
            clamped to [0, 100].
          </p>
          <p>
            <strong>Consistency Score:</strong> Computed over at least 5 comparable observations
            using Median Absolute Deviation (MAD): <code>clamp(100 − 2 × MAD, 0, 100)</code>.
          </p>
          <p>
            <strong>Improvement Score:</strong> Compares baseline vs recent periods (minimum 3
            observations per period): <code>clamp(50 + 2 × normalized_change, 0, 100)</code>, with
            raw percentage improvement reported independently.
          </p>
          <p>
            <strong>Talent Discovery Score:</strong> Weighted composite of{" "}
            <code>50% Performance + 30% Improvement + 20% Consistency</code>, calculated only when
            all three components are available.
          </p>
        </Card>

        <Card className="space-y-3 text-sm">
          <h2 className="font-display text-lg font-bold">
            2. Model Information & Honest Disclosure
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#CBD5E1] p-3 text-xs dark:border-[#2C4057] dark:bg-[#0B1322]">
              <p className="text-[#64748B] dark:text-[#A4B7CE]">Primary scoring method</p>
              <p className="mt-1 font-bold">Deterministic rule-weighted baseline</p>
            </div>
            <div className="rounded-xl border border-[#CBD5E1] p-3 text-xs dark:border-[#2C4057] dark:bg-[#0B1322]">
              <p className="text-[#64748B] dark:text-[#A4B7CE]">Real-world accuracy claim</p>
              <p className="mt-1 font-bold text-amber-600 dark:text-amber-300">
                Unavailable (human review required)
              </p>
            </div>
          </div>

          {cardQuery.isError ? (
            <AlertBanner
              type="info"
              message="Python AI microservice is currently offline; deterministic baseline rules remain documented above."
            />
          ) : cardQuery.data ? (
            <div className="space-y-2 pt-2">
              <p>
                <strong>Selected Model:</strong> {cardQuery.data.selectedModel} (v
                {cardQuery.data.modelVersion})
              </p>
              <p>
                <strong>Dataset:</strong> {cardQuery.data.datasetDetails?.totalRows} synthetic
                observations across {cardQuery.data.datasetDetails?.uniqueAthletes} grouped athletes
                ({cardQuery.data.datasetDetails?.note})
              </p>
              <p>
                <strong>Synthetic Validation Metrics:</strong> MAE{" "}
                {cardQuery.data.testMetrics?.testMAE} • RMSE {cardQuery.data.testMetrics?.testRMSE} •
                R² {cardQuery.data.testMetrics?.testR2}
              </p>
              <p>
                <strong>Explainability:</strong> {cardQuery.data.explainabilityMethod}
              </p>
              <ul className="list-disc pl-5 text-xs text-[#64748B] dark:text-[#A4B7CE]">
                {(cardQuery.data.limitations as string[] | undefined)?.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      </PageTransition>
    </div>
  );
}

export function SettingsPage() {
  const { user, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [visibility, setVisibility] = useState<"professionals_only" | "public_summary" | "private">(
    "professionals_only"
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      await api.post("/auth/change-password", { currentPassword, newPassword });
      setMsg("Password updated and prior refresh sessions revoked.");
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleVisibilityChange = async (nextVis: typeof visibility) => {
    setVisibility(nextVis);
    setError("");
    setMsg("");
    try {
      await api.patch("/athletes/me", { visibility: nextVis });
      setMsg("Profile visibility enforced immediately.");
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleExportData = async () => {
    const res = await api.get("/athletes/me/export");
    const blob = new Blob([JSON.stringify(res.data.data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `athletiq-data-export-${user?.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardLayout>
      <PageTransition className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold">Settings & model transparency</h1>
          <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
            Manage privacy visibility, session credentials, data export, and transparent scoring
            documentation.
          </p>
        </div>

        {error && <AlertBanner type="error" message={error} />}
        {msg && <AlertBanner type="success" message={msg} />}

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            {user?.role === "athlete" && (
              <Card className="space-y-3">
                <h2 className="font-display text-base font-bold">Profile visibility</h2>
                <select
                  value={visibility}
                  onChange={(e) => handleVisibilityChange(e.target.value as typeof visibility)}
                  className={inputClassName}
                >
                  <option value="professionals_only">Verified Professionals Only</option>
                  <option value="public_summary">Public Summary Directory</option>
                  <option value="private">Private (Hidden immediately)</option>
                </select>
                <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                  Revoking discovery visibility hides your profile from scout queries immediately.
                </p>
              </Card>
            )}

            <Card>
              <h2 className="mb-3 font-display text-base font-bold">Account controls — Change password</h2>
              <form onSubmit={handleChangePassword} className="space-y-3">
                <input
                  type="password"
                  required
                  placeholder="Current password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className={inputClassName}
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="New password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={inputClassName}
                />
                <Button type="submit">Update Password</Button>
              </form>
            </Card>

            {user?.role === "athlete" && (
              <Card className="space-y-3">
                <h2 className="font-display text-base font-bold">Data portability & export</h2>
                <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                  Download your full profile, performance history, evaluations, and consent records
                  as JSON.
                </p>
                <Button variant="outline" onClick={handleExportData}>
                  <Download className="h-4 w-4" /> Export My Data (JSON)
                </Button>
              </Card>
            )}

            <Card className="space-y-3 border-red-300 dark:border-red-500/40">
              <h2 className="font-display text-base font-bold text-[#EF4444]">
                Account deletion request
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                Requesting deletion deactivates your profile and revokes active sessions.
              </p>
              <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                Request Account Deletion
              </Button>
            </Card>
          </div>

          {/* Blueprint Screen 23 Model Information Side Card */}
          <div className="space-y-4 lg:col-span-5">
            <Card className="space-y-3">
              <h2 className="font-display text-base font-bold">Model information</h2>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between rounded-xl border border-[#CBD5E1] px-3 py-2 dark:border-[#2C4057] dark:bg-[#0B1322]">
                  <span className="text-[#64748B] dark:text-[#A4B7CE]">Scoring method</span>
                  <span className="font-semibold">Deterministic baseline</span>
                </div>
                <div className="flex justify-between rounded-xl border border-[#CBD5E1] px-3 py-2 dark:border-[#2C4057] dark:bg-[#0B1322]">
                  <span className="text-[#64748B] dark:text-[#A4B7CE]">Measured accuracy</span>
                  <span className="font-semibold text-amber-600 dark:text-amber-300">
                    Unavailable
                  </span>
                </div>
                <div className="flex justify-between rounded-xl border border-[#CBD5E1] px-3 py-2 dark:border-[#2C4057] dark:bg-[#0B1322]">
                  <span className="text-[#64748B] dark:text-[#A4B7CE]">Role scope</span>
                  <span className="font-semibold capitalize">{user?.role}</span>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[#64748B] dark:text-[#A4B7CE]">
                AthletiQ AI is decision-support only. Human coaches and selection committees retain
                sole judgment on player evaluation and recruitment.
              </p>
              <Link to="/methodology" className="block">
                <Button variant="outline" size="sm" className="w-full">
                  Open Full Model Card & Formulas
                </Button>
              </Link>
            </Card>
          </div>
        </div>

        <ConfirmDialog
          open={confirmDelete}
          title="Confirm Account Deletion Request"
          description="Are you sure you want to request deletion of your AthletiQ AI account? Your sessions will be revoked immediately."
          confirmLabel="Confirm Deletion"
          onConfirm={async () => {
            await api.post("/auth/delete-account");
            await logout();
          }}
          onCancel={() => setConfirmDelete(false)}
        />
      </PageTransition>
    </DashboardLayout>
  );
}

export function LegalPage({ type }: { type: "privacy" | "terms" }) {
  return (
    <div className="min-h-screen bg-[#EAF0F6] px-4 py-12 text-[#15283B] dark:bg-[#0B1322] dark:text-[#EAF1FA] sm:px-6">
      <div className="mx-auto max-w-3xl space-y-4">
        <Link to="/" className="text-sm font-medium text-[#3B82F6] hover:underline">
          ← Back to Home
        </Link>
        <h1 className="font-display text-3xl font-bold">
          {type === "privacy" ? "Privacy & Data Protection Policy" : "Terms of Use & AI Disclaimer"}
        </h1>
        <Card className="space-y-3 text-sm leading-relaxed text-[#64748B] dark:text-[#A4B7CE]">
          {type === "privacy" ? (
            <>
              <p>
                AthletiQ AI applies data minimization, consent logging, private document storage with
                short-lived signed URLs, and strict visibility controls aligned with Indian digital
                personal data protection principles.
              </p>
              <p>
                National identity numbers are not collected. Private contact details and exact dates
                of birth are never exposed publicly on athlete discovery profiles.
              </p>
            </>
          ) : (
            <p>
              AthletiQ AI provides explainable performance analytics strictly as decision-support for
              athletes, coaches, scouts, and academies. It does not issue official athletic
              certification or medical/injury diagnoses.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}

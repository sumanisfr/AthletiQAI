import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileUp, Lock, ShieldCheck, UserPlus } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  PageTransition,
  ProgressBar,
  Skeleton,
  VerificationBadge,
  inputClassName,
} from "@/components/ui/Primitives";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { api, extractApiError, getAccessToken } from "@/services/api";
import type { AthleteProfile } from "@/types";

type TabId = "overview" | "records" | "achievements" | "media";

export function AthleteProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const qc = useQueryClient();
  const isSelf = !id;

  const [tab, setTab] = useState<TabId>("overview");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [docTitle, setDocTitle] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [achTitle, setAchTitle] = useState("");
  const [achComp, setAchComp] = useState("");
  const [noteText, setNoteText] = useState("");
  const [shareFeedback, setShareFeedback] = useState(user?.role === "coach");

  const profileQuery = useQuery({
    queryKey: ["athlete-profile", id ?? "me"],
    queryFn: async () =>
      isSelf
        ? (await api.get("/athletes/me")).data.data
        : (await api.get(`/athletes/${id}`)).data.data,
  });

  const evidenceQuery = useQuery({
    queryKey: ["evidence-docs"],
    queryFn: async () => (await api.get("/evidence")).data.data.documents,
    enabled: isSelf,
  });

  const notesQuery = useQuery({
    queryKey: ["scouting-notes", id],
    queryFn: async () => (await api.get(`/scouting-notes/${id}`)).data.data.notes,
    enabled: !isSelf && ["coach", "scout", "organization"].includes(user?.role ?? ""),
  });

  if (profileQuery.isLoading) {
    return (
      <DashboardLayout>
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </DashboardLayout>
    );
  }

  if (profileQuery.isError) {
    return (
      <DashboardLayout>
        <AlertBanner type="error" message={extractApiError(profileQuery.error)} />
      </DashboardLayout>
    );
  }

  const profile: AthleteProfile = profileQuery.data.profile;
  const records = profileQuery.data.records ?? profileQuery.data.recentRecords ?? [];
  const achievements = profileQuery.data.achievements ?? [];
  const coachFeedback: Array<{
    _id: string;
    content: string;
    createdAt: string;
    authorUserId?: { fullName?: string; role?: string };
  }> = profileQuery.data.coachFeedback ?? [];
  const initials = profile.fullName
    .replace(/\([^)]*\)/g, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  const handleDownloadPdf = async () => {
    try {
      const token = getAccessToken();
      const res = await fetch(`/api/v1/athletes/${profile._id}/pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Could not download PDF portfolio");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `athletiq-portfolio-${profile._id}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleUploadEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile || !docTitle) return;
    setError("");
    setMsg("");
    try {
      const form = new FormData();
      form.append("title", docTitle);
      form.append("documentType", "certificate");
      form.append("sport", profile.primarySport || profile.sports[0] || "athletics");
      form.append("file", docFile);
      const res = await api.post("/evidence", form);
      setMsg(res.data.data.duplicateWarning || "Evidence document uploaded securely.");
      setDocTitle("");
      setDocFile(null);
      await qc.invalidateQueries({ queryKey: ["evidence-docs"] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleConnect = async () => {
    setError("");
    setMsg("");
    try {
      await api.post("/connections", {
        recipientUserId: profile.userId,
        message: "Would like to connect regarding your athletic profile.",
      });
      setMsg("Connection request sent!");
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleAddAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!achTitle.trim()) return;
    setError("");
    setMsg("");
    try {
      await api.post("/athletes/me/achievements", {
        title: achTitle,
        sport: profile.primarySport || profile.sports[0] || "athletics",
        competitionName: achComp.trim() || "Portfolio Entry",
        level: profile.competitionLevel || "district",
        achievedAt: new Date().toISOString(),
      });
      setAchTitle("");
      setAchComp("");
      setMsg("Achievement recorded!");
      await qc.invalidateQueries({ queryKey: ["athlete-profile", "me"] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim() || !id) return;
    setError("");
    setMsg("");
    try {
      await api.post("/scouting-notes", {
        athleteId: id,
        content: noteText,
        isPrivate: user?.role === "coach" ? !shareFeedback : true,
      });
      setNoteText("");
      setMsg(
        user?.role === "coach" && shareFeedback
          ? "Coach feedback shared with athlete."
          : "Private scouting note saved."
      );
      await qc.invalidateQueries({ queryKey: ["scouting-notes", id] });
      await qc.invalidateQueries({ queryKey: ["athlete-profile", id] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <DashboardLayout>
      <PageTransition className="space-y-6">
        {error && <AlertBanner type="error" message={error} />}
        {msg && <AlertBanner type="success" message={msg} />}

        {/* Blueprint Athlete Identity Card */}
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#087E59]/15 font-display text-xl font-extrabold text-[#087E59] dark:bg-[#44E6B3]/15 dark:text-[#44E6B3]">
                {initials || "AQ"}
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="emerald">{profile.competitionLevel.replace("_", " ")}</Badge>
                  <Badge tone="blue">{profile.visibility.replace("_", " ")}</Badge>
                  {profile.isSyntheticDemo && <Badge tone="amber">Synthetic Demo Profile</Badge>}
                </div>
                <h1 className="font-display text-2xl font-bold sm:text-3xl">{profile.fullName}</h1>
                <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
                  {[profile.city, profile.district, profile.state].filter(Boolean).join(", ")} • Age{" "}
                  {profile.ageGroup} • {profile.experienceYears} yrs experience
                </p>
                {profile.institution && (
                  <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                    Institution: {profile.institution}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  {profile.sports.map((s) => (
                    <Badge key={s} tone="neutral">
                      {s.toUpperCase()} ({profile.rolesBySport?.[s] ?? "General"})
                    </Badge>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={handleDownloadPdf}>
                <Download className="h-4 w-4" /> Download PDF
              </Button>
              {!isSelf && (
                <Button onClick={handleConnect}>
                  <UserPlus className="h-4 w-4" /> Connect
                </Button>
              )}
            </div>
          </div>

          {/* Horizontal Scrollable Portfolio Tabs */}
          <div className="mt-6 flex gap-2 overflow-x-auto border-t border-[#CBD5E1] pt-4 dark:border-[#2C4057]">
            {(
              [
                ["overview", "Overview"],
                ["records", `Records (${records.length})`],
                ["achievements", `Achievements (${achievements.length})`],
                ["media", "Evidence & Media"],
              ] as const
            ).map(([tabKey, label]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setTab(tabKey)}
                className={`whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  tab === tabKey
                    ? "bg-[#087E59] text-white dark:bg-[#44E6B3] dark:text-[#0B1322]"
                    : "text-[#64748B] hover:bg-slate-100 dark:text-[#A4B7CE] dark:hover:bg-[#0B1322]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </Card>

        {tab === "overview" && (
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="space-y-4 lg:col-span-7">
              <h2 className="font-display text-lg font-bold">Performance overview & bio</h2>
              <p className="text-sm leading-relaxed text-[#64748B] dark:text-[#A4B7CE]">
                {profile.bio || "No athletic biography added yet."}
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["Performance", profile.latestScores?.performanceScore],
                  ["Consistency", profile.latestScores?.consistencyScore],
                  ["Improvement", profile.latestScores?.improvementScore],
                  ["Discovery", profile.latestScores?.talentDiscoveryScore],
                ].map(([label, val]) => (
                  <div
                    key={String(label)}
                    className="rounded-xl border border-[#CBD5E1] p-3 dark:border-[#2C4057] dark:bg-[#0B1322]"
                  >
                    <p className="text-[11px] text-[#64748B] dark:text-[#A4B7CE]">{label}</p>
                    <p className="mt-1 font-display text-lg font-bold">
                      {typeof val === "number" ? val.toFixed(1) : "—"}
                    </p>
                    <ProgressBar value={typeof val === "number" ? val : 0} className="mt-2" />
                  </div>
                ))}
              </div>
            </Card>

            <Card className="space-y-4 lg:col-span-5">
              <h2 className="font-display text-lg font-bold">Personal bests & readiness</h2>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between rounded-xl border border-[#CBD5E1] p-3 dark:border-[#2C4057] dark:bg-[#0B1322]">
                  <span className="text-[#64748B] dark:text-[#A4B7CE]">Trials availability</span>
                  <span className="font-semibold text-[#087E59] dark:text-[#44E6B3]">
                    {profile.availabilityForTrials ? "Available" : "Not listed"}
                  </span>
                </div>
                <div className="flex justify-between rounded-xl border border-[#CBD5E1] p-3 dark:border-[#2C4057] dark:bg-[#0B1322]">
                  <span className="text-[#64748B] dark:text-[#A4B7CE]">Data confidence</span>
                  <span className="font-semibold uppercase">
                    {profile.latestScores?.confidenceLevel ?? "Pending"}
                  </span>
                </div>
                <div className="flex justify-between rounded-xl border border-[#CBD5E1] p-3 dark:border-[#2C4057] dark:bg-[#0B1322]">
                  <span className="text-[#64748B] dark:text-[#A4B7CE]">Competition level</span>
                  <span className="font-semibold capitalize">
                    {profile.competitionLevel.replace("_", " ")}
                  </span>
                </div>
              </div>
              {isSelf && (
                <div className="border-t border-[#CBD5E1] pt-3 dark:border-[#2C4057]">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Lock className="h-3.5 w-3.5 text-[#3B82F6]" />
                    <span>Profile Visibility</span>
                  </div>
                  <select
                    value={profile.visibility}
                    onChange={async (e) => {
                      await api.patch("/athletes/me", { visibility: e.target.value });
                      setMsg("Profile visibility updated.");
                      await qc.invalidateQueries({ queryKey: ["athlete-profile", "me"] });
                    }}
                    className={inputClassName}
                  >
                    <option value="professionals_only">Verified Professionals Only</option>
                    <option value="public_summary">Public Summary Directory</option>
                    <option value="private">Private (Hidden)</option>
                  </select>
                </div>
              )}
            </Card>
          </div>
        )}

        {(tab === "overview" || tab === "records") && (
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">
                Documented performance records ({records.length})
              </h2>
              {isSelf && (
                <Link
                  to="/performance/new"
                  className="text-xs font-semibold text-[#087E59] hover:underline dark:text-[#44E6B3]"
                >
                  + Log record
                </Link>
              )}
            </div>
            <div className="space-y-2">
              {records.slice(0, tab === "records" ? 30 : 6).map(
                (r: {
                  _id: string;
                  competitionName: string;
                  sport: string;
                  position: string;
                  performedAt: string;
                  verificationCategory: string;
                  verificationStatus: string;
                }) => (
                  <div
                    key={r._id}
                    className="flex items-center justify-between rounded-xl border border-[#CBD5E1] p-3 text-sm dark:border-[#2C4057] dark:bg-[#0B1322]"
                  >
                    <div>
                      <p className="font-medium">{r.competitionName}</p>
                      <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                        {r.sport.toUpperCase()} ({r.position}) •{" "}
                        {new Date(r.performedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <VerificationBadge
                      category={r.verificationCategory}
                      status={r.verificationStatus}
                    />
                  </div>
                )
              )}
            </div>
          </Card>
        )}

        {(tab === "overview" || tab === "achievements") && (
          <Card className="space-y-4">
            <h2 className="font-display text-lg font-bold">
              Evidence & achievements ({achievements.length})
            </h2>
            {isSelf && (
              <form onSubmit={handleAddAchievement} className="grid gap-2 sm:grid-cols-3">
                <input
                  required
                  value={achTitle}
                  onChange={(e) => setAchTitle(e.target.value)}
                  placeholder="Achievement title (e.g. District 100m Gold)"
                  className={inputClassName}
                />
                <input
                  value={achComp}
                  onChange={(e) => setAchComp(e.target.value)}
                  placeholder="Competition name"
                  className={inputClassName}
                />
                <Button type="submit" size="sm" className="self-end">
                  Add Achievement
                </Button>
              </form>
            )}
            {achievements.length === 0 ? (
              <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
                No achievements added yet.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {achievements.map(
                  (a: {
                    _id: string;
                    title: string;
                    sport: string;
                    level: string;
                    verificationCategory: string;
                    verificationStatus: string;
                  }) => (
                    <div
                      key={a._id}
                      className="flex items-center justify-between rounded-xl border border-[#CBD5E1] p-3 text-sm dark:border-[#2C4057] dark:bg-[#0B1322]"
                    >
                      <div>
                        <p className="font-medium">{a.title}</p>
                        <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                          {a.sport.toUpperCase()} • {a.level}
                        </p>
                      </div>
                      <VerificationBadge
                        category={a.verificationCategory}
                        status={a.verificationStatus}
                      />
                    </div>
                  )
                )}
              </div>
            )}
          </Card>
        )}

        {coachFeedback.length > 0 && (
          <Card className="space-y-3">
            <h2 className="font-display text-lg font-bold">
              Coach performance feedback ({coachFeedback.length})
            </h2>
            <div className="space-y-2">
              {coachFeedback.map((fb) => (
                <div
                  key={fb._id}
                  className="rounded-xl border border-[#CBD5E1] p-3 text-sm dark:border-[#2C4057] dark:bg-[#0B1322]"
                >
                  <p>{fb.content}</p>
                  <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#A4B7CE]">
                    {fb.authorUserId?.fullName ?? "Verified Coach"} •{" "}
                    {new Date(fb.createdAt).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        )}

        {(tab === "media" || isSelf) && isSelf && (
          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#087E59] dark:text-[#44E6B3]" />
              <h2 className="font-display text-lg font-bold">
                Supporting certificates & file sharing
              </h2>
            </div>
            <form onSubmit={handleUploadEvidence} className="flex flex-wrap items-end gap-3">
              <div className="min-w-[200px] flex-1">
                <label className="block text-xs font-medium">Document Title</label>
                <input
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g. State Championship Certificate"
                  className={inputClassName}
                />
              </div>
              <div>
                <label className="block text-xs font-medium">PDF / PNG / JPEG</label>
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg"
                  required
                  onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                  className="mt-1 text-xs"
                />
              </div>
              <Button type="submit">
                <FileUp className="h-4 w-4" /> Upload Evidence
              </Button>
            </form>

            <div className="space-y-2">
              {(evidenceQuery.data ?? []).map(
                (doc: {
                  _id: string;
                  title: string;
                  originalFilename: string;
                  sharingEnabled: boolean;
                  duplicateFileDetected: boolean;
                  verificationCategory: string;
                  verificationStatus: string;
                }) => (
                  <div
                    key={doc._id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CBD5E1] p-3 text-sm dark:border-[#2C4057] dark:bg-[#0B1322]"
                  >
                    <div>
                      <p className="font-medium">{doc.title}</p>
                      <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                        {doc.originalFilename}{" "}
                        {doc.duplicateFileDetected && "• Duplicate SHA-256 Flagged"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <VerificationBadge
                        category={doc.verificationCategory}
                        status={doc.verificationStatus}
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await api.patch(`/evidence/${doc._id}/sharing`, {
                            sharingEnabled: !doc.sharingEnabled,
                          });
                          await qc.invalidateQueries({ queryKey: ["evidence-docs"] });
                        }}
                      >
                        {doc.sharingEnabled ? "Revoke Share" : "Enable Share"}
                      </Button>
                    </div>
                  </div>
                )
              )}
            </div>
          </Card>
        )}

        {/* Coach Feedback / Private Scouting Notes */}
        {!isSelf && ["coach", "scout", "organization"].includes(user?.role ?? "") && (
          <Card className="space-y-3">
            <h2 className="font-display text-lg font-bold">
              {user?.role === "coach"
                ? "Coaching Feedback & Private Notes"
                : "Private Scouting Notes (Only Visible to You)"}
            </h2>
            <form onSubmit={handleSaveNote} className="space-y-2">
              <div className="flex gap-2">
                <input
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder={
                    user?.role === "coach"
                      ? "Write structured performance feedback or private note..."
                      : "Add private evaluation observation..."
                  }
                  className={inputClassName}
                />
                <Button type="submit">Save</Button>
              </div>
              {user?.role === "coach" && (
                <label className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#A4B7CE]">
                  <input
                    type="checkbox"
                    checked={shareFeedback}
                    onChange={(e) => setShareFeedback(e.target.checked)}
                  />
                  <span>Share with athlete as public Coach Feedback</span>
                </label>
              )}
            </form>
            <div className="space-y-2">
              {(notesQuery.data ?? []).map(
                (n: { _id: string; content: string; isPrivate?: boolean; createdAt: string }) => (
                  <div
                    key={n._id}
                    className="rounded-xl border border-[#CBD5E1] p-3 text-sm dark:border-[#2C4057] dark:bg-[#0B1322]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p>{n.content}</p>
                      <Badge tone={n.isPrivate === false ? "emerald" : "neutral"}>
                        {n.isPrivate === false ? "Shared Feedback" : "Private"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#A4B7CE]">
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>
                )
              )}
            </div>
          </Card>
        )}
      </PageTransition>
    </DashboardLayout>
  );
}

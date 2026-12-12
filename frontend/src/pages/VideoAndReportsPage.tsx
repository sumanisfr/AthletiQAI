import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Play, Printer, Share2, Video, XCircle } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { AthleteRunnerGraphic } from "@/components/AthleteRunnerGraphic";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  PageTransition,
  inputClassName,
} from "@/components/ui/Primitives";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { api, extractApiError, getAccessToken } from "@/services/api";

interface VideoItem {
  _id: string;
  title: string;
  sport: string;
  analysisType: string;
  analysisStatus: string;
  overlayStorageKey?: string | null;
  analysisResult?: {
    message?: string;
    confidence?: string;
    indicators?: Record<string, number | null>;
    limitations?: string[];
  };
}

export function VideoAnalysisPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [sport, setSport] = useState("athletics");
  const [analysisType, setAnalysisType] = useState("athletics_running_form");
  const [file, setFile] = useState<File | null>(null);
  const [selectedOverlay, setSelectedOverlay] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [uploading, setUploading] = useState(false);

  const videosQuery = useQuery({
    queryKey: ["videos"],
    queryFn: async () => (await api.get("/videos")).data.data.videos as VideoItem[],
    refetchInterval: 5000,
  });

  const videos = useMemo(() => videosQuery.data ?? [], [videosQuery.data]);
  const activeVideo = useMemo(() => {
    if (!videos.length) return null;
    if (id && id !== "latest") {
      return videos.find((v) => v._id === id) ?? videos[0];
    }
    return videos[0];
  }, [videos, id]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title) return;
    setError("");
    setMsg("");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("title", title);
      form.append("sport", sport);
      form.append("analysisType", analysisType);
      form.append("video", file);
      const res = await api.post("/videos", form);
      const vidId = res.data.data.video._id;
      await api.post(`/videos/${vidId}/analyze`, { analysisType });
      setMsg("Video uploaded and queued for OpenCV movement analysis.");
      setTitle("");
      setFile(null);
      await qc.invalidateQueries({ queryKey: ["videos"] });
      navigate(`/videos/${vidId}`);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setUploading(false);
    }
  };

  const inspectVideoOverlay = async (vidId: string) => {
    const res = await api.get(`/videos/${vidId}/analysis`);
    setSelectedOverlay(res.data.data.overlayUrl);
  };

  return (
    <DashboardLayout>
      <PageTransition className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold">Video analysis lab</h1>
          <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
            Upload MP4, MOV, or WebM clips. Athletics running-form cadence & posture stability run
            via OpenCV; uncalibrated pixel speeds are never fabricated.
          </p>
        </div>

        {error && <AlertBanner type="error" message={error} />}
        {msg && <AlertBanner type="success" message={msg} />}

        {/* Blueprint 2-column Preview + Analysis Job Card */}
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="space-y-3 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">
                {activeVideo ? activeVideo.title : "Pose & frame overlay preview"}
              </h2>
              {activeVideo && (
                <Badge
                  tone={
                    activeVideo.analysisStatus === "completed"
                      ? "emerald"
                      : activeVideo.analysisStatus === "failed"
                        ? "red"
                        : "amber"
                  }
                >
                  {activeVideo.analysisStatus}
                </Badge>
              )}
            </div>

            {selectedOverlay ? (
              <div className="space-y-2">
                <img
                  src={selectedOverlay}
                  alt="OpenCV annotated silhouette motion overlay"
                  className="max-h-72 w-full rounded-xl border border-[#CBD5E1] bg-[#0B1322] object-contain dark:border-[#2C4057] dark:bg-black"
                />
                <Button size="sm" variant="ghost" onClick={() => setSelectedOverlay(null)}>
                  Hide overlay
                </Button>
              </div>
            ) : (
              <AthleteRunnerGraphic
                compact
                badgeTop="CV LAB"
                badgeMain={
                  activeVideo?.analysisStatus === "completed"
                    ? "Analysis complete"
                    : "OpenCV pipeline ready"
                }
              />
            )}

            {activeVideo?.overlayStorageKey && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => inspectVideoOverlay(activeVideo._id)}
              >
                Load Annotated Frame Overlay
              </Button>
            )}
          </Card>

          <Card className="space-y-3 lg:col-span-5">
            <h2 className="font-display text-base font-bold">Analysis job</h2>
            {activeVideo ? (
              <div className="space-y-2 text-xs">
                <div className="flex justify-between rounded-xl border border-[#CBD5E1] px-3 py-2 dark:border-[#2C4057] dark:bg-[#000000]">
                  <span className="text-[#64748B] dark:text-[#A4B7CE]">Pipeline</span>
                  <span className="font-semibold">{activeVideo.analysisType}</span>
                </div>
                <div className="flex justify-between rounded-xl border border-[#CBD5E1] px-3 py-2 dark:border-[#2C4057] dark:bg-[#000000]">
                  <span className="text-[#64748B] dark:text-[#A4B7CE]">Cadence estimate</span>
                  <span className="font-semibold">
                    {activeVideo.analysisResult?.indicators?.estimatedCadenceSpm ?? "Unavailable"}{" "}
                    {activeVideo.analysisResult?.indicators?.estimatedCadenceSpm ? "spm" : ""}
                  </span>
                </div>
                <div className="flex justify-between rounded-xl border border-[#CBD5E1] px-3 py-2 dark:border-[#2C4057] dark:bg-[#000000]">
                  <span className="text-[#64748B] dark:text-[#A4B7CE]">Stride symmetry</span>
                  <span className="font-semibold">
                    {activeVideo.analysisResult?.indicators?.strideSymmetryPct ?? "Unavailable"}
                    {activeVideo.analysisResult?.indicators?.strideSymmetryPct ? "%" : ""}
                  </span>
                </div>
                <div className="flex justify-between rounded-xl border border-[#CBD5E1] px-3 py-2 dark:border-[#2C4057] dark:bg-[#000000]">
                  <span className="text-[#64748B] dark:text-[#A4B7CE]">Speed</span>
                  <span className="font-semibold text-amber-600 dark:text-amber-300">
                    Not calibrated
                  </span>
                </div>
                {activeVideo.analysisResult?.message && (
                  <p className="rounded-xl bg-slate-50 p-3 text-[#64748B] dark:bg-[#000000] dark:text-[#A4B7CE]">
                    {activeVideo.analysisResult.message}
                  </p>
                )}
                {(activeVideo.analysisResult?.limitations ?? []).map((l, idx) => (
                  <p key={idx} className="text-[11px] text-[#64748B] dark:text-[#A4B7CE]">
                    • {l}
                  </p>
                ))}
                {(activeVideo.analysisStatus === "queued" ||
                  activeVideo.analysisStatus === "processing") && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await api.post(`/videos/${activeVideo._id}/cancel`);
                      await qc.invalidateQueries({ queryKey: ["videos"] });
                    }}
                  >
                    <XCircle className="h-3.5 w-3.5" /> Cancel job
                  </Button>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                Upload a video clip below to queue your first running-form pose analysis job.
              </p>
            )}
          </Card>
        </div>

        {/* Upload Card */}
        <Card>
          <h2 className="mb-3 font-display text-base font-bold">Upload performance video</h2>
          <form onSubmit={handleUpload} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium">Clip Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. 100m Side-View Stride Clip"
                className={inputClassName}
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Sport</label>
              <select
                value={sport}
                onChange={(e) => setSport(e.target.value)}
                className={inputClassName}
              >
                <option value="athletics">Athletics</option>
                <option value="cricket">Cricket (Future Scope CV)</option>
                <option value="football">Football (Future Scope CV)</option>
                <option value="basketball">Basketball (Future Scope CV)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">CV Pipeline</label>
              <select
                value={analysisType}
                onChange={(e) => setAnalysisType(e.target.value)}
                className={inputClassName}
              >
                <option value="athletics_running_form">Athletics Running Form (Active)</option>
                <option value="cricket_batting">Cricket Batting (Unavailable / Future)</option>
                <option value="football_dribbling">Football Dribbling (Unavailable / Future)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium">Video File (MP4/MOV/WebM)</label>
              <input
                type="file"
                accept="video/mp4,video/quicktime,video/webm"
                required
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="mt-2 block w-full text-xs"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <Button type="submit" disabled={uploading}>
                <Video className="h-4 w-4" />
                {uploading ? "Uploading & Queuing..." : "Upload & Analyze Video"}
              </Button>
            </div>
          </form>
        </Card>

        {/* Uploaded Clips List */}
        {videos.length > 0 && (
          <Card className="space-y-3">
            <h2 className="font-display text-base font-bold">Uploaded clips ({videos.length})</h2>
            <div className="space-y-2">
              {videos.map((v) => (
                <div
                  key={v._id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CBD5E1] p-3 text-sm dark:border-[#2C4057] dark:bg-[#000000]"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => navigate(`/videos/${v._id}`)}
                      className="font-semibold hover:text-[#56735A] dark:hover:text-[#6F9076]"
                    >
                      {v.title}
                    </button>
                    <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                      {v.sport.toUpperCase()} • {v.analysisType}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      tone={
                        v.analysisStatus === "completed"
                          ? "emerald"
                          : v.analysisStatus === "failed"
                            ? "red"
                            : "amber"
                      }
                    >
                      {v.analysisStatus}
                    </Badge>
                    {v.analysisStatus === "uploaded" && (
                      <Button
                        size="sm"
                        onClick={async () => {
                          await api.post(`/videos/${v._id}/analyze`, {
                            analysisType: v.analysisType,
                          });
                          await qc.invalidateQueries({ queryKey: ["videos"] });
                        }}
                      >
                        <Play className="h-3.5 w-3.5" /> Analyze
                      </Button>
                    )}
                    {v.overlayStorageKey && (
                      <Button size="sm" variant="outline" onClick={() => inspectVideoOverlay(v._id)}>
                        Overlay
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </PageTransition>
    </DashboardLayout>
  );
}

export function ReportsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const reportsQuery = useQuery({
    queryKey: ["my-reports"],
    queryFn: async () => (await api.get("/reports")).data.data.reports as Record<string, unknown>[],
  });

  const meQuery = useQuery({
    queryKey: ["athlete-me"],
    queryFn: async () => (await api.get("/athletes/me")).data.data,
    enabled: user?.role === "athlete",
  });

  const reports = useMemo(() => reportsQuery.data ?? [], [reportsQuery.data]);
  const selectedReport = useMemo(() => {
    if (!reports.length) return null;
    if (id && id !== "latest") {
      return reports.find((r) => String(r._id) === id) ?? reports[0];
    }
    return reports[0];
  }, [reports, id]);

  const handleGenerateFromLatest = async () => {
    setError("");
    setMsg("");
    const evalId = meQuery.data?.evaluations?.[0]?._id;
    if (!evalId) {
      setError("Run an AI evaluation under Performance before generating a scouting report.");
      return;
    }
    try {
      const res = await api.post("/reports", { evaluationId: evalId });
      setMsg("Scouting report generated from latest evaluation snapshot!");
      await qc.invalidateQueries({ queryKey: ["my-reports"] });
      const createdId = res.data?.data?.report?._id;
      if (createdId) navigate(`/reports/${createdId}`);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleDownloadPdf = async (reportId: string) => {
    const token = getAccessToken();
    const res = await fetch(`/api/v1/reports/${reportId}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `athletiq-scouting-report-${reportId}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardLayout>
      <PageTransition className="space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold">Scouting report</h1>
            <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
              Printable evaluation snapshot with score breakdown, verification provenance, and roadmap.
            </p>
          </div>
          {user?.role === "athlete" && (
            <Button onClick={handleGenerateFromLatest}>
              <FileText className="h-4 w-4" /> Generate from Latest Evaluation
            </Button>
          )}
        </div>

        {error && <AlertBanner type="error" message={error} />}
        {msg && <AlertBanner type="success" message={msg} />}

        {reports.length === 0 ? (
          <EmptyState
            title="No scouting reports yet"
            description="Generate a report from any completed AI evaluation to preview and download a formatted PDF."
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Blueprint Screen 20: Light Printable Document Card */}
            {selectedReport && (
              <div className="lg:col-span-8">
                <div className="rounded-2xl border border-[#CBD5E1] bg-white p-6 text-[#15283B] shadow-sm">
                  {(() => {
                    const snap = (selectedReport.snapshot as Record<string, unknown>) ?? {};
                    const ev = (snap.evaluation as Record<string, unknown>) ?? {};
                    const exp = (snap.explanation as Record<string, unknown>) ?? {};
                    const roadmap = (exp.developmentRoadmap as string[]) ?? [];
                    return (
                      <div className="space-y-5">
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                          <div>
                            <p className="text-xs font-bold uppercase tracking-wider text-[#56735A]">
                              AthletiQ AI • Immutable Evaluation Snapshot
                            </p>
                            <h2 className="mt-1 font-display text-2xl font-extrabold text-[#15283B]">
                              {String(selectedReport.title)}
                            </h2>
                            <p className="text-xs text-slate-600">
                              {String(selectedReport.sport).toUpperCase()} •{" "}
                              {String(selectedReport.position)} • Generated{" "}
                              {new Date(String(selectedReport.generatedAt)).toLocaleString()}
                            </p>
                          </div>
                          <div className="no-print flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => window.print()}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#15283B] hover:bg-slate-50"
                            >
                              <Printer className="h-3.5 w-3.5" /> Print
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadPdf(String(selectedReport._id))}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#56735A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#48624C]"
                            >
                              <Download className="h-3.5 w-3.5" /> Download PDF
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {(
                            [
                              ["Performance", ev.performanceScore],
                              ["Consistency", ev.consistencyScore],
                              ["Improvement", ev.improvementScore],
                              ["Talent discovery", ev.talentDiscoveryScore],
                            ] as Array<[string, unknown]>
                          ).map(([label, val]) => (
                            <div
                              key={label}
                              className="rounded-xl border border-slate-200 bg-[#EAF0F6]/50 p-3"
                            >
                              <p className="text-[11px] font-medium uppercase text-slate-600">
                                {label}
                              </p>
                              <p className="mt-1 font-display text-2xl font-extrabold text-[#15283B]">
                                {typeof val === "number" ? `${val.toFixed(1)}` : "Unavailable"}
                                {typeof val === "number" && (
                                  <span className="text-xs font-normal text-slate-500"> / 100</span>
                                )}
                              </p>
                            </div>
                          ))}
                        </div>

                        <div className="space-y-1.5">
                          <h3 className="font-display text-sm font-bold uppercase tracking-wide text-[#15283B]">
                            Explainable Assessment
                          </h3>
                          <p className="text-sm leading-relaxed text-slate-700">
                            {String(exp.summary ?? "No evaluation summary recorded.")}
                          </p>
                        </div>

                        {roadmap.length > 0 && (
                          <div className="space-y-1.5">
                            <h3 className="font-display text-sm font-bold uppercase tracking-wide text-[#15283B]">
                              Development Roadmap
                            </h3>
                            <ul className="list-disc space-y-1 pl-5 text-xs text-slate-700">
                              {roadmap.map((step, i) => (
                                <li key={i}>{step}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                          <strong>Human Judgment Disclaimer:</strong>{" "}
                          {String(
                            exp.humanJudgmentDisclaimer ??
                              "AI scores are decision-support indicators only and never replace certified human coaching or scouting evaluation."
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Report History Sidebar */}
            <div className="no-print space-y-3 lg:col-span-4">
              <Card className="space-y-3">
                <h2 className="font-display text-base font-bold">
                  Report history ({reports.length})
                </h2>
                <div className="space-y-2">
                  {reports.map((r) => (
                    <div
                      key={String(r._id)}
                      className={`rounded-xl border p-3 text-xs transition ${
                        String(selectedReport?._id) === String(r._id)
                          ? "border-[#56735A] bg-emerald-50/40 dark:border-[#6F9076] dark:bg-[#19281C]"
                          : "border-[#CBD5E1] dark:border-[#2C4057] dark:bg-[#000000]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => navigate(`/reports/${String(r._id)}`)}
                        className="text-left font-bold hover:underline"
                      >
                        {String(r.title)}
                      </button>
                      <p className="mt-0.5 text-[#64748B] dark:text-[#A4B7CE]">
                        {String(r.sport).toUpperCase()} •{" "}
                        {new Date(String(r.generatedAt)).toLocaleDateString()}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDownloadPdf(String(r._id))}
                        >
                          <Download className="h-3 w-3" /> PDF
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            await api.patch(`/reports/${r._id}/sharing`, {
                              enabled: !r.isPublicShareEnabled,
                            });
                            await qc.invalidateQueries({ queryKey: ["my-reports"] });
                          }}
                        >
                          <Share2 className="h-3 w-3" />
                          {r.isPublicShareEnabled ? "Public On" : "Share Off"}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        )}
      </PageTransition>
    </DashboardLayout>
  );
}

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, BookmarkPlus, GitCompare, Info, Sparkles } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  PageTransition,
  SearchBar,
  Skeleton,
  inputClassName,
} from "@/components/ui/Primitives";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { api, extractApiError } from "@/services/api";
import type { AthleteProfile } from "@/types";

export function DiscoveryPage() {
  const [params] = useSearchParams();
  const qc = useQueryClient();

  const [sport, setSport] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [q, setQ] = useState(params.get("q") ?? "");
  const [minPerf, setMinPerf] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [presetName, setPresetName] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const discoveryQuery = useQuery({
    queryKey: ["discovery", sport, stateFilter, q, minPerf, verifiedOnly, page],
    queryFn: async () => {
      const sp = new URLSearchParams({ page: String(page), limit: "9" });
      if (sport) sp.set("sport", sport);
      if (stateFilter) sp.set("state", stateFilter);
      if (q) sp.set("q", q);
      if (minPerf) sp.set("minPerformance", minPerf);
      if (verifiedOnly) sp.set("verifiedOnly", "true");
      return (await api.get(`/discovery/athletes?${sp.toString()}`)).data;
    },
  });

  const shortlistsQuery = useQuery({
    queryKey: ["shortlists"],
    queryFn: async () => (await api.get("/shortlists")).data.data.shortlists,
  });

  const handleQuickShortlist = async (athleteId: string) => {
    setError("");
    setMsg("");
    try {
      let listId = shortlistsQuery.data?.[0]?._id;
      if (!listId) {
        const created = await api.post("/shortlists", { name: "Primary Watchlist" });
        listId = created.data.data.shortlist._id;
      }
      await api.post(`/shortlists/${listId}/items`, { athleteId, priority: "high" });
      setMsg("Athlete added to shortlist!");
      await qc.invalidateQueries({ queryKey: ["shortlists"] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleSaveSearch = async () => {
    if (!presetName.trim()) return;
    await api.post("/saved-searches", {
      name: presetName,
      filters: { sport, state: stateFilter, q, minPerformance: minPerf, verifiedOnly },
    });
    setPresetName("");
    setMsg("Saved search preset!");
    await qc.invalidateQueries({ queryKey: ["saved-searches"] });
  };

  const athletes: AthleteProfile[] = discoveryQuery.data?.data ?? [];
  const meta = discoveryQuery.data?.meta ?? { page: 1, totalPages: 1, total: 0 };

  return (
    <DashboardLayout>
      <PageTransition className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold">Athlete discovery</h1>
            <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
              Indexed discovery filtering across sport, region, scores, and evidence provenance.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/discovery/emerging">
              <Button variant="outline">
                <Sparkles className="h-4 w-4" /> Emerging talent
              </Button>
            </Link>
            <Link to="/compare">
              <Button>
                <GitCompare className="h-4 w-4" /> Compare
              </Button>
            </Link>
          </div>
        </div>

        {error && <AlertBanner type="error" message={error} />}
        {msg && <AlertBanner type="success" message={msg} />}

        {/* Filter Card */}
        <Card className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <SearchBar
              placeholder="Search athletes..."
              value={q}
              onChange={(v) => {
                setQ(v);
                setPage(1);
              }}
              ariaLabel="Search athletes"
            />
            <select
              value={sport}
              onChange={(e) => {
                setSport(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#15283B] dark:border-[#2C4057] dark:bg-[#0B1322] dark:text-[#EAF1FA]"
            >
              <option value="">All Sports</option>
              <option value="cricket">Cricket</option>
              <option value="football">Football</option>
              <option value="basketball">Basketball</option>
              <option value="athletics">Athletics</option>
            </select>
            <input
              placeholder="State (e.g. Odisha)"
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#15283B] dark:border-[#2C4057] dark:bg-[#0B1322] dark:text-[#EAF1FA]"
            />
            <input
              type="number"
              placeholder="Min Performance (0-100)"
              value={minPerf}
              onChange={(e) => {
                setMinPerf(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#15283B] dark:border-[#2C4057] dark:bg-[#0B1322] dark:text-[#EAF1FA]"
            />
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => {
                    setVerifiedOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                Verified only
              </label>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSport("");
                  setStateFilter("");
                  setQ("");
                  setMinPerf("");
                  setVerifiedOnly(false);
                  setPage(1);
                }}
              >
                Reset
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[#CBD5E1] pt-3 dark:border-[#2C4057]">
            <input
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Save filter preset name..."
              className="max-w-xs flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs dark:border-[#2C4057] dark:bg-[#0B1322]"
            />
            <Button size="sm" variant="outline" onClick={handleSaveSearch} disabled={!presetName.trim()}>
              <Bookmark className="h-3.5 w-3.5" /> Save search
            </Button>
          </div>
        </Card>

        {discoveryQuery.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-48" />
            <Skeleton className="h-48" />
            <Skeleton className="h-48" />
          </div>
        ) : discoveryQuery.isError ? (
          <AlertBanner type="error" message={extractApiError(discoveryQuery.error)} />
        ) : athletes.length === 0 ? (
          <EmptyState
            title="No matching athletes found"
            description="Try widening your sport, state, or minimum score filters."
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {athletes.map((a) => {
                const initials = a.fullName
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((p) => p[0])
                  .join("")
                  .toUpperCase();
                return (
                  <Card key={a._id} className="flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#087E59]/15 text-xs font-bold text-[#087E59] dark:bg-[#44E6B3]/15 dark:text-[#44E6B3]">
                            {initials}
                          </span>
                          <div>
                            <h2 className="font-display text-base font-bold">{a.fullName}</h2>
                            <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                              {a.city}, {a.state}
                            </p>
                          </div>
                        </div>
                        <Badge tone="blue">{a.latestScores?.confidenceLevel ?? "Low"}</Badge>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <Badge tone="emerald">{a.sports.join(", ").toUpperCase()}</Badge>
                        <Badge tone="neutral">{a.competitionLevel.replace("_", " ")}</Badge>
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-[#CBD5E1] p-2.5 text-center text-xs dark:border-[#2C4057] dark:bg-[#0B1322]">
                        <div>
                          <p className="text-[#64748B] dark:text-[#A4B7CE]">Perf</p>
                          <p className="font-bold">
                            {a.latestScores?.performanceScore?.toFixed(1) ?? "—"}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#64748B] dark:text-[#A4B7CE]">Imp</p>
                          <p className="font-bold">
                            {a.latestScores?.improvementScore?.toFixed(1) ?? "—"}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#64748B] dark:text-[#A4B7CE]">TDS</p>
                          <p className="font-bold text-[#087E59] dark:text-[#44E6B3]">
                            {a.latestScores?.talentDiscoveryScore?.toFixed(1) ?? "—"}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <Link to={`/athletes/${a._id}`} className="flex-1">
                        <Button size="sm" variant="outline" className="w-full">
                          View Profile
                        </Button>
                      </Link>
                      <Button size="sm" onClick={() => handleQuickShortlist(a._id)}>
                        <BookmarkPlus className="h-3.5 w-3.5" /> Shortlist
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>

            <div className="flex items-center justify-between">
              <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                Page {meta.page} of {meta.totalPages} ({meta.total} athletes)
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </PageTransition>
    </DashboardLayout>
  );
}

export function EmergingTalentPage() {
  const [sport, setSport] = useState("");
  const emergingQuery = useQuery({
    queryKey: ["emerging-feed", sport],
    queryFn: async () =>
      (await api.get(`/discovery/emerging${sport ? `?sport=${sport}` : ""}`)).data.data.feed,
  });

  const feed: Array<{
    athlete: AthleteProfile;
    emergingClassification: { label: string; reasons: string[]; exposureStatus: string };
  }> = emergingQuery.data ?? [];

  return (
    <DashboardLayout>
      <PageTransition className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold">Emerging talent discovery</h1>
            <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
              Surfacing high-trajectory athletes with limited prior exposure without popularity bias.
            </p>
          </div>
          <select
            value={sport}
            onChange={(e) => setSport(e.target.value)}
            className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm dark:border-[#2C4057] dark:bg-[#142235]"
          >
            <option value="">All Sports</option>
            <option value="cricket">Cricket</option>
            <option value="football">Football</option>
            <option value="basketball">Basketball</option>
            <option value="athletics">Athletics</option>
          </select>
        </div>

        {/* Blueprint Screen 16 Explanatory Banner */}
        <Card className="border-emerald-300 dark:border-[#44E6B3]/40">
          <div className="flex items-start gap-3">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#087E59] dark:text-[#44E6B3]" />
            <div className="space-y-1 text-xs text-[#64748B] dark:text-[#A4B7CE]">
              <p className="font-semibold text-[#15283B] dark:text-[#EAF1FA]">
                Why these profiles appear
              </p>
              <p>
                Emerging labels combine measured improvement trend, sport-specific performance,
                and observation sufficiency. Missing exposure history stays recorded as Unknown
                and never penalizes athletic ability. Never interpret Talent Discovery Score as an
                elite probability forecast.
              </p>
            </div>
          </div>
        </Card>

        {emergingQuery.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-44" />
            <Skeleton className="h-44" />
            <Skeleton className="h-44" />
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {feed.map((item) => (
                <Card key={item.athlete._id} className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="emerald">{item.emergingClassification.label}</Badge>
                    <Badge tone="amber">
                      Exposure: {item.emergingClassification.exposureStatus}
                    </Badge>
                  </div>
                  <h2 className="font-display text-lg font-bold">{item.athlete.fullName}</h2>
                  <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                    {item.athlete.sports.join(", ").toUpperCase()} • {item.athlete.city},{" "}
                    {item.athlete.state}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                    {item.emergingClassification.reasons?.[0]}
                  </p>
                  <Link to={`/athletes/${item.athlete._id}`} className="block">
                    <Button size="sm" variant="outline" className="w-full">
                      Inspect Profile & Evidence
                    </Button>
                  </Link>
                </Card>
              ))}
            </div>

            {feed.length > 0 && (
              <Card>
                <h2 className="mb-3 font-display text-base font-bold">Selection reasons</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#CBD5E1] text-[#64748B] dark:border-[#2C4057] dark:text-[#A4B7CE]">
                        <th className="py-2 pr-3">Athlete</th>
                        <th className="py-2 pr-3">Category</th>
                        <th className="py-2 pr-3">Exposure</th>
                        <th className="py-2">Documented Rationale</th>
                      </tr>
                    </thead>
                    <tbody>
                      {feed.map((item) => (
                        <tr
                          key={item.athlete._id}
                          className="border-b border-slate-200/70 dark:border-[#2C4057]/60"
                        >
                          <td className="py-2 pr-3 font-semibold">{item.athlete.fullName}</td>
                          <td className="py-2 pr-3">{item.emergingClassification.label}</td>
                          <td className="py-2 pr-3 capitalize">
                            {item.emergingClassification.exposureStatus}
                          </td>
                          <td className="py-2 text-[#64748B] dark:text-[#A4B7CE]">
                            {item.emergingClassification.reasons?.join("; ")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </>
        )}
      </PageTransition>
    </DashboardLayout>
  );
}

export function CompareAndShortlistsPage() {
  const qc = useQueryClient();
  const [sport, setSport] = useState("athletics");
  const [position, setPosition] = useState("100m");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [newListName, setNewListName] = useState("");
  const [compareResult, setCompareResult] = useState<
    Array<{ athlete: AthleteProfile; evaluation: Record<string, unknown> | null }> | null
  >(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const athletesQuery = useQuery({
    queryKey: ["compare-pool", sport],
    queryFn: async () =>
      (await api.get(`/discovery/athletes?sport=${sport}&limit=24`)).data.data as AthleteProfile[],
  });

  const shortlistsQuery = useQuery({
    queryKey: ["shortlists"],
    queryFn: async () => (await api.get("/shortlists")).data.data.shortlists,
  });

  const handleRunCompare = async () => {
    setError("");
    setMsg("");
    try {
      const res = await api.post("/comparisons", { athleteIds: selectedIds, sport, position });
      setCompareResult(res.data.data.comparisons);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleSaveComparedToShortlist = async () => {
    if (!selectedIds.length) return;
    setError("");
    try {
      let listId = shortlistsQuery.data?.[0]?._id;
      if (!listId) {
        const created = await api.post("/shortlists", { name: "Comparison Watchlist" });
        listId = created.data.data.shortlist._id;
      }
      for (const athleteId of selectedIds) {
        await api.post(`/shortlists/${listId}/items`, { athleteId, priority: "high" });
      }
      setMsg(`Saved ${selectedIds.length} athlete(s) to shortlist.`);
      await qc.invalidateQueries({ queryKey: ["shortlists"] });
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 4 ? [...prev, id] : prev
    );
  };

  const chartData = compareResult
    ? [
        {
          metric: "Performance",
          ...Object.fromEntries(
            compareResult.map((c) => [
              c.athlete.fullName,
              c.athlete.latestScores?.performanceScore ?? 0,
            ])
          ),
        },
        {
          metric: "Consistency",
          ...Object.fromEntries(
            compareResult.map((c) => [
              c.athlete.fullName,
              c.athlete.latestScores?.consistencyScore ?? 0,
            ])
          ),
        },
        {
          metric: "Improvement",
          ...Object.fromEntries(
            compareResult.map((c) => [
              c.athlete.fullName,
              c.athlete.latestScores?.improvementScore ?? 0,
            ])
          ),
        },
      ]
    : [];

  return (
    <DashboardLayout>
      <PageTransition className="space-y-6">
        <h1 className="font-display text-2xl font-bold">Athlete comparison & shortlists</h1>

        {error && <AlertBanner type="error" message={error} />}
        {msg && <AlertBanner type="success" message={msg} />}

        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <select
                value={sport}
                onChange={(e) => {
                  const s = e.target.value;
                  setSport(s);
                  setSelectedIds([]);
                  setPosition(
                    s === "cricket"
                      ? "batsman"
                      : s === "football"
                        ? "forward"
                        : s === "basketball"
                          ? "point_guard"
                          : "100m"
                  );
                }}
                className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm dark:border-[#2C4057] dark:bg-[#0B1322]"
              >
                <option value="athletics">Athletics</option>
                <option value="cricket">Cricket</option>
                <option value="football">Football</option>
                <option value="basketball">Basketball</option>
              </select>
              <input
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="Position / Event"
                className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm dark:border-[#2C4057] dark:bg-[#0B1322]"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button disabled={selectedIds.length < 2} onClick={handleRunCompare}>
                <GitCompare className="h-4 w-4" /> Compare ({selectedIds.length}/4)
              </Button>
              {compareResult && (
                <Button variant="outline" onClick={handleSaveComparedToShortlist}>
                  Save compared to shortlist
                </Button>
              )}
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(athletesQuery.data ?? []).map((a) => (
              <button
                key={a._id}
                type="button"
                onClick={() => toggleSelect(a._id)}
                className={`rounded-xl border p-3 text-left text-xs transition ${
                  selectedIds.includes(a._id)
                    ? "border-[#087E59] bg-emerald-50 dark:border-[#44E6B3] dark:bg-[#44E6B3]/15"
                    : "border-[#CBD5E1] dark:border-[#2C4057] dark:bg-[#0B1322]"
                }`}
              >
                <p className="font-bold">{a.fullName}</p>
                <p className="text-[#64748B] dark:text-[#A4B7CE]">
                  {a.rolesBySport?.[sport] ?? "General"} • TDS{" "}
                  {a.latestScores?.talentDiscoveryScore?.toFixed(1) ?? "—"}
                </p>
              </button>
            ))}
          </div>

          {compareResult && (
            <div className="space-y-6 border-t border-[#CBD5E1] pt-4 dark:border-[#2C4057]">
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={chartData}>
                      <PolarGrid />
                      <PolarAngleAxis dataKey="metric" />
                      {compareResult.map((c, idx) => (
                        <Radar
                          key={c.athlete._id}
                          name={c.athlete.fullName}
                          dataKey={c.athlete.fullName}
                          stroke={["#44E6B3", "#3B82F6", "#F59E0B", "#EF4444"][idx % 4]}
                          fill={["#44E6B3", "#3B82F6", "#F59E0B", "#EF4444"][idx % 4]}
                          fillOpacity={0.2}
                          isAnimationActive={false}
                        />
                      ))}
                      <Legend />
                      <Tooltip />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>

                {/* Side-by-side metrics table */}
                <div className="overflow-x-auto">
                  <h2 className="mb-2 font-display text-base font-bold">Side-by-side metrics</h2>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#CBD5E1] text-[#64748B] dark:border-[#2C4057] dark:text-[#A4B7CE]">
                        <th className="py-2 pr-2">Metric</th>
                        {compareResult.map((c) => (
                          <th key={c.athlete._id} className="py-2 pr-2 font-bold">
                            {c.athlete.fullName}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-slate-200/70 dark:border-[#2C4057]/60">
                        <td className="py-2 pr-2 font-medium">Performance</td>
                        {compareResult.map((c) => (
                          <td key={c.athlete._id} className="py-2 pr-2">
                            {c.athlete.latestScores?.performanceScore?.toFixed(1) ?? "Unavailable"}
                          </td>
                        ))}
                      </tr>
                      <tr className="border-b border-slate-200/70 dark:border-[#2C4057]/60">
                        <td className="py-2 pr-2 font-medium">Consistency</td>
                        {compareResult.map((c) => (
                          <td key={c.athlete._id} className="py-2 pr-2">
                            {c.athlete.latestScores?.consistencyScore?.toFixed(1) ?? "Unavailable"}
                          </td>
                        ))}
                      </tr>
                      <tr className="border-b border-slate-200/70 dark:border-[#2C4057]/60">
                        <td className="py-2 pr-2 font-medium">Improvement</td>
                        {compareResult.map((c) => (
                          <td key={c.athlete._id} className="py-2 pr-2">
                            {c.athlete.latestScores?.improvementScore?.toFixed(1) ?? "Unavailable"}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2 pr-2 font-medium">Confidence</td>
                        {compareResult.map((c) => (
                          <td key={c.athlete._id} className="py-2 pr-2">
                            {c.athlete.latestScores?.confidenceLevel ?? "Unavailable"}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </Card>

        {/* Shortlists */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold">My scouting shortlists</h2>
            <div className="flex gap-2">
              <input
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="New shortlist name..."
                className={inputClassName}
              />
              <Button
                size="sm"
                onClick={async () => {
                  if (!newListName.trim()) return;
                  await api.post("/shortlists", { name: newListName });
                  setNewListName("");
                  await qc.invalidateQueries({ queryKey: ["shortlists"] });
                }}
              >
                Create List
              </Button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {(shortlistsQuery.data ?? []).map(
              (sl: {
                _id: string;
                name: string;
                items: Array<{ _id: string; athleteId: AthleteProfile; priority: string }>;
              }) => (
                <div
                  key={sl._id}
                  className="rounded-xl border border-[#CBD5E1] p-4 dark:border-[#2C4057] dark:bg-[#0B1322]"
                >
                  <p className="font-bold">{sl.name}</p>
                  <div className="mt-2 space-y-2">
                    {sl.items.length === 0 ? (
                      <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                        No athletes shortlisted yet.
                      </p>
                    ) : (
                      sl.items.map((item) => (
                        <div key={item._id} className="flex items-center justify-between text-xs">
                          <Link
                            to={`/athletes/${item.athleteId?._id}`}
                            className="font-medium text-[#3B82F6] hover:underline"
                          >
                            {item.athleteId?.fullName}
                          </Link>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={async () => {
                              await api.delete(`/shortlists/${sl._id}/items/${item._id}`);
                              await qc.invalidateQueries({ queryKey: ["shortlists"] });
                            }}
                          >
                            Remove
                          </Button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )
            )}
          </div>
        </Card>
      </PageTransition>
    </DashboardLayout>
  );
}

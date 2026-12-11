import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  PageTransition,
  SportIcon,
  VerificationBadge,
  inputClassName,
} from "@/components/ui/Primitives";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { api, extractApiError } from "@/services/api";
import type { PerformanceRecord, SportId } from "@/types";

const SPORTS: SportId[] = ["cricket", "football", "basketball", "athletics"];

export function PerformanceEntryPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const initialSportParam = params.get("sport");
  const initialSport: SportId = SPORTS.includes(initialSportParam as SportId)
    ? (initialSportParam as SportId)
    : "cricket";

  const [sport, setSport] = useState<SportId>(initialSport);
  const [position, setPosition] = useState("");
  const [competitionName, setCompetitionName] = useState("");
  const [competitionLevel, setCompetitionLevel] = useState("district");
  const [location, setLocation] = useState("");
  const [performedAt, setPerformedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [metricValues, setMetricValues] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const schemasQuery = useQuery({
    queryKey: ["schemas"],
    queryFn: async () => (await api.get("/schemas")).data.data,
  });

  const meQuery = useQuery({
    queryKey: ["athlete-me"],
    queryFn: async () => (await api.get("/athletes/me")).data.data,
  });

  useEffect(() => {
    const p = params.get("sport");
    if (p && SPORTS.includes(p as SportId) && p !== sport) {
      setSport(p as SportId);
      setMetricValues({});
    }
  }, [params, sport]);

  const sportConfig = schemasQuery.data?.sportSchemas?.sports?.[sport];
  const positions: Array<{ id: string; label: string }> = useMemo(
    () => sportConfig?.positions ?? [],
    [sportConfig]
  );

  useEffect(() => {
    if (positions.length && (!position || !positions.some((p) => p.id === position))) {
      setPosition(positions[0].id);
    }
  }, [positions, position]);

  const applicableFields = useMemo(() => {
    const metrics = (sportConfig?.metrics as Array<Record<string, unknown>>) ?? [];
    return metrics.filter((m) => {
      if (m.derived) return false;
      const appPos = (m.applicablePositions as string[]) ?? ["all"];
      return appPos.includes("all") || appPos.includes(position);
    });
  }, [sportConfig, position]);

  const records: PerformanceRecord[] = useMemo(
    () =>
      (meQuery.data?.records ?? []).filter((r: PerformanceRecord) => r.sport === sport),
    [meQuery.data, sport]
  );

  // Live deterministic derived statistics preview (server recomputes identically on save)
  const derivedPreview = useMemo(() => {
    const num = (k: string) => {
      const v = Number(metricValues[k]);
      return metricValues[k] !== undefined && metricValues[k] !== "" && Number.isFinite(v)
        ? v
        : null;
    };

    if (sport === "cricket") {
      const runs = num("runs");
      const dismissals = num("times_dismissed");
      const ballsFaced = num("balls_faced");
      const deliveries = num("legal_deliveries");
      const runsConceded = num("runs_conceded");
      const wickets = num("wickets");

      const batAvg =
        runs !== null && dismissals !== null && dismissals > 0
          ? (runs / dismissals).toFixed(2)
          : "Unavailable";
      const batSr =
        runs !== null && ballsFaced !== null && ballsFaced > 0
          ? ((runs / ballsFaced) * 100).toFixed(2)
          : "Unavailable";
      const overs =
        deliveries !== null && deliveries >= 0
          ? `${Math.floor(deliveries / 6)}.${deliveries % 6} (${(deliveries / 6).toFixed(2)} ov)`
          : "Unavailable";
      const econ =
        runsConceded !== null && deliveries !== null && deliveries > 0
          ? (runsConceded / (deliveries / 6)).toFixed(2)
          : "Unavailable";
      const bowlAvg =
        runsConceded !== null && wickets !== null && wickets > 0
          ? (runsConceded / wickets).toFixed(2)
          : "Unavailable";
      return [
        { label: "Batting Average", value: batAvg },
        { label: "Batting Strike Rate", value: batSr },
        { label: "Legal Overs (6-ball)", value: overs },
        { label: "Bowling Economy / Avg", value: `${econ} / ${bowlAvg}` },
      ];
    }

    if (sport === "football") {
      const mins = num("minutes_played");
      const goals = num("goals");
      const assists = num("assists");
      const passesComp = num("passes_completed");
      const passesAtt = num("passes_attempted");
      const shots = num("shots");
      const shotsTarget = num("shots_on_target");

      return [
        {
          label: "Passing Accuracy",
          value:
            passesComp !== null && passesAtt !== null && passesAtt > 0
              ? `${((passesComp / passesAtt) * 100).toFixed(1)}%`
              : "Unavailable",
        },
        {
          label: "Goals / 90 mins",
          value:
            goals !== null && mins !== null && mins > 0
              ? (goals / (mins / 90)).toFixed(2)
              : "Unavailable",
        },
        {
          label: "Assists / 90 mins",
          value:
            assists !== null && mins !== null && mins > 0
              ? (assists / (mins / 90)).toFixed(2)
              : "Unavailable",
        },
        {
          label: "Shot Target Rate",
          value:
            shotsTarget !== null && shots !== null && shots > 0
              ? `${((shotsTarget / shots) * 100).toFixed(1)}%`
              : "Unavailable",
        },
      ];
    }

    if (sport === "basketball") {
      const pts = num("points");
      const ast = num("assists");
      const reb = num("rebounds");
      const tov = num("turnovers");
      const fga = num("field_goals_attempted");
      const fgm = num("field_goals_made");
      const tpa = num("three_pointers_attempted");
      const tpm = num("three_pointers_made");

      return [
        {
          label: "Field Goal %",
          value: fgm !== null && fga !== null && fga > 0 ? `${((fgm / fga) * 100).toFixed(1)}%` : "Unavailable",
        },
        {
          label: "3-Point %",
          value: tpm !== null && tpa !== null && tpa > 0 ? `${((tpm / tpa) * 100).toFixed(1)}%` : "Unavailable",
        },
        {
          label: "AST / TOV Ratio",
          value: ast !== null && tov !== null && tov > 0 ? (ast / tov).toFixed(2) : "Unavailable",
        },
        {
          label: "Combined P+R+A",
          value:
            pts !== null || reb !== null || ast !== null
              ? String((pts ?? 0) + (reb ?? 0) + (ast ?? 0))
              : "Unavailable",
        },
      ];
    }

    // Athletics
    const timeSec = num("completion_time");
    const distM = num("distance");
    const priorTimes = records
      .map((r) => Number(r.metrics?.completion_time))
      .filter((v) => Number.isFinite(v) && v > 0);
    const priorDist = records
      .map((r) => Number(r.metrics?.distance))
      .filter((v) => Number.isFinite(v) && v > 0);

    const pbTime = priorTimes.length ? Math.min(...priorTimes) : null;
    const pbDist = priorDist.length ? Math.max(...priorDist) : null;

    let deltaLabel = "First event entry";
    if (timeSec !== null && pbTime !== null) {
      const impPct = ((pbTime - timeSec) / pbTime) * 100;
      deltaLabel = `${impPct >= 0 ? "+" : ""}${impPct.toFixed(2)}% vs PB (${pbTime}s)`;
    } else if (distM !== null && pbDist !== null) {
      const impPct = ((distM - pbDist) / pbDist) * 100;
      deltaLabel = `${impPct >= 0 ? "+" : ""}${impPct.toFixed(2)}% vs PB (${pbDist}m)`;
    }

    return [
      { label: "Event / Timing", value: timeSec !== null ? `${timeSec} sec` : distM !== null ? `${distM} m` : "Unavailable" },
      { label: "Current Personal Best", value: pbTime !== null ? `${pbTime} sec` : pbDist !== null ? `${pbDist} m` : "Unavailable" },
      { label: "Comparison vs PB", value: deltaLabel },
      { label: "Scoring Direction", value: timeSec !== null ? "Lower time is better" : "Higher distance is better" },
    ];
  }, [sport, metricValues, records]);

  const handleSportTab = (s: SportId) => {
    setSport(s);
    setMetricValues({});
    setParams({ sport: s });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      const parsedMetrics: Record<string, unknown> = {};
      for (const field of applicableFields) {
        const key = String(field.key);
        const raw = metricValues[key];
        if (raw === undefined || raw === "") continue;
        parsedMetrics[key] = field.dataType === "string" ? raw : Number(raw);
      }
      const idempotencyKey =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;
      const res = await api.post(
        "/performance",
        {
          sport,
          position,
          performedAt: new Date(performedAt).toISOString(),
          competitionName,
          competitionLevel,
          location,
          metrics: parsedMetrics,
        },
        { headers: { "Idempotency-Key": idempotencyKey } }
      );
      const flags = res.data.data.anomalyFlags ?? [];
      setSuccess(
        flags.length > 0
          ? `Saved with review flag(s): ${flags.map((f: { message: string }) => f.message).join("; ")}`
          : "Performance record validated and saved!"
      );
      setMetricValues({});
      setCompetitionName("");
      await qc.invalidateQueries({ queryKey: ["athlete-me"] });
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout>
      <PageTransition className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold capitalize">
              {sport} performance entry
            </h1>
            <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
              Versioned {sport} schema with live unit validation and zero-denominator protection.
            </p>
          </div>
          <Link to="/performance">
            <Button variant="outline">
              Performance history <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>

        {/* Sport Selector Strip */}
        <div className="flex flex-wrap gap-2">
          {SPORTS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => handleSportTab(s)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold capitalize transition ${
                sport === s
                  ? "border-[#087E59] bg-[#087E59] text-white dark:border-[#44E6B3] dark:bg-[#44E6B3] dark:text-[#0B1322]"
                  : "border-[#CBD5E1] bg-white text-[#15283B] hover:border-[#087E59] dark:border-[#2C4057] dark:bg-[#142235] dark:text-[#EAF1FA] dark:hover:border-[#44E6B3]"
              }`}
            >
              <SportIcon sport={s} className="h-4 w-4" />
              {s}
            </button>
          ))}
        </div>

        {error && <AlertBanner type="error" message={error} />}
        {success && <AlertBanner type="success" message={success} />}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Form Card */}
          <Card className="lg:col-span-8">
            <h2 className="mb-4 font-display text-lg font-bold">New performance record</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium">Position / Event</label>
                  <select
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    className={inputClassName}
                  >
                    {positions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium">Date of performance</label>
                  <input
                    type="date"
                    required
                    value={performedAt}
                    onChange={(e) => setPerformedAt(e.target.value)}
                    className={inputClassName}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-sm font-medium">Competition / Match</label>
                  <input
                    required
                    value={competitionName}
                    onChange={(e) => setCompetitionName(e.target.value)}
                    placeholder="e.g. State Qualifier"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium">Level</label>
                  <select
                    value={competitionLevel}
                    onChange={(e) => setCompetitionLevel(e.target.value)}
                    className={inputClassName}
                  >
                    <option value="practice">Practice / Trial</option>
                    <option value="school_college">School / College</option>
                    <option value="district">District</option>
                    <option value="state">State</option>
                    <option value="national">National</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium">Location</label>
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="City, State"
                    className={inputClassName}
                  />
                </div>
              </div>

              <div className="border-t border-[#CBD5E1] pt-4 dark:border-[#2C4057]">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#A4B7CE]">
                  {sport} ({position}) schema fields
                </p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {applicableFields.map((field) => {
                    const key = String(field.key);
                    return (
                      <div key={key}>
                        <label htmlFor={`metric-${key}`} className="block text-xs font-medium">
                          {String(field.label)} {field.unit ? `(${String(field.unit)})` : ""}
                          {field.required ? " *" : ""}
                        </label>
                        {field.dataType === "string" ? (
                          <input
                            id={`metric-${key}`}
                            value={metricValues[key] ?? ""}
                            onChange={(e) =>
                              setMetricValues((prev) => ({ ...prev, [key]: e.target.value }))
                            }
                            placeholder="electronic_fat"
                            className={inputClassName}
                          />
                        ) : (
                          <input
                            id={`metric-${key}`}
                            type="number"
                            step={field.dataType === "integer" ? "1" : "0.01"}
                            required={Boolean(field.required)}
                            value={metricValues[key] ?? ""}
                            onChange={(e) =>
                              setMetricValues((prev) => ({ ...prev, [key]: e.target.value }))
                            }
                            className={inputClassName}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <Button type="submit" disabled={submitting}>
                  <CheckCircle2 className="h-4 w-4" />
                  {submitting ? "Validating & saving..." : "Save record"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate("/evidence")}
                >
                  Attach evidence
                </Button>
              </div>
            </form>
          </Card>

          {/* Right Derived Statistics + Recent Records */}
          <div className="space-y-4 lg:col-span-4">
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold">Derived statistics</h2>
                <Badge tone="emerald">Live check</Badge>
              </div>
              <div className="space-y-2">
                {derivedPreview.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs dark:border-[#2C4057] dark:bg-[#0B1322]"
                  >
                    <span className="text-[#64748B] dark:text-[#A4B7CE]">{item.label}</span>
                    <span className="font-semibold text-[#15283B] dark:text-[#EAF1FA]">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[#64748B] dark:text-[#A4B7CE]">
                Zero denominators display Unavailable rather than Infinity or NaN.
              </p>
            </Card>

            <Card className="space-y-3">
              <h2 className="font-display text-base font-bold">
                Recent {sport} records ({records.length})
              </h2>
              {records.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                  No saved {sport} records yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {records.slice(0, 4).map((r) => (
                    <div
                      key={r._id}
                      className="flex items-center justify-between rounded-xl border border-[#CBD5E1] p-2.5 text-xs dark:border-[#2C4057] dark:bg-[#0B1322]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{r.competitionName}</p>
                        <p className="text-[#64748B] dark:text-[#A4B7CE]">
                          {r.position} • {new Date(r.performedAt).toLocaleDateString()}
                        </p>
                      </div>
                      <VerificationBadge
                        category={r.verificationCategory}
                        status={r.verificationStatus}
                      />
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </PageTransition>
    </DashboardLayout>
  );
}

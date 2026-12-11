import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Circle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  PageTransition,
  ProgressBar,
  inputClassName,
} from "@/components/ui/Primitives";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { api, extractApiError } from "@/services/api";
import type { SportId } from "@/types";

const STEPS = [
  "Personal Information",
  "Sports Selection",
  "Playing Role / Event",
  "Experience & Level",
  "Initial Performance",
  "Achievements & Evidence",
  "Visibility & Consent",
  "Preview & Finish",
];

const STAGE_CHIPS = [
  { code: "01", label: "Identity", stepRange: [1] },
  { code: "02", label: "Sports", stepRange: [2] },
  { code: "03", label: "Role / event", stepRange: [3] },
  { code: "04", label: "Experience", stepRange: [4, 5, 6] },
  { code: "05", label: "Privacy", stepRange: [7, 8] },
];

export function OnboardingPage() {
  const { refreshMe } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [error, setError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  const [fullName, setFullName] = useState("");
  const [ageGroup, setAgeGroup] = useState("18-21");
  const [state, setState] = useState("");
  const [district, setDistrict] = useState("");
  const [city, setCity] = useState("");
  const [institution, setInstitution] = useState("");
  const [sports, setSports] = useState<SportId[]>(["athletics"]);
  const [rolesBySport, setRolesBySport] = useState<Record<string, string>>({ athletics: "100m" });
  const [experienceYears, setExperienceYears] = useState(2);
  const [competitionLevel, setCompetitionLevel] = useState("district");
  const [bio, setBio] = useState("");
  const [visibility, setVisibility] = useState<"public_summary" | "professionals_only" | "private">(
    "professionals_only"
  );
  const [availabilityForTrials, setAvailabilityForTrials] = useState(true);
  const [achTitle, setAchTitle] = useState("");

  const meQuery = useQuery({
    queryKey: ["athlete-me"],
    queryFn: async () => (await api.get("/athletes/me")).data.data,
  });

  const schemasQuery = useQuery({
    queryKey: ["schemas"],
    queryFn: async () => (await api.get("/schemas")).data.data,
  });

  useEffect(() => {
    const p = meQuery.data?.profile;
    if (p) {
      setFullName(p.fullName ?? "");
      setAgeGroup(p.ageGroup ?? "18-21");
      setState(p.state ?? "");
      setDistrict(p.district ?? "");
      setCity(p.city ?? "");
      setInstitution(p.institution ?? "");
      if (p.sports?.length) setSports(p.sports);
      if (p.rolesBySport && Object.keys(p.rolesBySport).length) setRolesBySport(p.rolesBySport);
      setExperienceYears(p.experienceYears ?? 0);
      setCompetitionLevel(p.competitionLevel ?? "grassroots");
      setBio(p.bio ?? "");
      setVisibility(p.visibility ?? "professionals_only");
      setAvailabilityForTrials(p.availabilityForTrials ?? true);
      setStep(p.onboardingStep ?? 1);
    }
  }, [meQuery.data]);

  const checklist = useMemo(
    () => [
      { label: "Full name & region", done: Boolean(fullName.trim() && state.trim()) },
      { label: "Sports & event role", done: sports.length > 0 && Boolean(rolesBySport[sports[0]]) },
      { label: "Experience & competition level", done: Boolean(competitionLevel) },
      { label: "Profile visibility & trial status", done: Boolean(visibility) },
    ],
    [fullName, state, sports, rolesBySport, competitionLevel, visibility]
  );

  const completionPct = Math.round(
    (checklist.filter((c) => c.done).length / checklist.length) * 100
  );

  const saveProgress = async (nextStep: number, completed = false) => {
    setError("");
    setSavedMsg("");
    try {
      await api.patch("/athletes/me", {
        fullName,
        ageGroup,
        state,
        district,
        city,
        institution,
        sports,
        primarySport: sports[0],
        rolesBySport,
        experienceYears: Number(experienceYears),
        competitionLevel,
        bio,
        visibility,
        availabilityForTrials,
        onboardingStep: nextStep,
        onboardingCompleted: completed,
      });
      await refreshMe();
      if (completed) {
        navigate("/athlete/dashboard");
      } else {
        setStep(nextStep);
        setSavedMsg(`Progress saved (Step ${nextStep} of 8)`);
      }
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const toggleSport = (id: SportId) => {
    setSports((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((s) => s !== id) : prev) : [...prev, id]
    );
  };

  const sportSchemas = schemasQuery.data?.sportSchemas?.sports ?? {};

  return (
    <DashboardLayout>
      <PageTransition className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge tone="emerald">Step {step} of 8</Badge>
            <h1 className="mt-2 font-display text-2xl font-bold">Athlete Onboarding</h1>
            <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
              Your progress persists automatically so you can resume anytime.
            </p>
          </div>
          <div className="w-44">
            <div className="mb-1 flex justify-between text-xs text-[#64748B] dark:text-[#A4B7CE]">
              <span>Completion</span>
              <span>{completionPct}%</span>
            </div>
            <ProgressBar value={completionPct} />
          </div>
        </div>

        {/* Blueprint 5-stage visual chips */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {STAGE_CHIPS.map((stage) => {
            const active = stage.stepRange.includes(step);
            const passed = Math.max(...stage.stepRange) < step;
            return (
              <button
                key={stage.code}
                type="button"
                onClick={() => setStep(stage.stepRange[0])}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  active
                    ? "border-[#087E59] bg-emerald-50 text-[#087E59] dark:border-[#44E6B3] dark:bg-[#44E6B3]/15 dark:text-[#44E6B3]"
                    : passed
                      ? "border-emerald-300/60 bg-white dark:border-[#2C4057] dark:bg-[#142235]"
                      : "border-[#CBD5E1] bg-white dark:border-[#2C4057] dark:bg-[#142235]"
                }`}
              >
                <p className="text-[11px] font-bold">{stage.code}</p>
                <p className="text-xs font-semibold">{stage.label}</p>
              </button>
            );
          })}
        </div>

        {error && <AlertBanner type="error" message={error} />}
        {savedMsg && <AlertBanner type="success" message={savedMsg} />}

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="space-y-4 lg:col-span-8">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">{STEPS[step - 1]}</h2>
              <div className="flex gap-1">
                {STEPS.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    aria-label={`Jump to step ${idx + 1}`}
                    onClick={() => setStep(idx + 1)}
                    className={`h-2 w-5 rounded-full ${
                      step === idx + 1
                        ? "bg-[#087E59] dark:bg-[#44E6B3]"
                        : idx + 1 < step
                          ? "bg-emerald-300 dark:bg-[#44E6B3]/40"
                          : "bg-slate-300 dark:bg-[#2C4057]"
                    }`}
                  />
                ))}
              </div>
            </div>

            {step === 1 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium">Full Name</label>
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className={inputClassName}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium">Age Group</label>
                  <select
                    value={ageGroup}
                    onChange={(e) => setAgeGroup(e.target.value)}
                    className={inputClassName}
                  >
                    <option value="18-21">18–21</option>
                    <option value="22-25">22–25</option>
                    <option value="26-30">26–30</option>
                    <option value="31+">31+</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium">State</label>
                  <input
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="e.g. Odisha"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium">District</label>
                  <input
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="e.g. Angul"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium">City / Village</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Sarang"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium">
                    School / College / Academy (Optional)
                  </label>
                  <input
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    className={inputClassName}
                  />
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {(["cricket", "football", "basketball", "athletics"] as SportId[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => toggleSport(s)}
                    className={`rounded-xl border p-4 text-left capitalize transition ${
                      sports.includes(s)
                        ? "border-[#087E59] bg-emerald-50 dark:border-[#44E6B3] dark:bg-[#44E6B3]/15"
                        : "border-[#CBD5E1] dark:border-[#2C4057]"
                    }`}
                  >
                    <p className="font-bold">{s}</p>
                    <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                      {sports.includes(s) ? "Selected" : "Click to add sport"}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                {sports.map((s) => {
                  const positions =
                    (sportSchemas[s]?.positions as Array<{ id: string; label: string }>) ?? [];
                  return (
                    <div key={s}>
                      <label className="block text-sm font-medium capitalize">
                        Primary Role / Event for {s}
                      </label>
                      <select
                        value={rolesBySport[s] ?? positions[0]?.id ?? ""}
                        onChange={(e) =>
                          setRolesBySport((prev) => ({ ...prev, [s]: e.target.value }))
                        }
                        className={inputClassName}
                      >
                        {positions.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium">Years of Experience</label>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(Number(e.target.value))}
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium">Highest Competition Level</label>
                    <select
                      value={competitionLevel}
                      onChange={(e) => setCompetitionLevel(e.target.value)}
                      className={inputClassName}
                    >
                      <option value="grassroots">Grassroots / Local</option>
                      <option value="school_college">School / College</option>
                      <option value="district">District</option>
                      <option value="state">State</option>
                      <option value="national">National</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium">Athletic Biography</label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Describe your playing style, strengths, and goals..."
                    className={inputClassName}
                  />
                </div>
              </div>
            )}

            {step === 5 && (
              <div className="space-y-3 text-sm text-[#64748B] dark:text-[#A4B7CE]">
                <p>
                  Log sport-specific trial or match records now or anytime under{" "}
                  <strong>New record</strong> for {sports.join(", ")}.
                </p>
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => navigate(`/performance/new?sport=${sports[0] ?? "athletics"}`)}
                >
                  Open Sport Performance Form
                </Button>
              </div>
            )}

            {step === 6 && (
              <div className="space-y-3">
                <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">
                  Optionally record a milestone achievement now, or attach certificates under Evidence.
                </p>
                <input
                  placeholder="e.g. Inter-College 100m Bronze Medal"
                  value={achTitle}
                  onChange={(e) => setAchTitle(e.target.value)}
                  className={inputClassName}
                />
                {achTitle && (
                  <Button
                    size="sm"
                    type="button"
                    onClick={async () => {
                      await api.post("/athletes/me/achievements", {
                        title: achTitle,
                        sport: sports[0],
                        competitionName: "Onboarding Entry",
                        level: competitionLevel,
                        achievedAt: new Date().toISOString(),
                      });
                      setAchTitle("");
                      setSavedMsg("Achievement saved!");
                    }}
                  >
                    Save Achievement
                  </Button>
                )}
              </div>
            )}

            {step === 7 && (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium">Profile Visibility</label>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as typeof visibility)}
                    className={inputClassName}
                  >
                    <option value="professionals_only">
                      Verified Coaches, Scouts & Academies Only (Recommended)
                    </option>
                    <option value="public_summary">Public Summary Directory</option>
                    <option value="private">Private (Only Me)</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={availabilityForTrials}
                    onChange={(e) => setAvailabilityForTrials(e.target.checked)}
                  />
                  <span>Available for selection trials and scouting invitations</span>
                </label>
              </div>
            )}

            {step === 8 && (
              <div className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm dark:bg-[#0B1322]">
                <p>
                  <strong>Name:</strong> {fullName}
                </p>
                <p>
                  <strong>Location:</strong> {[city, district, state].filter(Boolean).join(", ") || "Not set"}
                </p>
                <p>
                  <strong>Sports & Roles:</strong>{" "}
                  {sports.map((s) => `${s} (${rolesBySport[s] ?? "-"})`).join(", ")}
                </p>
                <p>
                  <strong>Level:</strong> {competitionLevel} ({experienceYears} yrs)
                </p>
                <p>
                  <strong>Visibility:</strong> {visibility.replace("_", " ")}
                </p>
              </div>
            )}

            <div className="flex justify-between pt-4">
              <Button
                variant="outline"
                type="button"
                disabled={step <= 1}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
              >
                Previous
              </Button>
              {step < 8 ? (
                <Button type="button" onClick={() => saveProgress(step + 1, false)}>
                  Save & Continue
                </Button>
              ) : (
                <Button type="button" onClick={() => saveProgress(8, true)}>
                  Complete Onboarding
                </Button>
              )}
            </div>
          </Card>

          {/* Right Blueprint Profile Checklist */}
          <Card className="space-y-4 lg:col-span-4">
            <h2 className="font-display text-base font-bold">Profile checklist</h2>
            <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
              Complete every core section to maximize professional discovery visibility.
            </p>
            <div className="space-y-2.5">
              {checklist.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-xs dark:border-[#2C4057] dark:bg-[#0B1322]"
                >
                  <span>{item.label}</span>
                  {item.done ? (
                    <CheckCircle2 className="h-4 w-4 text-[#087E59] dark:text-[#44E6B3]" />
                  ) : (
                    <Circle className="h-4 w-4 text-[#64748B] dark:text-[#A4B7CE]" />
                  )}
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-[#CBD5E1] p-3 text-xs text-[#64748B] dark:border-[#2C4057] dark:text-[#A4B7CE]">
              Private contact details and raw DOB are never shown publicly by default.
            </div>
          </Card>
        </div>
      </PageTransition>
    </DashboardLayout>
  );
}

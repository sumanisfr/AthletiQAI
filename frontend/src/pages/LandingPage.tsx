import { useState } from "react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Compass,
  FileText,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { AthleteRunnerGraphic } from "@/components/AthleteRunnerGraphic";
import { Badge, Button, Card, PageTransition, SportIcon } from "@/components/ui/Primitives";
import { useTheme } from "@/hooks/useTheme";

const SPORTS_CARDS = [
  {
    id: "cricket",
    name: "Cricket",
    roles: "Batsman • Bowler • All-rounder • Wicketkeeper",
    summary:
      "Tracks batting average, strike rate, integer legal deliveries (6-ball overs), economy, fielding dismissals, and role-weighted evaluation.",
  },
  {
    id: "football",
    name: "Football",
    roles: "Goalkeeper • Defender • Midfielder • Forward",
    summary:
      "Per-90 normalization for goals, assists, tackles, interceptions, saves, passing accuracy, and position-fair scoring templates.",
  },
  {
    id: "basketball",
    name: "Basketball",
    roles: "PG • SG • SF • PF • Center",
    summary:
      "True shooting efficiency, per-36 scoring/rebounding/playmaking, shot-attempt validation, and defensive/agility indicators.",
  },
  {
    id: "athletics",
    name: "Athletics",
    roles: "100m–10000m Track • Jumps • Throws",
    summary:
      "Event-specific scales in seconds or meters, lower-is-better timing benchmarks, plus OpenCV running-form motion cadence analysis.",
  },
];

const WORKFLOW_STRIP = [
  { num: "01", title: "Create profile" },
  { num: "02", title: "Add evidence" },
  { num: "03", title: "Analyze" },
  { num: "04", title: "Connect" },
];

const HOW_IT_WORKS = [
  "Register and create a role-specific profile",
  "Upload sport-specific performance records and videos",
  "Submit certificates and evidence for provenance verification",
  "Receive deterministic, sport-specific AI analysis",
  "Generate an explainable PDF scouting report",
  "Connect securely with verified coaches, scouts, and academies",
];

const FAQS = [
  {
    q: "Does AthletiQ AI replace coaches or human scouts?",
    a: "No. AthletiQ AI is strictly a decision-support system. Every score displays exact metric contributions, data confidence, limitations, and an explicit human-judgment disclaimer.",
  },
  {
    q: "Are grassroots or unverified athletes penalized in ability scores?",
    a: "No. Evidence verification and data confidence are tracked independently so athletes without expensive equipment or institutional connections do not lose raw ability points.",
  },
  {
    q: "How are cricket overs and athletics timings calculated?",
    a: "Cricket stores integer legal deliveries (29 deliveries = 4 overs and 5 balls, 4.833 overs, never decimal 4.5). Athletics timings are lower-is-better and compared strictly within the same event.",
  },
  {
    q: "Can athletes control who views their profile and files?",
    a: "Yes. Athletes choose between Public Summary, Professionals Only, or Private visibility, hide sensitive contact fields, and can revoke document sharing anytime.",
  },
];

export function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-[#EAF0F6] text-[#15283B] dark:bg-[#0B1322] dark:text-[#EAF1FA]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#CBD5E1] bg-white/95 backdrop-blur dark:border-[#2C4057] dark:bg-[#0B1322]/95">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 font-display text-lg font-extrabold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#087E59] text-xs font-extrabold text-white dark:bg-[#44E6B3] dark:text-[#0B1322]">
              AQ
            </span>
            <span>AthletiQ AI</span>
          </Link>

          <nav
            aria-label="Landing navigation"
            className="hidden items-center gap-6 text-sm font-medium text-[#64748B] md:flex dark:text-[#A4B7CE]"
          >
            <a href="#home" className="hover:text-[#087E59] dark:hover:text-[#44E6B3]">
              Home
            </a>
            <a href="#sports" className="hover:text-[#087E59] dark:hover:text-[#44E6B3]">
              Sports
            </a>
            <a href="#how-it-works" className="hover:text-[#087E59] dark:hover:text-[#44E6B3]">
              How It Works
            </a>
            <a href="#features" className="hover:text-[#087E59] dark:hover:text-[#44E6B3]">
              Features
            </a>
            <a href="#about" className="hover:text-[#087E59] dark:hover:text-[#44E6B3]">
              About
            </a>
            <Link to="/methodology" className="hover:text-[#087E59] dark:hover:text-[#44E6B3]">
              Methodology
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              onClick={toggleTheme}
              className="rounded-lg p-2 text-[#64748B] hover:bg-slate-200 dark:text-[#A4B7CE] dark:hover:bg-[#142235]"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link to="/login">
              <Button variant="ghost" size="sm">
                Login
              </Button>
            </Link>
            <Link to="/register">
              <Button size="sm">Get Started</Button>
            </Link>
          </div>
        </div>
      </header>

      <PageTransition>
        {/* Hero Section */}
        <section id="home" className="border-b border-[#CBD5E1] dark:border-[#2C4057]">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
            <div className="space-y-5 lg:col-span-6">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#087E59] dark:text-[#44E6B3]">
                A fairer chance to be seen
              </p>
              <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl lg:leading-[1.08]">
                Every athlete deserves to be discovered.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-[#64748B] dark:text-[#A4B7CE]">
                Analyze performance across Cricket, Football, Basketball, and Athletics with
                transparent scores, verified evidence, and direct access to coaches and scouts.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link to="/register?role=athlete">
                  <Button size="lg">
                    Create profile
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/login">
                  <Button variant="outline" size="lg">
                    Explore talent
                  </Button>
                </Link>
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                Decision-support platform built for transparent evaluation — AI assists professionals
                and never replaces human judgment.
              </p>
            </div>

            <div className="space-y-2 lg:col-span-6">
              <AthleteRunnerGraphic badgeTop="PERFORMANCE" badgeMain="Evidence first" />
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#64748B] dark:text-[#A4B7CE]">
                <span>Illustrative athlete analytics preview • Synthetic telemetry</span>
                <Badge tone="emerald">4 Sports • 5 Roles • Explainable Baseline</Badge>
              </div>
            </div>
          </div>

          {/* Four sports. One platform. */}
          <div id="sports" className="mx-auto max-w-7xl px-4 pb-12 sm:px-6">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <h2 className="font-display text-xl font-bold">Four sports. One platform.</h2>
              <span className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                Versioned role, position, and event schemas
              </span>
            </div>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {SPORTS_CARDS.map((sport) => (
                <Link key={sport.id} to={`/sports/${sport.id}`} className="group">
                  <Card className="h-full transition-all group-hover:border-[#087E59] dark:group-hover:border-[#44E6B3]">
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-[#087E59] dark:bg-[#0B1322] dark:text-[#44E6B3]">
                        <SportIcon sport={sport.id} className="h-5 w-5" />
                      </span>
                      <ArrowRight className="h-4 w-4 text-[#64748B] transition-transform group-hover:translate-x-0.5 dark:text-[#A4B7CE]" />
                    </div>
                    <h3 className="mt-4 font-display text-lg font-bold">{sport.name}</h3>
                    <p className="mt-1 text-xs font-medium text-[#087E59] dark:text-[#44E6B3]">
                      {sport.roles}
                    </p>
                    <p className="mt-2 hidden text-xs leading-relaxed text-[#64748B] sm:block dark:text-[#A4B7CE]">
                      {sport.summary}
                    </p>
                  </Card>
                </Link>
              ))}
            </div>

            {/* Horizontal 4-step strip */}
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {WORKFLOW_STRIP.map((step) => (
                <div
                  key={step.num}
                  className="flex items-center gap-3 rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 dark:border-[#2C4057] dark:bg-[#142235]"
                >
                  <span className="text-xs font-extrabold text-[#087E59] dark:text-[#44E6B3]">
                    {step.num}
                  </span>
                  <span className="text-sm font-semibold">{step.title}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <div className="grid gap-8 lg:grid-cols-2">
            <div>
              <h2 className="font-display text-3xl font-bold">How AthletiQ AI works</h2>
              <p className="mt-2 text-sm text-[#64748B] dark:text-[#A4B7CE]">
                Six structured stages from athlete onboarding to evidence-backed scouting discovery.
              </p>
              <div className="mt-6 space-y-3">
                {HOW_IT_WORKS.map((step, idx) => (
                  <div
                    key={step}
                    className="flex items-center gap-3 rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 dark:border-[#2C4057] dark:bg-[#142235]"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#087E59] text-xs font-bold text-white dark:bg-[#44E6B3] dark:text-[#0B1322]">
                      {idx + 1}
                    </span>
                    <span className="text-sm font-medium">{step}</span>
                  </div>
                ))}
              </div>
            </div>

            <div id="features" className="space-y-4">
              <h2 className="font-display text-3xl font-bold">
                Built for transparency & grassroots fairness
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Card>
                  <Sparkles className="h-5 w-5 text-[#087E59] dark:text-[#44E6B3]" />
                  <h3 className="mt-2 font-semibold">Exact Metric Contributions</h3>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-[#A4B7CE]">
                    Deterministic weighted scoring breaks down every score point with benchmark
                    provenance and missing-metric guards.
                  </p>
                </Card>
                <Card>
                  <ShieldCheck className="h-5 w-5 text-[#3B82F6]" />
                  <h3 className="mt-2 font-semibold">5 Verification Provenance Tiers</h3>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-[#A4B7CE]">
                    Self-reported, Coach, Academy, Tournament, and Admin verification tracked with
                    SHA-256 duplicate checks and audit events.
                  </p>
                </Card>
                <Card>
                  <Compass className="h-5 w-5 text-[#F59E0B]" />
                  <h3 className="mt-2 font-semibold">Emerging Talent Discovery</h3>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-[#A4B7CE]">
                    Highlights improving athletes with limited exposure separately from institutional
                    connections or popularity.
                  </p>
                </Card>
                <Card>
                  <FileText className="h-5 w-5 text-[#087E59] dark:text-[#44E6B3]" />
                  <h3 className="mt-2 font-semibold">Scouting Reports & Pose Lab</h3>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-[#A4B7CE]">
                    Downloadable PDF evaluation snapshots paired with OpenCV athletics running-form
                    pose analysis and uncalibrated limits.
                  </p>
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* Benefits + FAQ */}
        <section className="border-t border-[#CBD5E1] py-14 dark:border-[#2C4057]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <Badge tone="emerald">For Athletes</Badge>
                <h3 className="mt-3 font-display text-xl font-bold">
                  Showcase verified evidence, regardless of city or budget
                </h3>
                <ul className="mt-3 space-y-2 text-sm text-[#64748B] dark:text-[#A4B7CE]">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#087E59] dark:text-[#44E6B3]" />
                    Digital portfolio PDF export with privacy-first visibility controls
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#087E59] dark:text-[#44E6B3]" />
                    Actionable AI roadmaps grounded in real metric gaps
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#087E59] dark:text-[#44E6B3]" />
                    Direct applications to verified trials and academy scholarships
                  </li>
                </ul>
              </Card>

              <Card>
                <Badge tone="blue">For Coaches, Scouts & Academies</Badge>
                <h3 className="mt-3 font-display text-xl font-bold">
                  Discover compatible talent using multi-dimensional filters
                </h3>
                <ul className="mt-3 space-y-2 text-sm text-[#64748B] dark:text-[#A4B7CE]">
                  <li className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#3B82F6]" />
                    Side-by-side comparison across compatible roles & events
                  </li>
                  <li className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-[#3B82F6]" />
                    Private scouting notes, shortlists, and trial applicant pipelines
                  </li>
                  <li className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-[#3B82F6]" />
                    Consent-based real-time messaging and safety reporting
                  </li>
                </ul>
              </Card>
            </div>

            <div className="mt-12">
              <h2 className="font-display text-2xl font-bold">Frequently Asked Questions</h2>
              <div className="mt-4 space-y-2">
                {FAQS.map((faq, idx) => (
                  <Card key={faq.q} className="p-0 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                      className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-semibold"
                    >
                      <span>{faq.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 transition-transform ${
                          openFaq === idx ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {openFaq === idx && (
                      <div className="border-t border-[#CBD5E1] px-5 py-3 text-sm text-[#64748B] dark:border-[#2C4057] dark:text-[#A4B7CE]">
                        {faq.a}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            </div>
          </div>
        </section>
      </PageTransition>

      {/* Footer */}
      <footer
        id="about"
        className="border-t border-[#CBD5E1] bg-white py-10 text-sm text-[#64748B] dark:border-[#2C4057] dark:bg-[#142235] dark:text-[#A4B7CE]"
      >
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:grid-cols-3 sm:px-6">
          <div>
            <p className="font-display text-base font-bold text-[#15283B] dark:text-[#EAF1FA]">
              AthletiQ AI
            </p>
            <p className="mt-1 text-xs">
              Discover Talent. Measure Performance. Unlock Potential.
            </p>
            <p className="mt-3 text-xs">
              Indira Gandhi Institute of Technology, Sarang • Dept. of CSEA • B.Tech CSE Group G4 •
              Guide: Dr. Biswanath Sethi
            </p>
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="font-semibold text-[#15283B] dark:text-[#EAF1FA]">Platform</p>
            <Link to="/methodology" className="block hover:underline">
              AI Methodology & Model Card
            </Link>
            <Link to="/sports/cricket" className="block hover:underline">
              Cricket Analytics Schema
            </Link>
            <Link to="/sports/athletics" className="block hover:underline">
              Athletics & Pose Lab
            </Link>
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="font-semibold text-[#15283B] dark:text-[#EAF1FA]">Governance & Legal</p>
            <Link to="/privacy" className="block hover:underline">
              Privacy Policy & Consent Controls
            </Link>
            <Link to="/terms" className="block hover:underline">
              Terms of Use & Disclaimers
            </Link>
            <p>Demo datasets are synthetic and clearly labeled.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

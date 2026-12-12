import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AthleteRunnerGraphic } from "@/components/AthleteRunnerGraphic";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  PageTransition,
  inputClassName,
} from "@/components/ui/Primitives";
import { useAuth } from "@/hooks/useAuth";
import { api, extractApiError } from "@/services/api";

function getDashboardRouteForRole(role: string) {
  if (role === "admin") return "/admin/dashboard";
  if (role === "organization") return "/organization/dashboard";
  if (role === "coach" || role === "scout") return "/scout/dashboard";
  return "/athlete/dashboard";
}

const localDemoAccounts = [
  { role: "athlete", email: "arjun.athlete@demo.athletiq.local", label: "Emerging Athletics Sprinter" },
  { role: "coach", email: "meera.coach@demo.athletiq.local", label: "Verified Athletics & Cricket Coach" },
  { role: "scout", email: "vikram.scout@demo.athletiq.local", label: "Verified Multi-Sport Scout" },
  { role: "organization", email: "kalinga.academy@demo.athletiq.local", label: "Verified Sports Academy" },
  { role: "admin", email: "admin@demo.athletiq.local", label: "Platform Administrator" },
];
const localDemoPassword = "DemoPass@2026!";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRoleHint, setSelectedRoleHint] = useState<
    "athlete" | "coach" | "scout" | "organization"
  >("athlete");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const demoQuery = useQuery({
    queryKey: ["demo-accounts"],
    queryFn: async () => (await api.get("/auth/demo-accounts")).data.data,
  });
  const demoAccounts = demoQuery.data?.enabled
    ? (demoQuery.data.accounts as typeof localDemoAccounts)
    : import.meta.env.DEV
      ? localDemoAccounts
      : [];
  const demoPassword = demoQuery.data?.enabled
    ? demoQuery.data.defaultPassword
    : localDemoPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await login(email, password);
      navigate(getDashboardRouteForRole(user.role));
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#EAF0F6] px-4 py-8 text-[#15283B] dark:bg-[#000000] dark:text-[#EAF1FA] sm:py-12">
      <PageTransition className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/" className="font-display text-xl font-extrabold">
            <span>AthletiQ AI</span>
          </Link>
          <Link
            to="/register"
            className="text-xs font-semibold text-[#56735A] hover:underline dark:text-[#6F9076]"
          >
            Need a new account? Create one
          </Link>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Form Column */}
          <Card className="space-y-6 lg:col-span-6">
            <div>
              <h1 className="font-display text-2xl font-bold">Welcome!</h1>
              <p className="mt-1 text-sm text-[#64748B] dark:text-[#A4B7CE]">
                Sign in with your verified account or select a local demo persona.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && <AlertBanner type="error" message={error} />}
              <div>
                <label htmlFor="login-email" className="block text-sm font-medium">
                  Email Address
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClassName}
                />
              </div>
              <div>
                <label htmlFor="login-password" className="block text-sm font-medium">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${inputClassName} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-[#64748B] hover:text-[#15283B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#56735A] dark:text-[#A4B7CE] dark:hover:text-[#EAF1FA] dark:focus-visible:ring-[#6F9076]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs">
                <Link to="/forgot-password" className="text-[#5D778F] hover:underline">
                  Forgot password?
                </Link>
                <Link
                  to={`/register?role=${selectedRoleHint}`}
                  className="text-[#56735A] hover:underline dark:text-[#6F9076]"
                >
                  Create {selectedRoleHint} account
                </Link>
              </div>
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "Signing in..." : "Sign in"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            {/* Blueprint 4-role switcher */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#A4B7CE]">
                Register as
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(["athlete", "coach", "scout", "organization"] as const).map((roleOption) => (
                  <button
                    key={roleOption}
                    type="button"
                    onClick={() => {
                      setSelectedRoleHint(roleOption);
                      navigate(`/register?role=${roleOption}`);
                    }}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold capitalize transition ${
                      selectedRoleHint === roleOption
                        ? "border-[#56735A] bg-emerald-50 text-[#56735A] dark:border-[#6F9076] dark:bg-[#203828] dark:text-[#EAF1FA]"
                        : "border-[#CBD5E1] hover:border-[#56735A] dark:border-[#2C4057] dark:hover:border-[#6F9076]"
                    }`}
                  >
                    {roleOption}
                  </button>
                ))}
              </div>
            </div>
          </Card>

          {/* Right Blueprint Visual Panel */}
          <div className="space-y-4 lg:col-span-6">
            <Card className="space-y-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#56735A] dark:text-[#6F9076]">
                  Your next chapter
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold">Start with your game.</h2>
                <p className="mt-1 text-sm text-[#64748B] dark:text-[#A4B7CE]">
                  Keep your performance history, evidence provenance, and scouting evaluations in one
                  portable digital profile.
                </p>
              </div>
              <AthleteRunnerGraphic
                compact
                badgeTop="EXPLAINABLE AI"
                badgeMain="Verified records first"
              />
              <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#A4B7CE]">
                <ShieldCheck className="h-4 w-4 text-[#56735A] dark:text-[#6F9076]" />
                <span>
                  Short-lived JWT tokens + rotating HttpOnly refresh sessions. Admins cannot
                  register publicly.
                </span>
              </div>
            </Card>

            {demoAccounts.length > 0 && (
              <Card className="space-y-3 border-emerald-300 dark:border-[#6F9076]/30">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#56735A] dark:text-[#6F9076]">
                    Demo Accounts (Synthetic Showcase)
                  </p>
                  <Badge tone="amber">Demo Mode</Badge>
                </div>
                <p className="text-xs text-[#64748B] dark:text-[#A4B7CE]">
                  Click any persona below to populate sign-in credentials:
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {demoAccounts.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword(demoPassword);
                      }}
                      className="flex items-center justify-between rounded-xl border border-[#CBD5E1] px-3 py-2 text-left text-xs transition hover:border-[#56735A] dark:border-[#2C4057] dark:bg-[#000000] dark:hover:border-[#6F9076]"
                    >
                      <span className="truncate font-medium">{acc.label}</span>
                      <Badge tone="blue">{acc.role}</Badge>
                    </button>
                  ))}
                </div>
              </Card>
            )}
          </div>
        </div>
      </PageTransition>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialRole = params.get("role");

  const [role, setRole] = useState<"athlete" | "coach" | "scout" | "organization">(
    initialRole === "coach" || initialRole === "scout" || initialRole === "organization"
      ? initialRole
      : "athlete"
  );
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("2002-05-15");
  const [organizationName, setOrganizationName] = useState("");
  const [credentials, setCredentials] = useState("");
  const [isAdultConfirmed, setIsAdultConfirmed] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await register({
        role,
        fullName,
        email,
        password,
        dateOfBirth,
        organizationName: role !== "athlete" ? organizationName : undefined,
        credentials: role === "coach" || role === "scout" ? credentials : undefined,
        isAdultConfirmed,
        consentAccepted,
      });
      navigate(user.role === "athlete" ? "/onboarding" : getDashboardRouteForRole(user.role));
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#EAF0F6] px-4 py-8 text-[#15283B] dark:bg-[#000000] dark:text-[#EAF1FA] sm:py-12">
      <PageTransition className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/" className="font-display text-xl font-extrabold">
            <span>AthletiQ AI</span>
          </Link>
          <Link
            to="/login"
            className="text-xs font-semibold text-[#56735A] hover:underline dark:text-[#6F9076]"
          >
            Already registered? Sign in
          </Link>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <div className="mb-4">
              <h1 className="font-display text-2xl font-bold">Create your adult account (18+)</h1>
              <p className="mt-1 text-sm text-[#64748B] dark:text-[#A4B7CE]">
                Choose your role to unlock personalized workflows.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && <AlertBanner type="error" message={error} />}

              <div>
                <label className="block text-sm font-medium">Register as</label>
                <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(["athlete", "coach", "scout", "organization"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold capitalize transition ${
                        role === r
                          ? "border-[#56735A] bg-emerald-50 text-[#56735A] dark:border-[#6F9076] dark:bg-[#203828] dark:text-[#EAF1FA]"
                          : "border-[#CBD5E1] dark:border-[#2C4057]"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-name" className="block text-sm font-medium">
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className={inputClassName}
                  />
                </div>
                <div>
                  <label htmlFor="reg-dob" className="block text-sm font-medium">
                    Date of Birth (18+ required)
                  </label>
                  <input
                    id="reg-dob"
                    type="date"
                    required
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className={inputClassName}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-sm font-medium">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClassName}
                />
              </div>

              <div>
                <label htmlFor="reg-pass" className="block text-sm font-medium">
                  Password (min 8 chars, 1 uppercase, 1 number)
                </label>
                <input
                  id="reg-pass"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputClassName}
                />
              </div>

              {role !== "athlete" && (
                <div className="space-y-3 rounded-xl border border-[#CBD5E1] p-3.5 dark:border-[#2C4057] dark:bg-[#000000]">
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-300">
                    Professional evidence-verification privileges require administrator approval after
                    registration.
                  </p>
                  <div>
                    <label htmlFor="reg-org" className="block text-xs font-medium">
                      Academy / Club / Organization Name
                    </label>
                    <input
                      id="reg-org"
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      className={inputClassName}
                    />
                  </div>
                  {(role === "coach" || role === "scout") && (
                    <div>
                      <label htmlFor="reg-cred" className="block text-xs font-medium">
                        Coaching / Scouting Credentials
                      </label>
                      <input
                        id="reg-cred"
                        value={credentials}
                        onChange={(e) => setCredentials(e.target.value)}
                        className={inputClassName}
                      />
                    </div>
                  )}
                </div>
              )}

              <label className="flex items-start gap-2.5 text-xs">
                <input
                  type="checkbox"
                  checked={isAdultConfirmed}
                  onChange={(e) => setIsAdultConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded"
                />
                <span>I confirm that I am at least 18 years old.</span>
              </label>

              <label className="flex items-start gap-2.5 text-xs">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded"
                />
                <span>
                  I consent to performance data processing under the{" "}
                  <Link to="/privacy" className="text-[#5D778F] underline">
                    Privacy Policy
                  </Link>{" "}
                  and{" "}
                  <Link to="/terms" className="text-[#5D778F] underline">
                    Terms of Use
                  </Link>
                  .
                </span>
              </label>

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "Creating Account..." : "Create Account"}
              </Button>
            </form>
          </Card>

          <Card className="space-y-4 lg:col-span-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#56735A] dark:text-[#6F9076]">
                Your next chapter
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold">Start with your game.</h2>
              <p className="mt-1 text-sm text-[#64748B] dark:text-[#A4B7CE]">
                Whether you compete in grassroots district meets or scout emerging talent across
                states, every record stays structured and auditable.
              </p>
            </div>
            <AthleteRunnerGraphic compact badgeTop="ACCESS" badgeMain="Consent & privacy first" />
            <ul className="space-y-1.5 text-xs text-[#64748B] dark:text-[#A4B7CE]">
              <li>• Admin roles cannot be created via public signup.</li>
              <li>• Adult-only (18+) registration with consent records.</li>
              <li>• Full visibility & account deletion controls in Settings.</li>
            </ul>
          </Card>
        </div>
      </PageTransition>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState<"request" | "reset">("request");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const res = await api.post("/auth/forgot-password", { email });
      setMsg(res.data.data.message);
      if (res.data.data.resetTokenPreview) {
        setToken(res.data.data.resetTokenPreview);
      }
      setStep("reset");
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await api.post("/auth/reset-password", { token, newPassword });
      setMsg("Password updated successfully. You may now sign in.");
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#EAF0F6] px-4 dark:bg-[#000000]">
      <Card className="w-full max-w-md space-y-4">
        <h1 className="font-display text-xl font-bold">Password Recovery</h1>
        {msg && <AlertBanner type="success" message={msg} />}
        {error && <AlertBanner type="error" message={error} />}

        {step === "request" ? (
          <form onSubmit={handleRequest} className="space-y-4">
            <div>
              <label htmlFor="fp-email" className="block text-sm font-medium">
                Account Email
              </label>
              <input
                id="fp-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClassName}
              />
            </div>
            <Button type="submit" className="w-full">
              Send Reset Instructions
            </Button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label htmlFor="fp-token" className="block text-sm font-medium">
                Reset Token
              </label>
              <input
                id="fp-token"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <label htmlFor="fp-new" className="block text-sm font-medium">
                New Password
              </label>
              <input
                id="fp-new"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={inputClassName}
              />
            </div>
            <Button type="submit" className="w-full">
              Reset Password
            </Button>
          </form>
        )}
        <Link to="/login" className="block text-center text-xs text-[#5D778F] hover:underline">
          Back to Login
        </Link>
      </Card>
    </div>
  );
}

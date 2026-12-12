import { Suspense, lazy } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Skeleton } from "@/components/ui/Primitives";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { ThemeProvider } from "@/hooks/useTheme";

const LandingPage = lazy(() =>
  import("@/pages/LandingPage").then((m) => ({ default: m.LandingPage }))
);
const SportInfoPage = lazy(() =>
  import("@/pages/SportInfoPage").then((m) => ({ default: m.SportInfoPage }))
);
const LoginPage = lazy(() =>
  import("@/pages/AuthPages").then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import("@/pages/AuthPages").then((m) => ({ default: m.RegisterPage }))
);
const ForgotPasswordPage = lazy(() =>
  import("@/pages/AuthPages").then((m) => ({ default: m.ForgotPasswordPage }))
);
const OnboardingPage = lazy(() =>
  import("@/pages/OnboardingPage").then((m) => ({ default: m.OnboardingPage }))
);
const DashboardPage = lazy(() =>
  import("@/pages/DashboardPage").then((m) => ({ default: m.DashboardPage }))
);
const PerformancePage = lazy(() =>
  import("@/pages/PerformancePage").then((m) => ({ default: m.PerformancePage }))
);
const PerformanceEntryPage = lazy(() =>
  import("@/pages/PerformanceEntryPage").then((m) => ({ default: m.PerformanceEntryPage }))
);
const EvaluationDetailPage = lazy(() =>
  import("@/pages/EvaluationDetailPage").then((m) => ({ default: m.EvaluationDetailPage }))
);
const AthleteProfilePage = lazy(() =>
  import("@/pages/AthleteProfilePage").then((m) => ({ default: m.AthleteProfilePage }))
);
const DiscoveryPage = lazy(() =>
  import("@/pages/DiscoveryAndComparePage").then((m) => ({ default: m.DiscoveryPage }))
);
const EmergingTalentPage = lazy(() =>
  import("@/pages/DiscoveryAndComparePage").then((m) => ({ default: m.EmergingTalentPage }))
);
const CompareAndShortlistsPage = lazy(() =>
  import("@/pages/DiscoveryAndComparePage").then((m) => ({
    default: m.CompareAndShortlistsPage,
  }))
);
const VideoAnalysisPage = lazy(() =>
  import("@/pages/VideoAndReportsPage").then((m) => ({ default: m.VideoAnalysisPage }))
);
const ReportsPage = lazy(() =>
  import("@/pages/VideoAndReportsPage").then((m) => ({ default: m.ReportsPage }))
);
const NetworkingPage = lazy(() =>
  import("@/pages/NetworkingOpportunitiesPage").then((m) => ({ default: m.NetworkingPage }))
);
const OpportunitiesPage = lazy(() =>
  import("@/pages/NetworkingOpportunitiesPage").then((m) => ({ default: m.OpportunitiesPage }))
);
const VerificationQueuePage = lazy(() =>
  import("@/pages/VerificationAndAdminPages").then((m) => ({ default: m.VerificationQueuePage }))
);
const OrganizationDashboardPage = lazy(() =>
  import("@/pages/VerificationAndAdminPages").then((m) => ({
    default: m.OrganizationDashboardPage,
  }))
);
const AdminConsolePage = lazy(() =>
  import("@/pages/VerificationAndAdminPages").then((m) => ({ default: m.AdminConsolePage }))
);
const MethodologyPage = lazy(() =>
  import("@/pages/MethodologyAndSettingsPages").then((m) => ({ default: m.MethodologyPage }))
);
const SettingsPage = lazy(() =>
  import("@/pages/MethodologyAndSettingsPages").then((m) => ({ default: m.SettingsPage }))
);
const LegalPage = lazy(() =>
  import("@/pages/MethodologyAndSettingsPages").then((m) => ({ default: m.LegalPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20000,
      retry: 1,
    },
  },
});

function RoleDashboardRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "admin") return <Navigate to="/admin/dashboard" replace />;
  if (user.role === "organization") return <Navigate to="/organization/dashboard" replace />;
  if (user.role === "coach" || user.role === "scout") return <Navigate to="/scout/dashboard" replace />;
  return <Navigate to="/athlete/dashboard" replace />;
}

export function AppRoutes() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl space-y-4 p-8">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/sports/:sportId" element={<SportInfoPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/methodology" element={<MethodologyPage />} />
        <Route path="/privacy" element={<LegalPage type="privacy" />} />
        <Route path="/terms" element={<LegalPage type="terms" />} />

        {/* Dashboards */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <RoleDashboardRedirect />
            </ProtectedRoute>
          }
        />
        <Route
          path="/athlete/dashboard"
          element={
            <ProtectedRoute allowedRoles={["athlete"]}>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/scout/dashboard"
          element={
            <ProtectedRoute allowedRoles={["coach", "scout", "admin"]}>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/organization/dashboard"
          element={
            <ProtectedRoute allowedRoles={["organization", "admin"]}>
              <OrganizationDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminConsolePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminConsolePage />
            </ProtectedRoute>
          }
        />

        {/* Onboarding & Athlete Portfolio */}
        <Route
          path="/onboarding"
          element={
            <ProtectedRoute allowedRoles={["athlete"]}>
              <OnboardingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute allowedRoles={["athlete"]}>
              <AthleteProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/athletes/:id"
          element={
            <ProtectedRoute>
              <AthleteProfilePage />
            </ProtectedRoute>
          }
        />

        {/* Performance Entry, History, AI Evaluations & Video Lab */}
        <Route
          path="/performance/new"
          element={
            <ProtectedRoute allowedRoles={["athlete"]}>
              <PerformanceEntryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/performance"
          element={
            <ProtectedRoute allowedRoles={["athlete"]}>
              <PerformancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/evaluations/:id"
          element={
            <ProtectedRoute allowedRoles={["athlete"]}>
              <EvaluationDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/videos"
          element={
            <ProtectedRoute allowedRoles={["athlete"]}>
              <VideoAnalysisPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/videos/:id"
          element={
            <ProtectedRoute allowedRoles={["athlete"]}>
              <VideoAnalysisPage />
            </ProtectedRoute>
          }
        />

        {/* Evidence & Verification */}
        <Route
          path="/evidence"
          element={
            <ProtectedRoute allowedRoles={["athlete", "coach", "organization", "admin"]}>
              <VerificationQueuePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/verifications"
          element={
            <ProtectedRoute allowedRoles={["athlete", "coach", "organization", "admin"]}>
              <VerificationQueuePage />
            </ProtectedRoute>
          }
        />

        {/* Discovery, Emerging Talent & Compare */}
        <Route
          path="/discovery"
          element={
            <ProtectedRoute allowedRoles={["coach", "scout", "organization"]}>
              <DiscoveryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/discovery/emerging"
          element={
            <ProtectedRoute allowedRoles={["coach", "scout", "organization"]}>
              <EmergingTalentPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/compare"
          element={
            <ProtectedRoute allowedRoles={["coach", "scout", "organization"]}>
              <CompareAndShortlistsPage />
            </ProtectedRoute>
          }
        />

        {/* Reports, Opportunities & Messages */}
        <Route
          path="/reports"
          element={
            <ProtectedRoute allowedRoles={["athlete", "scout", "organization", "admin"]}>
              <ReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports/:id"
          element={
            <ProtectedRoute allowedRoles={["athlete", "scout", "organization", "admin"]}>
              <ReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/opportunities"
          element={
            <ProtectedRoute allowedRoles={["athlete", "coach", "organization", "admin"]}>
              <OpportunitiesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/messages"
          element={
            <ProtectedRoute>
              <NetworkingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/networking"
          element={
            <ProtectedRoute>
              <NetworkingPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

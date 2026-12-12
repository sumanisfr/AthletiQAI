import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AppRoutes } from "@/App";
import { AuthProvider } from "@/hooks/useAuth";
import { ThemeProvider } from "@/hooks/useTheme";
import { LandingPage } from "@/pages/LandingPage";
import { MethodologyPage } from "@/pages/MethodologyAndSettingsPages";
import { LoginPage } from "@/pages/AuthPages";

vi.mock("@/services/api", () => ({
  getAccessToken: () => null,
  setAccessToken: () => {},
  extractApiError: (e: unknown) => String(e),
  api: {
    get: vi.fn(async (url: string) => {
      if (url === "/auth/demo-accounts") {
        return { data: { data: { enabled: false, accounts: [] } } };
      }
      return { data: { data: {} } };
    }),
    post: vi.fn(async () => ({ data: { data: {} } })),
  },
}));

function renderWithProviders(ui: React.ReactElement, initialEntries = ["/"]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <ThemeProvider>
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

describe("AthletiQ AI Frontend Suite", () => {
  it("toggles password visibility on the sign-in form", () => {
    renderWithProviders(<LoginPage />, ["/login"]);

    expect(screen.queryByText("AQ")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "AthletiQ AI" })).toBeInTheDocument();

    const passwordInput = screen.getByLabelText("Password");
    expect(passwordInput).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(passwordInput).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(passwordInput).toHaveAttribute("type", "password");
  });

  it("shows local demo accounts and fills showcase credentials in development", () => {
    renderWithProviders(<LoginPage />, ["/login"]);

    expect(screen.getByText("Demo Accounts (Synthetic Showcase)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Emerging Athletics Sprinter/i }));

    expect(screen.getByLabelText("Email Address")).toHaveValue(
      "arjun.athlete@demo.athletiq.local"
    );
    expect(screen.getByLabelText("Password")).toHaveValue("DemoPass@2026!");
  });

  it("renders Blueprint landing page hero, four sports, and academic attribution", () => {
    renderWithProviders(<LandingPage />);
    expect(screen.queryByText("AQ")).not.toBeInTheDocument();
    expect(screen.getByText(/Every athlete deserves to be discovered\./i)).toBeInTheDocument();
    expect(screen.getByText("Cricket")).toBeInTheDocument();
    expect(screen.getByText("Football")).toBeInTheDocument();
    expect(screen.getByText("Basketball")).toBeInTheDocument();
    expect(screen.getByText("Athletics")).toBeInTheDocument();
    expect(screen.getByText(/Indira Gandhi Institute of Technology, Sarang/i)).toBeInTheDocument();
  });

  it("redirects unauthenticated user from protected athlete dashboard to login", async () => {
    renderWithProviders(<AppRoutes />, ["/athlete/dashboard"]);
    expect(await screen.findByText("Welcome!")).toBeInTheDocument();
    expect(screen.getByText(/Start with your game\./i)).toBeInTheDocument();
  });

  it("renders Scoring Methodology transparently without unverified accuracy claims", async () => {
    renderWithProviders(<MethodologyPage />);
    expect(await screen.findByText(/AthletiQ AI Scoring Methodology/i)).toBeInTheDocument();
    expect(screen.getByText(/Deterministic Multi-Sport Scoring Formulas/i)).toBeInTheDocument();
    expect(screen.queryByText(/92%/)).not.toBeInTheDocument();
  });
});

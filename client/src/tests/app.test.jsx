import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext } from "../context/authContextObject";
import LoginPage from "../pages/LoginPage";
import RegisterPage from "../pages/RegisterPage";
import ProtectedRoute from "../components/ProtectedRoute";
import DashboardPage from "../pages/DashboardPage";
import EndpointsPage from "../pages/EndpointsPage";
import IncidentsPage from "../pages/IncidentsPage";
import EndpointFormModal from "../components/EndpointFormModal";
import { analyticsService } from "../services/analyticsService";
import { endpointService } from "../services/endpointService";
import { incidentService } from "../services/incidentService";

vi.mock("../services/analyticsService", () => ({
  analyticsService: {
    getOverview: vi.fn(),
    getEndpointAnalytics: vi.fn(),
  },
}));

vi.mock("../services/endpointService", () => ({
  endpointService: {
    getAll: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    getHistory: vi.fn(),
  },
}));

vi.mock("../services/incidentService", () => ({
  incidentService: {
    getAll: vi.fn(),
    getById: vi.fn(),
  },
}));

const renderWithAuth = (ui, authOverrides = {}, initialEntries = ["/"]) => {
  const defaultAuth = {
    user: null,
    token: null,
    loading: false,
    isAuthenticated: false,
    socket: null,
    socketStatus: "disconnected",
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    ...authOverrides,
  };

  return {
    auth: defaultAuth,
    ...render(
      <MemoryRouter initialEntries={initialEntries}>
        <AuthContext.Provider value={defaultAuth}>{ui}</AuthContext.Provider>
      </MemoryRouter>
    ),
  };
};

describe("API Sentinel Frontend Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates and submits the Login form", async () => {
    const loginMock = vi.fn().mockResolvedValue({ token: "jwt" });
    renderWithAuth(<LoginPage />, { login: loginMock });

    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/valid email/i);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "alice@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: "Password123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith({
        email: "alice@example.com",
        password: "Password123!",
      });
    });
  });

  it("validates password confirmation on Registration form", async () => {
    const registerMock = vi.fn();
    renderWithAuth(<RegisterPage />, { register: registerMock });

    fireEvent.change(screen.getByLabelText(/full name/i), {
      target: { value: "Alice User" },
    });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "alice@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: "Password123!" },
    });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: "Different123!" },
    });

    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/do not match/i);
    expect(registerMock).not.toHaveBeenCalled();
  });

  it("redirects unauthenticated users from ProtectedRoute to /login", () => {
    renderWithAuth(
      <Routes>
        <Route path="/login" element={<div>Login Screen</div>} />
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<div>Secret Dashboard</div>} />
        </Route>
      </Routes>,
      { isAuthenticated: false, loading: false },
      ["/dashboard"]
    );

    expect(screen.getByText("Login Screen")).toBeInTheDocument();
    expect(screen.queryByText("Secret Dashboard")).not.toBeInTheDocument();
  });

  it("renders Dashboard loading state and then real backend overview metrics", async () => {
    analyticsService.getOverview.mockResolvedValueOnce({
      health: {
        totalEndpoints: 3,
        healthy: 2,
        down: 1,
        degraded: 0,
        unknown: 0,
      },
      monitoring: {
        totalChecks: 50,
        successfulChecks: 45,
        failedChecks: 4,
        timeoutChecks: 1,
        averageResponseTime: 185,
        uptime: 90,
      },
      trend: [],
      openIncidents: 1,
    });
    endpointService.getAll.mockResolvedValueOnce({ endpoints: [] });
    incidentService.getAll.mockResolvedValueOnce({ incidents: [] });

    renderWithAuth(<DashboardPage />, {
      isAuthenticated: true,
      user: { id: "u1", name: "Alice" },
      token: "jwt",
    });

    expect(screen.getByText(/loading monitoring dashboard/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Monitoring Overview")).toBeInTheDocument();
    });

    expect(screen.getByText("90%")).toBeInTheDocument();
    expect(screen.getByText("185 ms")).toBeInTheDocument();
  });

  it("renders Endpoints list and supports search filtering", async () => {
    endpointService.getAll.mockResolvedValueOnce({
      endpoints: [
        {
          _id: "e1",
          name: "Auth Service",
          url: "https://auth.example.com/health",
          method: "GET",
          health: "UP",
          lastResponseTime: 140,
          lastCheckedAt: new Date().toISOString(),
          enabled: true,
          interval: 60,
        },
        {
          _id: "e2",
          name: "Billing API",
          url: "https://billing.example.com/ping",
          method: "POST",
          health: "DOWN",
          lastResponseTime: 420,
          lastCheckedAt: new Date().toISOString(),
          enabled: true,
          interval: 60,
        },
      ],
    });

    renderWithAuth(<EndpointsPage />, {
      isAuthenticated: true,
      user: { id: "u1", name: "Alice" },
      token: "jwt",
    });

    await waitFor(() => {
      expect(screen.getByText("Auth Service")).toBeInTheDocument();
      expect(screen.getByText("Billing API")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/search endpoints/i), {
      target: { value: "Billing" },
    });

    expect(screen.queryByText("Auth Service")).not.toBeInTheDocument();
    expect(screen.getByText("Billing API")).toBeInTheDocument();
  });

  it("validates EndpointFormModal inputs before submitting", () => {
    const onSubmit = vi.fn();
    render(
      <EndpointFormModal
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />
    );

    fireEvent.change(screen.getByLabelText(/endpoint name/i), {
      target: { value: "My API" },
    });
    fireEvent.change(screen.getByLabelText(/public url/i), {
      target: { value: "ftp://invalid-protocol.com" },
    });

    fireEvent.click(screen.getByRole("button", { name: /create endpoint/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/valid public HTTP or HTTPS/i);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("renders Incidents list with status and severity badges", async () => {
    incidentService.getAll.mockResolvedValueOnce({
      incidents: [
        {
          _id: "inc1",
          title: "Payments API is down",
          severity: "HIGH",
          status: "OPEN",
          startedAt: new Date().toISOString(),
          recoveredAt: null,
          endpointId: { _id: "e1", name: "Payments API" },
        },
      ],
    });

    renderWithAuth(<IncidentsPage />, {
      isAuthenticated: true,
      user: { id: "u1", name: "Alice" },
      token: "jwt",
    });

    await waitFor(() => {
      expect(screen.getByText("Payments API is down")).toBeInTheDocument();
    });
    expect(screen.getByText("OPEN")).toBeInTheDocument();
    expect(screen.getByText("HIGH")).toBeInTheDocument();
  });
});

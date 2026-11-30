import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  ExternalLink,
  Github,
  RotateCcw,
  Settings2,
} from "lucide-react";

import { ProtectedRoute } from "@/components/protected-route";
import { Sidebar } from "@/components/sidebar";
import { TensorServeStarfield } from "@/components/inferx/tensorserve-starfield";
import { useAuth } from "@/contexts/auth-context";
import { API_BASE_URL } from "@/lib/api-base-url";
import { updateModelName } from "@/lib/api/model";
import {
  DEFAULT_APP_PREFERENCES,
  readAppPreferences,
  resetAppPreferences,
  saveAppPreferences,
  type AppPreferences,
} from "@/lib/app-preferences";
import packageInfo from "../../package.json";

const REPOSITORY_URL = "https://github.com/dist34/TensorServe";

type BackendStatus =
  | { state: "checking" }
  | { state: "connected"; version: string | null; model: string | null }
  | { state: "disconnected"; message: string };

interface AvailableModel {
  id: string;
  label: string;
  parameters: string;
  description: string;
  url: string;
}

interface ModelOptionsResponse {
  models: AvailableModel[];
  current_model: string | null;
  status: "ready" | "loading" | "error";
  progress?: ModelLoadProgress;
}

interface ModelLoadProgress {
  stage: "preparing" | "tokenizer" | "weights" | "device" | "complete" | "error";
  step: number;
  total_steps: number;
  message: string;
}

export const Route = createFileRoute("/settings")({
  component: SettingsPage,
});

function SettingCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {description}
        </p>
      </div>
      <div className="space-y-4 p-5">{children}</div>
    </section>
  );
}

function ToggleSetting({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center justify-between gap-4"
    >
      <span>
        <span className="block text-sm font-medium text-foreground">
          {label}
        </span>
        <span className="mt-1 block text-xs text-muted-foreground">
          {description}
        </span>
      </span>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 shrink-0 accent-primary"
      />
    </label>
  );
}

function SettingsPage() {
  const { token, logout } = useAuth();
  const [preferences, setPreferences] = useState(readAppPreferences);
  const [saveMessage, setSaveMessage] = useState("");
  const [models, setModels] = useState<AvailableModel[]>([]);
  const [selectedModel, setSelectedModel] = useState("");
  const [modelState, setModelState] = useState<"loading" | "ready" | "switching" | "error">("loading");
  const [modelMessage, setModelMessage] = useState("");
  const [modelProgress, setModelProgress] = useState<ModelLoadProgress | null>(null);
  const [backend, setBackend] = useState<BackendStatus>({
    state: "checking",
  });
  const activeModel =
    backend.state === "connected" && modelState !== "error"
      ? backend.model
      : null;
  const selectedModelDetails = models.find(
    (model) => model.id === selectedModel,
  );

  const loadModels = useCallback(async (quiet = false): Promise<boolean> => {
    if (!quiet) {
      setModelState("loading");
    }
    try {
      const response = await fetch(`${API_BASE_URL}/engine/models`);
      if (!response.ok) {
        const detail = await response.text();
        throw new Error(
          `Model list request returned HTTP ${response.status}${detail ? `: ${detail}` : ""}`,
        );
      }

      const data = (await response.json()) as ModelOptionsResponse;
      setModels(data.models);
      setSelectedModel(data.current_model ?? "");
      setModelProgress(data.progress ?? null);
      setModelState(
        data.status === "loading"
          ? "switching"
          : data.status === "error"
            ? "error"
            : "ready",
      );
      setModelMessage(
        data.status === "loading"
          ? "A model change is already in progress."
          : data.status === "error"
            ? "The backend has no active model. Select a model to recover it."
            : "",
      );
      return data.status === "loading";
    } catch (error) {
      setModels([]);
      setModelProgress(null);
      setModelState("error");
      setModelMessage(
        error instanceof Error
          ? `Could not connect to the model service at ${API_BASE_URL}. ${error.message}`
          : `Could not connect to the model service at ${API_BASE_URL}.`,
      );
      return false;
    }
  }, []);

  const checkBackend = useCallback(async () => {
    setBackend({ state: "checking" });
    try {
      const [healthResponse, openApiResponse] = await Promise.all([
        fetch(`${API_BASE_URL}/health`),
        fetch(`${API_BASE_URL}/openapi.json`),
      ]);

      if (!healthResponse.ok) {
        throw new Error(`Health check returned HTTP ${healthResponse.status}`);
      }

      const health: unknown = await healthResponse.json();
      if (
        typeof health !== "object" ||
        health === null ||
        !("status" in health) ||
        health.status !== "ok"
      ) {
        throw new Error("The backend health check returned an unexpected response");
      }

      let version: string | null = null;
      if (openApiResponse.ok) {
        const openApi: unknown = await openApiResponse.json();
        if (
          typeof openApi === "object" &&
          openApi !== null &&
          "info" in openApi &&
          typeof openApi.info === "object" &&
          openApi.info !== null &&
          "version" in openApi.info &&
          typeof openApi.info.version === "string"
        ) {
          version = openApi.info.version;
        }
      }

      const model =
        "model_name" in health && typeof health.model_name === "string"
          ? health.model_name
          : null;

      setBackend({ state: "connected", version, model });
    } catch (error) {
      setBackend({
        state: "disconnected",
        message:
          error instanceof Error
            ? error.message
            : "Could not reach the backend",
      });
    }
  }, []);

  useEffect(() => {
    void checkBackend();
  }, [checkBackend]);

  useEffect(() => {
    void loadModels();
  }, [loadModels]);

  useEffect(() => {
    if (modelState !== "switching") {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      void loadModels(true);
    }, 2000);
    return () => window.clearTimeout(timeoutId);
  }, [loadModels, modelState]);

  const applyModel = async () => {
    const model = models.find((option) => option.id === selectedModel);
    if (!model || selectedModel === activeModel) {
      return;
    }
    if (backend.state !== "connected") {
      setModelMessage("Connect to the backend before changing its model.");
      setModelState("error");
      return;
    }
    if (!token) {
      setModelMessage("Sign in again before changing the backend model.");
      setModelState("error");
      return;
    }

    const confirmed = window.confirm(
      `Switch the shared TensorServe backend to ${model.label}? This may download model files the first time and will temporarily stop inference for every user.`,
    );
    if (!confirmed) {
      return;
    }

    setModelState("switching");
    setModelMessage("Loading the selected model. Downloads can take several minutes on first use.");
    try {
      const response = await fetch(`${API_BASE_URL}/engine/model`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ model_name: selectedModel }),
      });
      if (response.status === 401 || response.status === 404) {
        logout();
        setModelState("error");
        setModelMessage(
          "Your session is no longer valid for this backend. Please sign in again.",
        );
        return;
      }
      const result = (await response.json()) as {
        model_name?: string;
        message?: string;
        detail?: string;
      };
      if (!response.ok) {
        throw new Error(result.detail ?? `Model change failed (HTTP ${response.status})`);
      }

      const activeModelName = result.model_name ?? selectedModel;
      updateModelName(activeModelName);
      setSelectedModel(activeModelName);
      setModelState("ready");
      setModelMessage(result.message ?? "Model changed successfully.");
      await checkBackend();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not change the model.";
      const switching = await loadModels();
      if (switching) {
        return;
      }
      setModelState("error");
      setModelMessage(message);
    }
  };

  const updatePreferences = (update: (current: AppPreferences) => AppPreferences) => {
    const next = update(preferences);
    setPreferences(next);
    try {
      saveAppPreferences(next);
      setSaveMessage("Preferences saved on this device.");
    } catch (error) {
      setSaveMessage(
        error instanceof Error
          ? `Could not save preferences: ${error.message}`
          : "Could not save preferences.",
      );
    }
  };

  const updateMetrics = <K extends keyof AppPreferences["metrics"]>(
    key: K,
    value: AppPreferences["metrics"][K],
  ) => {
    updatePreferences((current) => ({
      ...current,
      metrics: { ...current.metrics, [key]: value },
    }));
  };

  const resetPreferences = () => {
    const confirmed = window.confirm(
      "Reset your TensorServe metrics preferences to their defaults? Your account and benchmark history will not be changed.",
    );
    if (!confirmed) {
      return;
    }

    try {
      resetAppPreferences();
      setPreferences(DEFAULT_APP_PREFERENCES);
      setSaveMessage("Preferences reset to defaults.");
    } catch (error) {
      setSaveMessage(
        error instanceof Error
          ? `Could not reset preferences: ${error.message}`
          : "Could not reset preferences.",
      );
    }
  };

  return (
    <ProtectedRoute>
      <div className="flex min-h-screen bg-background">
        <TensorServeStarfield />
        <Sidebar />
        <main className="relative z-[1] min-w-0 flex-1 overflow-auto lg:ml-[248px]">
          <div className="mx-auto max-w-5xl px-5 pb-12 pt-16 sm:px-8 lg:px-10 lg:pt-10">
            <header className="mb-7 border-b border-border pb-5">
              <div className="mb-2 flex items-center gap-2 text-primary">
                <Settings2 className="h-4 w-4" />
                <span className="font-mono text-[10px] uppercase tracking-[0.14em]">
                  Workspace / Preferences
                </span>
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Settings
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                View application details and configure your local monitoring
                preferences.
              </p>
              {saveMessage && (
                <p role="status" className="mt-3 text-xs text-muted-foreground">
                  {saveMessage}
                </p>
              )}
              {modelState !== "error" && modelProgress && (
                <div
                  className="space-y-3 rounded-lg border border-border bg-background p-4"
                  role="status"
                  aria-live="polite"
                  aria-label={
                    modelProgress.step === 0
                      ? "Preparing model"
                      : `Model loading step ${modelProgress.step} of ${modelProgress.total_steps}`
                  }
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-foreground">
                      {modelProgress.stage === "complete"
                        ? "Model ready"
                        : modelState === "switching"
                          ? "Loading model"
                          : "Current model"}
                    </p>
                    <span className="text-xs text-muted-foreground">
                      {modelProgress.step === 0
                        ? "Preparing"
                        : `Step ${modelProgress.step} of ${modelProgress.total_steps}`}
                    </span>
                  </div>
                  <div
                    className="h-2 overflow-hidden rounded-full bg-elevated"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={modelProgress.total_steps}
                    aria-valuenow={modelProgress.step}
                  >
                    <div
                      className={`h-full rounded-full bg-primary transition-[width] duration-500 ${
                        modelProgress.stage === "weights"
                          ? "w-1/2 animate-pulse"
                          : modelProgress.stage === "preparing"
                            ? "w-1/12"
                            : modelProgress.stage === "tokenizer"
                              ? "w-1/4"
                              : modelProgress.stage === "device"
                                ? "w-3/4"
                                : "w-full"
                      }`}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {modelProgress.message}
                  </p>
                </div>
              )}
            </header>

            <div className="grid gap-5">
              <SettingCard
                title="About TensorServe"
                description="Application details and backend connectivity."
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-border bg-background p-4">
                    <p className="text-xs text-muted-foreground">Application version</p>
                    <p className="mt-1 font-mono text-sm text-foreground">
                      {packageInfo.version}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-background p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Backend connection
                        </p>
                        <p className="mt-1 flex items-center gap-2 text-sm font-medium text-foreground">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              backend.state === "connected"
                                ? "bg-success"
                                : backend.state === "disconnected"
                                  ? "bg-destructive"
                                  : "animate-pulse bg-warning"
                            }`}
                          />
                          {backend.state === "connected"
                            ? "Connected"
                            : backend.state === "disconnected"
                              ? "Disconnected"
                              : "Checking"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void checkBackend()}
                        className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-elevated"
                      >
                        Check again
                      </button>
                    </div>
                    {backend.state === "connected" && (
                      <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                        <p>Backend version: {backend.version ?? "Unavailable"}</p>
                        <p>Model: {backend.model ?? "Not reported"}</p>
                      </div>
                    )}
                    {backend.state === "disconnected" && (
                      <p className="mt-3 text-xs text-destructive">
                        {backend.message}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-3 border-t border-border pt-4">
                  <a
                    href={REPOSITORY_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground transition hover:bg-elevated"
                  >
                    <Github className="h-4 w-4" />
                    GitHub repository
                    <ExternalLink className="h-3 w-3 text-muted-foreground" />
                  </a>
                  <a
                    href={`${REPOSITORY_URL}/issues/new/choose`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground transition hover:bg-elevated"
                  >
                    <Activity className="h-4 w-4" />
                    Report a bug / request a feature
                    <ExternalLink className="h-3 w-3 text-muted-foreground" />
                  </a>
                </div>
              </SettingCard>

              <SettingCard
                title="Experimental model"
                description="Choose the model loaded by the shared TensorServe backend."
              >
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="model-selection"
                      className="text-sm font-medium text-foreground"
                    >
                      Available models
                    </label>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      Keep the current Qwen1.5 model or choose one of three smaller
                      options for lightweight experiments. Model files are downloaded
                      from Hugging Face when needed.
                    </p>
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <select
                      id="model-selection"
                      value={selectedModel}
                      onChange={(event) => setSelectedModel(event.target.value)}
                      disabled={
                        modelState === "loading" ||
                        modelState === "switching" ||
                        backend.state !== "connected"
                      }
                      className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/30 disabled:opacity-60"
                    >
                      {models.length === 0 && (
                        <option value="">
                          {modelState === "loading"
                            ? "Loading available models…"
                            : "No models available"}
                        </option>
                      )}
                      {models.map((model) => (
                        <option key={model.id} value={model.id}>
                          {model.label} · {model.parameters}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void applyModel()}
                      disabled={
                        modelState === "loading" ||
                        modelState === "switching" ||
                        backend.state !== "connected" ||
                        !selectedModel ||
                        selectedModel === activeModel
                      }
                      className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-foreground transition hover:bg-elevated disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {modelState === "switching" ? "Loading model…" : "Apply model"}
                    </button>
                  </div>
                  {selectedModelDetails && (
                    <div className="rounded-lg border border-border bg-background p-4">
                      <p className="text-sm font-medium text-foreground">
                        {selectedModelDetails.label}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">
                        {selectedModelDetails.description}
                      </p>
                      {selectedModelDetails.url && (
                        <a
                          href={selectedModelDetails.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                        >
                          Model details <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  )}
                  <p
                    role={modelState === "error" ? "alert" : "status"}
                    className={`text-xs leading-5 ${
                      modelState === "error"
                        ? "text-destructive"
                        : "text-muted-foreground"
                    }`}
                  >
                    {modelMessage ||
                      "Changing models affects all signed-in users. Stop active generation and benchmarks before switching."}
                  </p>
                  {modelState === "error" && (
                    <button
                      type="button"
                      onClick={() => {
                        void checkBackend();
                        void loadModels();
                      }}
                      className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-elevated"
                    >
                      Retry model service
                    </button>
                  )}
                </div>
              </SettingCard>

              <SettingCard
                title="Metrics refresh"
                description="Choose how often the Metrics page refreshes data."
              >
                <ToggleSetting
                  id="metrics-auto-refresh"
                  label="Auto refresh"
                  description="Automatically request updated metrics while the page is open."
                  checked={preferences.metrics.autoRefresh}
                  onChange={(value) => updateMetrics("autoRefresh", value)}
                />
                <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <label
                      htmlFor="metrics-refresh-interval"
                      className="text-sm font-medium text-foreground"
                    >
                      Refresh interval
                    </label>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Used when automatic refresh is enabled.
                    </p>
                  </div>
                  <select
                    id="metrics-refresh-interval"
                    value={preferences.metrics.intervalSeconds}
                    onChange={(event) =>
                      updateMetrics(
                        "intervalSeconds",
                        Number(event.target.value) as 3 | 5 | 10,
                      )
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/30 sm:w-40"
                  >
                    <option value={3}>3 seconds</option>
                    <option value={5}>5 seconds</option>
                    <option value={10}>10 seconds</option>
                  </select>
                </div>
              </SettingCard>

              <SettingCard
                title="Reset preferences"
                description="Restore local metrics preferences. Inference controls remain available in the Playground."
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs leading-5 text-muted-foreground">
                    Preferences are stored only in this browser.
                  </p>
                  <button
                    type="button"
                    onClick={resetPreferences}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground transition hover:bg-elevated"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset to defaults
                  </button>
                </div>
              </SettingCard>
            </div>
          </div>
        </main>
      </div>
    </ProtectedRoute>
  );
}

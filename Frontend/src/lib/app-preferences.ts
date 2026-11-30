export interface AppPreferences {
  metrics: {
    autoRefresh: boolean;
    intervalSeconds: 3 | 5 | 10;
  };
}

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  metrics: {
    autoRefresh: true,
    intervalSeconds: 5,
  },
};

const STORAGE_KEY = "tensorserve.preferences.v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function boundedNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

export function readAppPreferences(): AppPreferences {
  const serialized = window.localStorage.getItem(STORAGE_KEY);
  if (!serialized) {
    return DEFAULT_APP_PREFERENCES;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch (error) {
    console.warn("Saved TensorServe preferences are invalid; using defaults.", error);
    window.localStorage.removeItem(STORAGE_KEY);
    return DEFAULT_APP_PREFERENCES;
  }

  if (!isRecord(parsed)) {
    return DEFAULT_APP_PREFERENCES;
  }
  const metrics = isRecord(parsed.metrics) ? parsed.metrics : {};
  const refreshInterval = metrics.intervalSeconds;

  return {
    metrics: {
      autoRefresh:
        typeof metrics.autoRefresh === "boolean"
          ? metrics.autoRefresh
          : DEFAULT_APP_PREFERENCES.metrics.autoRefresh,
      intervalSeconds:
        refreshInterval === 3 || refreshInterval === 5 || refreshInterval === 10
          ? refreshInterval
          : DEFAULT_APP_PREFERENCES.metrics.intervalSeconds,
    },
  };
}

export function saveAppPreferences(preferences: AppPreferences): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
}

export function resetAppPreferences(): void {
  window.localStorage.removeItem(STORAGE_KEY);
}

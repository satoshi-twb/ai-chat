type LogLevel = "info" | "warn" | "error";

interface LogEntry {
  level: LogLevel;
  message: string;
  path: string;
  error?: string;
  timestamp: string;
}

export function logError(message: string, path: string, error?: unknown): void {
  const entry: LogEntry = {
    level: "error",
    message,
    path,
    error: error instanceof Error ? error.message : String(error ?? ""),
    timestamp: new Date().toISOString(),
  };
  console.error(JSON.stringify(entry));
}

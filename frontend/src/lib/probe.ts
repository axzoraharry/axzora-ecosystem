export type Status = "loading" | "online" | "offline" | "missing";

export type Probe = {
  status: Status;
  latencyMs: number | null;
  detail: string | null;
  checkedAt: number | null;
  data?: unknown;
};

export type ProbePicker = (data: unknown) => string | null;

export type ProbeResponseInput = {
  ok: boolean;
  status: number;
  text: string;
  latencyMs: number;
  checkedAt: number;
  pick?: ProbePicker;
};

/**
 * Evaluate a completed HTTP response into a Probe result.
 *
 * - HTTP 404/405 -> "missing" ("not deployed yet")
 * - Non-2xx -> "offline" ("HTTP <status>")
 * - Invalid/non-JSON body -> "offline" ("invalid response")
 * - Valid JSON rejected by pick() (returns null/empty) -> "offline" ("unhealthy")
 * - Valid JSON accepted -> "online"
 */
export function evaluateProbeResponse(input: ProbeResponseInput): Probe {
  const { ok, status, text, latencyMs, checkedAt, pick } = input;

  if (status === 404 || status === 405) {
    return {
      status: "missing",
      latencyMs,
      detail: "not deployed yet",
      checkedAt,
    };
  }

  if (!ok) {
    return {
      status: "offline",
      latencyMs,
      detail: `HTTP ${status}`,
      checkedAt,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {
      status: "offline",
      latencyMs,
      detail: "invalid response",
      checkedAt,
    };
  }

  if (pick) {
    let picked: string | null = null;
    try {
      picked = pick(parsed);
    } catch {
      return {
        status: "offline",
        latencyMs,
        detail: "invalid response",
        checkedAt,
      };
    }

    if (typeof picked !== "string" || picked.trim().length === 0) {
      return {
        status: "offline",
        latencyMs,
        detail: "unhealthy",
        checkedAt,
      };
    }

    return {
      status: "online",
      latencyMs,
      detail: picked,
      checkedAt,
      data: parsed,
    };
  }

  if (parsed === null || typeof parsed !== "object") {
    return {
      status: "offline",
      latencyMs,
      detail: "invalid response",
      checkedAt,
    };
  }

  return {
    status: "online",
    latencyMs,
    detail: "ok",
    checkedAt,
    data: parsed,
  };
}

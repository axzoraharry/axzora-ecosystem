import { useEffect, useRef, useState } from "react";
import {
  evaluateProbeResponse,
  type Probe,
  type ProbePicker,
  type Status,
} from "@/lib/probe";

export type { Probe, ProbePicker, Status };
export { evaluateProbeResponse };

const TIMEOUT_MS = 8000;

const LOADING_PROBE: Probe = {
  status: "loading",
  latencyMs: null,
  detail: null,
  checkedAt: null,
};

const MISSING_PROBE: Probe = {
  status: "missing",
  latencyMs: null,
  detail: null,
  checkedAt: null,
};

/**
 * Poll a JSON endpoint and report reachability, latency and a short detail
 * string. A 404/405 means "not deployed yet" rather than a failure, which is
 * the honest state for a service that has a render.yaml but no running
 * instance.
 *
 * Incrementing `refreshKey` aborts any in-flight request, resets the state to
 * "loading", and triggers an immediate fresh fetch.
 */
export function useProbe(
  url: string | undefined,
  pick?: ProbePicker,
  intervalMs = 60_000,
  refreshKey = 0
): Probe {
  const [probe, setProbe] = useState<Probe>(() =>
    url ? LOADING_PROBE : MISSING_PROBE
  );
  const pickRef = useRef<ProbePicker | undefined>(pick);
  pickRef.current = pick;
  const seqRef = useRef(0);

  useEffect(() => {
    if (!url) {
      seqRef.current += 1;
      setProbe(MISSING_PROBE);
      return;
    }

    let cancelled = false;
    let activeController: AbortController | null = null;
    let activeTimer: ReturnType<typeof setTimeout> | null = null;

    const abortActive = () => {
      if (activeTimer !== null) {
        clearTimeout(activeTimer);
        activeTimer = null;
      }
      if (activeController !== null) {
        activeController.abort();
        activeController = null;
      }
    };

    setProbe(LOADING_PROBE);

    const run = async () => {
      abortActive();
      const runId = ++seqRef.current;
      const controller = new AbortController();
      activeController = controller;
      let timedOut = false;

      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, TIMEOUT_MS);
      activeTimer = timer;

      const started = performance.now();
      try {
        const response = await fetch(url, {
          signal: controller.signal,
          headers: { accept: "application/json" },
          cache: "no-store",
        });
        const latencyMs = Math.round(performance.now() - started);

        const text =
          response.status === 404 || response.status === 405
            ? ""
            : await response.text();

        if (cancelled || runId !== seqRef.current) {
          return;
        }

        setProbe(
          evaluateProbeResponse({
            ok: response.ok,
            status: response.status,
            text,
            latencyMs,
            checkedAt: Date.now(),
            pick: pickRef.current,
          })
        );
      } catch (error) {
        if (cancelled || runId !== seqRef.current) {
          return;
        }

        const isTimeout =
          timedOut ||
          (error instanceof DOMException && error.name === "AbortError");
        setProbe({
          status: "offline",
          latencyMs: null,
          detail: isTimeout ? "timed out" : "unreachable",
          checkedAt: Date.now(),
        });
      } finally {
        clearTimeout(timer);
        if (activeTimer === timer) {
          activeTimer = null;
        }
        if (activeController === controller) {
          activeController = null;
        }
      }
    };

    void run();
    const id = setInterval(() => {
      void run();
    }, intervalMs);

    return () => {
      cancelled = true;
      seqRef.current += 1;
      clearInterval(id);
      abortActive();
    };
  }, [url, intervalMs, refreshKey]);

  return probe;
}

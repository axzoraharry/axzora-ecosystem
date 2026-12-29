import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { endpoints, parseOtaManifest } from "../data/ecosystem.ts";
import { evaluateProbeResponse } from "./probe.ts";

const otaEndpoint = endpoints.find((ep) => ep.id === "ota");
const ludoEndpoint = endpoints.find((ep) => ep.id === "ludo");

describe("evaluateProbeResponse", () => {
  it("marks HTTP 200 with { ok: false } as offline/unhealthy when pick returns null", () => {
    assert.ok(ludoEndpoint, "ludo endpoint should exist");
    const result = evaluateProbeResponse({
      ok: true,
      status: 200,
      text: JSON.stringify({ ok: false, error: "degraded" }),
      latencyMs: 42,
      checkedAt: 1_700_000_000_000,
      pick: ludoEndpoint.pick,
    });

    assert.equal(result.status, "offline");
    assert.equal(result.detail, "unhealthy");
    assert.equal(result.latencyMs, 42);
    assert.equal(result.data, undefined);
  });

  it("marks non-JSON HTML HTTP 200 pages as offline/invalid response", () => {
    assert.ok(otaEndpoint, "ota endpoint should exist");
    const result = evaluateProbeResponse({
      ok: true,
      status: 200,
      text: "<!doctype html><html><body>502 Bad Gateway</body></html>",
      latencyMs: 85,
      checkedAt: 1_700_000_000_000,
      pick: otaEndpoint.pick,
    });

    assert.equal(result.status, "offline");
    assert.equal(result.detail, "invalid response");
    assert.equal(result.data, undefined);
  });

  it("marks empty HTTP 200 body as offline/invalid response even without a pick function", () => {
    const result = evaluateProbeResponse({
      ok: true,
      status: 200,
      text: "",
      latencyMs: 12,
      checkedAt: 1_700_000_000_000,
    });

    assert.equal(result.status, "offline");
    assert.equal(result.detail, "invalid response");
  });

  it("marks valid JSON OTA manifest as online with version and code", () => {
    assert.ok(otaEndpoint, "ota endpoint should exist");
    const payload = { versionName: "18.59", versionCode: 251 };
    const result = evaluateProbeResponse({
      ok: true,
      status: 200,
      text: JSON.stringify(payload),
      latencyMs: 120,
      checkedAt: 1_700_000_000_000,
      pick: otaEndpoint.pick,
    });

    assert.equal(result.status, "online");
    assert.equal(result.detail, "18.59 (251)");
    assert.deepEqual(result.data, payload);
  });

  it("marks valid Ludo health JSON as online with room count", () => {
    assert.ok(ludoEndpoint, "ludo endpoint should exist");
    const payload = { ok: true, version: "1.2.0", rooms: 3 };
    const result = evaluateProbeResponse({
      ok: true,
      status: 200,
      text: JSON.stringify(payload),
      latencyMs: 55,
      checkedAt: 1_700_000_000_000,
      pick: ludoEndpoint.pick,
    });

    assert.equal(result.status, "online");
    assert.equal(result.detail, "1.2.0 · 3 rooms");
    assert.deepEqual(result.data, payload);
  });

  it("marks HTTP 404 and 405 as missing (not deployed yet)", () => {
    for (const status of [404, 405]) {
      const result = evaluateProbeResponse({
        ok: false,
        status,
        text: "Not Found",
        latencyMs: 30,
        checkedAt: 1_700_000_000_000,
      });

      assert.equal(result.status, "missing");
      assert.equal(result.detail, "not deployed yet");
    }
  });

  it("marks HTTP 500 as offline with HTTP status detail", () => {
    const result = evaluateProbeResponse({
      ok: false,
      status: 500,
      text: JSON.stringify({ ok: false }),
      latencyMs: 99,
      checkedAt: 1_700_000_000_000,
    });

    assert.equal(result.status, "offline");
    assert.equal(result.detail, "HTTP 500");
  });

  it("catches errors thrown by a custom pick function and marks offline", () => {
    const result = evaluateProbeResponse({
      ok: true,
      status: 200,
      text: JSON.stringify({ ok: true }),
      latencyMs: 15,
      checkedAt: 1_700_000_000_000,
      pick: () => {
        throw new Error("boom");
      },
    });

    assert.equal(result.status, "offline");
    assert.equal(result.detail, "invalid response");
  });

  it("rejects JSON null or primitive bodies when no pick function is supplied", () => {
    const result = evaluateProbeResponse({
      ok: true,
      status: 200,
      text: "null",
      latencyMs: 10,
      checkedAt: 1_700_000_000_000,
    });

    assert.equal(result.status, "offline");
    assert.equal(result.detail, "invalid response");
  });
});

describe("parseOtaManifest", () => {
  it("extracts version, code, and optional sha256", () => {
    assert.deepEqual(
      parseOtaManifest({
        versionName: "18.59",
        versionCode: 251,
        sha256: "abcdef0123456789",
      }),
      { version: "18.59", code: "251", sha256: "abcdef0123456789" }
    );
  });

  it("returns null for invalid or empty manifests", () => {
    assert.equal(parseOtaManifest(null), null);
    assert.equal(parseOtaManifest({}), null);
    assert.equal(parseOtaManifest({ versionName: "   " }), null);
  });
});

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { OtaManifest } from "./otaUpdate";

const mockUpdater: Record<string, (...args: any[]) => Promise<any>> = {};
(globalThis as any).androidBridge = {};
(globalThis as any).Capacitor = {
  PluginHeaders: [
    {
      name: "CapacitorUpdater",
      methods: [
        "current",
        "notifyAppReady",
        "reset",
        "reload",
        "getNextBundle",
        "list",
        "download",
        "next",
        "set",
      ].map((name) => ({ name, rtype: "promise" })),
    },
  ],
  nativePromise: async (_plugin: string, method: string, options: any) => {
    const fn = mockUpdater[method];
    if (!fn) throw new Error(`Unmocked CapacitorUpdater.${method}`);
    return fn(options);
  },
};

const {
  isVersionNewer,
  DEFAULT_MANIFEST_URL,
  isValidManifestUrl,
  getOtaManifestUrl,
  setOtaManifestUrl,
  isOtaAutoCheckEnabled,
  setOtaAutoCheckEnabled,
  subscribeOtaEvents,
  emitOtaEvent,
  initOta,
  downloadAndApplyOta,
} = await import("./otaUpdate");

function assert(condition: boolean, msg: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${msg}`);
  }
}

console.log("Running OTA update unit tests...");

// 1. SemVer comparison tests
assert(isVersionNewer("1.0.1", "1.0.0"), "1.0.1 should be newer than 1.0.0");
assert(isVersionNewer("1.1.0", "1.0.9"), "1.1.0 should be newer than 1.0.9");
assert(isVersionNewer("2.0.0", "1.99.99"), "2.0.0 should be newer than 1.99.99");
assert(isVersionNewer("v1.0.5", "1.0.4"), "v1.0.5 with 'v' prefix should be newer than 1.0.4");
assert(isVersionNewer("1.0.5", "v1.0.4"), "1.0.5 should be newer than v1.0.4");
assert(isVersionNewer("1.0.10", "1.0.9"), "1.0.10 should be newer than 1.0.9");

// 2. Equal versions should return false
assert(!isVersionNewer("1.0.0", "1.0.0"), "Same version should not be newer");
assert(!isVersionNewer("v1.0.0", "1.0.0"), "Same version with 'v' should not be newer");
assert(!isVersionNewer("  1.0.0  ", "1.0.0"), "Same version with whitespace should not be newer");
assert(!isVersionNewer("1.0.3", "1.0.3"), "1.0.3 vs 1.0.3 should return false");

// 3. Older versions should return false
assert(!isVersionNewer("1.0.0", "1.0.1"), "1.0.0 is not newer than 1.0.1");
assert(!isVersionNewer("0.9.9", "1.0.0"), "0.9.9 is not newer than 1.0.0");
assert(!isVersionNewer("1.0.3", "1.0.4"), "1.0.3 is not newer than 1.0.4");

// 4. Edge cases
assert(!isVersionNewer("", "1.0.0"), "Empty remote should return false");
assert(!isVersionNewer("1.0.0", ""), "Empty current should return false");
assert(!isVersionNewer("invalid", "invalid"), "Invalid vs invalid should return false");

// 5. Default manifest url and URL validation
assert(DEFAULT_MANIFEST_URL.startsWith("https://"), "Manifest URL must be HTTPS");
assert(DEFAULT_MANIFEST_URL.includes("update-manifest.json"), "Manifest URL must end with update-manifest.json");
assert(isValidManifestUrl("https://example.com/manifest.json"), "HTTPS URL must be valid");
assert(!isValidManifestUrl("http://attacker.com/manifest.json"), "Insecure HTTP URL must be rejected");
assert(!isValidManifestUrl("javascript:alert(1)"), "JavaScript URI must be rejected");
assert(!isValidManifestUrl("file:///etc/passwd"), "File URI must be rejected");
assert(isValidManifestUrl("http://localhost:3000/manifest.json"), "Localhost dev URL must be permitted");
assert(isValidManifestUrl("http://127.0.0.1:8080/manifest.json"), "127.0.0.1 dev URL must be permitted");

// 6. Mock localStorage for storage helpers test
const memoryStore = new Map<string, string>();
const mockLocalStorage = {
  getItem: (k: string) => memoryStore.get(k) ?? null,
  setItem: (k: string, v: string) => { memoryStore.set(k, v); },
  removeItem: (k: string) => { memoryStore.delete(k); },
};
// @ts-ignore
globalThis.localStorage = mockLocalStorage;

// Test manifest URL storage
assert(getOtaManifestUrl() === DEFAULT_MANIFEST_URL, "Should return default URL initially");
setOtaManifestUrl("https://example.com/custom-manifest.json");
assert(getOtaManifestUrl() === "https://example.com/custom-manifest.json", "Should return custom URL");
// Test rejecting insecure cleartext HTTP
setOtaManifestUrl("http://insecure-domain.com/manifest.json");
assert(getOtaManifestUrl() === "https://example.com/custom-manifest.json", "Insecure HTTP URL must be rejected");
setOtaManifestUrl(null);
assert(getOtaManifestUrl() === DEFAULT_MANIFEST_URL, "Resetting should return default URL");

// Test auto-check toggle
assert(isOtaAutoCheckEnabled() === true, "Auto check should be enabled by default");
setOtaAutoCheckEnabled(false);
assert(isOtaAutoCheckEnabled() === false, "Auto check should be disabled");
setOtaAutoCheckEnabled(true);
assert(isOtaAutoCheckEnabled() === true, "Auto check should be re-enabled");

// 7. Event subscription test
let receivedState = "";
const unsubscribe = subscribeOtaEvents((event) => {
  receivedState = event.state;
});

const sampleManifest: OtaManifest = {
  version: "1.0.4",
  url: "https://example.com/bundle.zip",
  checksum: "abcdef1234567890",
};

emitOtaEvent({
  state: "ready",
  manifest: sampleManifest,
  currentVersion: "1.0.3",
});

assert(receivedState === "ready", "Subscriber should have received 'ready' event");
unsubscribe();

emitOtaEvent({
  state: "error",
  currentVersion: "1.0.3",
  error: "test",
});

assert(receivedState === "ready", "Unsubscribed listener should not receive subsequent events");

// 8. SEC4-3, SEC4-7, SEC4-8 tests (stubbing CapacitorUpdater via Capacitor.nativePromise)
async function runNativeOtaTests() {
  const origWindow = (globalThis as any).window;
  (globalThis as any).window = {
    setTimeout: () => 1,
  };

  // SEC4-3: nativeVersion newer than stale cached bundle resets BEFORE notifyAppReady()
  {
    const callOrder: string[] = [];
    mockUpdater.current = async () => ({
      bundle: { id: "stale-1", version: "1.0.35" },
      native: "9.9.9", // intentionally distinct from APP_VERSION
    });
    mockUpdater.notifyAppReady = async () => {
      callOrder.push("notifyAppReady");
      return {};
    };
    mockUpdater.reset = async () => {
      callOrder.push("reset");
    };
    mockUpdater.reload = async () => {
      callOrder.push("reload");
    };
    mockUpdater.getNextBundle = async () => null;

    await initOta();
    assert(
      callOrder.join(",") === "reset,reload",
      `SEC4-3: Expected reset,reload before notifyAppReady, got: ${callOrder.join(",")}`,
    );
  }

  // SEC4-7: staged nextBundle newer than current emits 'ready' and returns early without scheduling auto-check
  {
    let scheduledAutoCheck = false;
    (globalThis as any).window = {
      setTimeout: () => {
        scheduledAutoCheck = true;
        return 1;
      },
    };
    setOtaAutoCheckEnabled(true);

    const events: string[] = [];
    const unsub = subscribeOtaEvents((e) => events.push(e.state));

    mockUpdater.current = async () => ({
      bundle: { id: "builtin", version: "builtin" },
      native: "1.0.39",
    });
    mockUpdater.notifyAppReady = async () => ({});
    mockUpdater.getNextBundle = async () => ({
      id: "queued-1",
      version: "1.0.40",
      checksum: "a".repeat(64),
    });

    await initOta();
    unsub();

    assert(events[events.length - 1] === "ready", `SEC4-7: Expected 'ready' event, got ${events.join(",")}`);
    assert(!scheduledAutoCheck, "SEC4-7: Should return early and not schedule background checkForOtaUpdate");
  }

  // SEC4-8: cached bundle reused ONLY when checksum matches manifest.checksum
  {
    const expectedHash = "a".repeat(64);
    const wrongHash = "b".repeat(64);
    const manifest: OtaManifest = {
      version: "1.0.40",
      url: "https://example.com/bundle.zip",
      checksum: expectedHash,
    };

    let downloaded = false;
    let nextId = "";

    // Mismatched / missing checksum on cached bundle -> must NOT reuse cache, must download
    mockUpdater.list = async () => ({
      bundles: [
        { id: "cached-no-sum", version: "1.0.40", status: "success", checksum: "" },
        { id: "cached-bad-sum", version: "1.0.40", status: "pending", checksum: wrongHash },
      ],
    });
    mockUpdater.download = async () => {
      downloaded = true;
      return { id: "fresh-dl", version: "1.0.40", status: "pending", checksum: expectedHash };
    };
    mockUpdater.next = async ({ id }: { id: string }) => {
      nextId = id;
      return {};
    };

    const resDownload = await downloadAndApplyOta(manifest, { silent: true, reloadImmediately: false });
    assert(resDownload.success, "SEC4-8: downloadAndApplyOta should succeed via download");
    assert(downloaded, "SEC4-8: Unverified cached bundle must not bypass download");
    assert(nextId === "fresh-dl", "SEC4-8: Should stage freshly downloaded bundle");

    // Matching checksum (case-insensitive) -> reuses cached bundle without downloading
    downloaded = false;
    nextId = "";
    mockUpdater.list = async () => ({
      bundles: [
        { id: "cached-verified", version: "1.0.40", status: "pending", checksum: expectedHash.toUpperCase() },
      ],
    });

    const resCached = await downloadAndApplyOta(manifest, { silent: true, reloadImmediately: false });
    assert(resCached.success, "SEC4-8: Verified cached bundle should succeed");
    assert(!downloaded, "SEC4-8: Verified cached bundle should skip network download");
    assert(nextId === "cached-verified", "SEC4-8: Should stage verified cached bundle");
  }

  (globalThis as any).window = origWindow;
}

await runNativeOtaTests();
console.log("✓ All OTA update unit tests passed successfully!");

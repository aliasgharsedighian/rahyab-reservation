import type { AnalyticsCollectRequest, AnalyticsCollectResponse, AnalyticsParams } from "baas-web-sdk/analytics";
import type { BrowserStorage, DeviceRegisterResponse } from "baas-web-sdk/core";
import type { GatewayResultOccurrence } from "./analytics";
import { initializeBaasCore } from "./baas-core";

type PaymentResultParameters = AnalyticsParams & {
  event_id: string;
  event_name: GatewayResultOccurrence["event_name"];
  event_time: string;
  app_version: string;
  platform: "web" | "mobile";
  source: "backend";
};

// The callback API may omit identity and session fields. Keep them optional
// in this direct collection request rather than inventing a browser session.
type PaymentCollectRequest = Omit<AnalyticsCollectRequest, "session_id"> & { session_id?: string };

// The web SDK uses shared installation keys and a single IndexedDB event queue.
// The mobile application must have an independent installation and upload.
const gatewayUrl = "https://gateway.baas.gov.ir";
const analyticsUrl = "https://analytics.baas.gov.ir";
let mobileTransport: ReturnType<typeof createMobileTransport> | undefined;

function createPaymentCollectRequest(params: PaymentResultParameters, sdkVersion: string): PaymentCollectRequest {
  return {
    platform: "WEB",
    app_version: params.app_version,
    sdk_version: sdkVersion,
    ...(typeof params.session_id === "string" && params.session_id ? { session_id: params.session_id } : {}),
    ...(typeof params.user_id === "string" && params.user_id ? { user_id: params.user_id } : {}),
    events: [{
      event_name: params.event_name,
      event_id: params.event_id,
      event_timestamp: Date.parse(params.event_time),
      event_params: params,
    }],
  };
}

async function createMobileTransport(apiKey: string) {
  const { BrowserStorage, FetchHttpClient, HttpError } = await import("baas-web-sdk/core");
  const http = new FetchHttpClient();
  let storage: BrowserStorage | undefined;
  let token: string | null = null;
  let expiresAt: number | null = null;
  let registering: Promise<string> | undefined;

  try {
    // Namespace the token by the mobile application key, including key rotation.
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(apiKey));
    const fingerprint = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    storage = new BrowserStorage(`foodnix:baas:mobile-callback:${fingerprint}`);
    token = await storage.getInstallationToken();
    expiresAt = await storage.getInstallationTokenExpiresAt();
  } catch {
    // The mobile token can still be kept in memory when storage is unavailable.
    storage = undefined;
    token = null;
  }

  async function register() {
    const response = await http.request<DeviceRegisterResponse>({
      method: "POST",
      url: `${gatewayUrl}/api/v1/devices/register`,
      headers: { "Content-Type": "application/json", "X-Api-Key": apiKey },
      body: {
        platform: "WEB",
        browser: "Unknown Browser",
        browserVersion: "Unknown Version",
        device: /Mobi|Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ? "Mobile" : "Desktop",
        deviceTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? null,
        deviceLanguage: navigator.language || null,
      },
    });
    if (!response.success || !response.data?.token) throw new Error("Mobile BaaS installation could not be registered.");

    token = response.data.token;
    expiresAt = Number.isFinite(response.data.expiresAt) ? response.data.expiresAt : null;
    try {
      await storage?.setInstallationToken(token, expiresAt ?? undefined);
    } catch {
      // Registration succeeded even if persistent storage is blocked.
    }
    return token;
  }

  function getToken(rejectedToken?: string) {
    if (token && token !== rejectedToken && (expiresAt === null || expiresAt > Date.now())) return Promise.resolve(token);
    registering ??= register().finally(() => { registering = undefined; });
    return registering;
  }

  function collect(body: PaymentCollectRequest, installationToken: string) {
    return http.request<AnalyticsCollectResponse>({
      method: "POST",
      url: `${analyticsUrl}/api/v1/analytics/collect`,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${installationToken}` },
      body: { ...body, sent_at: Date.now() },
    });
  }

  return async (params: PaymentResultParameters & { platform: "mobile" }) => {
    const body = createPaymentCollectRequest(params, "1.0.0");

    const installationToken = await getToken();
    let response: AnalyticsCollectResponse;
    try {
      response = await collect(body, installationToken);
    } catch (error) {
      if (!(error instanceof HttpError) || error.status !== 401) throw error;
      response = await collect(body, await getToken(installationToken));
    }
    return response.success === true && !response.data?.rejected;
  };
}

export async function sendMobilePaymentResult(params: PaymentResultParameters & { platform: "mobile" }) {
  const apiKey = process.env.NEXT_PUBLIC_BAAS_API_KEY_MOBILE_APPLICATION;
  if (!apiKey) return false;
  mobileTransport ??= createMobileTransport(apiKey).catch(error => {
    mobileTransport = undefined;
    throw error;
  });
  const send = await mobileTransport;
  // Immediately upload this result using the mobile installation's token.
  return send(params);
}

export async function sendWebPaymentResult(params: PaymentResultParameters & { platform: "web" }) {
  const [core, { HttpError }] = await Promise.all([initializeBaasCore(), import("baas-web-sdk/core")]);
  const body = createPaymentCollectRequest(params, core.SDK_VERSION);

  // The payer is attached to this batch only. Changing the SDK's identity would
  // also attribute any pending web events to the payer.
  function collect(token: string) {
    return core.requestAnalytics<AnalyticsCollectResponse>({
      method: "POST",
      url: "/api/v1/analytics/collect",
      headers: { Authorization: `Bearer ${token}` },
      body: { ...body, sent_at: Date.now() },
    });
  }

  let response: AnalyticsCollectResponse;
  try {
    response = await collect(await core.ensureInstallationToken());
  } catch (error) {
    if (!(error instanceof HttpError) || error.status !== 401) throw error;
    const refresh = await core.refreshInstallationToken();
    if (!refresh.success || !refresh.data?.token) return false;
    response = await collect(refresh.data.token);
  }
  return response.success === true && !response.data?.rejected;
}

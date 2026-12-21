import { logGatewayResultEvent, logPaymentEvent, type GatewayResultOccurrence, type PaymentEventName, type PaymentOccurrence } from "./analytics";
import { createAnalyticsId } from "./analytics-errors";
import { getAnalyticsIdentity } from "./auth-analytics";

export interface PaymentAttempt {
  correlationId: string;
  amount?: number;
  identity: ReturnType<typeof getAnalyticsIdentity>;
}

export function getGatewayPaymentSessionId(): string | null {
  try {
    return window.sessionStorage.getItem("mbaas:analytics:session_id") || null;
  } catch {
    return null;
  }
}

const deduplicationKey = "foodnix.analytics.payment-events";
const reported = new Set<string>();
const reportingGatewayResults = new Set<string>();

function savedPaymentEvents(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(deduplicationKey) ?? "[]");
    if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === "string").slice(-500);
  } catch {
    // In-memory deduplication remains available without browser storage.
  }
  return [];
}

function rememberPaymentEvent(key: string, saved: string[]) {
  if (reported.size >= 500) reported.clear();
  reported.add(key);
  try {
    localStorage.setItem(deduplicationKey, JSON.stringify([...saved, key].slice(-500)));
  } catch {
    // Payment must continue even if browser storage cannot be updated.
  }
}

function once(key: string, record: () => void) {
  const saved = savedPaymentEvents();
  if (reported.has(key) || saved.includes(key)) return;
  rememberPaymentEvent(key, saved);
  record();
}

function emit(name: PaymentEventName, properties: PaymentOccurrence["properties"], attempt?: PaymentAttempt, orderId?: number | string) {
  const identity = attempt?.identity ?? getAnalyticsIdentity(null);
  logPaymentEvent({
    event_name: name,
    event_id: createAnalyticsId(),
    event_time: new Date().toISOString(),
    ...(identity.user_id ? { user_id: identity.user_id } : {}),
    ...(identity.session_id ? { session_id: identity.session_id } : {}),
    ...(attempt ? { correlation_id: attempt.correlationId } : {}),
    ...(orderId == null ? {} : { order_id: orderId }),
    properties,
  });
}

function amountProperties(amount: number | undefined): { amount?: number; currency?: "IRR" } {
  return amount !== undefined && Number.isSafeInteger(amount) && amount >= 0 ? { amount, currency: "IRR" } : {};
}

export function beginCheckout(correlationId: string | undefined, amountTomans: number, walletOnly: boolean): PaymentAttempt | undefined {
  try {
    if (!correlationId) return;
    const amount = amountProperties(amountTomans * 10).amount;
    const attempt = { correlationId, amount, identity: getAnalyticsIdentity(null) };
    once(`checkout:${correlationId}`, () => emit("checkout_started", {
      ...amountProperties(amount),
      ...(walletOnly ? { payment_method: "wallet" } as const : {}),
      payment_status: "started",
    }, attempt));
    return attempt;
  } catch {
    console.warn("Analytics could not record checkout start.");
  }
}

export function beginWalletTopup(amountRials: number): PaymentAttempt | undefined {
  try {
    const attempt = { correlationId: createAnalyticsId(), amount: amountRials, identity: getAnalyticsIdentity(null) };
    emit("wallet_topup_started", {
      ...amountProperties(amountRials), payment_method: "gateway", payment_status: "started",
    }, attempt);
    return attempt;
  } catch {
    console.warn("Analytics could not record wallet top-up start.");
  }
}

export function trackWalletViewed() {
  try {
    emit("wallet_viewed", {});
  } catch {
    console.warn("Analytics could not record wallet view.");
  }
}

function referenceId(value: unknown): number | string | undefined {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return value;
  if (typeof value === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(value)) return value;
}

function responseIds(response: unknown) {
  const body = response as { transaction_id?: unknown; order_id?: unknown; data?: { transaction_id?: unknown; order_id?: unknown } } | null;
  return {
    transactionId: referenceId(body?.transaction_id ?? body?.data?.transaction_id),
    orderId: referenceId(body?.order_id ?? body?.data?.order_id),
  };
}

export interface GatewayPaymentResult {
  success: boolean;
  type: "wallet" | "order";
  source: "web" | "app";
  user_id?: string | number | null;
  session_id?: string | null;
  transaction_id?: number | string | null;
  order_id?: number | string | null;
  amount?: number | null;
  failure_reason_code?: string | null;
  payment_status?: string | null;
}

export function createGatewayResultOccurrence(
  result: GatewayPaymentResult,
  eventId: string,
  eventTime: string,
): GatewayResultOccurrence | undefined {
  const transactionId = referenceId(result.transaction_id);
  const orderId = referenceId(result.order_id);
  const amount = amountProperties(result.amount ?? undefined);
  if (transactionId === undefined) return;

  // The callback's boolean is final. If the API also supplies a payment
  // status, require it to agree with the final result.
  if (result.payment_status != null) {
    const status = result.payment_status.toLowerCase();
    if (result.success ? status !== "succeeded" && status !== "success" : status !== "failed") return;
  }

  const eventName = !result.success
    ? "payment_failed"
    : result.type === "wallet" ? "wallet_topup_succeeded" : "payment_succeeded";
  if (eventName === "payment_succeeded" && orderId === undefined) return;
  if (eventName === "wallet_topup_succeeded" && (amount.amount === undefined || amount.amount <= 0)) return;

  const failureReason = result.success ? undefined : referenceId(result.failure_reason_code);
  const userId = typeof result.user_id === "number" ? String(result.user_id) : result.user_id;
  return {
    event_name: eventName,
    event_id: eventId,
    event_time: eventTime,
    callbackSource: result.source,
    ...(userId ? { user_id: userId } : {}),
    ...(result.session_id ? { session_id: result.session_id } : {}),
    ...(result.type === "order" && orderId !== undefined ? { order_id: orderId } : {}),
    properties: {
      transaction_id: transactionId,
      payment_method: "gateway",
      payment_status: result.success ? "succeeded" : "failed",
      ...amount,
      ...(typeof failureReason === "string" ? { failure_reason_code: failureReason } : {}),
    },
  };
}

export async function trackGatewayResult(event: GatewayResultOccurrence) {
  const apiKey = event.callbackSource === "app"
    ? process.env.NEXT_PUBLIC_BAAS_API_KEY_MOBILE_APPLICATION
    : process.env.NEXT_PUBLIC_BAAS_API_KEY;
  if (!apiKey) return;
  const key = `gateway-result:${event.event_id}`;
  if (reportingGatewayResults.has(key) || reported.has(key) || savedPaymentEvents().includes(key)) return;
  reportingGatewayResults.add(key);
  try {
    if (await logGatewayResultEvent(event)) rememberPaymentEvent(key, savedPaymentEvents());
  } catch {
    console.warn("Analytics could not record the gateway payment result.");
  } finally {
    reportingGatewayResults.delete(key);
  }
}

export function trackGatewayInitiated(response: unknown, attempt: PaymentAttempt | undefined, walletTopup: boolean) {
  try {
    const { transactionId, orderId } = responseIds(response);
    if (transactionId === undefined) return;
    once(`initiated:gateway:${transactionId}`, () => emit("payment_initiated", {
      transaction_id: transactionId,
      payment_method: "gateway",
      payment_status: "initiated",
      // The online order gateway may charge only a deficit, whose amount is unknown.
      ...(walletTopup ? amountProperties(attempt?.amount) : {}),
    }, attempt, walletTopup ? undefined : orderId));
  } catch {
    console.warn("Analytics could not record gateway initiation.");
  }
}

export function trackWalletPaymentSucceeded(response: unknown, attempt: PaymentAttempt | undefined) {
  try {
    const { transactionId, orderId } = responseIds(response);
    if (transactionId === undefined || orderId === undefined) return;
    const properties = {
      transaction_id: transactionId, payment_method: "wallet", payment_status: "succeeded",
      ...amountProperties(attempt?.amount),
    } as const;
    once(`wallet-payment:${transactionId}`, () => emit("wallet_payment_succeeded", properties, attempt, orderId));
  } catch {
    console.warn("Analytics could not record the wallet payment result.");
  }
}

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { createHash } from "node:crypto";
import { CircleAlertIcon, CircleCheckIcon, CircleXIcon, LoaderCircleIcon } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { getAnalyticsUserId } from "@/lib/analytics-identity";
import { getApiUrl } from "@/lib/api/url";
import { createGatewayResultOccurrence } from "@/lib/payment-analytics";
import { cn } from "@/lib/utils";
import PaymentCallbackReturn from "./PaymentCallbackReturn";

export const metadata: Metadata = {
  title: "نتیجه پرداخت | فودنیکس",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const paymentResultSchema = z.object({
  success: z.boolean(),
  message: z.string().nullish(),
  type: z.enum(["wallet", "order"]),
  source: z.enum(["web", "app"]),
  unique_id: z.guid().nullish(),
  amount: z.number().nonnegative().nullish(),
  transaction_id: z.union([z.string(), z.number()]).nullish(),
  order_id: z.union([z.string(), z.number()]).nullish().catch(undefined),
  user_id: z.union([z.string(), z.number()]).nullish().catch(undefined),
  session_id: z.string().nullish().catch(undefined),
  failure_reason_code: z.string().nullish().catch(undefined),
  payment_status: z.string().nullish(),
  event_time: z.string().nullish().catch(undefined),
});

const callbackResponseSchema = z.object({
  success: z.boolean().optional(),
  message: z.string().nullish(),
  data: paymentResultSchema.nullish(),
});

const uniqueIdSchema = z.guid();
const amountFormatter = new Intl.NumberFormat("fa-IR");
const returnButtonClass = "h-12 w-full rounded-xl bg-(--base-green) font-bold text-zinc-950 hover:bg-(--base-green)/90";

type PaymentResult = z.infer<typeof paymentResultSchema>;

function getCallbackEvent(result: PaymentResult) {
  const userId = typeof result.user_id === "string" && /^usr_[0-9a-f]{8,32}$/i.test(result.user_id)
    ? result.user_id
    : getAnalyticsUserId({ id: result.user_id }) ?? undefined;
  const sessionId = result.session_id && /^[a-zA-Z0-9_-]{1,100}$/.test(result.session_id)
    ? result.session_id : undefined;

  // The same final transaction/outcome keeps its event ID across callback reloads.
  const hash = createHash("sha256")
    .update(`foodnix:gateway-result:v1:${result.type}:${result.success}:${result.transaction_id}`)
    .digest("hex");
  const eventId = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
  const backendTime = result.event_time ? Date.parse(result.event_time) : NaN;
  const eventTime = new Date(Number.isFinite(backendTime) ? backendTime : Date.now()).toISOString();
  return createGatewayResultOccurrence(result, { user_id: userId, session_id: sessionId }, eventId, eventTime);
}

function PaymentReceipt({ result }: { result: PaymentResult }) {
  const { success, message, type, source, amount, transaction_id } = result;
  const StatusIcon = success ? CircleCheckIcon : CircleXIcon;
  const returnPath = type === "wallet"
    ? "/dashboard/wallet"
    : success ? "/dashboard/upcoming-reserve?page=1&cart=empty" : "/dashboard/reserve";
  const appPage = type === "wallet" ? "payment/wallet-return" : "payment/reserve-return";
  const appIntent = source === "app" && result.unique_id
    ? `intent://${appPage}?${new URLSearchParams({ status: success ? "success" : "failed", unique_id: result.unique_id })}#Intent;scheme=foodnix;package=com.hoobernix.foodnix;end`
    : undefined;

  return (
    <>
      <div className={cn(
        "rounded-2xl border px-5 py-7 text-center sm:px-7",
        success
          ? "border-green-200 bg-(--light-green) text-green-800 dark:border-green-500/25 dark:text-green-300"
          : "border-red-200 bg-red-50 text-red-800 dark:border-red-500/25 dark:bg-red-950/40 dark:text-red-300",
      )}>
        <div className={cn(
          "mx-auto mb-4 flex size-16 items-center justify-center rounded-full",
          success ? "bg-green-100 dark:bg-green-500/15" : "bg-red-100 dark:bg-red-500/15",
        )}>
          <StatusIcon className="size-10" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold sm:text-2xl">
          {success ? "پرداخت موفق" : "پرداخت ناموفق"}
        </h1>
        <p className="mt-2 text-sm leading-7 text-foreground">
          {message || (success ? "پرداخت شما با موفقیت انجام شد." : "پرداخت شما انجام نشد.")}
        </p>
      </div>

      <dl className="mt-5 divide-y rounded-xl border bg-background px-4 sm:px-5">
        <div className="flex items-center justify-between gap-3 py-4">
          <dt className="shrink-0 text-sm text-muted-foreground">نوع پرداخت</dt>
          <dd className="text-left text-sm font-bold">{type === "wallet" ? "شارژ کیف پول" : "پرداخت سفارش غذا"}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-4">
          <dt className="shrink-0 text-sm text-muted-foreground">مبلغ پرداخت</dt>
          <dd className="min-w-0 break-words text-left text-lg font-bold tabular-nums">
            {amount == null ? "—" : <>{amountFormatter.format(amount)} <span className="text-xs font-normal">ریال</span></>}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-4">
          <dt className="shrink-0 text-sm text-muted-foreground">شماره پیگیری تراکنش</dt>
          <dd className="min-w-0 break-all text-left text-sm font-bold tabular-nums">
            <bdi dir="ltr">{transaction_id ?? "—"}</bdi>
          </dd>
        </div>
      </dl>

      <div className="mt-6">
        <PaymentCallbackReturn source={source} returnPath={returnPath} appIntent={appIntent} event={getCallbackEvent(result)} className={returnButtonClass} />
      </div>
    </>
  );
}

function CallbackUnavailable({ message, uniqueId }: { message: string; uniqueId?: string }) {
  return (
    <>
      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-7 text-center dark:border-amber-500/25 dark:bg-amber-950/30">
        <CircleAlertIcon className="mx-auto mb-4 size-12 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        <h1 className="text-xl font-bold">نتیجه پرداخت در دسترس نیست</h1>
        <p className="mt-3 text-sm leading-7 text-muted-foreground">{message}</p>
      </div>
      <Button asChild className={cn(returnButtonClass, "mt-6")}>
        {uniqueId ? (
          <a href={`/payment/callback?${new URLSearchParams({ unique_id: uniqueId })}`}>تلاش دوباره</a>
        ) : (
          <Link href="/" prefetch={false}>بازگشت به سایت</Link>
        )}
      </Button>
    </>
  );
}

async function getCallbackResult(uniqueId: string): Promise<{ result: PaymentResult } | { message: string }> {
  const query = new URLSearchParams({ unique_id: uniqueId });
  const unavailableMessage = "دریافت نتیجه پرداخت ممکن نشد. لطفاً دوباره تلاش کنید.";

  try {
    const response = await fetch(getApiUrl(`online-payments/frontend-callback?${query}`), {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    const body = callbackResponseSchema.safeParse(await response.json());

    if (response.ok && body.success && body.data.success === true && body.data.data
      && (!body.data.data.unique_id || body.data.data.unique_id.toLowerCase() === uniqueId.toLowerCase())) {
      return { result: body.data.data };
    }

    const message = body.success && (!response.ok || body.data.success === false) ? body.data.message : undefined;
    return { message: message || unavailableMessage };
  } catch {
    return { message: unavailableMessage };
  }
}

async function CallbackResult({ searchParams }: { searchParams: Promise<{ unique_id?: string | string[] }> }) {
  const { unique_id } = await searchParams;
  const parsedId = uniqueIdSchema.safeParse(unique_id);
  if (!parsedId.success) {
    return <CallbackUnavailable message="شناسه پرداخت معتبر نیست. لطفاً از لینک بازگشت درگاه پرداخت استفاده کنید." />;
  }

  const callback = await getCallbackResult(parsedId.data);
  return "result" in callback
    ? <PaymentReceipt result={callback.result} />
    : <CallbackUnavailable message={callback.message} uniqueId={parsedId.data} />;
}

export default function PaymentCallbackPage({ searchParams }: { searchParams: Promise<{ unique_id?: string | string[] }> }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 px-4 py-8 sm:px-6 sm:py-12">
      <div className="w-full max-w-md">
        <Image src="/assets/images/foodnix-drawer-logo.png" alt="فودنیکس" width={2170} height={725} className="mx-auto mb-6 h-auto w-36 object-contain" />
        <section aria-label="نتیجه پرداخت" className="rounded-3xl border bg-card p-4 shadow-sm sm:p-6">
          <Suspense fallback={
            <div role="status" className="flex min-h-56 flex-col items-center justify-center gap-4 text-center">
              <LoaderCircleIcon className="size-10 animate-spin text-(--base-green)" aria-hidden="true" />
              <h1 className="font-bold">در حال دریافت نتیجه پرداخت</h1>
              <p className="text-sm text-muted-foreground">لطفاً چند لحظه صبر کنید…</p>
            </div>
          }>
            <CallbackResult searchParams={searchParams} />
          </Suspense>
        </section>
      </div>
    </main>
  );
}

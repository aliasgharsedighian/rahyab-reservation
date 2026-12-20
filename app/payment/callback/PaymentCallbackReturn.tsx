"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeftIcon, SmartphoneIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { GatewayResultOccurrence } from "@/lib/analytics";
import { trackGatewayResult } from "@/lib/payment-analytics";

interface PaymentCallbackReturnProps {
  source: "web" | "app";
  returnPath: string;
  appIntent?: string;
  event?: GatewayResultOccurrence;
  className: string;
}

export default function PaymentCallbackReturn({ source, returnPath, appIntent, event, className }: PaymentCallbackReturnProps) {
  useEffect(() => {
    if (event) void trackGatewayResult(event);
  }, [event]);

  function recordBeforeReturn() {
    if (event) void trackGatewayResult(event);
  }

  if (source === "web") {
    return (
      <Button asChild className={className}>
        <Link href={returnPath} prefetch={false} onClick={recordBeforeReturn}>
          بازگشت به سایت
          <ArrowLeftIcon aria-hidden="true" />
        </Link>
      </Button>
    );
  }

  if (!appIntent) {
    return (
      <Button disabled className={className}>
        <SmartphoneIcon aria-hidden="true" />
        بازگشت به اپلیکیشن
      </Button>
    );
  }

  return (
    <Button asChild className={className}>
      <a href={appIntent} onClick={recordBeforeReturn}>
        <SmartphoneIcon aria-hidden="true" />
        بازگشت به اپلیکیشن
      </a>
    </Button>
  );
}

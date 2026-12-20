"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon, XIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import styles from "./sonner.module.css"

const Toaster = ({ toastOptions, ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      dir="rtl"
      closeButton
      containerAriaLabel="اعلان‌ها"
      mobileOffset={{
        top: "max(16px, env(safe-area-inset-top))",
        bottom: "max(16px, env(safe-area-inset-bottom))",
      }}
      icons={{
        success: (
          <CircleCheckIcon className="size-5" aria-hidden="true" />
        ),
        info: (
          <InfoIcon className="size-5" aria-hidden="true" />
        ),
        warning: (
          <TriangleAlertIcon className="size-5" aria-hidden="true" />
        ),
        error: (
          <OctagonXIcon className="size-5" aria-hidden="true" />
        ),
        loading: (
          <Loader2Icon className="size-5 motion-safe:animate-spin" aria-hidden="true" />
        ),
        close: <XIcon className="size-4" aria-hidden="true" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
          "--width": "380px",
        } as React.CSSProperties
      }
      {...props}
      toastOptions={{
        closeButtonAriaLabel: "بستن پیام",
        ...toastOptions,
        classNames: {
          ...toastOptions?.classNames,
          toast: cn(styles.toast, toastOptions?.classNames?.toast),
        },
      }}
    />
  )
}

export { Toaster }

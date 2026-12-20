"use client";

import { createContext, useCallback, useContext, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import { Loader2Icon, LogOutIcon } from "lucide-react";
import { toast } from "sonner";
import logoutCookiesAction from "@/actions/logoutCookiesAction";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { endAnalyticsSession, getAnalyticsSessionId } from "@/lib/auth-analytics";
import { logOut } from "@/redux/features/auth-slice";

const LogoutContext = createContext<((trigger: HTMLElement) => void) | null>(null);

export function useLogout() {
  const requestLogout = useContext(LogoutContext);
  if (!requestLogout) throw new Error("useLogout must be used within LogoutProvider");
  return requestLogout;
}

export function LogoutProvider({ children }: { children: ReactNode }) {
  const dispatch = useDispatch();
  const { push } = useRouter();
  const [open, setOpen] = useState(false);
  const [isLoggingOut, startTransition] = useTransition();
  const logoutInProgress = useRef(false);
  const triggerRef = useRef<HTMLElement | null>(null);

  const requestLogout = useCallback((trigger: HTMLElement) => {
    if (logoutInProgress.current) return;
    triggerRef.current = trigger;
    setOpen(true);
  }, []);

  function handleLogout() {
    if (logoutInProgress.current || isLoggingOut) return;
    logoutInProgress.current = true;
    const sessionId = getAnalyticsSessionId();

    startTransition(async () => {
      try {
        let successMessage: string | undefined;
        try {
          const { data: result } = await apiClient.post<{ status: number; message: string }>("auth/logout");
          if (result?.status === 200) successMessage = result.message || "از حساب کاربری خارج شدید.";
        } catch (error) {
          console.error(error);
        }

        try {
          localStorage.removeItem("token");
        } catch (error) {
          console.warn("Could not remove the persisted auth token", error);
        }
        dispatch(logOut());
        await logoutCookiesAction();
        if (sessionId) endAnalyticsSession("logout", sessionId);
        if (successMessage) toast.success(successMessage);
        setOpen(false);
        push("/login");
      } catch (error) {
        console.error(error);
        toast.error("خروج از حساب کامل نشد. دوباره تلاش کنید.");
      } finally {
        logoutInProgress.current = false;
      }
    });
  }

  return (
    <LogoutContext.Provider value={requestLogout}>
      {children}
      <AlertDialog open={open} onOpenChange={(value) => {
        if (!logoutInProgress.current && !isLoggingOut) setOpen(value);
      }}>
        <AlertDialogContent dir="rtl" className="gap-5 rounded-2xl text-right" onCloseAutoFocus={(event) => {
          const trigger = triggerRef.current;
          if (trigger?.isConnected) {
            event.preventDefault();
            trigger.focus();
          }
          triggerRef.current = null;
        }}>
          <span className="flex size-12 items-center justify-center rounded-full bg-red-500/10 text-red-600 dark:text-red-400">
            <LogOutIcon className="size-6" aria-hidden="true" />
          </span>
          <AlertDialogTitle className="text-lg font-bold">خروج از حساب کاربری</AlertDialogTitle>
          <AlertDialogDescription className="text-right leading-7">مطمئنید می‌خواهید از حساب کاربری خارج شوید؟ سبد رزرو شما پس از خروج پاک می‌شود.</AlertDialogDescription>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel disabled={isLoggingOut}>انصراف</AlertDialogCancel>
            <Button type="button" variant="destructive" disabled={isLoggingOut} aria-busy={isLoggingOut} onClick={handleLogout}>
              {isLoggingOut && <Loader2Icon className="size-4 motion-safe:animate-spin" aria-hidden="true" />}
              {isLoggingOut ? "در حال خروج…" : "بله، خارج می‌شوم"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </LogoutContext.Provider>
  );
}

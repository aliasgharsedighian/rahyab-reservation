import { SidebarProvider } from "@/components/ui/sidebar";
import DashboardSidebar from "./components/DashboardSidebar";
import { cookies } from "next/headers";
import DashboardContent from "./components/DashboardContent";
import { NotificationProvider } from "./context/NotificationContext";
import { NotificationSetupProvider } from "./context/NotificationSetupContext";
import { LogoutProvider } from "./context/LogoutContext";
import WalletChargeGuideModal from "./components/WalletChargeGuideModal";
import PushInstallationSync from "./components/PushInstallationSync";
import { Suspense } from "react";

export const metadata = {
  title: "پیشخوان | فودنیکس",
  description: "پیشخوان فودنیکس؛ رزرو و مدیریت غذای کارکنان",
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get("sidebar_state")?.value === "true";
  return (
    <NotificationProvider>
      <PushInstallationSync />
      <Suspense fallback={null}>
        <WalletChargeGuideModal />
      </Suspense>
      <SidebarProvider
        defaultOpen={defaultOpen}
        className="w-full flex flex-col"
      >
        <NotificationSetupProvider>
          <LogoutProvider>
            <div className="flex min-h-screen">
              <div className="bg-(--dashboard-background) shadow-lg">
                <DashboardSidebar />
              </div>
              <DashboardContent>
                <main className="min-h-[86dvh] ">{children}</main>
              </DashboardContent>
            </div>
          </LogoutProvider>
        </NotificationSetupProvider>
      </SidebarProvider>
    </NotificationProvider>
  );
}

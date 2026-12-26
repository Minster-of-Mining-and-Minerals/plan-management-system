"use client";

import { useEffect } from "react";
import { notFound } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import SocketNotificationProvider from "@/providers/SocketNotificationProvider";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { Header } from "@/components/layout/header";
import { RoutePermissionGuard } from "@/components/guards/RoutePermissionGuard";
import { PagePermissionDiagnostics } from "@/components/guards/PagePermissionDiagnostics";
import { SecuritySettingsBridge } from "@/components/guards/SecuritySettingsBridge";
import { useSession } from "next-auth/react";
import { useAuth } from "@/hooks/use-auth";
import { AUTH_ROUTES, isChangePasswordPath } from "@/constants/authRoutes";
import Loading01 from "@/features/template/component/Loading/Loading01";

export default function PrivateLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, status } = useSession();
  const { isLoading: isAuthLoading } = useAuth();

  const isFirstLogin = session?.user?.is_first_logged_in;
  const isChangePasswordPage = isChangePasswordPath(pathname);

  useEffect(() => {
    if (status === "unauthenticated") {
      notFound();
    }
  }, [status]);

  useEffect(() => {
    if (status === "authenticated") {
      if (session?.user?.region_id) {
        if (pathname === "/profile" || pathname.startsWith("/profile/")) {
          router.replace(`/${session.user.region_id}/profile`);
          return;
        }
        router.replace(`/regions/${session.user.region_id}`);
        return;
      }
      if (session?.user?.company_id) {
        router.replace(`/companies/${session.user.company_id}` as any);
        return;
      }
      if (session?.user?.purchasing_center_id) {
        router.replace(`/purchasing-centers/${session.user.purchasing_center_id}` as any);
        return;
      }
      if (session?.user?.gcl_producer_id) {
        router.replace(`/gcl-producers/${session.user.gcl_producer_id}` as any);
        return;
      }
      if (isFirstLogin && !isChangePasswordPage) {
        router.push(AUTH_ROUTES.changePassword);
      }
    }
  }, [
    status,
    session?.user?.region_id,
    session?.user?.company_id,
    session?.user?.purchasing_center_id,
    session?.user?.gcl_producer_id,
    isFirstLogin,
    isChangePasswordPage,
    router,
  ]);

  if (
    status === "loading" ||
    status === "unauthenticated" ||
    isAuthLoading
  ) {
    return <Loading01 />;
  }

  if (
    session?.user?.region_id ||
    session?.user?.company_id ||
    session?.user?.purchasing_center_id ||
    session?.user?.gcl_producer_id
  ) {
    return <Loading01 />;
  }

  if (isFirstLogin && !isChangePasswordPage) {
    return <Loading01 />;
  }

  const breadcrumb = pathname
    .split("/")
    .filter(Boolean)
    .map((item) => item.charAt(0).toUpperCase() + item.slice(1));

  const title = breadcrumb.join(" / ");

  return (
    <SidebarProvider>
      <SecuritySettingsBridge />
      {!isFirstLogin && <AppSidebar />}
      <SocketNotificationProvider>
      <SidebarInset className="min-w-0">
        <Header title={title || "Dashboard"} />
        <div className="p-6">
          <RoutePermissionGuard>{children}</RoutePermissionGuard>
          <PagePermissionDiagnostics />
        </div>
      </SidebarInset>
      </SocketNotificationProvider>
    </SidebarProvider>
  );
}

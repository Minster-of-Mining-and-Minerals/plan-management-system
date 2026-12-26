"use client";

import { useEffect } from "react";
import { notFound, useParams } from "next/navigation";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import SocketNotificationProvider from "@/providers/SocketNotificationProvider";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { GclProducerAppSidebar } from "@/components/layout/gcl-producer-app-sidebar";
import { Header } from "@/components/layout/header";
import { RoutePermissionGuard } from "@/components/guards/RoutePermissionGuard";
import { SecuritySettingsBridge } from "@/components/guards/SecuritySettingsBridge";
import { useSession } from "next-auth/react";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/usePermissions";
import { AUTH_ROUTES, isChangePasswordPath } from "@/constants/authRoutes";
import { useGetGclProducerByIdQuery } from "@/redux/api/gclApi";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DynamicGclProducerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const requestedProducerId = params?.id;

  const { data: session, status } = useSession();
  const { isLoading: isAuthLoading, roles } = useAuth();
  const { permissions: userPermissions } = usePermissions();

  const isSuperAdmin = roles?.some(
    (r) => String(r).toLowerCase() === "super admin" || String(r).toLowerCase() === "superadmin"
  );
  const canManageGcl =
    userPermissions.includes("GCL_PRODUCERS:READ") ||
    userPermissions.includes("GCL_PRODUCERS:MANAGE") ||
    userPermissions.includes("GCL_OPERATIONS:MANAGE");

  const isAuthorizedAdmin = Boolean(isSuperAdmin || canManageGcl);
  const assignedProducerId = (session?.user as any)?.gcl_producer_id;
  const isFirstLogin = session?.user?.is_first_logged_in;
  const isChangePasswordPage = isChangePasswordPath(pathname);

  const {
    data: producer,
    isLoading: isProducerLoading,
    isError: isProducerError,
  } = useGetGclProducerByIdQuery(requestedProducerId, {
    skip: !requestedProducerId,
  });

  useEffect(() => {
    if (status === "unauthenticated") notFound();
  }, [status]);

  useEffect(() => {
    if (status === "authenticated") {
      if (assignedProducerId) {
        if (requestedProducerId && requestedProducerId !== assignedProducerId) {
          router.replace(`/gcl-producers/${assignedProducerId}` as any);
          return;
        }
      } else if (!isAuthorizedAdmin) {
        if (session?.user?.company_id) {
          router.replace(`/companies/${session.user.company_id}` as any);
        } else if (session?.user?.region_id) {
          router.replace(`/regions/${session.user.region_id}` as any);
        } else {
          router.replace("/dashboard");
        }
        return;
      }

      if (isFirstLogin && !isChangePasswordPage) {
        router.push(AUTH_ROUTES.changePassword);
      }
    }
  }, [
    status,
    assignedProducerId,
    requestedProducerId,
    isAuthorizedAdmin,
    isFirstLogin,
    isChangePasswordPage,
    session,
    router,
  ]);

  if (status === "loading" || status === "unauthenticated" || isAuthLoading || isProducerLoading) {
    return <Loading01 />;
  }

  if (!assignedProducerId && !isAuthorizedAdmin) {
    return <Loading01 />;
  }

  if (assignedProducerId && requestedProducerId && requestedProducerId !== assignedProducerId) {
    return <Loading01 />;
  }

  if (isFirstLogin && !isChangePasswordPage) {
    return <Loading01 />;
  }

  if (isProducerError || !producer) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-3 border rounded-xl p-6">
          <AlertCircle className="h-10 w-10 text-destructive mx-auto" />
          <h2 className="text-lg font-bold">GCL Producer Not Found</h2>
          <p className="text-xs text-muted-foreground">
            The requested GCL producer workspace could not be loaded.
          </p>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/gcl-operations/producers">
              <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
              Back to GCL Producers
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <SocketNotificationProvider>
      <SecuritySettingsBridge />
      <SidebarProvider>
        <GclProducerAppSidebar producerId={requestedProducerId} producerName={producer.name} />
        <SidebarInset className="flex flex-col flex-1 min-w-0">
          <Header />
          <main className="flex-1 p-4 sm:p-6 overflow-x-hidden">
            <RoutePermissionGuard>{children}</RoutePermissionGuard>
          </main>
        </SidebarInset>
      </SidebarProvider>
    </SocketNotificationProvider>
  );
}

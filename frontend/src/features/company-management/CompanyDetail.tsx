"use strict";
"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Building2,
  Users,
  Palette,
  ArrowLeft,
  Mail,
  Phone,
  MapPin,
  Calendar,
  KeyRound,
  Shield,
  ExternalLink,
  Factory,
  FileText,
  LayoutDashboard,
  MonitorSmartphone,
  History,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActiveStatusBadge } from "@/components/ui/active-status-badge";
import { useGetCompanyByIdQuery } from "@/redux/api/companyApi";
import { getFileUrl } from "@/utils/fileUrl";
import { cn } from "@/lib/utils";
import type { ActionButton } from "@/types/tableLayout";
import { CompanyDepartmentManagement } from "./CompanyDepartmentManagement";
import { CompanyUserManagement } from "./CompanyUserManagement";
import { CompanyDashboardView } from "./CompanyDashboardView";
import { CompanySupportSessions } from "@/features/company-managers/CompanySupportSessions";
import { CompanySupportActivity } from "@/features/company-managers/CompanySupportActivity";
import { usePermissions } from "@/hooks/usePermissions";
import { CompanySettingsAndBranding } from "./CompanySettingsAndBranding";
import { CompanyProductionDetailTab } from "@/features/production/CompanyProductionDetailTab";
import { CompanyLicenseList } from "./CompanyLicenseList";
import { CompanyLicenseMapTab } from "./CompanyLicenseMapTab";
import CompanyRoleList from "@/features/template/component/roleList/CompanyRoleList";
import PermissionList from "@/features/template/component/permissionList/permissionList";
import Loading01 from "@/features/template/component/Loading/Loading01";

type TabType =
  | "overview"
  | "departments"
  | "users"
  | "roles"
  | "permissions"
  | "branding"
  | "production"
  | "licenses"
  | "map"
  | "sessions"
  | "activity";

const SUPPORT_TABS: TabType[] = ["overview", "sessions", "activity"];

export function CompanyDetail({ companyId }: { companyId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") as TabType | null;

  const { canAny } = usePermissions();
  // Company managers (and Super Admin) also get Overview, Sessions and Activity.
  const isSupport = canAny(["COMPANY_SUPPORT:READ", "COMPANY_SUPPORT:MANAGE"]);

  const [activeTab, setActiveTabState] = useState<TabType>(
    tabParam &&
      ["departments", "users", "roles", "permissions", "branding", "production", "licenses", "map", ...SUPPORT_TABS].includes(
        tabParam
      )
      ? tabParam
      : "licenses"
  );

  const {
    data: company,
    isLoading,
    isError,
  } = useGetCompanyByIdQuery(companyId);

  const setTab = (tab: TabType) => {
    setActiveTabState(tab);
    const p = new URLSearchParams(searchParams.toString());
    p.set("tab", tab);
    router.push(`/admin/companies/${companyId}?${p.toString()}`);
  };

  const supportTab = (label: string, tab: TabType, icon: ReactNode): ActionButton => ({
    label,
    icon,
    variant: activeTab === tab ? "default" : "outline",
    onClick: () => setTab(tab),
  });

  const sideActionTabs: ActionButton[] = [
    ...(isSupport ? [supportTab("Overview", "overview", <LayoutDashboard className="h-4 w-4" />)] : []),
    {
      label: "Licenses",
      icon: <FileText className="h-4 w-4" />,
      variant: activeTab === "licenses" ? "default" : "outline",
      onClick: () => setTab("licenses"),
    },
    {
      label: "GIS Map",
      icon: <MapPin className="h-4 w-4" />,
      variant: activeTab === "map" ? "default" : "outline",
      onClick: () => setTab("map"),
    },
    {
      label: "Departments",
      icon: <Building2 className="h-4 w-4" />,
      variant: activeTab === "departments" ? "default" : "outline",
      onClick: () => setTab("departments"),
    },
    {
      label: "Users",
      icon: <Users className="h-4 w-4" />,
      variant: activeTab === "users" ? "default" : "outline",
      onClick: () => setTab("users"),
    },
    {
      label: "Roles",
      icon: <KeyRound className="h-4 w-4" />,
      variant: activeTab === "roles" ? "default" : "outline",
      onClick: () => setTab("roles"),
    },
    {
      label: "Permissions",
      icon: <Shield className="h-4 w-4" />,
      variant: activeTab === "permissions" ? "default" : "outline",
      onClick: () => setTab("permissions"),
    },
    {
      label: "Production Reporting",
      icon: <Factory className="h-4 w-4" />,
      variant: activeTab === "production" ? "default" : "outline",
      onClick: () => setTab("production"),
    },
    {
      label: "UI & Configuration",
      icon: <Palette className="h-4 w-4" />,
      variant: activeTab === "branding" ? "default" : "outline",
      onClick: () => setTab("branding"),
    },
    ...(isSupport
      ? [
          supportTab("Sessions", "sessions", <MonitorSmartphone className="h-4 w-4" />),
          supportTab("Activity", "activity", <History className="h-4 w-4" />),
        ]
      : []),
  ];

  const renderTabs = () => (
    <div
      role="tablist"
      aria-label="Company management tabs"
      className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-border bg-card p-2.5 shadow-xs w-fit max-w-full"
    >
      {sideActionTabs.map((action, idx) => {
        const isActive = action.variant === "default";
        return (
          <Button
            key={idx}
            type="button"
            role="tab"
            aria-selected={isActive}
            variant={action.variant || "default"}
            onClick={action.onClick}
            disabled={action.disabled || action.loading}
            className={cn(
              "h-10 rounded-xl px-4 text-xs font-semibold shadow-none transition-all flex items-center space-x-2",
              isActive
                ? "bg-primary text-primary-foreground shadow-xs border-primary"
                : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {action.icon && <span className="h-4 w-4">{action.icon}</span>}
            <span>{action.label}</span>
          </Button>
        );
      })}
    </div>
  );

  if (isLoading) {
    return <Loading01 />;
  }

  if (isError || !company) {
    return (
      <div className="p-8 text-center max-w-md mx-auto">
        <Building2 className="w-12 h-12 text-destructive mx-auto mb-3" />
        <h2 className="text-xl font-bold">Company Not Found</h2>
        <p className="text-sm text-muted-foreground mt-1">
          The requested company record could not be found or has been deactivated.
        </p>
        <Button asChild className="mt-4" variant="outline">
          <Link href="/admin/companies">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Companies List
          </Link>
        </Button>
      </div>
    );
  }

  const logoUrl = company.logo_path ? getFileUrl(company.logo_path) : null;

  return (
    <div className="space-y-6">
      {/* ===================== HEADER ===================== */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card p-6 rounded-lg border shadow-sm">
        <div className="flex items-center space-x-4">
          {logoUrl ? (
            <div className="relative h-16 w-16 rounded-full border-2 border-primary/20 bg-muted/40 p-1 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
              <Image
                src={logoUrl}
                alt={company.name}
                width={60}
                height={60}
                className="max-h-14 w-auto object-contain"
                unoptimized
              />
            </div>
          ) : (
            <div className="h-16 w-16 rounded-full bg-primary/10 border-2 border-primary/20 flex items-center justify-center shrink-0">
              <Building2 className="h-8 w-8 text-primary" />
            </div>
          )}

          <div className="space-y-1">
            {/* Breadcrumb */}
            <nav className="flex items-center space-x-1 text-xs text-muted-foreground">
              <Link
                href="/admin/companies"
                className="hover:text-primary transition-colors flex items-center gap-1"
              >
                <ArrowLeft className="h-3 w-3" />
                Companies
              </Link>
              <span className="text-gray-300">/</span>
              <span className="text-foreground font-medium">{company.name}</span>
            </nav>

            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">{company.name}</h1>
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-primary/10 text-primary">
                {company.code}
              </span>
              <ActiveStatusBadge isActive={company.is_active} />
            </div>

            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
              Independent Company Domain • Mining & Mineral Operations
            </p>

            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground mt-1">
              {company.email && (
                <span className="flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5" />
                  {company.email}
                </span>
              )}
              {company.phone_number && (
                <span className="flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5" />
                  {company.phone_number}
                </span>
              )}
              {company.address && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {company.address}
                </span>
              )}
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                Registered {new Date(company.created_at).toLocaleDateString()}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <Button variant="outline" asChild>
            <Link href="/admin/companies" className="flex items-center gap-2">
              <Building2 className="h-4 w-4" />
              All Companies
            </Link>
          </Button>
          <Button asChild variant="outline" className="gap-1.5">
            <Link href={`/companies/${company.company_id}`} target="_blank">
              <ExternalLink className="w-4 h-4" />
              Open Workspace
            </Link>
          </Button>
        </div>
      </div>

      {/* ===================== TAB CONTENT ===================== */}
      <div>
        {isSupport && activeTab === "overview" && (
          <div className="space-y-6">
            {renderTabs()}
            <CompanyDashboardView overrideCompanyId={company.company_id} hideHeaderNavigation />
          </div>
        )}
        {isSupport && activeTab === "sessions" && (
          <div className="space-y-6">
            {renderTabs()}
            <CompanySupportSessions companyId={company.company_id} />
          </div>
        )}
        {isSupport && activeTab === "activity" && (
          <div className="space-y-6">
            {renderTabs()}
            <CompanySupportActivity companyId={company.company_id} title={`Support activity — ${company.name}`} />
          </div>
        )}
        {activeTab === "licenses" && (
          <div className="space-y-6">
            {renderTabs()}
            <CompanyLicenseList
              companyId={company.company_id}
              companyName={company.name}
              onViewOnMap={() => setTab("map")}
            />
          </div>
        )}
        {activeTab === "map" && (
          <div className="space-y-6">
            {renderTabs()}
            <CompanyLicenseMapTab
              companyId={company.company_id}
              companyName={company.name}
            />
          </div>
        )}
        {activeTab === "departments" && (
          <CompanyDepartmentManagement
            companyId={company.company_id}
            companyName={company.name}
            sideActions={sideActionTabs}
          />
        )}
        {activeTab === "users" && (
          <CompanyUserManagement
            companyId={company.company_id}
            companyName={company.name}
            sideActions={sideActionTabs}
            userDetailBasePath="/users/list"
          />
        )}
        {activeTab === "roles" && (
          <div className="space-y-4">
            <CompanyRoleList
              sideActions={sideActionTabs}
              companyId={company.company_id}
              basePath="/users/roles"
            />
          </div>
        )}
        {activeTab === "permissions" && (
          <div className="space-y-6">
            {renderTabs()}
            <PermissionList isCompanyOnly />
          </div>
        )}
        {activeTab === "production" && (
          <div className="space-y-6">
            {renderTabs()}
            <CompanyProductionDetailTab
              companyId={company.company_id}
            />
          </div>
        )}
        {activeTab === "branding" && (
          <div className="space-y-6">
            {renderTabs()}
            <CompanySettingsAndBranding
              companyId={company.company_id}
              companyName={company.name}
            />
          </div>
        )}
      </div>
    </div>
  );
}

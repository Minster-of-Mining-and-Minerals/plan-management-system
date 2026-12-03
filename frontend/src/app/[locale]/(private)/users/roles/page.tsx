"use client";

import { useSearchParams, useRouter } from "next/navigation";
import RoleList from "@/features/template/component/roleList/roleList";
import RegionalRoleList from "@/features/template/component/roleList/RegionalRoleList";
import CompanyRoleList from "@/features/template/component/roleList/CompanyRoleList";
import PurchasingCenterRoleList from "@/features/template/component/roleList/PurchasingCenterRoleList";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Shield, MapPin, Building2, Store } from "lucide-react";
import { useStructureScope } from "@/hooks/useStructureScope";
import { usePermissions } from "@/hooks/usePermissions";

export default function RolesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isSuperAdmin } = useStructureScope();
  const { can } = usePermissions();

  const canManageRegionalRoles =
    isSuperAdmin ||
    can("REGIONAL_ROLES:READ") ||
    can("REGIONAL_ROLES:MANAGE") ||
    can("REGIONS:MANAGE");
  const canManageCompanyRoles =
    isSuperAdmin ||
    can("COMPANY_ROLES:READ") ||
    can("COMPANY_ROLES:MANAGE") ||
    can("COMPANIES:MANAGE");
  const canManagePurchasingCenterRoles =
    isSuperAdmin ||
    can("PURCHASING_CENTER_ROLES:READ") ||
    can("PURCHASING_CENTER_ROLES:MANAGE") ||
    can("PURCHASING_CENTERS:MANAGE");

  const hasDomainTabs =
    canManageRegionalRoles || canManageCompanyRoles || canManagePurchasingCenterRoles;

  const tabParam = searchParams.get("tab");
  const currentTab =
    tabParam === "purchasing_center" && canManagePurchasingCenterRoles
      ? "purchasing_center"
      : tabParam === "company" && canManageCompanyRoles
      ? "company"
      : tabParam === "regional" && canManageRegionalRoles
      ? "regional"
      : "system";

  const handleTabChange = (val: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (val === "regional" || val === "company" || val === "purchasing_center") {
      params.set("tab", val);
    } else {
      params.delete("tab");
    }
    const query = params.toString() ? `?${params.toString()}` : "";
    router.replace(`/users/roles${query}`);
  };

  if (!hasDomainTabs) {
    return (
      <div className="space-y-4">
        <RoleList />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Tabs value={currentTab} onValueChange={handleTabChange} className="w-full">
        <div>
          <TabsList>
            <TabsTrigger value="system">
              <Shield className="h-4 w-4" />
              <span>System & Sector Roles</span>
            </TabsTrigger>
            {canManageRegionalRoles && (
              <TabsTrigger value="regional">
                <MapPin className="h-4 w-4" />
                <span>Regional Roles</span>
              </TabsTrigger>
            )}
            {canManageCompanyRoles && (
              <TabsTrigger value="company">
                <Building2 className="h-4 w-4" />
                <span>Company Roles</span>
              </TabsTrigger>
            )}
            {canManagePurchasingCenterRoles && (
              <TabsTrigger value="purchasing_center">
                <Store className="h-4 w-4" />
                <span>Purchasing Center Roles</span>
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        <TabsContent value="system" className="mt-4 focus-visible:outline-none">
          <RoleList />
        </TabsContent>

        {canManageRegionalRoles && (
          <TabsContent value="regional" className="mt-4 focus-visible:outline-none">
            <RegionalRoleList />
          </TabsContent>
        )}

        {canManageCompanyRoles && (
          <TabsContent value="company" className="mt-4 focus-visible:outline-none">
            <CompanyRoleList />
          </TabsContent>
        )}

        {canManagePurchasingCenterRoles && (
          <TabsContent value="purchasing_center" className="mt-4 focus-visible:outline-none">
            <PurchasingCenterRoleList />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}


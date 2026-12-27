"use strict";
"use client";

import { useSession } from "next-auth/react";
import { useParams } from "next/navigation";
import { actionFeedback } from "@/components/action-feedback";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/use-auth";
import {
  useGetCompanyBrandingQuery,
  useUpdateCompanyBrandingMutation,
} from "@/redux/api/companyApi";
import Loading01 from "@/features/template/component/Loading/Loading01";
import {
  EntityBrandingSettings,
  type EntityBrandingValues,
} from "@/components/branding/EntityBrandingSettings";

export function CompanySettingsAndBranding({
  companyId: propCompanyId,
  companyName: propCompanyName,
}: {
  companyId?: string;
  companyName?: string;
}) {
  const { data: session } = useSession();
  const params = useParams<{ id?: string }>();
  const companyId = propCompanyId || params?.id || session?.user?.company_id || "";

  const { can } = usePermissions();
  const { roles: userRoles } = useAuth();
  const isSuperAdmin = userRoles?.some(
    (r) => String(r).toLowerCase() === "super admin"
  );

  const canManageBranding =
    can("COMPANY_BRANDING:UPDATE") ||
    can("COMPANY_BRANDING:MANAGE") ||
    can("COMPANIES:MANAGE") ||
    can("SETTINGS:UPDATE") ||
    isSuperAdmin;

  const {
    data: brandingData,
    isLoading,
    refetch,
  } = useGetCompanyBrandingQuery(companyId, {
    skip: !companyId,
  });

  const [updateBranding, { isLoading: isUpdating }] =
    useUpdateCompanyBrandingMutation();

  const handleSave = async (values: EntityBrandingValues) => {
    if (!companyId) return;
    try {
      await updateBranding({
        company_id: companyId,
        data: values as any,
      }).unwrap();
      actionFeedback.success("Company branding settings saved successfully.");
      refetch();
    } catch (err: any) {
      actionFeedback.error(
        err?.data?.message || "Failed to update company branding."
      );
    }
  };

  if (isLoading) {
    return <Loading01 />;
  }

  return (
    <EntityBrandingSettings
      title="Company Settings & Branding"
      subtitle={`Customize workspace identity, logos, navigation, and UI colors${propCompanyName ? ` for ${propCompanyName}` : ""}.`}
      identityCardTitle="Company Workspace Identity"
      identityCardDescription="Official company names and tagline displayed across your portal and reports."
      fallbackShortCode="CMP"
      initialData={brandingData as Partial<EntityBrandingValues>}
      defaults={{
        primary_color: "#0F766E",
        secondary_color: "#64748B",
        accent_color: "#D97706",
      }}
      canManageBranding={canManageBranding}
      isSaving={isUpdating}
      onSave={handleSave}
    />
  );
}

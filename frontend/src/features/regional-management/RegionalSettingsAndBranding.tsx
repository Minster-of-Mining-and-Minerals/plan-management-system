"use client";

import { useSession } from "next-auth/react";
import { useParams } from "next/navigation";
import { actionFeedback } from "@/components/action-feedback";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/use-auth";
import {
  useGetRegionalBrandingQuery,
  useUpdateRegionalBrandingMutation,
} from "@/redux/api/regionApi";
import Loading01 from "@/features/template/component/Loading/Loading01";
import {
  EntityBrandingSettings,
  type EntityBrandingValues,
} from "@/components/branding/EntityBrandingSettings";

export function RegionalSettingsAndBranding() {
  const { data: session } = useSession();
  const params = useParams<{ id?: string }>();
  const regionId = params?.id || session?.user?.region_id || "";

  const { can } = usePermissions();
  const { roles: userRoles } = useAuth();
  const isSuperAdmin = userRoles?.some(
    (r) => String(r).toLowerCase() === "super admin"
  );

  const canManageBranding =
    can("REGIONAL_BRANDING:UPDATE") ||
    can("REGIONAL_BRANDING:MANAGE") ||
    can("SETTINGS:UPDATE") ||
    isSuperAdmin;

  const {
    data: brandingData,
    isLoading,
    refetch,
  } = useGetRegionalBrandingQuery(regionId, {
    skip: !regionId,
  });

  const [updateBranding, { isLoading: isUpdating }] =
    useUpdateRegionalBrandingMutation();

  const handleSave = async (values: EntityBrandingValues) => {
    if (!regionId) return;
    try {
      await updateBranding({
        region_id: regionId,
        data: values as any,
      }).unwrap();
      actionFeedback.success("Regional / zone branding settings saved successfully.");
      refetch();
    } catch (err: any) {
      actionFeedback.error(
        err?.data?.message || "Failed to update branding settings."
      );
    }
  };

  if (isLoading) {
    return <Loading01 />;
  }

  return (
    <EntityBrandingSettings
      title="Regional & Zone Settings & Branding"
      subtitle="Configure authority branding, official emblems, identity titles, navigation, and UI colors."
      identityCardTitle="Authority Identity"
      identityCardDescription="Official system names and tagline displayed across regional and zone workspaces."
      fallbackShortCode="REG"
      initialData={brandingData as Partial<EntityBrandingValues>}
      defaults={{
        primary_color: "#0C4A6E",
        secondary_color: "#64748B",
        accent_color: "#CA8A04",
      }}
      canManageBranding={canManageBranding}
      isSaving={isUpdating}
      onSave={handleSave}
    />
  );
}

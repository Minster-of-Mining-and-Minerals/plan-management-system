"use strict";
"use client";

import { useSession } from "next-auth/react";
import { useParams } from "next/navigation";
import { actionFeedback } from "@/components/action-feedback";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/use-auth";
import {
  useGetPurchasingCenterBrandingQuery,
  useUpdatePurchasingCenterBrandingMutation,
} from "@/redux/api/purchasingCenterApi";
import Loading01 from "@/features/template/component/Loading/Loading01";
import {
  EntityBrandingSettings,
  type EntityBrandingValues,
} from "@/components/branding/EntityBrandingSettings";

export function PurchasingCenterSettingsAndBranding() {
  const { data: session } = useSession();
  const params = useParams<{ id?: string }>();
  const centerId = params?.id || session?.user?.purchasing_center_id || "";

  const { can } = usePermissions();
  const { roles: userRoles } = useAuth();
  const isSuperAdmin = userRoles?.some(
    (r) => String(r).toLowerCase() === "super admin"
  );

  const canManageBranding =
    can("PURCHASING_CENTER_BRANDING:UPDATE") ||
    can("PURCHASING_CENTER_BRANDING:MANAGE") ||
    can("PURCHASING_CENTERS:MANAGE") ||
    can("SETTINGS:UPDATE") ||
    isSuperAdmin;

  const {
    data: brandingData,
    isLoading,
    refetch,
  } = useGetPurchasingCenterBrandingQuery(centerId, {
    skip: !centerId,
  });

  const [updateBranding, { isLoading: isUpdating }] =
    useUpdatePurchasingCenterBrandingMutation();

  const handleSave = async (values: EntityBrandingValues) => {
    if (!centerId) return;
    try {
      await updateBranding({
        purchasing_center_id: centerId,
        data: values as any,
      }).unwrap();
      actionFeedback.success("Purchasing center branding settings saved successfully.");
      refetch();
    } catch (err: any) {
      actionFeedback.error(
        err?.data?.message || "Failed to update purchasing center branding."
      );
    }
  };

  if (isLoading) {
    return <Loading01 />;
  }

  return (
    <EntityBrandingSettings
      title="Purchasing Center Settings & Branding"
      subtitle="Configure official logos, colors, navigation, and system titles for this purchasing center."
      identityCardTitle="Center Identity"
      identityCardDescription="Official center names and tagline displayed across operations and reports."
      fallbackShortCode="PC"
      initialData={brandingData as Partial<EntityBrandingValues>}
      defaults={{
        primary_color: "#0F766E",
        secondary_color: "#0D9488",
        accent_color: "#F59E0B",
      }}
      canManageBranding={canManageBranding}
      isSaving={isUpdating}
      onSave={handleSave}
    />
  );
}

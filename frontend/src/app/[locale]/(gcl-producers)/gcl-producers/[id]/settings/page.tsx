"use client";

import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { actionFeedback } from "@/components/action-feedback";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/use-auth";
import {
  useGetGclBrandingQuery,
  useUpdateGclBrandingMutation,
} from "@/redux/api/gclApi";
import {
  EntityBrandingSettings,
  type EntityBrandingValues,
} from "@/components/branding/EntityBrandingSettings";

export default function GclProducerSettingsPage() {
  const { data: session } = useSession();
  const params = useParams<{ id: string }>();
  const producerId = params?.id || session?.user?.gcl_producer_id || "";

  const { can } = usePermissions();
  const { roles: userRoles } = useAuth();
  const isSuperAdmin = userRoles?.some(
    (r) => String(r).toLowerCase() === "super admin"
  );

  const canManageBranding =
    can("GCL_BRANDING:UPDATE") ||
    can("GCL_BRANDING:MANAGE") ||
    can("GCL_PRODUCERS:MANAGE") ||
    can("SETTINGS:UPDATE") ||
    isSuperAdmin;

  const {
    data: branding,
    isLoading,
    refetch,
  } = useGetGclBrandingQuery(producerId, { skip: !producerId });

  const [updateBranding, { isLoading: isSaving }] =
    useUpdateGclBrandingMutation();

  const handleSave = async (values: EntityBrandingValues) => {
    if (!producerId) return;
    try {
      await updateBranding({
        producerId,
        data: values,
      }).unwrap();
      actionFeedback.success("GCL producer settings & branding saved.");
      refetch();
    } catch (err: any) {
      actionFeedback.error(
        err?.data?.message || "Failed to save GCL producer settings."
      );
    }
  };

  if (isLoading) return <Loading01 />;

  return (
    <EntityBrandingSettings
      title="GCL Producer Settings & Branding"
      subtitle="Configure workspace display names, logos, navigation, and UI theme colors for this GCL producer."
      identityCardTitle="GCL Producer Identity"
      identityCardDescription="Official GCL workspace names and tagline displayed across navigation and production reports."
      fallbackShortCode="GCL"
      initialData={branding as Partial<EntityBrandingValues>}
      defaults={{
        primary_color: "#0F766E",
        secondary_color: "#0EA5E9",
        accent_color: "#38BDF8",
      }}
      canManageBranding={canManageBranding}
      isSaving={isSaving}
      onSave={handleSave}
    />
  );
}

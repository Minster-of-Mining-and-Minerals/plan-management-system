"use client";

import { useParams } from "next/navigation";
import CreatePermissionGroup from "@/features/template/component/permissionGroupList/CreatePermissionGroup";
import { getGclProducerPermissionGroupConfig } from "@/features/template/component/permissionGroupList/permissionGroupSectionConfig";

export default function GclProducerEditPermissionGroupPage() {
  const params = useParams<{ id: string; groupId: string }>();
  const config = getGclProducerPermissionGroupConfig(params?.id);
  return (
    <CreatePermissionGroup
      groupId={params?.groupId}
      config={config}
      gclProducerId={params?.id}
    />
  );
}

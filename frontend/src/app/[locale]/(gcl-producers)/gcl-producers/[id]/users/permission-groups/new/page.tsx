"use client";

import { useParams } from "next/navigation";
import CreatePermissionGroup from "@/features/template/component/permissionGroupList/CreatePermissionGroup";
import { getGclProducerPermissionGroupConfig } from "@/features/template/component/permissionGroupList/permissionGroupSectionConfig";

export default function GclProducerNewPermissionGroupPage() {
  const params = useParams<{ id: string }>();
  const config = getGclProducerPermissionGroupConfig(params?.id);
  return <CreatePermissionGroup config={config} gclProducerId={params?.id} />;
}

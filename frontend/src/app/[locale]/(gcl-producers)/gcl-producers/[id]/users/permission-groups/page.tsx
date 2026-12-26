"use client";

import { useParams } from "next/navigation";
import PermissionGroupList from "@/features/template/component/permissionGroupList/PermissionGroupList";
import { getGclProducerPermissionGroupConfig } from "@/features/template/component/permissionGroupList/permissionGroupSectionConfig";

export default function GclProducerPermissionGroupsPage() {
  const params = useParams<{ id: string }>();
  const config = getGclProducerPermissionGroupConfig(params?.id);
  return <PermissionGroupList config={config} />;
}

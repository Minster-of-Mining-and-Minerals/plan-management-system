"use client";

import { useParams } from "next/navigation";
import CreateRole from "@/features/template/component/roleList/CreateRole";

export default function AdminGclProducerEditRolePage() {
  const params = useParams<{ id: string; roleId: string }>();
  const backPath = params?.id
    ? `/admin/gcl-operations/producers/${params.id}?tab=roles`
    : "/admin/gcl-operations/producers";
  return (
    <CreateRole
      roleId={params?.roleId}
      forceGclProducer={true}
      gclProducerId={params?.id}
      backPath={backPath}
    />
  );
}

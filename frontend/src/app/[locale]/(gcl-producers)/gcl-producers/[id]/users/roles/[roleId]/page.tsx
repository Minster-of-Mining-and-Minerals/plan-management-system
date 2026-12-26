"use client";

import { useParams } from "next/navigation";
import CreateRole from "@/features/template/component/roleList/CreateRole";

export default function GclProducerEditRolePage() {
  const params = useParams<{ id: string; roleId: string }>();
  const backPath = params?.id ? `/gcl-producers/${params.id}/users/roles` : "/users/roles?tab=gcl_producer";
  return <CreateRole roleId={params?.roleId} forceGclProducer={true} backPath={backPath} />;
}

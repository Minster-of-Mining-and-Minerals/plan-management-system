"use client";

import { useParams } from "next/navigation";
import CreateRole from "@/features/template/component/roleList/CreateRole";

export default function GclProducerNewRolePage() {
  const params = useParams<{ id: string }>();
  const backPath = params?.id ? `/gcl-producers/${params.id}/users/roles` : "/users/roles?tab=gcl_producer";
  return <CreateRole forceGclProducer={true} gclProducerId={params?.id} backPath={backPath} />;
}

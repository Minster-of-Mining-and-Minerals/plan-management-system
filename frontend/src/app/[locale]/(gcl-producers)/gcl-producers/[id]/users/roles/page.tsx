"use client";

import { useParams } from "next/navigation";
import GclRoleList from "@/features/template/component/roleList/GclRoleList";

export default function GclProducerRolesPage() {
  const params = useParams<{ id: string }>();
  const basePath = params?.id ? `/gcl-producers/${params.id}/users/roles` : undefined;
  return <GclRoleList producerId={params?.id} basePath={basePath} />;
}

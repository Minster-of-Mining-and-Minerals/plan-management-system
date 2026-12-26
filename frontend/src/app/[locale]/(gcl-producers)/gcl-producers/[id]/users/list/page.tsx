"use client";

import { useParams } from "next/navigation";
import { GclUserManagement } from "@/features/gcl-operations/GclUserManagement";

export default function GclProducerUsersListPage() {
  const params = useParams<{ id: string }>();
  return <GclUserManagement producerId={params?.id} />;
}

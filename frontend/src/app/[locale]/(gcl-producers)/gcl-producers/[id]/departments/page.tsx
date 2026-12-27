"use client";

import { useParams } from "next/navigation";
import { GclDepartmentManagement } from "@/features/gcl-operations/GclDepartmentManagement";

export default function GclProducerDepartmentsPage() {
  const params = useParams<{ id: string }>();
  return <GclDepartmentManagement producerId={params?.id} />;
}

"use client";

import { useParams } from "next/navigation";
import { GclOperationsDashboardView } from "@/features/gcl-operations/GclOperationsDashboardView";

export default function GclProducerDashboardPage() {
  const params = useParams<{ id: string }>();
  return <GclOperationsDashboardView producerId={params?.id} />;
}

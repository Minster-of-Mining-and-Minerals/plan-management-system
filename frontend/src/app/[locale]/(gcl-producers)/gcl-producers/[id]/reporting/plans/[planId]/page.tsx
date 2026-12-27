"use client";

import { useParams } from "next/navigation";
import GclPortalPlanAssignmentsView from "@/features/gcl-operations/GclPortalPlanAssignmentsView";

export default function GclProducerReportingPlanAssignmentsPage() {
  const params = useParams<{ id: string; planId: string }>();
  return <GclPortalPlanAssignmentsView producerId={params?.id} planId={params?.planId} />;
}

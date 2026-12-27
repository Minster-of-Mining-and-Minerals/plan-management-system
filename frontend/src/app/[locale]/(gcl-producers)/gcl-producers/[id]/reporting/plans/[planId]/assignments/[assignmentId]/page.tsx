"use client";

import { useParams } from "next/navigation";
import GclPortalAssignmentPeriodsView from "@/features/gcl-operations/GclPortalAssignmentPeriodsView";

export default function GclProducerAssignmentPeriodsPage() {
  const params = useParams<{ id: string; planId: string; assignmentId: string }>();
  return (
    <GclPortalAssignmentPeriodsView
      producerId={params?.id}
      planId={params?.planId}
      assignmentId={params?.assignmentId}
    />
  );
}

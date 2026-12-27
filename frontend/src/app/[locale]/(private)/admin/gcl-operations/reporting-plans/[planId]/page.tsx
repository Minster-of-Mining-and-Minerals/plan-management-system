"use client";

import { useParams } from "next/navigation";
import GclReportingPlanDetailView from "@/features/gcl-operations/GclReportingPlanDetailView";

export default function AdminGclReportingPlanDetailPage() {
  const params = useParams<{ planId: string }>();
  return <GclReportingPlanDetailView planId={params?.planId} />;
}

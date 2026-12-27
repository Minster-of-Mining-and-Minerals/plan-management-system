"use client";

import { useParams } from "next/navigation";
import GclPortalReportingPlansView from "@/features/gcl-operations/GclPortalReportingPlansView";

export default function GclProducerReportingPage() {
  const params = useParams<{ id: string }>();
  return <GclPortalReportingPlansView producerId={params?.id} />;
}

"use client";

import { useParams } from "next/navigation";
import GclPortalReportingView from "@/features/gcl-operations/GclPortalReportingView";

export default function GclProducerReportingPage() {
  const params = useParams<{ id: string }>();
  return <GclPortalReportingView producerId={params?.id} />;
}

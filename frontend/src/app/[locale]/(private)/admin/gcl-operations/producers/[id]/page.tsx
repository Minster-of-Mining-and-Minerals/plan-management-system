"use client";

import { useParams } from "next/navigation";
import { GclProducerDetail } from "@/features/gcl-operations/GclProducerDetail";

export default function GclProducerDetailPage() {
  const params = useParams<{ id: string }>();
  return <GclProducerDetail producerId={params?.id || ""} />;
}

"use client";

import { useParams } from "next/navigation";
import { UserSessionsAdminView } from "@/features/security-management/UserSessionsAdminView";

export default function GclProducerUserSessionsPage() {
  const params = useParams();
  const producerId = params?.id as string;

  return (
    <div className="p-2">
      <UserSessionsAdminView
        domain="gcl_producer"
        gclProducerId={producerId}
        title="GCL Producer User Sessions & Device Control"
        description="Monitor and manage active user sessions and authorized devices for this GCL producer"
      />
    </div>
  );
}

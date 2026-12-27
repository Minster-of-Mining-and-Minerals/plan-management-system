"use client";

import { useParams } from "next/navigation";
import UserDetailView from "@/features/user-management/UserDetailView";

export default function AdminGclProducerUserDetailPage() {
  const params = useParams<{ id: string; userId: string }>();
  const backPath = params?.id
    ? `/admin/gcl-operations/producers/${params.id}?tab=users`
    : "/admin/gcl-operations/producers";
  return <UserDetailView userId={params?.userId} backPath={backPath} />;
}

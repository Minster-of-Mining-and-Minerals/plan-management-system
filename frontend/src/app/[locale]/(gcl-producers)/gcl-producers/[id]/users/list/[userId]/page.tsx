"use client";

import { useParams } from "next/navigation";
import UserDetailView from "@/features/user-management/UserDetailView";

export default function GclProducerUserDetailPage() {
  const params = useParams<{ id: string; userId: string }>();
  const backPath = params?.id ? `/gcl-producers/${params.id}/users/list` : undefined;
  return <UserDetailView userId={params?.userId} backPath={backPath} />;
}

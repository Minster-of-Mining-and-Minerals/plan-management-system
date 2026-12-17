"use client";

import { useParams, useSearchParams } from "next/navigation";
import { usePathname } from "@/i18n/navigation";
import UserDetailView from "@/features/user-management/UserDetailView";

export default function RegionalUserDetailPage() {
  const params = useParams<{ id: string; userId: string }>();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const isRegionsPrefixed = pathname.includes("/regions/");
  const backOverride = searchParams.get("back");
  const backPath =
    backOverride ||
    (params?.id
      ? isRegionsPrefixed
        ? `/regions/${params.id}/users/list`
        : `/${params.id}/users/list`
      : "/regional/users/list");

  return <UserDetailView userId={params?.userId} backPath={backPath} />;
}


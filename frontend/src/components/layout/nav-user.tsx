"use client";

import { useState } from "react";
import { Building2, Check, Loader2, LogOut, User } from "lucide-react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useDispatch } from "react-redux";
import { toast } from "sonner";

import { baseApi } from "@/redux/baseApi";
import { UserAvatar } from "@/components/common/UserAvatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { performLogout } from "@/utils/logout";

interface NavUserProps {
  user: {
    name: string;
    email: string;
    profileImage?: string | null;
  };
}

export function NavUser({ user }: NavUserProps) {
  const pathname = usePathname();
  const router = useRouter();
  const params = useParams<{ id?: string }>();
  const dispatch = useDispatch();
  const { data: session, update } = useSession();
  const [switchingCompanyId, setSwitchingCompanyId] = useState<string | null>(null);

  const companies = Array.isArray((session?.user as any)?.companies)
    ? (session?.user as any).companies.filter((c: any) => Boolean(c?.company_id))
    : [];
  const activeCompanyId = (session?.user as any)?.company_id as string | undefined;

  const isRegional = Boolean(
    session?.user?.region_id ||
    (params?.id && !pathname.includes("/companies/") && !pathname.includes("/purchasing-centers/") && !pathname.includes("/admin/"))
  );
  const regionId = params?.id || session?.user?.region_id;
  const profileHref = isRegional && regionId ? `/${regionId}/profile` : "/profile";
  // Client-side sign-out: clears the in-memory session as well as the cookie,
  // so the login page doesn't see a stale "authenticated" state afterwards.
  const handleLogout = async () => {
    await performLogout();
  };

  const handleSwitchCompany = async (companyId: string) => {
    if (!companyId || companyId === activeCompanyId || switchingCompanyId) return;
    setSwitchingCompanyId(companyId);
    try {
      const API_BASE = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:4000/api";
      const token =
        (session as any)?.accessToken ||
        (typeof window !== "undefined" ? localStorage.getItem("authToken") : null);

      const res = await fetch(`${API_BASE}/auth/select-company`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ company_id: companyId }),
      });

      const payload = await res.json();
      if (!res.ok || !payload?.success) {
        throw new Error(payload?.message || "Failed to switch company");
      }

      if (payload.token && typeof window !== "undefined") {
        localStorage.setItem("authToken", payload.token);
      }

      await update({
        accessToken: payload.token,
        company_id: payload.data.company_id,
        company_structure_id: payload.data.company_structure_id ?? null,
        company: payload.data.company,
        company_structure: payload.data.company_structure ?? null,
        companies: payload.data.companies || companies,
        requires_company_selection: false,
      });

      dispatch(baseApi.util.resetApiState());
      toast.success(`Switched to ${payload.data?.company?.name || "selected company"}`);
      router.replace(`/companies/${companyId}` as any);
      router.refresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to switch company");
    } finally {
      setSwitchingCompanyId(null);
    }
  };


  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center gap-2 rounded-lg p-2 hover:bg-accent focus:outline-none  ">
          <UserAvatar
            name={user.name}
            profileImage={user.profileImage}
            className="h-8 w-8"
          />
          {/* Hide name/email on mobile, show on md and up */}
          <div className="hidden md:grid flex-1 text-left text-sm leading-tight">
            <span className="truncate font-semibold">{user.name}</span>
            <span className="truncate text-xs text-muted-foreground">
              {user.email}
            </span>
          </div>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="min-w-56 max-w-72 rounded-lg"
        side="bottom"
        align="end"
        sideOffset={4}
      >
        <DropdownMenuLabel className="p-0 font-normal">
          <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
            <UserAvatar
              name={user.name}
              profileImage={user.profileImage}
              className="h-8 w-8"
            />
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-semibold">{user.name}</span>
              <span className="truncate text-xs text-muted-foreground">
                {user.email}
              </span>
            </div>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={profileHref} className="cursor-pointer">
            <User className="mr-2 h-4 w-4" />
            Profile
          </Link>
        </DropdownMenuItem>
        {companies.length > 1 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="px-2 py-1 text-xs font-medium text-muted-foreground">
              Switch Company
            </DropdownMenuLabel>
            <div className="max-h-48 overflow-y-auto">
              {companies.map((entry: any) => {
                const isCurrent = entry.company_id === activeCompanyId;
                const isSwitching = switchingCompanyId === entry.company_id;
                const companyName = entry.company?.name || entry.company_id;
                const structureName = entry.company_structure?.name;
                return (
                  <DropdownMenuItem
                    key={entry.company_id}
                    disabled={isCurrent || Boolean(switchingCompanyId)}
                    onClick={() => handleSwitchCompany(entry.company_id)}
                    className="flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <div className="flex flex-col min-w-0">
                        <span className="truncate text-sm font-medium">{companyName}</span>
                        {structureName && (
                          <span className="truncate text-[11px] text-muted-foreground">
                            {structureName}
                          </span>
                        )}
                      </div>
                    </div>
                    {isSwitching ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
                    ) : isCurrent ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                    ) : null}
                  </DropdownMenuItem>
                );
              })}
            </div>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleLogout}>
          <LogOut className="mr-2 h-4 w-4" />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
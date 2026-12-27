"use client";

import { useEffect, useMemo, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "@/i18n/navigation";
import { useDispatch } from "react-redux";
import Image from "next/image";
import {
  Building2,
  ArrowRight,
  Search,
  LogOut,
  ShieldCheck,
  Sparkles,
  Loader2,
  MapPin,
  Layers,
  AlertCircle,
} from "lucide-react";
import StrataBackground from "@/components/landing/StrataBackground";
import { useBranding } from "@/providers/BrandingProvider";
import { baseApi } from "@/redux/baseApi";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface CompanyEntry {
  company_id: string;
  company_structure_id?: string | null;
  is_primary?: boolean;
  company?: {
    company_id: string;
    name: string;
    tin_number?: string | null;
    license_number?: string | null;
    region?: string | null;
    city?: string | null;
    email?: string | null;
  };
  company_structure?: {
    company_structure_id: string;
    name: string;
  } | null;
}

const API_BASE =
  process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:4000/api";

export default function SelectCompanyPage() {
  const { data: session, status, update } = useSession();
  const router = useRouter();
  const dispatch = useDispatch();
  const { branding } = useBranding();

  const [companies, setCompanies] = useState<CompanyEntry[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/");
      return;
    }
    if (status !== "authenticated" || !session?.user) return;

    const sessionCompanies = (session.user.companies as CompanyEntry[]) || [];
    if (sessionCompanies.length > 0) {
      setCompanies(sessionCompanies);
      setLoadingList(false);
      return;
    }

    // Fallback: fetch /auth/me if session didn't carry companies yet
    const token =
      session.accessToken ||
      (typeof window !== "undefined" ? localStorage.getItem("authToken") : null);
    if (!token) {
      setLoadingList(false);
      return;
    }

    fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((res) => {
        const list: CompanyEntry[] = res?.data?.user?.companies || [];
        if (list.length === 1) {
          router.replace(`/companies/${list[0].company_id}` as any);
          return;
        }
        if (list.length === 0) {
          if (session.user.company_id) {
            router.replace(`/companies/${session.user.company_id}` as any);
          } else {
            router.replace("/dashboard");
          }
          return;
        }
        setCompanies(list);
      })
      .catch(() => {
        setErrorMsg("Could not load your assigned companies. Please try again.");
      })
      .finally(() => setLoadingList(false));
  }, [status, session, router]);

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter((entry) => {
      const name = entry.company?.name?.toLowerCase() || "";
      const tin = entry.company?.tin_number?.toLowerCase() || "";
      const dept = entry.company_structure?.name?.toLowerCase() || "";
      return name.includes(q) || tin.includes(q) || dept.includes(q);
    });
  }, [companies, search]);

  const handleSelectCompany = async (entry: CompanyEntry) => {
    if (selectingId) return;
    setSelectingId(entry.company_id);
    setErrorMsg(null);

    try {
      const token =
        session?.accessToken ||
        (typeof window !== "undefined" ? localStorage.getItem("authToken") : null);

      const res = await fetch(`${API_BASE}/auth/select-company`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ company_id: entry.company_id }),
      });

      const payload = await res.json();
      if (!res.ok || !payload?.success) {
        throw new Error(payload?.message || "Failed to enter company workspace.");
      }

      if (typeof window !== "undefined" && payload.token) {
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

      // Clear any cached RTK Query data from another company before entering
      dispatch(baseApi.util.resetApiState());
      router.replace(`/companies/${entry.company_id}` as any);
    } catch (err: any) {
      setErrorMsg(err?.message || "Unable to select company workspace.");
      setSelectingId(null);
    }
  };

  const userName = session?.user?.name || session?.user?.email || "User";

  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-[#243844] text-white flex flex-col justify-between px-4 py-8 sm:px-8">
      <StrataBackground className="absolute inset-0 -z-20 h-full w-full" />
      <div
        className="absolute inset-0 -z-10 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 80% 70% at 50% 35%, rgba(22,38,48,0.58), rgba(14,26,34,0.86))",
        }}
        aria-hidden="true"
      />

      {/* Top Bar */}
      <header className="mx-auto w-full max-w-6xl flex flex-wrap items-center justify-between gap-4 animate-in fade-in slide-in-from-top-3 duration-500">
        <div className="flex items-center gap-3">
          <Image
            src="/logo-only.png"
            alt={branding.system_name_full}
            width={44}
            height={44}
            className="h-11 w-11 object-contain drop-shadow"
          />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#efc23f]">
              Ministry of Mines • PRMS
            </p>
            <p className="text-sm font-medium text-white/90">
              {branding.system_name_full}
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => signOut({ callbackUrl: "/" })}
          className="border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white"
        >
          <LogOut className="mr-2 h-4 w-4" />
          Sign Out
        </Button>
      </header>

      {/* Main Content */}
      <main className="mx-auto my-8 w-full max-w-5xl">
        <div className="mb-8 text-center animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full border border-[#efc23f]/40 bg-[#efc23f]/15 px-4 py-1.5 text-xs font-semibold text-[#f7da7c] shadow-sm">
            <Sparkles className="h-3.5 w-3.5" />
            Multi-Company Workspace Access
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Welcome, <span className="text-[#efc23f]">{userName}</span>
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[#d7e2e8] sm:text-base">
            Your account is authorized across multiple companies. Please choose the
            company you wish to log into below. All production plans, reports, and
            dashboards will stay strictly scoped to the company you select.
          </p>
        </div>

        {/* Search bar when user has 3+ companies */}
        {companies.length > 2 && (
          <div className="mx-auto mb-6 max-w-md animate-in fade-in duration-500">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by company name, TIN, or department..."
                className="h-11 rounded-xl border-white/25 bg-white/10 pl-10 text-white placeholder:text-white/55 focus-visible:border-[#efc23f] focus-visible:ring-[#efc23f]/25"
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="mx-auto mb-6 flex max-w-2xl items-center gap-2.5 rounded-xl border border-red-400/50 bg-red-950/50 px-4 py-3 text-sm text-red-100">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-300" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loadingList ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-white/80">
            <Loader2 className="h-8 w-8 animate-spin text-[#efc23f]" />
            <p className="text-sm">Loading your authorized companies...</p>
          </div>
        ) : filteredCompanies.length === 0 ? (
          <div className="mx-auto max-w-md rounded-2xl border border-white/15 bg-white/10 p-8 text-center backdrop-blur-md">
            <Building2 className="mx-auto mb-3 h-10 w-10 text-white/50" />
            <p className="text-base font-medium text-white">No matching companies found</p>
            <p className="mt-1 text-sm text-white/70">
              Try adjusting your search filter or contact your administrator.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCompanies.map((entry, idx) => {
              const comp = entry.company;
              const isSelecting = selectingId === entry.company_id;
              return (
                <button
                  key={entry.company_id}
                  type="button"
                  disabled={Boolean(selectingId)}
                  onClick={() => handleSelectCompany(entry)}
                  style={{ animationDelay: `${Math.min(idx * 80, 400)}ms` }}
                  className="group relative flex flex-col justify-between rounded-2xl border border-white/20 bg-white/[0.08] p-6 text-left backdrop-blur-md transition-all duration-300 hover:-translate-y-1.5 hover:border-[#efc23f]/80 hover:bg-white/[0.14] hover:shadow-[0_24px_48px_-16px_rgba(0,0,0,0.6),0_0_0_1px_rgba(239,194,63,0.35)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#efc23f] disabled:cursor-wait disabled:opacity-70 animate-in fade-in slide-in-from-bottom-4 fill-mode-both"
                >
                  <div>
                    <div className="mb-4 flex items-start justify-between gap-2">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#efc23f]/30 bg-[#efc23f]/15 text-[#efc23f] transition-transform duration-300 group-hover:scale-110">
                        <Building2 className="h-6 w-6" />
                      </div>
                      {entry.is_primary && (
                        <Badge className="border-[#efc23f]/40 bg-[#efc23f]/20 text-[#f7da7c] hover:bg-[#efc23f]/25">
                          Primary
                        </Badge>
                      )}
                    </div>

                    <h2 className="text-lg font-bold text-white transition-colors group-hover:text-[#efc23f]">
                      {comp?.name || "Unnamed Company"}
                    </h2>

                    <div className="mt-3 space-y-1.5 text-xs text-[#d4dee4]">
                      {comp?.tin_number && (
                        <p className="flex items-center gap-1.5">
                          <ShieldCheck className="h-3.5 w-3.5 text-[#efc23f]/80" />
                          <span>TIN: {comp.tin_number}</span>
                        </p>
                      )}
                      {(comp?.region || comp?.city) && (
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-white/60" />
                          <span>
                            {[comp?.city, comp?.region].filter(Boolean).join(", ")}
                          </span>
                        </p>
                      )}
                      {entry.company_structure?.name && (
                        <p className="flex items-center gap-1.5">
                          <Layers className="h-3.5 w-3.5 text-white/60" />
                          <span>Dept: {entry.company_structure.name}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-sm font-semibold text-[#f4d986]">
                    <span>
                      {isSelecting ? "Entering workspace..." : "Enter Company Workspace"}
                    </span>
                    {isSelecting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>

      <footer className="mx-auto w-full max-w-6xl text-center text-xs text-white/55">
        Isolated company session • Reporting data is strictly separated per company
      </footer>
    </div>
  );
}

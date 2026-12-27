"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { useSession } from "next-auth/react";
import { DEFAULT_BRANDING } from "@/lib/branding/defaults";
import {
  applyBrandingDocumentMeta,
  applyBrandingTheme,
  resolveBrandingAssetUrl,
} from "@/lib/branding/applyBrandingTheme";
import { useGetPublicBrandingQuery } from "@/redux/api/brandingApi";
import { useGetRegionalBrandingQuery } from "@/redux/api/regionApi";
import { useGetCompanyBrandingQuery } from "@/redux/api/companyApi";
import { useGetPurchasingCenterBrandingQuery } from "@/redux/api/purchasingCenterApi";
import { useGetGclBrandingQuery } from "@/redux/api/gclApi";
import type { BrandingSettings } from "@/redux/types/branding";

type BrandingContextValue = {
  branding: BrandingSettings;
  isLoading: boolean;
  logoPrimaryUrl: string;
  logoSecondaryUrl: string;
  faviconUrl: string;
  isUsingDefault: boolean;
  resolvedFromStructureId: string | null;
  regionId?: string | null;
  companyId?: string | null;
  purchasingCenterId?: string | null;
  gclProducerId?: string | null;
};

const BrandingContext = createContext<BrandingContextValue>({
  branding: DEFAULT_BRANDING,
  isLoading: true,
  logoPrimaryUrl: DEFAULT_BRANDING.logo_primary_path ?? "",
  logoSecondaryUrl: DEFAULT_BRANDING.logo_secondary_path ?? "",
  faviconUrl: DEFAULT_BRANDING.favicon_path ?? "",
  isUsingDefault: true,
  resolvedFromStructureId: null,
  regionId: null,
  companyId: null,
  purchasingCenterId: null,
  gclProducerId: null,
});

function resolveSessionStructureId(
  governmentStructure: unknown
): string | undefined {
  if (!governmentStructure || Array.isArray(governmentStructure)) {
    return undefined;
  }
  const structure = governmentStructure as { government_structure_id?: string };
  return structure.government_structure_id || undefined;
}

export function BrandingProvider({ children }: { children: ReactNode }) {
  const { data: session, status } = useSession();

  const regionId = session?.user?.region_id || null;
  const companyId = session?.user?.company_id || null;
  const purchasingCenterId = session?.user?.purchasing_center_id || null;
  const gclProducerId = session?.user?.gcl_producer_id || null;

  const structureId = useMemo(
    () =>
      !regionId && !companyId && !purchasingCenterId && !gclProducerId
        ? resolveSessionStructureId(session?.user?.government_structure)
        : undefined,
    [regionId, companyId, purchasingCenterId, gclProducerId, session?.user?.government_structure]
  );

  const queryArg = useMemo(
    () => (structureId ? { government_structure_id: structureId } : undefined),
    [structureId]
  );

  // Federal / global branding query (skipped if entity account)
  const { data: federalData, isLoading: federalLoading, isFetching: federalFetching } = useGetPublicBrandingQuery(
    queryArg,
    {
      skip:
        status === "loading" ||
        Boolean(regionId) ||
        Boolean(companyId) ||
        Boolean(purchasingCenterId) ||
        Boolean(gclProducerId),
      refetchOnMountOrArgChange: true,
    }
  );

  // Regional branding query (active only when user belongs to a region)
  const { data: regionalData, isLoading: regionalLoading, isFetching: regionalFetching } = useGetRegionalBrandingQuery(
    regionId as string,
    {
      skip: status === "loading" || !regionId,
      refetchOnMountOrArgChange: true,
    }
  );

  // Company branding query (active only when user belongs to a company)
  const { data: companyData, isLoading: companyLoading, isFetching: companyFetching } = useGetCompanyBrandingQuery(
    companyId as string,
    {
      skip: status === "loading" || !companyId,
      refetchOnMountOrArgChange: true,
    }
  );

  // Purchasing Center branding query (active only when user belongs to a purchasing center)
  const { data: purchasingCenterData, isLoading: purchasingCenterLoading, isFetching: purchasingCenterFetching } = useGetPurchasingCenterBrandingQuery(
    purchasingCenterId as string,
    {
      skip: status === "loading" || !purchasingCenterId,
      refetchOnMountOrArgChange: true,
    }
  );

  // GCL Producer branding query (active only when user belongs to a GCL producer)
  const { data: gclData, isLoading: gclLoading, isFetching: gclFetching } = useGetGclBrandingQuery(
    gclProducerId as string,
    {
      skip: status === "loading" || !gclProducerId,
      refetchOnMountOrArgChange: true,
    }
  );

  const effectiveData = gclProducerId
    ? gclData
    : purchasingCenterId
    ? purchasingCenterData
    : companyId
    ? companyData
    : regionId
    ? regionalData
    : federalData;

  const branding = useMemo<BrandingSettings>(() => {
    if (!effectiveData) return DEFAULT_BRANDING;
    return {
      ...DEFAULT_BRANDING,
      ...(effectiveData as unknown as Partial<BrandingSettings>),
    };
  }, [effectiveData]);

  const isDataLoading = gclProducerId
    ? gclLoading || gclFetching
    : purchasingCenterId
    ? purchasingCenterLoading || purchasingCenterFetching
    : companyId
    ? companyLoading || companyFetching
    : regionId
    ? regionalLoading || regionalFetching
    : federalLoading || federalFetching;

  useEffect(() => {
    if (!effectiveData) return;
    const cssVars =
      effectiveData.css_variables ||
      (effectiveData as { cssVariables?: Record<string, string> }).cssVariables;
    applyBrandingTheme(branding, cssVars);
    applyBrandingDocumentMeta(branding);
  }, [effectiveData, branding]);

  const value = useMemo<BrandingContextValue>(
    () => ({
      branding,
      isLoading: isDataLoading || status === "loading",
      logoPrimaryUrl: resolveBrandingAssetUrl(branding.logo_primary_path),
      logoSecondaryUrl: resolveBrandingAssetUrl(branding.logo_secondary_path),
      faviconUrl: resolveBrandingAssetUrl(branding.favicon_path),
      isUsingDefault: effectiveData?.is_using_default ?? (!structureId && !regionId && !companyId && !purchasingCenterId && !gclProducerId),
      resolvedFromStructureId: federalData?.resolved_from_structure_id ?? null,
      regionId,
      companyId,
      purchasingCenterId,
      gclProducerId,
    }),
    [branding, effectiveData, federalData, isDataLoading, regionId, companyId, purchasingCenterId, gclProducerId, status, structureId]
  );

  return (
    <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>
  );
}

export function useBranding() {
  return useContext(BrandingContext);
}

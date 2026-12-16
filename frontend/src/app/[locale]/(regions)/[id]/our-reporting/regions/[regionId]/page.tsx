"use client";

import RegionDetailPage from "@/app/[locale]/(private)/national-reporting/regions/[regionId]/page";

// Same unit detail page as federal (a zone / woreda below this unit), scoped to this unit's reporting
export default function OurReportingUnitPage() {
  return <RegionDetailPage />;
}

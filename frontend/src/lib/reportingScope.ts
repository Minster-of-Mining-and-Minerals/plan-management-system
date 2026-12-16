/**
 * Cascaded reporting scope (frontend).
 *
 * Regions and zones run their own reporting for the units below them with the
 * same screens as the federal national reporting framework. Inside a region /
 * zone workspace, calls to the federal API (/national-reporting/...) are sent to
 * that unit's own framework (/regional/sub-reporting/:unitId/...), and links to
 * federal pages go to the unit's "Our Reporting" pages.
 *
 * The owner is bound to the auth token that was active when it was set, so a
 * different user signing in never inherits it.
 */

let owner: { unitId: string; token: string | null } | null = null;

function currentToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("authToken");
}

export function setReportingOwner(unitId: string | null | undefined) {
  owner = unitId ? { unitId, token: currentToken() } : null;
}

export function getReportingOwner(): string | null {
  if (!owner) return null;
  if (owner.token !== currentToken()) return null;
  return owner.unitId;
}

const FEDERAL_API = "/national-reporting";

/** Rewrite a federal national-reporting API url to the unit's own framework. */
export function rewriteReportingApiUrl(url: string): string {
  const unitId = getReportingOwner();
  if (!unitId) return url;
  if (url === FEDERAL_API || url.startsWith(`${FEDERAL_API}/`) || url.startsWith(`${FEDERAL_API}?`)) {
    return `/regional/sub-reporting/${unitId}${url.slice(FEDERAL_API.length)}`;
  }
  return url;
}

/** Page path for federal national-reporting pages, mapped into the unit workspace. */
export function reportingPagePath(path: string): string {
  const unitId = getReportingOwner();
  if (!unitId) return path;
  if (path === FEDERAL_API || path.startsWith(`${FEDERAL_API}/`) || path.startsWith(`${FEDERAL_API}?`)) {
    return `/${unitId}/our-reporting${path.slice(FEDERAL_API.length)}`;
  }
  return path;
}

export function isUnitReportingScope(): boolean {
  return !!getReportingOwner();
}

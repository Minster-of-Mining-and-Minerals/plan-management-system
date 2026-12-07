import { PermissionGuard } from "@/utils/PermissionGuard";
import { ShortTermConfigurationsView } from "@/features/short-term-plan/ShortTermConfigurationsView";

export default function ShortTermConfigurationsPage() {
  return (
    <PermissionGuard
      requireAny={[
        "SHORT_TERM_PLAN:VIEW_ALL",
        "SHORT_TERM_PLAN:VIEW_OWN",
        "SHORT_TERM_PLAN:CREATE",
        "SHORT_TERM_PLAN:EDIT",
        "SHORT_TERM_PLAN:MANAGE",
      ]}
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          You do not have permission to access Short-Term Plan Configurations.
        </div>
      }
    >
      <ShortTermConfigurationsView />
    </PermissionGuard>
  );
}

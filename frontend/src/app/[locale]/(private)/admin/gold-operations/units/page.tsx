import { PermissionGuard } from "@/utils/PermissionGuard";
import { MeasurementUnitsView } from "@/features/gold-purchasing/MeasurementUnitsView";

export const metadata = {
  title: "Unit Configuration | Plan Management System",
  description: "Configure global unit categories (Mass, Volume, custom) and measurement units for Gold Operations and Production.",
};

export default function MeasurementUnitsPage() {
  return (
    <PermissionGuard
      requireAny={[
        "GOLD_UNITS:READ",
        "GOLD_UNITS:CREATE",
        "GOLD_UNITS:UPDATE",
        "GOLD_UNITS:MANAGE",
        "UNIT_CATEGORIES:READ",
        "UNIT_CATEGORIES:CREATE",
        "UNIT_CATEGORIES:UPDATE",
        "UNIT_CATEGORIES:MANAGE",
      ]}
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          You do not have permission to access Unit Configuration.
        </div>
      }
    >
      <MeasurementUnitsView />
    </PermissionGuard>
  );
}

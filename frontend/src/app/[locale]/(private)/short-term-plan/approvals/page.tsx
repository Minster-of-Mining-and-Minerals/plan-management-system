import { PermissionGuard } from "@/utils/PermissionGuard";
import { ShortTermApprovalsView } from "@/features/short-term-plan/ShortTermApprovalsView";

export const metadata = {
  title: "Short-Term Report Approvals | Plan Management System",
  description: "Approve or return short-term plan reports from your department hierarchy.",
};

export default function ShortTermApprovalsPage() {
  return (
    <PermissionGuard
      requireAny={["SHORT_TERM_PLAN:APPROVE", "SHORT_TERM_PLAN:MANAGE"]}
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          You do not have permission to approve short-term reports.
        </div>
      }
    >
      <ShortTermApprovalsView />
    </PermissionGuard>
  );
}

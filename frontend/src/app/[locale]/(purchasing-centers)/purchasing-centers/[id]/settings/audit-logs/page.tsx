import SystemAuditLogTable from "@/features/settings/audit-logs/SystemAuditLogTable";

export default async function PurchasingCenterAuditLogsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <SystemAuditLogTable
      portalType="purchasing_center"
      entityId={id}
      title="Purchasing Center Audit Logs"
      description="Track gold purchases, daily reports, ASM sellers, and user changes for this purchasing center"
    />
  );
}

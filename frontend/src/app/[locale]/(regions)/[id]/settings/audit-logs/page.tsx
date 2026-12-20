import SystemAuditLogTable from "@/features/settings/audit-logs/SystemAuditLogTable";

export default async function RegionalAuditLogsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <SystemAuditLogTable
      portalType="regional"
      entityId={id}
      title="Audit Logs"
      description="Track configuration, reporting, issue, and user changes for this administrative unit"
    />
  );
}

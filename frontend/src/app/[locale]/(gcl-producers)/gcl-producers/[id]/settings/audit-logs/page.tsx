import SystemAuditLogTable from "@/features/settings/audit-logs/SystemAuditLogTable";

export default async function GclProducerAuditLogsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <SystemAuditLogTable
      portalType="gcl_producer"
      entityId={id}
      title="GCL Producer Audit Logs"
      description="Track configuration, department, reporting, and user changes for this GCL producer"
    />
  );
}

import SystemAuditLogTable from "@/features/settings/audit-logs/SystemAuditLogTable";

export default async function CompanyAuditLogsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <SystemAuditLogTable
      portalType="company"
      entityId={id}
      title="Company Audit Logs"
      description="Track configuration, licensing, production, and user changes for this company"
    />
  );
}

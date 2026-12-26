"use client";

import { Shield } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { useGetPermissionGroupsQuery } from "@/redux/api/permissionGroupApi";

export default function GclProducerPermissionGroupsPage() {
  const { data: groups = [], isLoading } = useGetPermissionGroupsQuery({
    group_kind: "gcl_producer",
  } as any);

  if (isLoading) return <Loading01 />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">GCL Permission Groups</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Reusable permission bundles scoped to this GCL producer workspace.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Shield className="h-4 w-4 text-teal-600" />
            Permission Groups ({(groups as any[]).length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="py-3 px-4">Group Name</th>
                <th className="py-3 px-3">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(groups as any[]).length === 0 ? (
                <tr>
                  <td colSpan={2} className="py-8 text-center text-muted-foreground">
                    No GCL permission groups created yet.
                  </td>
                </tr>
              ) : (
                (groups as any[]).map((g) => (
                  <tr key={g.permission_group_id} className="hover:bg-muted/20">
                    <td className="py-3 px-4 font-semibold">{g.name}</td>
                    <td className="py-3 px-3 text-muted-foreground">{g.description || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

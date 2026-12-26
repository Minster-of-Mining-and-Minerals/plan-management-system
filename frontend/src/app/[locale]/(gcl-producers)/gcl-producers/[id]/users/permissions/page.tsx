"use client";

import { Key } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { useGetPermissionsQuery } from "@/redux/api/permissionApi";

export default function GclProducerPermissionsPage() {
  const { data: permissions = [], isLoading } = useGetPermissionsQuery({ scope: "gcl_producer" } as any);

  if (isLoading) return <Loading01 />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">GCL Producer Permissions</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Permissions scoped exclusively to the GCL Producers portal.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Key className="h-4 w-4 text-teal-600" />
            Available GCL Permissions ({(permissions as any[]).length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="py-3 px-4">Resource</th>
                <th className="py-3 px-3">Action</th>
                <th className="py-3 px-3">Tier</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(permissions as any[]).map((p) => (
                <tr key={p.permission_id} className="hover:bg-muted/20">
                  <td className="py-2.5 px-4 font-mono font-semibold">{p.resource}</td>
                  <td className="py-2.5 px-3 font-mono">{p.action}</td>
                  <td className="py-2.5 px-3">
                    <Badge variant="outline" className="text-[10px]">{p.permission_tier || "standard"}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

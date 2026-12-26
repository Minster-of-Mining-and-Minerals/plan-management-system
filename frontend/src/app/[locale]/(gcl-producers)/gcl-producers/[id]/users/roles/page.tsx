"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import { Shield, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { actionFeedback } from "@/components/action-feedback";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { useGetRolesQuery, useCreateRoleMutation } from "@/redux/api/roleApi";
import { useGetPermissionsQuery } from "@/redux/api/permissionApi";

export default function GclProducerRolesPage() {
  const params = useParams<{ id: string }>();
  const producerId = params?.id || "";

  const { data: roles = [], isLoading, refetch } = useGetRolesQuery(
    { scope: "gcl_producer", gcl_producer_id: producerId } as any,
    { skip: !producerId }
  );
  const { data: permissions = [] } = useGetPermissionsQuery({ scope: "gcl_producer" } as any);
  const [createRole, { isLoading: isCreating }] = useCreateRoleMutation();

  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedPermIds, setSelectedPermIds] = useState<string[]>([]);

  const togglePerm = (id: string) => {
    setSelectedPermIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createRole({
        name,
        description,
        scope: "gcl_producer",
        gcl_producer_id: producerId,
        permission_ids: selectedPermIds,
      } as any).unwrap();
      actionFeedback.success("GCL producer role created.");
      setIsOpen(false);
      setName("");
      setDescription("");
      setSelectedPermIds([]);
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to create role.");
    }
  };

  if (isLoading) return <Loading01 />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">GCL Producer Roles</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage GCL-scoped roles with permissions restricted strictly to the GCL Producers portal.
          </p>
        </div>
        <Button size="sm" onClick={() => setIsOpen(true)} className="gap-1.5 text-xs">
          <Plus className="h-4 w-4" />
          New Role
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Shield className="h-4 w-4 text-teal-600" />
            Roles ({(roles as any[]).length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="py-3 px-4">Role Name</th>
                <th className="py-3 px-3">Description</th>
                <th className="py-3 px-3 text-center">Scope</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(roles as any[]).map((r) => (
                <tr key={r.role_id} className="hover:bg-muted/20">
                  <td className="py-3 px-4 font-semibold">{r.name}</td>
                  <td className="py-3 px-3 text-muted-foreground">{r.description || "—"}</td>
                  <td className="py-3 px-3 text-center">
                    <Badge variant="outline" className="text-[10px]">{r.scope}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create GCL Producer Role</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Role Name *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} className="h-9 text-xs" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">GCL Portal Permissions ({selectedPermIds.length} selected)</Label>
              <div className="max-h-56 overflow-y-auto border rounded-lg p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {(permissions as any[]).map((p) => (
                  <label key={p.permission_id} className="flex items-center gap-2 text-xs p-1 rounded hover:bg-muted/40 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedPermIds.includes(p.permission_id)}
                      onChange={() => togglePerm(p.permission_id)}
                    />
                    <span className="font-mono text-[11px]">{p.resource}:{p.action}</span>
                  </label>
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isCreating}>Create Role</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

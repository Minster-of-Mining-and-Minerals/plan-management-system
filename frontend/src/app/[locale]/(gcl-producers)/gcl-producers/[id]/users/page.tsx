"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import { Users2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { actionFeedback } from "@/components/action-feedback";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { useGetUsersQuery, useCreateUserMutation } from "@/redux/api/userApi";
import { useGetRolesQuery } from "@/redux/api/roleApi";
import { useGetGclStructuresQuery } from "@/redux/api/gclApi";

export default function GclProducerUsersPage() {
  const params = useParams<{ id: string }>();
  const producerId = params?.id || "";

  const { data: usersData, isLoading, refetch } = useGetUsersQuery(
    { gcl_producer_id: producerId, domain: "gcl_producer" } as any,
    { skip: !producerId }
  );
  const { data: roles = [] } = useGetRolesQuery(
    { scope: "gcl_producer", gcl_producer_id: producerId } as any,
    { skip: !producerId }
  );
  const { data: departments = [] } = useGetGclStructuresQuery(producerId, { skip: !producerId });
  const [createUser, { isLoading: isCreating }] = useCreateUserMutation();

  const users = Array.isArray(usersData) ? usersData : (usersData as any)?.users || (usersData as any)?.data || [];

  const [isOpen, setIsOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [roleId, setRoleId] = useState("");
  const [deptId, setDeptId] = useState("");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createUser({
        full_name: fullName,
        email,
        phone_number: phone || undefined,
        gcl_producer_id: producerId,
        gcl_structure_id: deptId || undefined,
        role_ids: roleId ? [roleId] : [],
      } as any).unwrap();
      actionFeedback.success("GCL producer user created (default password: 12345678).");
      setIsOpen(false);
      setFullName("");
      setEmail("");
      setPhone("");
      setRoleId("");
      setDeptId("");
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to create user.");
    }
  };

  if (isLoading) return <Loading01 />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Users Management</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Create and manage user accounts, roles, and department assignments for this GCL producer.
          </p>
        </div>
        <Button size="sm" onClick={() => setIsOpen(true)} className="gap-1.5 text-xs">
          <Plus className="h-4 w-4" />
          New User
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Users2 className="h-4 w-4 text-teal-600" />
            GCL Producer Users ({users.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="py-3 px-4">Full Name</th>
                <th className="py-3 px-3">Email</th>
                <th className="py-3 px-3">Phone</th>
                <th className="py-3 px-3">Department</th>
                <th className="py-3 px-3">Roles</th>
                <th className="py-3 px-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-muted-foreground">
                    No users found for this GCL producer.
                  </td>
                </tr>
              ) : (
                users.map((u: any) => (
                  <tr key={u.user_id} className="hover:bg-muted/20">
                    <td className="py-3 px-4 font-semibold">{u.full_name}</td>
                    <td className="py-3 px-3">{u.email}</td>
                    <td className="py-3 px-3">{u.phone_number || "—"}</td>
                    <td className="py-3 px-3">{u.gclStructure?.name || "—"}</td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1">
                        {(u.roles || []).map((r: any) => (
                          <Badge key={r.role_id} variant="outline" className="text-[10px]">
                            {r.name}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <Badge variant={u.is_active ? "default" : "secondary"} className="text-[10px]">
                        {u.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create GCL Producer User</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Full Name *</Label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Email *</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Phone Number</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Department</Label>
              <select
                value={deptId}
                onChange={(e) => setDeptId(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="">None / Unassigned</option>
                {departments.map((d) => (
                  <option key={d.gcl_structure_id} value={d.gcl_structure_id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Role *</Label>
              <select
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                required
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="">Select Role...</option>
                {(roles as any[]).map((r) => (
                  <option key={r.role_id} value={r.role_id}>{r.name}</option>
                ))}
              </select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isCreating}>Create User</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Building2,
  Plus,
  Search,
  UserPlus,
  ExternalLink,
  Edit,
  Trash2,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { actionFeedback } from "@/components/action-feedback";
import Loading01 from "@/features/template/component/Loading/Loading01";
import {
  useGetGclProducersQuery,
  useCreateGclProducerMutation,
  useUpdateGclProducerMutation,
  useDeleteGclProducerMutation,
  type GclProducer,
} from "@/redux/api/gclApi";
import { useCreateUserMutation } from "@/redux/api/userApi";
import { useGetRolesQuery } from "@/redux/api/roleApi";

export function GclProducersManagementView() {
  const [search, setSearch] = useState("");
  const { data: producers = [], isLoading, refetch } = useGetGclProducersQuery(
    search ? { search } : undefined
  );
  const { data: gclRoles = [] } = useGetRolesQuery({ scope: "gcl_producer" } as any);

  const [createProducer, { isLoading: isCreating }] = useCreateGclProducerMutation();
  const [updateProducer, { isLoading: isUpdating }] = useUpdateGclProducerMutation();
  const [deleteProducer] = useDeleteGclProducerMutation();
  const [createUser, { isLoading: isCreatingUser }] = useCreateUserMutation();

  // Producer Create/Edit Modal
  const [isProducerModalOpen, setIsProducerModalOpen] = useState(false);
  const [editingProducer, setEditingProducer] = useState<GclProducer | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");

  // Create Admin User Modal
  const [userTargetProducer, setUserTargetProducer] = useState<GclProducer | null>(null);
  const [userFullName, setUserFullName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userPhone, setUserPhone] = useState("");
  const [userRoleId, setUserRoleId] = useState("");

  const openCreateModal = () => {
    setEditingProducer(null);
    setName("");
    setCode("");
    setEmail("");
    setPhone("");
    setAddress("");
    setDescription("");
    setIsProducerModalOpen(true);
  };

  const openEditModal = (p: GclProducer) => {
    setEditingProducer(p);
    setName(p.name);
    setCode(p.code);
    setEmail(p.email || "");
    setPhone(p.phone_number || "");
    setAddress(p.address || "");
    setDescription(p.description || "");
    setIsProducerModalOpen(true);
  };

  const handleSaveProducer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingProducer) {
        await updateProducer({
          id: editingProducer.producer_id,
          data: { name, code, email, phone_number: phone, address, description },
        }).unwrap();
        actionFeedback.success("GCL producer updated.");
      } else {
        await createProducer({
          name,
          code,
          email,
          phone_number: phone,
          address,
          description,
        }).unwrap();
        actionFeedback.success("GCL producer created.");
      }
      setIsProducerModalOpen(false);
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save GCL producer.");
    }
  };

  const handleToggleActive = async (p: GclProducer) => {
    try {
      await updateProducer({
        id: p.producer_id,
        data: { is_active: !p.is_active },
      }).unwrap();
      actionFeedback.success(`GCL producer ${p.is_active ? "deactivated" : "activated"}.`);
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to update status.");
    }
  };

  const handleDelete = async (p: GclProducer) => {
    if (!window.confirm(`Delete GCL producer "${p.name}"?`)) return;
    try {
      await deleteProducer(p.producer_id).unwrap();
      actionFeedback.success("GCL producer deleted.");
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to delete GCL producer.");
    }
  };

  const openCreateAdminUser = (p: GclProducer) => {
    setUserTargetProducer(p);
    setUserFullName("");
    setUserEmail("");
    setUserPhone("");
    const defaultRole =
      (gclRoles as any[]).find((r) => String(r.name).toLowerCase().includes("administrator")) ||
      (gclRoles as any[])[0];
    setUserRoleId(defaultRole?.role_id || "");
  };

  const handleCreateAdminUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userTargetProducer) return;
    try {
      await createUser({
        full_name: userFullName,
        email: userEmail,
        phone_number: userPhone || undefined,
        gcl_producer_id: userTargetProducer.producer_id,
        role_ids: userRoleId ? [userRoleId] : [],
      } as any).unwrap();
      actionFeedback.success(
        `GCL Producer user created for ${userTargetProducer.name} (default password: 12345678).`
      );
      setUserTargetProducer(null);
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to create GCL producer user.");
    }
  };

  if (isLoading) return <Loading01 />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">GCL Producers Management</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Register GCL producer organizations, manage their administration users, and open their /gcl-producers workspace.
          </p>
        </div>

        <Button onClick={openCreateModal} size="sm" className="gap-1.5 text-xs">
          <Plus className="h-4 w-4" />
          New GCL Producer
        </Button>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search GCL producers by name or code..."
          className="pl-9 h-9 text-xs"
        />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Building2 className="h-4 w-4 text-teal-600" />
            GCL Producers ({producers.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="py-3 px-4">Producer</th>
                  <th className="py-3 px-3">Code</th>
                  <th className="py-3 px-3">Contact</th>
                  <th className="py-3 px-3 text-center">Users</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {producers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-muted-foreground">
                      No GCL producers registered yet. Click &ldquo;New GCL Producer&rdquo; to create one.
                    </td>
                  </tr>
                ) : (
                  producers.map((p) => (
                    <tr key={p.producer_id} className="hover:bg-muted/20">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-foreground">{p.name}</div>
                        {p.address && <div className="text-[11px] text-muted-foreground">{p.address}</div>}
                      </td>
                      <td className="py-3 px-3 font-mono">{p.code}</td>
                      <td className="py-3 px-3">
                        <div>{p.email || "—"}</div>
                        <div className="text-[11px] text-muted-foreground">{p.phone_number || ""}</div>
                      </td>
                      <td className="py-3 px-3 text-center font-mono">
                        {p.users?.length || 0}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <Badge
                          variant={p.is_active ? "default" : "secondary"}
                          className={p.is_active ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100" : ""}
                        >
                          {p.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openCreateAdminUser(p)}
                            className="h-7 text-xs px-2 gap-1"
                          >
                            <UserPlus className="h-3 w-3" />
                            Create User
                          </Button>
                          <Button size="sm" variant="outline" asChild className="h-7 text-xs px-2 gap-1">
                            <Link href={`/gcl-producers/${p.producer_id}`}>
                              <ExternalLink className="h-3 w-3" />
                              Open Portal
                            </Link>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openEditModal(p)}
                            className="h-7 px-2 text-xs"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleToggleActive(p)}
                            className="h-7 px-2 text-xs"
                            title={p.is_active ? "Deactivate" : "Activate"}
                          >
                            {p.is_active ? (
                              <XCircle className="h-3.5 w-3.5 text-amber-600" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDelete(p)}
                            className="h-7 px-2 text-xs text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Create / Edit Producer Modal */}
      <Dialog open={isProducerModalOpen} onOpenChange={setIsProducerModalOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingProducer ? "Edit GCL Producer" : "Create GCL Producer"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveProducer} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Producer Name *</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} required className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Code *</Label>
                <Input value={code} onChange={(e) => setCode(e.target.value)} required placeholder="e.g. GCL-CALUB" className="h-9 text-xs font-mono" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Email</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Phone Number</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} className="h-9 text-xs" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Address</Label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} className="h-9 text-xs" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsProducerModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isCreating || isUpdating}>
                {editingProducer ? "Save Changes" : "Create Producer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create GCL Producer Admin User Modal */}
      <Dialog open={!!userTargetProducer} onOpenChange={(o) => !o && setUserTargetProducer(null)}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create GCL Producer User &mdash; {userTargetProducer?.name}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateAdminUser} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Full Name *</Label>
              <Input value={userFullName} onChange={(e) => setUserFullName(e.target.value)} required className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Email *</Label>
              <Input type="email" value={userEmail} onChange={(e) => setUserEmail(e.target.value)} required className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Phone Number</Label>
              <Input value={userPhone} onChange={(e) => setUserPhone(e.target.value)} className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">GCL Producer Role *</Label>
              <select
                value={userRoleId}
                onChange={(e) => setUserRoleId(e.target.value)}
                required
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="">Select Role...</option>
                {(gclRoles as any[]).map((r) => (
                  <option key={r.role_id} value={r.role_id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Default initial password is <span className="font-mono font-semibold">12345678</span> (user will be prompted to change on first login).
            </p>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setUserTargetProducer(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isCreatingUser}>
                Create User
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import {
  Building2,
  Plus,
  UserPlus,
  ExternalLink,
  Edit,
  Trash2,
  CheckCircle2,
  XCircle,
  Eye,
  Mail,
  Users,
  MapPin,
} from "lucide-react";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { ActiveStatusBadge } from "@/components/ui/active-status-badge";
import { matchesActiveInactiveFilter } from "@/utils/tableUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { actionFeedback } from "@/components/action-feedback";
import {
  useGetGclProducersQuery,
  useCreateGclProducerMutation,
  useUpdateGclProducerMutation,
  useDeleteGclProducerMutation,
  type GclProducer,
} from "@/redux/api/gclApi";
import { useCreateUserMutation } from "@/redux/api/userApi";
import { useGetRolesQuery } from "@/redux/api/roleApi";
import type { FilterField, ActionButton } from "@/types/tableLayout";

export function GclProducersManagementView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchQuery = searchParams.get("search") || "";
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const { data: producers = [], isLoading, refetch } = useGetGclProducersQuery({
    search: searchQuery || undefined,
  });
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
        actionFeedback.success("GCL producer registered.");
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

  const filteredData = useMemo(() => {
    const eff = statusFilter === "all" ? "" : statusFilter;
    return producers.filter((p) => matchesActiveInactiveFilter(eff, p.is_active));
  }, [producers, statusFilter]);

  const columns = useMemo<ColumnDef<GclProducer>[]>(() => {
    return [
      {
        accessorKey: "name",
        header: "GCL Producer",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg border border-border bg-muted flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-muted-foreground" />
              </div>
              <div className="min-w-0">
                <div className="font-medium text-foreground flex items-center gap-2">
                  <span>{p.name}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-mono font-semibold">
                    {p.code}
                  </span>
                </div>
                {p.email && (
                  <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                    <Mail className="w-3 h-3" />
                    <span>{p.email}</span>
                  </div>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: "sites_count",
        header: "Sites",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-600">
            <MapPin className="w-4 h-4" />
            <span>{row.original.sites?.length ?? 0}</span>
          </div>
        ),
      },
      {
        id: "users_count",
        header: "Active Users",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 text-sm">
            <Users className="w-4 h-4 text-muted-foreground" />
            <span>{row.original.users?.length ?? 0}</span>
          </div>
        ),
      },
      {
        accessorKey: "is_active",
        header: "Status",
        cell: ({ row }) => <ActiveStatusBadge isActive={row.original.is_active} />,
      },
      {
        accessorKey: "created_at",
        header: "Registered",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {row.original.created_at ? new Date(row.original.created_at).toLocaleDateString() : "—"}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push(`/admin/gcl-operations/producers/${p.producer_id}`)}
                className="h-8 px-2 text-primary hover:text-primary hover:bg-primary/10"
                title="Manage GCL Producer"
              >
                <Eye className="w-4 h-4 mr-1" />
                <span className="text-xs">Manage</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openCreateAdminUser(p)}
                className="h-8 px-2 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                title="Create Producer Admin User"
              >
                <UserPlus className="w-4 h-4 mr-1" />
                <span className="text-xs">User</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                asChild
                className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                title="Open /gcl-producers Portal"
              >
                <Link href={`/gcl-producers/${p.producer_id}`}>
                  <ExternalLink className="w-4 h-4" />
                </Link>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openEditModal(p)}
                className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                title="Edit Producer Info"
              >
                <Edit className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleToggleActive(p)}
                className={`h-8 w-8 p-0 ${
                  p.is_active
                    ? "text-destructive hover:text-destructive hover:bg-destructive/10"
                    : "text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                }`}
                title={p.is_active ? "Deactivate Producer" : "Activate Producer"}
              >
                {p.is_active ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDelete(p)}
                className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                title="Delete Producer"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          );
        },
      },
    ];
  }, [router]);

  const filterFields = useMemo<FilterField[]>(() => [
    {
      key: "status",
      label: "Status",
      type: "select",
      options: [
        { label: "All Statuses", value: "all" },
        { label: "Active", value: "active" },
        { label: "Inactive", value: "inactive" },
      ],
      value: statusFilter,
      onChange: (val) => setStatusFilter(String(val || "all")),
    },
  ], [statusFilter]);

  const actionButtons = useMemo<ActionButton[]>(() => [
    {
      label: "Register GCL Producer",
      icon: <Plus className="h-4 w-4" />,
      variant: "default",
      onClick: openCreateModal,
    },
  ], []);

  return (
    <div className="space-y-6">
      <TableLayout
        title="GCL Producers Management"
        description="Federal administration of GCL producer organizations, independent organizational departments, user accounts, and branding."
        filters={filterFields}
        actions={actionButtons}
      >
        <DataTable columns={columns} data={filteredData} isLoading={isLoading} />
      </TableLayout>

      {/* Create / Edit Producer Modal */}
      <Dialog open={isProducerModalOpen} onOpenChange={setIsProducerModalOpen}>
        <DialogContent className="sm:max-w-[550px] max-h-[80vh] overflow-y-auto">
          <form onSubmit={handleSaveProducer} className="space-y-4">
            <DialogHeader>
              <DialogTitle>
                {editingProducer ? "Edit GCL Producer Details" : "Register New GCL Producer"}
              </DialogTitle>
            </DialogHeader>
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
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className="text-xs" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsProducerModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isCreating || isUpdating}>
                {editingProducer ? "Save Changes" : "Register Producer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create GCL Producer Admin User Modal */}
      <Dialog open={!!userTargetProducer} onOpenChange={(o) => !o && setUserTargetProducer(null)}>
        <DialogContent className="sm:max-w-[460px] max-h-[80vh] overflow-y-auto">
          <form onSubmit={handleCreateAdminUser} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Create GCL Producer User &mdash; {userTargetProducer?.name}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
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
                Default initial password is <span className="font-mono font-semibold">12345678</span>.
              </p>
            </div>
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

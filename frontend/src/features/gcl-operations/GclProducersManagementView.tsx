"use client";

import React, { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import {
  Building2,
  Plus,
  Edit,
  Trash2,
  CheckCircle2,
  XCircle,
  Eye,
  Mail,
  Users,
  MapPin,
  Factory,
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
import { useGetRegionsQuery } from "@/redux/api/regionApi";
import type { FilterField, ActionButton } from "@/types/tableLayout";

export function GclProducersManagementView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchQuery = searchParams.get("search") || "";
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const { data: producers = [], isLoading, refetch } = useGetGclProducersQuery({
    search: searchQuery || undefined,
  });
  const { data: regionsData = [] } = useGetRegionsQuery();
  const regions = useMemo(() => {
    const arr = Array.isArray(regionsData) ? regionsData : (regionsData as any)?.data || [];
    return arr.filter((r: any) => !r.unit_level || r.unit_level === "region");
  }, [regionsData]);

  const [createProducer, { isLoading: isCreating }] = useCreateGclProducerMutation();
  const [updateProducer, { isLoading: isUpdating }] = useUpdateGclProducerMutation();
  const [deleteProducer] = useDeleteGclProducerMutation();

  // Producer Create/Edit Modal
  const [isProducerModalOpen, setIsProducerModalOpen] = useState(false);
  const [editingProducer, setEditingProducer] = useState<GclProducer | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [regionId, setRegionId] = useState("");
  const [locationDetails, setLocationDetails] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");

  const openCreateModal = () => {
    setEditingProducer(null);
    setName("");
    setCode("");
    setRegionId("");
    setLocationDetails("");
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
    setRegionId(p.region_id || "");
    setLocationDetails(p.location_details || "");
    setEmail(p.email || "");
    setPhone(p.phone_number || "");
    setAddress(p.address || "");
    setDescription(p.description || "");
    setIsProducerModalOpen(true);
  };

  const handleSaveProducer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name,
        code,
        region_id: regionId || null,
        location_details: locationDetails || null,
        email: email || null,
        phone_number: phone || null,
        address: address || null,
        description: description || null,
      };
      if (editingProducer) {
        await updateProducer({
          id: editingProducer.producer_id,
          data: payload,
        }).unwrap();
        actionFeedback.success("GCL producer updated.");
      } else {
        await createProducer(payload).unwrap();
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
        id: "region",
        header: "Region & Location",
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium flex items-center gap-1 text-foreground">
              <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
              <span>{row.original.region?.name || "—"}</span>
            </div>
            {row.original.location_details && (
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {row.original.location_details}
              </div>
            )}
          </div>
        ),
      },
      {
        id: "facilities_count",
        header: "Facilities",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-600">
            <Factory className="w-4 h-4" />
            <span>{row.original.facilities?.length ?? 0}</span>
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
                title="View GCL Producer Details"
              >
                <Eye className="w-4 h-4 mr-1" />
                <span className="text-xs">View</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openEditModal(p)}
                className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                title="Edit GCL Producer"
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
        description="Federal administration of GCL producer sites, facilities, organizational departments, user accounts, and branding."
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
                <Input value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. Calub" className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Code *</Label>
                <Input value={code} onChange={(e) => setCode(e.target.value)} required placeholder="e.g. CALUB" className="h-9 text-xs font-mono" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Region *</Label>
                <select
                  value={regionId}
                  onChange={(e) => setRegionId(e.target.value)}
                  required
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">Select Region...</option>
                  {regions.map((r: any) => (
                    <option key={r.region_id} value={r.region_id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Specific Location</Label>
                <Input
                  value={locationDetails}
                  onChange={(e) => setLocationDetails(e.target.value)}
                  placeholder="e.g. Calub Gas Field, Shilabo"
                  className="h-9 text-xs"
                />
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
    </div>
  );
}

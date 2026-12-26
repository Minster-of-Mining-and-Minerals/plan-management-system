"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import {
  ArrowLeft,
  Building2,
  ExternalLink,
  Factory,
  Layers,
  LayoutDashboard,
  MapPin,
  Plus,
  Edit,
  Trash2,
  Users,
  Mail,
  Phone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ActiveStatusBadge } from "@/components/ui/active-status-badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { actionFeedback } from "@/components/action-feedback";
import { cn } from "@/lib/utils";
import {
  useGetGclProducerByIdQuery,
  useGetGclFacilitiesQuery,
  useCreateProducerFacilityMutation,
  useUpdateProducerFacilityMutation,
  useDeleteProducerFacilityMutation,
  useGetGclStructuresQuery,
  useCreateGclStructureMutation,
  useUpdateGclStructureMutation,
  useDeleteGclStructureMutation,
  type GclFacility,
  type GclStructure,
} from "@/redux/api/gclApi";
import { useGetUsersQuery, useCreateUserMutation } from "@/redux/api/userApi";
import { useGetRolesQuery } from "@/redux/api/roleApi";
import { GclOperationsDashboardView } from "./GclOperationsDashboardView";
import type { ActionButton } from "@/types/tableLayout";

type TabType = "overview" | "facilities" | "departments" | "users";

export function GclProducerDetail({ producerId }: { producerId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") as TabType | null;
  const [activeTab, setActiveTab] = useState<TabType>(
    tabParam && ["overview", "facilities", "departments", "users"].includes(tabParam)
      ? tabParam
      : "overview"
  );

  const setTab = (tab: TabType) => {
    setActiveTab(tab);
    const p = new URLSearchParams(searchParams.toString());
    p.set("tab", tab);
    router.push(`/admin/gcl-operations/producers/${producerId}?${p.toString()}`);
  };

  const { data: producer, isLoading, isError } = useGetGclProducerByIdQuery(producerId);
  const { data: facilities = [], isLoading: isFacLoading, refetch: refetchFac } = useGetGclFacilitiesQuery({ producerId });
  const { data: departments = [], isLoading: isDeptLoading, refetch: refetchDept } = useGetGclStructuresQuery(producerId);
  const { data: usersData, isLoading: isUsersLoading, refetch: refetchUsers } = useGetUsersQuery({
    gcl_producer_id: producerId,
    domain: "gcl_producer",
  } as any);
  const { data: gclRoles = [] } = useGetRolesQuery({ scope: "gcl_producer", gcl_producer_id: producerId } as any);

  const users = useMemo(
    () => (Array.isArray(usersData) ? usersData : (usersData as any)?.users || (usersData as any)?.data || []),
    [usersData]
  );

  // Facility mutations & modal
  const [createFacility, { isLoading: isCreatingFac }] = useCreateProducerFacilityMutation();
  const [updateFacility, { isLoading: isUpdatingFac }] = useUpdateProducerFacilityMutation();
  const [deleteFacility] = useDeleteProducerFacilityMutation();
  const [facModalOpen, setFacModalOpen] = useState(false);
  const [editingFac, setEditingFac] = useState<GclFacility | null>(null);
  const [facName, setFacName] = useState("");
  const [facCode, setFacCode] = useState("");
  const [facType, setFacType] = useState("lng_plant");
  const [facDesc, setFacDesc] = useState("");

  // Department mutations & modal
  const [createDept, { isLoading: isCreatingDept }] = useCreateGclStructureMutation();
  const [updateDept, { isLoading: isUpdatingDept }] = useUpdateGclStructureMutation();
  const [deleteDept] = useDeleteGclStructureMutation();
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<GclStructure | null>(null);
  const [deptName, setDeptName] = useState("");
  const [deptCode, setDeptCode] = useState("");
  const [deptParentId, setDeptParentId] = useState("");
  const [deptDesc, setDeptDesc] = useState("");

  // User modal
  const [createUser, { isLoading: isCreatingUser }] = useCreateUserMutation();
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userFullName, setUserFullName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userPhone, setUserPhone] = useState("");
  const [userDeptId, setUserDeptId] = useState("");
  const [userRoleId, setUserRoleId] = useState("");

  const handleSaveFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingFac) {
        await updateFacility({
          producerId,
          facilityId: editingFac.facility_id,
          data: { name: facName, code: facCode, facility_type: facType, description: facDesc },
        }).unwrap();
        actionFeedback.success("Facility updated.");
      } else {
        await createFacility({
          producerId,
          data: { name: facName, code: facCode, facility_type: facType, description: facDesc },
        }).unwrap();
        actionFeedback.success("Facility added.");
      }
      setFacModalOpen(false);
      refetchFac();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save facility.");
    }
  };

  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingDept) {
        await updateDept({
          producerId,
          structureId: editingDept.gcl_structure_id,
          data: { name: deptName, code: deptCode || undefined, description: deptDesc || undefined },
        }).unwrap();
        actionFeedback.success("Department updated.");
      } else {
        await createDept({
          producerId,
          data: { name: deptName, code: deptCode || undefined, parent_id: deptParentId || null, description: deptDesc || undefined },
        }).unwrap();
        actionFeedback.success("Department created.");
      }
      setDeptModalOpen(false);
      refetchDept();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save department.");
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createUser({
        full_name: userFullName,
        email: userEmail,
        phone_number: userPhone || undefined,
        gcl_producer_id: producerId,
        gcl_structure_id: userDeptId || undefined,
        role_ids: userRoleId ? [userRoleId] : [],
      } as any).unwrap();
      actionFeedback.success("GCL producer user created (default password: 12345678).");
      setUserModalOpen(false);
      setUserFullName("");
      setUserEmail("");
      setUserPhone("");
      setUserDeptId("");
      setUserRoleId("");
      refetchUsers();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to create user.");
    }
  };

  const facColumns = useMemo<ColumnDef<GclFacility>[]>(() => [
    {
      accessorKey: "name",
      header: "Facility",
      cell: ({ row }) => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg border bg-muted flex items-center justify-center">
            <Factory className="h-4 w-4 text-primary" />
          </div>
          <div>
            <div className="font-semibold flex items-center gap-2">
              <span>{row.original.name}</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-mono">
                {row.original.code}
              </span>
            </div>
            {row.original.description && (
              <div className="text-xs text-muted-foreground">{row.original.description}</div>
            )}
          </div>
        </div>
      ),
    },
    {
      accessorKey: "facility_type",
      header: "Type",
      cell: ({ row }) => (
        <Badge variant="outline" className="text-xs capitalize">
          {String(row.original.facility_type || "").replace("_", " ")}
        </Badge>
      ),
    },
    {
      accessorKey: "is_active",
      header: "Status",
      cell: ({ row }) => <ActiveStatusBadge isActive={row.original.is_active} />,
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const f = row.original;
        return (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              onClick={() => {
                setEditingFac(f);
                setFacName(f.name);
                setFacCode(f.code);
                setFacType(f.facility_type);
                setFacDesc(f.description || "");
                setFacModalOpen(true);
              }}
            >
              <Edit className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-destructive"
              onClick={async () => {
                if (!window.confirm(`Delete facility "${f.name}"?`)) return;
                await deleteFacility({ producerId, facilityId: f.facility_id }).unwrap();
                actionFeedback.success("Facility deleted.");
                refetchFac();
              }}
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        );
      },
    },
  ], [producerId, deleteFacility, refetchFac]);

  const deptColumns = useMemo<ColumnDef<GclStructure>[]>(() => [
    {
      accessorKey: "name",
      header: "Department",
      cell: ({ row }) => (
        <div className="font-semibold flex items-center gap-2">
          <Layers className="h-4 w-4 text-primary" />
          <span>{row.original.name}</span>
          {row.original.code && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-mono">
              {row.original.code}
            </span>
          )}
        </div>
      ),
    },
    {
      accessorKey: "level",
      header: "Level",
      cell: ({ row }) => <span className="font-mono text-xs">L{row.original.level}</span>,
    },
    {
      id: "users_count",
      header: "Users",
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.users?.length || 0}</span>,
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const d = row.original;
        return (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              onClick={() => {
                setEditingDept(d);
                setDeptName(d.name);
                setDeptCode(d.code || "");
                setDeptParentId(d.parent_id || "");
                setDeptDesc(d.description || "");
                setDeptModalOpen(true);
              }}
            >
              <Edit className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-destructive"
              onClick={async () => {
                if (!window.confirm(`Delete department "${d.name}"?`)) return;
                await deleteDept({ producerId, structureId: d.gcl_structure_id }).unwrap();
                actionFeedback.success("Department deleted.");
                refetchDept();
              }}
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        );
      },
    },
  ], [producerId, deleteDept, refetchDept]);

  const userColumns = useMemo<ColumnDef<any>[]>(() => [
    {
      accessorKey: "full_name",
      header: "User",
      cell: ({ row }) => (
        <div>
          <div className="font-semibold">{row.original.full_name}</div>
          <div className="text-xs text-muted-foreground flex items-center gap-1">
            <Mail className="w-3 h-3" /> {row.original.email}
          </div>
        </div>
      ),
    },
    {
      accessorKey: "phone_number",
      header: "Phone",
      cell: ({ row }) => (
        <span className="text-xs flex items-center gap-1">
          <Phone className="w-3 h-3 text-muted-foreground" />
          {row.original.phone_number || "—"}
        </span>
      ),
    },
    {
      id: "department",
      header: "Department",
      cell: ({ row }) => <span className="text-xs">{row.original.gclStructure?.name || "—"}</span>,
    },
    {
      id: "roles",
      header: "Roles",
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1">
          {(row.original.roles || []).map((r: any) => (
            <Badge key={r.role_id} variant="outline" className="text-[10px]">
              {r.name}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      accessorKey: "is_active",
      header: "Status",
      cell: ({ row }) => <ActiveStatusBadge isActive={row.original.is_active} />,
    },
  ], []);

  if (isLoading) return <Loading01 />;
  if (isError || !producer) {
    return <div className="p-8 text-center text-sm text-muted-foreground">GCL Producer not found.</div>;
  }

  const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: "overview", label: "Overview", icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: "facilities", label: `Facilities (${facilities.length})`, icon: <Factory className="w-4 h-4" /> },
    { id: "departments", label: `Departments (${departments.length})`, icon: <Layers className="w-4 h-4" /> },
    { id: "users", label: `Users (${users.length})`, icon: <Users className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      {/* Header matching CompanyDetail.tsx */}
      <div className="bg-card border border-border rounded-xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl border border-border bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Building2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" size="sm" asChild className="h-7 px-2 text-xs">
                <Link href="/admin/gcl-operations/producers">
                  <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                  GCL Producers
                </Link>
              </Button>
              <span className="text-muted-foreground">/</span>
              <h1 className="text-xl font-bold text-foreground">{producer.name}</h1>
              <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-mono font-semibold">
                {producer.code}
              </span>
              <ActiveStatusBadge isActive={producer.is_active} />
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              {producer.region?.name && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {producer.region.name}
                  {producer.location_details ? ` (${producer.location_details})` : ""}
                </span>
              )}
              {producer.email && (
                <span className="flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5" /> {producer.email}
                </span>
              )}
            </div>
          </div>
        </div>

        <Button size="sm" asChild className="gap-1.5 text-xs shrink-0">
          <Link href={`/gcl-producers/${producer.producer_id}`}>
            <ExternalLink className="h-3.5 w-3.5" />
            Open /gcl-producers Portal
          </Link>
        </Button>
      </div>

      {/* Tab Bar matching CompanyDetail.tsx */}
      <div className="flex items-center gap-1 border-b border-border overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setTab(tab.id)}
            className={cn(
              "flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap",
              activeTab === tab.id
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === "overview" && <GclOperationsDashboardView producerId={producerId} />}

      {activeTab === "facilities" && (
        <TableLayout
          title="Producer Facilities"
          description={`Manage LNG plants, camps, wellheads, and storage facilities under ${producer.name}.`}
          actions={[
            {
              label: "Add Facility",
              icon: <Plus className="h-4 w-4" />,
              variant: "default",
              onClick: () => {
                setEditingFac(null);
                setFacName("");
                setFacCode("");
                setFacType("lng_plant");
                setFacDesc("");
                setFacModalOpen(true);
              },
            } as ActionButton,
          ]}
        >
          <DataTable columns={facColumns} data={facilities} isLoading={isFacLoading} />
        </TableLayout>
      )}

      {activeTab === "departments" && (
        <TableLayout
          title="Departments Management"
          description={`Organizational departments and operational units under ${producer.name}.`}
          actions={[
            {
              label: "New Department",
              icon: <Plus className="h-4 w-4" />,
              variant: "default",
              onClick: () => {
                setEditingDept(null);
                setDeptName("");
                setDeptCode("");
                setDeptParentId("");
                setDeptDesc("");
                setDeptModalOpen(true);
              },
            } as ActionButton,
          ]}
        >
          <DataTable columns={deptColumns} data={departments} isLoading={isDeptLoading} />
        </TableLayout>
      )}

      {activeTab === "users" && (
        <TableLayout
          title="GCL Producer Users"
          description={`Manage user accounts, department assignments, and GCL-scoped roles for ${producer.name}.`}
          actions={[
            {
              label: "Create User",
              icon: <Plus className="h-4 w-4" />,
              variant: "default",
              onClick: () => {
                const defaultRole =
                  (gclRoles as any[]).find((r) => String(r.name).toLowerCase().includes("administrator")) ||
                  (gclRoles as any[])[0];
                setUserRoleId(defaultRole?.role_id || "");
                setUserModalOpen(true);
              },
            } as ActionButton,
          ]}
        >
          <DataTable columns={userColumns} data={users} isLoading={isUsersLoading} />
        </TableLayout>
      )}

      {/* Facility Modal */}
      <Dialog open={facModalOpen} onOpenChange={setFacModalOpen}>
        <DialogContent className="sm:max-w-[460px] max-h-[80vh] overflow-y-auto">
          <form onSubmit={handleSaveFacility} className="space-y-3">
            <DialogHeader>
              <DialogTitle>{editingFac ? "Edit Facility" : "Add Facility"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-1">
              <Label className="text-xs">Facility Name *</Label>
              <Input value={facName} onChange={(e) => setFacName(e.target.value)} required className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Facility Code *</Label>
              <Input value={facCode} onChange={(e) => setFacCode(e.target.value)} required className="h-9 text-xs font-mono" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Facility Type</Label>
              <select
                value={facType}
                onChange={(e) => setFacType(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="lng_plant">LNG Plant</option>
                <option value="camp_dispatch">Camp / Dispatch</option>
                <option value="wellhead">Wellhead / Gathering</option>
                <option value="storage">Storage</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea value={facDesc} onChange={(e) => setFacDesc(e.target.value)} rows={2} className="text-xs" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setFacModalOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isCreatingFac || isUpdatingFac}>
                {editingFac ? "Save Changes" : "Add Facility"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Department Modal */}
      <Dialog open={deptModalOpen} onOpenChange={setDeptModalOpen}>
        <DialogContent className="sm:max-w-[460px] max-h-[80vh] overflow-y-auto">
          <form onSubmit={handleSaveDept} className="space-y-3">
            <DialogHeader>
              <DialogTitle>{editingDept ? "Edit Department" : "Create Department"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-1">
              <Label className="text-xs">Department Name *</Label>
              <Input value={deptName} onChange={(e) => setDeptName(e.target.value)} required className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Code</Label>
              <Input value={deptCode} onChange={(e) => setDeptCode(e.target.value)} className="h-9 text-xs font-mono" />
            </div>
            {!editingDept && (
              <div className="space-y-1">
                <Label className="text-xs">Parent Department</Label>
                <select
                  value={deptParentId}
                  onChange={(e) => setDeptParentId(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">Top-Level Department</option>
                  {departments.map((d) => (
                    <option key={d.gcl_structure_id} value={d.gcl_structure_id}>{d.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea value={deptDesc} onChange={(e) => setDeptDesc(e.target.value)} rows={2} className="text-xs" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setDeptModalOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isCreatingDept || isUpdatingDept}>
                {editingDept ? "Save Changes" : "Create Department"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create User Modal */}
      <Dialog open={userModalOpen} onOpenChange={setUserModalOpen}>
        <DialogContent className="sm:max-w-[460px] max-h-[80vh] overflow-y-auto">
          <form onSubmit={handleCreateUser} className="space-y-3">
            <DialogHeader>
              <DialogTitle>Create GCL Producer User &mdash; {producer.name}</DialogTitle>
            </DialogHeader>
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
              <Label className="text-xs">Department</Label>
              <select
                value={userDeptId}
                onChange={(e) => setUserDeptId(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="">None / Unassigned</option>
                {departments.map((d) => (
                  <option key={d.gcl_structure_id} value={d.gcl_structure_id}>{d.name}</option>
                ))}
              </select>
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
                  <option key={r.role_id} value={r.role_id}>{r.name}</option>
                ))}
              </select>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Default initial password is <span className="font-mono font-semibold">12345678</span>.
            </p>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setUserModalOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isCreatingUser}>Create User</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

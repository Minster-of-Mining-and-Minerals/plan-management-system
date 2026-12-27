"use strict";
"use client";

import { useState, useMemo } from "react";
import { useSession } from "next-auth/react";
import { useSearchParams, useRouter } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import {
  Users,
  Plus,
  Edit,
  Eye,
  Shield,
  Building2,
  Mail,
  Phone,
  Power,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ActiveStatusBadge } from "@/components/ui/active-status-badge";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectTrigger,
  SelectItem,
  SelectContent,
  SelectValue,
} from "@/components/ui/select";
import {
  useGetUsersQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useToggleUserStatusMutation,
  useResetUserPasswordMutation,
} from "@/redux/api/userApi";
import { useGetGclStructuresQuery } from "@/redux/api/gclApi";
import { useGetRolesQuery } from "@/redux/api/roleApi";
import { actionFeedback } from "@/components/action-feedback";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/use-auth";
import type { User } from "@/redux/types/user";
import type { FilterField, ActionButton } from "@/types/tableLayout";
import Loading01 from "@/features/template/component/Loading/Loading01";

export function GclUserManagement({
  producerId: propProducerId,
  producerName: propProducerName,
  sideActions,
  userDetailBasePath,
}: {
  producerId?: string;
  producerName?: string;
  sideActions?: ActionButton[];
  userDetailBasePath?: string;
}) {
  const router = useRouter();
  const { data: session } = useSession();
  const producerId = propProducerId || (session?.user as any)?.gcl_producer_id;

  const { can } = usePermissions();
  const { roles: userRoles } = useAuth();
  const isSuperAdmin = userRoles?.some((r) => String(r).toLowerCase() === "super admin");

  const canRead =
    can("GCL_USERS:READ") ||
    can("GCL_USERS:MANAGE") ||
    can("GCL_PRODUCERS:MANAGE") ||
    isSuperAdmin;
  const canCreate =
    can("GCL_USERS:CREATE") ||
    can("GCL_USERS:MANAGE") ||
    can("GCL_PRODUCERS:MANAGE") ||
    isSuperAdmin;
  const canUpdate =
    can("GCL_USERS:UPDATE") ||
    can("GCL_USERS:MANAGE") ||
    can("GCL_PRODUCERS:MANAGE") ||
    isSuperAdmin;
  const canAssignRole =
    can("GCL_USERS:ASSIGN_ROLE") ||
    can("GCL_USERS:MANAGE") ||
    can("GCL_PRODUCERS:MANAGE") ||
    isSuperAdmin;

  const searchParams = useSearchParams();
  const [statusFilter, setStatusFilter] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const searchQuery = searchParams.get("search") || "";

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewingUser, setViewingUser] = useState<any | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [selectedDeptId, setSelectedDeptId] = useState<string>("none");
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");

  const { data: usersData, isLoading: loadingUsers, refetch } = useGetUsersQuery(
    { gcl_producer_id: producerId, domain: "gcl_producer" } as any,
    { skip: !producerId }
  );
  const { data: departments = [] } = useGetGclStructuresQuery(producerId || "", {
    skip: !producerId,
  });
  const { data: gclRoles = [] } = useGetRolesQuery(
    { scope: "gcl_producer", gcl_producer_id: producerId } as any,
    { skip: !producerId }
  );

  const [createUser, { isLoading: isCreating }] = useCreateUserMutation();
  const [updateUser, { isLoading: isUpdating }] = useUpdateUserMutation();
  const [toggleUserStatus] = useToggleUserStatusMutation();
  const [resetUserPassword] = useResetUserPasswordMutation();

  const users: User[] = useMemo(
    () => (Array.isArray(usersData) ? usersData : (usersData as any)?.users || (usersData as any)?.data || []),
    [usersData]
  );

  const filteredUsers = useMemo(() => {
    return users.filter((u: any) => {
      if (statusFilter === "active" && !u.is_active) return false;
      if (statusFilter === "inactive" && u.is_active) return false;
      if (deptFilter && u.gcl_structure_id !== deptFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${u.full_name || ""} ${u.email || ""} ${u.phone_number || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, statusFilter, deptFilter, searchQuery]);

  const openCreateModal = () => {
    setEditingUser(null);
    setFullName("");
    setEmail("");
    setPhoneNumber("");
    setSelectedDeptId("none");
    const defaultRole =
      (gclRoles as any[]).find((r) => String(r.name).toLowerCase().includes("administrator")) ||
      (gclRoles as any[])[0];
    setSelectedRoleId(defaultRole?.role_id || "");
    setIsModalOpen(true);
  };

  const openEditModal = (u: any) => {
    setEditingUser(u);
    setFullName(u.full_name || "");
    setEmail(u.email || "");
    setPhoneNumber(u.phone_number || "");
    setSelectedDeptId(u.gcl_structure_id || "none");
    setSelectedRoleId(u.roles?.[0]?.role_id || "");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!producerId) return;
    try {
      if (editingUser) {
        await updateUser({
          id: editingUser.user_id,
          data: {
            full_name: fullName.trim(),
            email: email.trim() || undefined,
            phone_number: phoneNumber.trim() || undefined,
            gcl_structure_id: selectedDeptId === "none" ? null : selectedDeptId,
            ...(canAssignRole && selectedRoleId ? { role_ids: [selectedRoleId] } : {}),
          } as any,
        }).unwrap();
        actionFeedback.success("User updated successfully.");
      } else {
        await createUser({
          full_name: fullName.trim(),
          email: email.trim(),
          phone_number: phoneNumber.trim() || undefined,
          gcl_producer_id: producerId,
          gcl_structure_id: selectedDeptId === "none" ? undefined : selectedDeptId,
          role_ids: selectedRoleId ? [selectedRoleId] : [],
        } as any).unwrap();
        actionFeedback.success("GCL user created successfully (default password: 12345678).");
      }
      setIsModalOpen(false);
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save user.");
    }
  };

  const columns: ColumnDef<any>[] = [
    {
      accessorKey: "full_name",
      header: "User",
      cell: ({ row }) => {
        const u = row.original;
        return (
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-full bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 flex items-center justify-center font-bold text-xs shrink-0">
              {(u.full_name || "U").slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="font-semibold text-foreground">{u.full_name}</div>
              <div className="text-xs text-muted-foreground flex items-center gap-1">
                <Mail className="h-3 w-3" />
                {u.email}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "phone_number",
      header: "Phone",
      cell: ({ row }) => (
        <span className="text-xs flex items-center gap-1 text-muted-foreground">
          <Phone className="h-3 w-3" />
          {row.original.phone_number || "—"}
        </span>
      ),
    },
    {
      id: "department",
      header: "Department",
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1 text-xs">
          <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
          {row.original.gclStructure?.name || "Unassigned"}
        </span>
      ),
    },
    {
      id: "roles",
      header: "Role",
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1">
          {(row.original.roles || []).map((r: any) => (
            <span
              key={r.role_id}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-teal-50 text-teal-700 border border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800"
            >
              <Shield className="h-3 w-3" />
              {r.name}
            </span>
          ))}
        </div>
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
        const u = row.original;
        return (
          <div className="flex items-center gap-1">
            {canRead && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-blue-600 hover:text-blue-700"
                onClick={() => {
                  const targetPath = userDetailBasePath
                    ? `${userDetailBasePath}/${u.user_id}`
                    : `/gcl-producers/${producerId}/users/list/${u.user_id}`;
                  router.push(targetPath);
                }}
                title="View User Details"
              >
                <Eye className="h-4 w-4" />
              </Button>
            )}
            {canUpdate && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                onClick={() => openEditModal(u)}
                title="Edit User"
              >
                <Edit className="h-4 w-4" />
              </Button>
            )}
            {canUpdate && (
              <Button
                variant="ghost"
                size="sm"
                className={`h-8 w-8 p-0 ${
                  u.is_active ? "text-destructive hover:bg-destructive/10" : "text-emerald-600 hover:bg-emerald-50"
                }`}
                onClick={async () => {
                  try {
                    await toggleUserStatus(u.user_id).unwrap();
                    actionFeedback.success(`User ${u.is_active ? "deactivated" : "activated"}.`);
                    refetch();
                  } catch (err: any) {
                    actionFeedback.error(err?.data?.message || "Failed to toggle user status.");
                  }
                }}
                title={u.is_active ? "Deactivate User" : "Activate User"}
              >
                <Power className="h-4 w-4" />
              </Button>
            )}
            {canUpdate && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-muted-foreground hover:text-amber-600"
                onClick={async () => {
                  if (!window.confirm(`Reset password for "${u.full_name}" to default?`)) return;
                  try {
                    await resetUserPassword(u.user_id).unwrap();
                    actionFeedback.success("Password reset to default (12345678).");
                  } catch (err: any) {
                    actionFeedback.error(err?.data?.message || "Failed to reset password.");
                  }
                }}
                title="Reset Password"
              >
                <RotateCcw className="h-4 w-4" />
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const filters: FilterField[] = [
    {
      key: "department",
      label: "Department",
      type: "select",
      options: [
        { label: "All Departments", value: "" },
        ...departments.map((d) => ({ label: d.name, value: d.gcl_structure_id })),
      ],
      value: deptFilter,
      onChange: (val) => setDeptFilter(String(val || "")),
    },
    {
      key: "status",
      label: "Status",
      type: "select",
      options: [
        { label: "All Statuses", value: "" },
        { label: "Active", value: "active" },
        { label: "Inactive", value: "inactive" },
      ],
      value: statusFilter,
      onChange: (val) => setStatusFilter(String(val || "")),
    },
  ];

  const actions: ActionButton[] = [
    ...(canCreate
      ? [
          {
            label: "Create User",
            icon: <Plus className="h-4 w-4" />,
            variant: "default" as const,
            onClick: openCreateModal,
          },
        ]
      : []),
    ...(sideActions || []),
  ];

  if (loadingUsers) return <Loading01 />;

  return (
    <div className="space-y-4">
      <TableLayout
        title={propProducerName ? `${propProducerName} — Users` : "GCL Producer Users"}
        description="Manage user accounts, GCL department assignments, and GCL-scoped roles."
        filters={filters}
        actions={actions}
      >
        <DataTable columns={columns} data={filteredUsers} isLoading={loadingUsers} />
      </TableLayout>

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-[480px] max-h-[80vh] overflow-y-auto">
          <form onSubmit={handleSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                {editingUser ? "Edit GCL Producer User" : "Create GCL Producer User"}
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium">Full Name *</label>
                <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required className="h-9 text-xs" />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">Email *</label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-9 text-xs" />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">Phone Number</label>
                <Input value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} className="h-9 text-xs" />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">Department</label>
                <Select value={selectedDeptId} onValueChange={setSelectedDeptId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select Department" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None / Unassigned</SelectItem>
                    {departments.map((d) => (
                      <SelectItem key={d.gcl_structure_id} value={d.gcl_structure_id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {canAssignRole && (
                <div className="space-y-1">
                  <label className="text-xs font-medium">GCL Role *</label>
                  <Select value={selectedRoleId} onValueChange={setSelectedRoleId}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Select Role" />
                    </SelectTrigger>
                    <SelectContent>
                      {(gclRoles as any[]).map((r) => (
                        <SelectItem key={r.role_id} value={r.role_id}>
                          {r.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isCreating || isUpdating}>
                {editingUser ? "Save Changes" : "Create User"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* View User Detail Modal */}
      <Dialog open={Boolean(viewingUser)} onOpenChange={(o) => !o && setViewingUser(null)}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              User Details
            </DialogTitle>
          </DialogHeader>
          {viewingUser && (
            <div className="space-y-4 text-xs">
              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/40 border">
                <div className="h-10 w-10 rounded-full bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 flex items-center justify-center font-bold text-sm shrink-0">
                  {(viewingUser.full_name || "U").slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-sm text-foreground truncate">{viewingUser.full_name}</p>
                  <p className="text-muted-foreground truncate">{viewingUser.email}</p>
                </div>
                <ActiveStatusBadge isActive={viewingUser.is_active} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-2.5 rounded-md border bg-background">
                  <p className="text-[11px] text-muted-foreground">Phone Number</p>
                  <p className="font-medium mt-0.5">{viewingUser.phone_number || "—"}</p>
                </div>
                <div className="p-2.5 rounded-md border bg-background">
                  <p className="text-[11px] text-muted-foreground">Department</p>
                  <p className="font-medium mt-0.5">{viewingUser.gclStructure?.name || "Unassigned"}</p>
                </div>
                <div className="p-2.5 rounded-md border bg-background col-span-2">
                  <p className="text-[11px] text-muted-foreground">Assigned Role(s)</p>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {(viewingUser.roles || []).length === 0 ? (
                      <span className="text-muted-foreground">No role assigned</span>
                    ) : (
                      (viewingUser.roles || []).map((r: any) => (
                        <span
                          key={r.role_id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-teal-50 text-teal-700 border border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800"
                        >
                          <Shield className="h-3 w-3" />
                          {r.name}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setViewingUser(null)}>
              Close
            </Button>
            {canUpdate && viewingUser && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const target = viewingUser;
                  setViewingUser(null);
                  openEditModal(target);
                }}
              >
                <Edit className="h-3.5 w-3.5 mr-1.5" />
                Edit User
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

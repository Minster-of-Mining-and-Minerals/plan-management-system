"use client";

import { useState, useEffect, useMemo } from "react";
import { useForm, Controller } from "react-hook-form";
import { createFormResolver } from "@/lib/zod-form";
import * as z from "zod";
import { 
  useGetUserByIdQuery, 
  useDeleteUserMutation,
  useUpdateUserMutation,
  useToggleUserStatusMutation,
  useResetUserPasswordMutation,
} from "@/redux/api/userApi";
import { useGetRolesQuery } from "@/redux/api/roleApi";
import { useGetGovernmentStructuresQuery } from "@/redux/api/governmentStructureApi";
import { useGetInternalStructuresQuery } from "@/redux/api/internalStructureApi";
import {
  useGetRegionalStructuresQuery,
  useGetRegionalRolesQuery,
} from "@/redux/api/regionApi";
import {
  useGetCompaniesQuery,
  useGetCompanyStructuresQuery,
  useGetCompanyRolesQuery,
} from "@/redux/api/companyApi";
import { useGetGclStructuresQuery } from "@/redux/api/gclApi";
import { 
  Mail, 
  Phone, 
  Calendar, 
  Shield, 
  Users, 
  Building2, 
  GitBranch, 
  Trash2, 
  Edit, 
  CheckCircle2, 
  XCircle, 
  Save, 
  X, 
  UserCheck, 
  KeyRound, 
  MapPin, 
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { actionFeedback } from "@/components/action-feedback";
import DetailHeader from "@/components/common/DetailHeader";
import { ProfileHeroBanner } from "@/components/common/ProfileHeroBanner";
import { SectorLogo } from "@/components/common/SectorLogo";
import { UserAvatar } from "@/components/common/UserAvatar";
import { ProfileImageUpload } from "@/components/common/ProfileImageUpload";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useStructureScope } from "@/hooks/useStructureScope";
import { withStructureQuery } from "@/utils/structureQueryUtils";

const userFormSchema = z.object({
  full_name: z.string().min(2, "Full name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  phone_number: z.string().optional().nullable(),
  is_active: z.boolean(),
  government_structure_id: z.string().optional().nullable(),
  internal_structure_id: z.string().optional().nullable(),
  regional_structure_id: z.string().optional().nullable(),
  company_structure_id: z.string().optional().nullable(),
  gcl_structure_id: z.string().optional().nullable(),
  role_ids: z.array(z.string()).min(1, "At least one role must be assigned"),
  profile_image: z.string().nullable().optional(),
  is_first_logged_in: z.boolean(),
});

type UserFormValues = z.infer<typeof userFormSchema>;

const EMPTY_ROLES: any[] = [];
const EMPTY_STRUCTURES: any[] = [];

export interface UserDetailViewProps {
  userId?: string;
  backPath?: string;
}

export default function UserDetailView({
  userId: propUserId,
  backPath: propBackPath,
}: UserDetailViewProps = {}) {
  const params = useParams();
  const pathname = usePathname() || "";
  const router = useRouter();
  const searchParams = useSearchParams();
  const userId = propUserId || (params?.userId as string);
  const structureQueryId = searchParams.get("government_structure_id");
  const { data: session } = useSession();
  const isCurrentUser = session?.user?.id === userId;

  const isInEntityPortal =
    pathname.includes("/companies/") ||
    pathname.includes("/gcl-producers/") ||
    pathname.includes("/purchasing-centers/") ||
    Boolean((params as any)?.id && pathname.includes(`/${(params as any).id}/users/`));

  const { data: user, isLoading, isError } = useGetUserByIdQuery(userId, {
    skip: !userId,
  });
  const [updateUser, { isLoading: isUpdating }] = useUpdateUserMutation();
  const [deleteUser, { isLoading: isDeactivating }] = useDeleteUserMutation();
  const [toggleUserStatus, { isLoading: isTogglingStatus }] = useToggleUserStatusMutation();
  const [resetUserPassword, { isLoading: isResettingPassword }] = useResetUserPasswordMutation();

  const [isEditing, setIsEditing] = useState(false);
  const isRegionalUser = Boolean(user?.region_id || user?.regional_structure_id);
  const isCompanyUser = Boolean(user?.company_id || user?.company_structure_id);
  const isGclUser = Boolean((user as any)?.gcl_producer_id || (user as any)?.gcl_structure_id);

  const routeId = (params as any)?.id;
  const effectiveRegionId = user?.region_id || session?.user?.region_id || routeId;
  const effectiveGclProducerId = (user as any)?.gcl_producer_id || routeId;
  const effectiveBackPath =
    propBackPath ||
    (isInEntityPortal && isGclUser && effectiveGclProducerId
      ? `/gcl-producers/${effectiveGclProducerId}/users/list`
      : isInEntityPortal && isRegionalUser && effectiveRegionId
      ? `/${effectiveRegionId}/users/list`
      : isInEntityPortal && isCompanyUser && user?.company_id
      ? `/companies/${user.company_id}/users/list`
      : withStructureQuery("/users/list", structureQueryId || user?.government_structure_id));

  const { data: govStructures = EMPTY_STRUCTURES } = useGetGovernmentStructuresQuery(
    { is_active: true },
    { skip: isRegionalUser || isCompanyUser || isGclUser }
  );

  const { data: regionalStructures = EMPTY_STRUCTURES } = useGetRegionalStructuresQuery(
    { region_id: effectiveRegionId || "" },
    { skip: !isRegionalUser || !effectiveRegionId }
  );

  const { data: regionalRoles = EMPTY_ROLES } = useGetRegionalRolesQuery(
    effectiveRegionId ? { region_id: effectiveRegionId } : undefined,
    { skip: !isRegionalUser }
  );

  const { data: companyStructures = EMPTY_STRUCTURES } = useGetCompanyStructuresQuery(
    { company_id: user?.company_id || "" },
    { skip: !isCompanyUser || !user?.company_id }
  );

  const { data: companyRoles = EMPTY_ROLES } = useGetCompanyRolesQuery(undefined, {
    skip: !isCompanyUser,
  });

  const isFederalAdmin = Boolean(
    session?.user &&
      !session.user.company_id &&
      !session.user.region_id &&
      !session.user.gcl_producer_id &&
      !session.user.purchasing_center_id
  );
  const { data: allCompaniesRes } = useGetCompaniesQuery(undefined, {
    skip: !isCompanyUser || !isFederalAdmin,
  });
  const allCompanies = useMemo(
    () => (Array.isArray(allCompaniesRes) ? allCompaniesRes : (allCompaniesRes as any)?.data || []),
    [allCompaniesRes]
  );
  const [selectedCompanyIds, setSelectedCompanyIds] = useState<string[]>([]);

  const { data: gclStructures = EMPTY_STRUCTURES } = useGetGclStructuresQuery(
    effectiveGclProducerId || "",
    { skip: !isGclUser || !effectiveGclProducerId }
  );

  const { data: gclRoles = EMPTY_ROLES } = useGetRolesQuery(
    { scope: "gcl_producer", gcl_producer_id: effectiveGclProducerId } as any,
    { skip: !isGclUser || !effectiveGclProducerId }
  );
  
  const form = useForm<UserFormValues>({
    resolver: createFormResolver<UserFormValues>(userFormSchema),
    defaultValues: {
      full_name: "",
      email: "",
      phone_number: "",
      is_active: true,
      government_structure_id: "",
      internal_structure_id: "",
      regional_structure_id: "",
      company_structure_id: "",
      gcl_structure_id: "",
      role_ids: [],
      profile_image: null,
      is_first_logged_in: true,
    },
  });

  const selectedGovId = form.watch("government_structure_id");
  const { isSuperAdmin, structureId: sessionStructureId } = useStructureScope();
  const effectiveStructureId =
    selectedGovId || user?.government_structure_id || sessionStructureId || undefined;

  const { data: allRoles = EMPTY_ROLES } = useGetRolesQuery(
    effectiveStructureId
      ? { is_active: true, government_structure_id: effectiveStructureId }
      : isSuperAdmin
        ? { is_active: true }
        : undefined,
    { skip: isRegionalUser || (!isSuperAdmin && !effectiveStructureId) }
  );

  const { data: internalStructures = EMPTY_STRUCTURES } = useGetInternalStructuresQuery(
    { government_structure_id: selectedGovId || undefined, is_active: true, sector_scope: "self" },
    { skip: isRegionalUser || !selectedGovId }
  );

  useEffect(() => {
    if (user) {
      form.reset({
        full_name: user.full_name || "",
        email: user.email || "",
        phone_number: user.phone_number || "",
        is_active: user.is_active,
        government_structure_id: user.government_structure_id || "",
        internal_structure_id: user.internal_structure_id || "",
        regional_structure_id: user.regional_structure_id || "",
        company_structure_id: user.company_structure_id || "",
        gcl_structure_id: (user as any).gcl_structure_id || "",
        role_ids: user.roles?.map((r) => r.role_id) || [],
        profile_image: user.profile_image || null,
        is_first_logged_in: user.is_first_logged_in,
      });
      const memberIds =
        user.companyMemberships?.filter((m) => m.is_active).map((m) => m.company_id) || [];
      setSelectedCompanyIds(
        memberIds.length > 0 ? memberIds : user.company_id ? [user.company_id] : []
      );
    }
  }, [user?.user_id]);

  const handleCancelEdit = () => {
    setIsEditing(false);
    if (user) {
      form.reset({
        full_name: user.full_name || "",
        email: user.email || "",
        phone_number: user.phone_number || "",
        is_active: user.is_active,
        government_structure_id: user.government_structure_id || "",
        internal_structure_id: user.internal_structure_id || "",
        regional_structure_id: user.regional_structure_id || "",
        company_structure_id: user.company_structure_id || "",
        gcl_structure_id: (user as any).gcl_structure_id || "",
        role_ids: user.roles?.map((r) => r.role_id) || [],
        profile_image: user.profile_image || null,
        is_first_logged_in: user.is_first_logged_in,
      });
    }
  };

  const handleSave = async (values: UserFormValues) => {
    try {
      if (isGclUser) {
        const validGclRoleIds = new Set(gclRoles.map((r) => r.role_id));
        const cleanRoleIds = validGclRoleIds.size > 0
          ? values.role_ids.filter((id) => validGclRoleIds.has(id))
          : values.role_ids;

        await updateUser({
          id: userId,
          data: {
            full_name: values.full_name,
            email: values.email,
            phone_number: values.phone_number || undefined,
            role_ids: cleanRoleIds,
            gcl_structure_id: values.gcl_structure_id ? values.gcl_structure_id : null,
            is_active: values.is_active,
            profile_image: values.profile_image ?? null,
            is_first_logged_in: values.is_first_logged_in,
          } as any,
        }).unwrap();
      } else if (isCompanyUser) {
        const validCompanyRoleIds = new Set(companyRoles.map((r) => r.role_id));
        const cleanRoleIds = validCompanyRoleIds.size > 0
          ? values.role_ids.filter((id) => validCompanyRoleIds.has(id))
          : values.role_ids;

        await updateUser({
          id: userId,
          data: {
            full_name: values.full_name,
            email: values.email,
            phone_number: values.phone_number || undefined,
            role_ids: cleanRoleIds,
            company_structure_id: values.company_structure_id ? values.company_structure_id : null,
            ...(isFederalAdmin && selectedCompanyIds.length > 0
              ? { company_ids: selectedCompanyIds }
              : {}),
            is_active: values.is_active,
            profile_image: values.profile_image ?? null,
            is_first_logged_in: values.is_first_logged_in,
          },
        }).unwrap();
      } else if (isRegionalUser) {
        const validRegionalRoleIds = new Set(regionalRoles.map((r) => r.role_id));
        const cleanRoleIds = validRegionalRoleIds.size > 0
          ? values.role_ids.filter((id) => validRegionalRoleIds.has(id))
          : values.role_ids;

        await updateUser({
          id: userId,
          data: {
            full_name: values.full_name,
            email: values.email,
            phone_number: values.phone_number || undefined,
            role_ids: cleanRoleIds,
            regional_structure_id: values.regional_structure_id ? values.regional_structure_id : null,
            is_active: values.is_active,
            profile_image: values.profile_image ?? null,
            is_first_logged_in: values.is_first_logged_in,
          },
        }).unwrap();
      } else {
        await updateUser({
          id: userId,
          data: {
            full_name: values.full_name,
            email: values.email,
            phone_number: values.phone_number || undefined,
            role_ids: values.role_ids,
            government_structure_id: values.government_structure_id || undefined,
            internal_structure_id: values.internal_structure_id || undefined,
            is_active: values.is_active,
            profile_image: values.profile_image ?? null,
            is_first_logged_in: values.is_first_logged_in,
          },
        }).unwrap();
      }
      actionFeedback.success("User updated successfully");
      setIsEditing(false);
    } catch (error: any) {
      actionFeedback.error(error?.data?.message || "Failed to update user");
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (isError || !user) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center bg-background gap-4">
        <XCircle className="h-16 w-16 text-red-500" />
        <h2 className="text-xl font-semibold text-primary">User Not Found</h2>
        <Button variant="outline" onClick={() => router.push(effectiveBackPath)}>
          Back to Users List
        </Button>
      </div>
    );
  }

  const handleDeactivate = async () => {
    if (
      !(await actionFeedback.confirm(
        "Deactivate this user? They will be signed out and unable to log in until reactivated.",
        { destructive: true }
      ))
    ) {
      return;
    }

    try {
      await deleteUser(userId).unwrap();
      actionFeedback.success("User deactivated successfully");
    } catch (error: any) {
      actionFeedback.error(error?.data?.message || "Failed to deactivate user");
    }
  };

  const handleReactivate = async () => {
    if (
      !(await actionFeedback.confirm(
        "Reactivate this user? They will be able to log in again with their assigned roles and permissions."
      ))
    ) {
      return;
    }

    try {
      await toggleUserStatus({
        id: userId,
        data: { is_active: true },
      }).unwrap();
      actionFeedback.success("User reactivated successfully");
    } catch (error: any) {
      actionFeedback.error(error?.data?.message || "Failed to reactivate user");
    }
  };

  const handleResetPassword = async () => {
    if (
      !(await actionFeedback.confirm(
        `Reset password for ${user.full_name}? A new system-generated password will be emailed to ${user.email}, and the user will be required to change it on next login.`,
        { destructive: true }
      ))
    ) {
      return;
    }

    try {
      const result = await resetUserPassword(userId).unwrap();
      actionFeedback.success(result.message || "Password reset successfully");
    } catch (error: unknown) {
      const err = error as { data?: { message?: string } };
      actionFeedback.error(err?.data?.message || "Failed to reset password");
    }
  };

  return (
    <div className="w-full bg-background space-y-6">
      {/* Header with Breadcrumbs and Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <DetailHeader
          breadcrumbs={[
            { title: "Users", link: effectiveBackPath },
            { title: user.full_name, link: "" },
          ]}
        />
        <div className="flex items-center gap-2">
          {isEditing ? (
            <>
              <Button variant="outline" size="sm" onClick={handleCancelEdit} disabled={isUpdating}>
                <X className="mr-2 h-4 w-4" /> Cancel
              </Button>
              <Button size="sm" onClick={form.handleSubmit(handleSave)} disabled={isUpdating}>
                <Save className="mr-2 h-4 w-4" /> {isUpdating ? "Saving..." : "Save Changes"}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
                <Edit className="mr-2 h-4 w-4" /> Edit User
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleResetPassword}
                disabled={isResettingPassword || !user.is_active}
                title={!user.is_active ? "Cannot reset password for inactive user" : undefined}
              >
                <KeyRound className="mr-2 h-4 w-4" />
                {isResettingPassword ? "Resetting..." : "Reset Password"}
              </Button>
              {user.is_active ? (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleDeactivate}
                  disabled={isDeactivating || isCurrentUser}
                  title={isCurrentUser ? "You cannot deactivate your own account" : undefined}
                >
                  <Trash2 className="mr-2 h-4 w-4" />{" "}
                  {isDeactivating ? "Deactivating..." : "Deactivate User"}
                </Button>
              ) : (
                <Button
                  variant="default"
                  size="sm"
                  onClick={handleReactivate}
                  disabled={isTogglingStatus}
                  className="bg-green-700 hover:bg-green-800"
                >
                  <UserCheck className="mr-2 h-4 w-4" />{" "}
                  {isTogglingStatus ? "Reactivating..." : "Reactivate User"}
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {!user.is_active && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          This user is deactivated and cannot log in. Use <strong>Reactivate User</strong> to restore
          access with their existing roles and permissions.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Profile Card */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="overflow-hidden pt-0">
            <CardHeader className="p-0">
              <ProfileHeroBanner className="pb-8 pt-8 text-center">
              <div className="flex justify-center mb-4">
                {isEditing ? (
                  <ProfileImageUpload
                    label=""
                    value={form.watch("profile_image")}
                    onChange={(value) => form.setValue("profile_image", value)}
                    previewClassName="border-primary-foreground/40 bg-primary-foreground/10"
                  />
                ) : (
                  <UserAvatar
                    name={user.full_name}
                    profileImage={user.profile_image}
                    className="h-24 w-24 border-2 border-primary-foreground/40 text-2xl"
                    fallbackClassName="bg-primary-foreground/20 text-primary-foreground text-xl"
                  />
                )}
              </div>
              <CardTitle className="text-2xl font-bold">
                {isEditing ? (
                  <div className="space-y-1">
                    <Input 
                      {...form.register("full_name")} 
                      className="border-primary-foreground/20 bg-primary-foreground/10 text-center text-primary-foreground placeholder:text-primary-foreground/50" 
                    />
                    {form.formState.errors.full_name && (
                      <p className="text-[10px] text-primary-foreground/80">{form.formState.errors.full_name.message}</p>
                    )}
                  </div>
                ) : (
                  user.full_name
                )}
              </CardTitle>
              <div className="mt-1 text-sm text-primary-foreground/80">
                {isEditing ? (
                  <div className="space-y-1">
                    <Input 
                      {...form.register("email")} 
                      className="h-8 border-primary-foreground/20 bg-primary-foreground/10 text-center text-primary-foreground placeholder:text-primary-foreground/50" 
                    />
                    {form.formState.errors.email && (
                      <p className="text-[10px] text-primary-foreground/80">{form.formState.errors.email.message}</p>
                    )}
                  </div>
                ) : (
                  user.email
                )}
              </div>
              <div className="mt-4 flex justify-center">
                {isEditing ? (
                  <Controller
                    control={form.control}
                    name="is_active"
                    render={({ field }) => (
                      <Select
                        onValueChange={(val) => field.onChange(val === "active")}
                        value={field.value ? "active" : "inactive"}
                      >
                        <SelectTrigger className="w-[120px] border-primary-foreground/20 bg-primary-foreground/10 text-primary-foreground">
                          <SelectValue placeholder="Status" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="inactive">Inactive</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                ) : (
                  <Badge variant={user.is_active ? "default" : "destructive"} className="px-3 py-1">
                    {user.is_active ? (
                      <><CheckCircle2 className="mr-1 h-3 w-3" /> Active</>
                    ) : (
                      <><XCircle className="mr-1 h-3 w-3" /> Inactive</>
                    )}
                  </Badge>
                )}
              </div>
              </ProfileHeroBanner>
            </CardHeader>
            <CardContent className="pt-6 space-y-4">
              <div className="flex items-center gap-3 text-sm">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium text-muted-foreground w-24">Email:</span>
                {isEditing ? (
                  <div className="flex-1 space-y-1">
                    <Input {...form.register("email")} className="h-8" />
                  </div>
                ) : (
                  <span className="text-foreground">{user.email}</span>
                )}
              </div>
              <div className="flex items-center gap-3 text-sm">
                <Phone className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium text-muted-foreground w-24">Phone:</span>
                {isEditing ? (
                  <div className="flex-1 space-y-1">
                    <Input {...form.register("phone_number")} className="h-8" />
                  </div>
                ) : (
                  <span className="text-foreground">{user.phone_number || "Not provided"}</span>
                )}
              </div>
              <div className="flex items-center gap-3 text-sm">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium text-muted-foreground w-24">Joined:</span>
                <span className="text-foreground">
                  {new Date(user.created_at).toLocaleDateString("en-US", { 
                    year: "numeric", 
                    month: "long", 
                    day: "numeric" 
                  })}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Structure / Regional Details */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2 text-primary">
                {isGclUser ? (
                  <>
                    <Building2 className="h-5 w-5 text-teal-500" /> GCL Producer Administration
                  </>
                ) : isCompanyUser ? (
                  <>
                    <Building2 className="h-5 w-5 text-emerald-500" /> Company Administration
                  </>
                ) : isRegionalUser ? (
                  <>
                    <MapPin className="h-5 w-5 text-indigo-500" /> Regional Administration
                  </>
                ) : (
                  <>
                    <Building2 className="h-5 w-5" /> Sector & Department
                  </>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {isGclUser ? (
                <>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Assigned GCL Producer
                    </p>
                    <div className="flex items-center gap-2 p-3 bg-teal-50/50 dark:bg-teal-950/20 rounded-lg border border-teal-100 dark:border-teal-900/40">
                      <Building2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                      <span className="text-sm font-semibold text-teal-950 dark:text-teal-200">
                        {(user as any).gclProducer?.name || "GCL Producer Workspace"}
                      </span>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      GCL Department
                    </p>
                    {isEditing ? (
                      <Controller
                        control={form.control}
                        name="gcl_structure_id"
                        render={({ field }) => (
                          <Select
                            onValueChange={(val) => field.onChange(val === "__none__" ? "" : val)}
                            value={field.value || "__none__"}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Select GCL department" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__none__">— Unassigned —</SelectItem>
                              {gclStructures.map((s: any) => (
                                <SelectItem key={s.gcl_structure_id} value={s.gcl_structure_id}>
                                  {s.name} (Level {s.level})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                    ) : (
                      <div className="flex items-center gap-2 p-3 bg-muted/30 rounded-lg border">
                        <Building2 className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm font-medium">
                          {(user as any).gclStructure?.name || "— Unassigned —"}
                        </span>
                      </div>
                    )}
                  </div>
                </>
              ) : isCompanyUser ? (
                <>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Assigned Companies
                    </p>
                    {isEditing && isFederalAdmin && allCompanies.length > 0 ? (
                      <div className="border rounded-lg p-3 max-h-40 overflow-y-auto space-y-1.5 bg-muted/20">
                        {allCompanies.map((c: any) => {
                          const checked = selectedCompanyIds.includes(c.company_id);
                          return (
                            <label
                              key={c.company_id}
                              className="flex items-center gap-2 text-sm cursor-pointer hover:bg-muted/50 p-1 rounded"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedCompanyIds((prev) =>
                                      Array.from(new Set([...prev, c.company_id]))
                                    );
                                  } else {
                                    if (selectedCompanyIds.length <= 1) return;
                                    setSelectedCompanyIds((prev) =>
                                      prev.filter((id) => id !== c.company_id)
                                    );
                                  }
                                }}
                                className="rounded border-border text-primary focus:ring-primary h-4 w-4"
                              />
                              <span className="font-medium">{c.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {user.companyMemberships && user.companyMemberships.length > 0 ? (
                          user.companyMemberships.map((m) => (
                            <div
                              key={m.company_id}
                              className="flex items-center justify-between gap-2 p-2.5 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-lg border border-emerald-100 dark:border-emerald-900/40"
                            >
                              <div className="flex items-center gap-2">
                                <Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                <span className="text-sm font-semibold text-emerald-950 dark:text-emerald-200">
                                  {m.company?.name || m.company_id}
                                </span>
                              </div>
                              {m.is_primary && (
                                <Badge variant="secondary" className="text-[10px]">
                                  Primary
                                </Badge>
                              )}
                            </div>
                          ))
                        ) : (
                          <div className="flex items-center gap-2 p-3 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-lg border border-emerald-100 dark:border-emerald-900/40">
                            <Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                            <span className="text-sm font-semibold text-emerald-950 dark:text-emerald-200">
                              {user.company?.name || "Company Workspace Domain"}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Company Department
                    </p>
                    {isEditing ? (
                      <div className="space-y-2">
                        <Controller
                          control={form.control}
                          name="company_structure_id"
                          render={({ field }) => (
                            <Select
                              onValueChange={(val) => field.onChange(val === "__none__" ? "" : val)}
                              value={field.value || "__none__"}
                            >
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder="Select company department" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__none__">— Unassigned —</SelectItem>
                                {companyStructures.map((s) => (
                                  <SelectItem
                                    key={s.company_structure_id}
                                    value={s.company_structure_id}
                                  >
                                    {s.name} (Level {s.level})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 p-3 bg-muted/30 rounded-lg border">
                        <Building2 className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm font-medium">
                          {user.companyStructure?.name || "— Unassigned —"}
                        </span>
                      </div>
                    )}
                  </div>
                </>
              ) : isRegionalUser ? (
                <>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Assigned Region
                    </p>
                    <div className="flex items-center gap-2 p-3 bg-indigo-50/50 dark:bg-indigo-950/20 rounded-lg border border-indigo-100 dark:border-indigo-900/40">
                      <MapPin className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      <span className="text-sm font-semibold text-indigo-950 dark:text-indigo-200">
                        {user.region?.name || "Regional Workspace Domain"}
                      </span>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Regional Department
                    </p>
                    {isEditing ? (
                      <div className="space-y-2">
                        <Controller
                          control={form.control}
                          name="regional_structure_id"
                          render={({ field }) => (
                            <Select
                              onValueChange={(val) => field.onChange(val === "__none__" ? "" : val)}
                              value={field.value || "__none__"}
                            >
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder="Select regional department" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__none__">— Unassigned —</SelectItem>
                                {regionalStructures.map((s) => (
                                  <SelectItem
                                    key={s.regional_structure_id}
                                    value={s.regional_structure_id}
                                  >
                                    {s.name} (Level {s.level})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 p-3 bg-muted/30 rounded-lg border">
                        <Building2 className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm font-medium">
                          {user.regionalStructure?.name || "— Unassigned —"}
                        </span>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Sector Structure
                    </p>
                    {isEditing ? (
                      <div className="space-y-2">
                        <Controller
                          control={form.control}
                          name="government_structure_id"
                          render={({ field }) => (
                            <Select
                              onValueChange={(val) => {
                                field.onChange(val);
                                form.setValue("internal_structure_id", "");
                              }}
                              value={field.value || ""}
                            >
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder="Select sector structure" />
                              </SelectTrigger>
                              <SelectContent>
                                {govStructures.map((s) => (
                                  <SelectItem key={s.government_structure_id} value={s.government_structure_id!}>
                                    {s.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                        {form.formState.errors.government_structure_id && (
                          <p className="text-xs text-red-500">{form.formState.errors.government_structure_id.message}</p>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 p-3 bg-muted/30 rounded-lg border">
                        <SectorLogo
                          name={user.governmentStructure?.name || "Sector"}
                          logoPath={user.governmentStructure?.logo_path}
                          size="sm"
                        />
                        <span className="text-sm font-medium">
                          {user.governmentStructure?.name || "No sector structure assigned"}
                        </span>
                      </div>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Department
                    </p>
                    {isEditing ? (
                      <div className="space-y-2">
                        <Controller
                          control={form.control}
                          name="internal_structure_id"
                          render={({ field }) => (
                            <Select 
                              onValueChange={field.onChange} 
                              value={field.value || ""} 
                              disabled={!selectedGovId}
                            >
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder={selectedGovId ? "Select department" : "Select sector structure first"} />
                              </SelectTrigger>
                              <SelectContent>
                                {internalStructures.map((s) => (
                                  <SelectItem key={s.internal_structure_id} value={s.internal_structure_id!}>
                                    {s.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                        {form.formState.errors.internal_structure_id && (
                          <p className="text-xs text-red-500">{form.formState.errors.internal_structure_id.message}</p>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 p-3 bg-muted/30 rounded-lg border">
                        <GitBranch className="h-4 w-4 text-primary" />
                        <span className="text-sm font-medium">
                          {user.internalStructure?.name || "No department assigned"}
                        </span>
                      </div>
                    )}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Roles and Permissions */}
        <div className="lg:col-span-2 space-y-6">
          {/* Roles */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2 text-primary">
                <Shield className="h-5 w-5" /> Assigned Roles
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isEditing ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                    {(isGclUser ? gclRoles : isCompanyUser ? companyRoles : isRegionalUser ? regionalRoles : allRoles).map((role) => (
                      <div key={role.role_id} className="flex items-center space-x-2 border p-2 rounded-md hover:bg-muted/50 cursor-pointer">
                        <input
                          type="checkbox"
                          id={`role-${role.role_id}`}
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                          checked={form.watch("role_ids").includes(role.role_id)}
                          onChange={(e) => {
                            const currentRoles = form.getValues("role_ids");
                            if (e.target.checked) {
                              form.setValue("role_ids", [...currentRoles, role.role_id], { shouldValidate: true });
                            } else {
                              form.setValue("role_ids", currentRoles.filter(id => id !== role.role_id), { shouldValidate: true });
                            }
                          }}
                        />
                        <Label htmlFor={`role-${role.role_id}`} className="text-sm font-medium cursor-pointer">
                          {role.name}
                        </Label>
                      </div>
                    ))}
                  </div>
                  {form.formState.errors.role_ids && (
                    <p className="text-xs text-red-500 font-medium">{form.formState.errors.role_ids.message}</p>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {user.roles && user.roles.length > 0 ? (
                    user.roles.map((role) => (
                      <Badge key={role.role_id} variant="secondary" className="px-3 py-1.5 text-sm">
                        {role.name}
                      </Badge>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground italic">No roles assigned to this user.</p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Permission Groups */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2 text-primary">
                <Users className="h-5 w-5" /> Permission Groups
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {user.permissionGroups && user.permissionGroups.length > 0 ? (
                  user.permissionGroups.map((group) => (
                    <div key={group.permission_group_id} className="p-4 bg-muted/20 rounded-xl border flex flex-col gap-1">
                      <span className="font-bold text-primary">{group.name}</span>
                      <span className="text-xs text-muted-foreground">{group.description || "No description provided"}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground italic col-span-2">No permission groups assigned.</p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Activity Info */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2 text-primary">
                <Calendar className="h-5 w-5" /> System Activity
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Last Login
                </p>
                <p className="text-sm font-medium">
                  {user.last_login_at ? new Date(user.last_login_at).toLocaleString() : "Never logged in"}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Password Last Changed
                </p>
                <p className="text-sm font-medium">
                  {user.password_changed_at ? new Date(user.password_changed_at).toLocaleString() : "Never changed"}
                </p>
              </div>
              <div className="space-y-2 md:col-span-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Force Password Reset on Next Login
                </p>
                {isEditing ? (
                  <div className="flex items-center justify-between rounded-lg border bg-muted/30 p-3">
                    <div className="pr-4">
                      <p className="text-sm font-medium">
                        Require password change on next login
                      </p>
                      <p className="text-xs text-muted-foreground">
                        New users require this by default. Turn off only if the user may keep their
                        current password.
                      </p>
                    </div>
                    <Controller
                      control={form.control}
                      name="is_first_logged_in"
                      render={({ field }) => (
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          aria-label="Require password change on next login"
                        />
                      )}
                    />
                  </div>
                ) : (
                  <Badge variant={user.is_first_logged_in ? "destructive" : "outline"} className="mt-1">
                    {user.is_first_logged_in ? "Yes (Required)" : "No"}
                  </Badge>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}


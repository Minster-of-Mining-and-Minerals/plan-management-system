"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Link, useRouter } from "@/i18n/navigation";
import { ArrowLeft, Eye, Network } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useGetRegionByIdQuery,
  useGetExternalStructureQuery,
  useGetRegionalStructuresQuery,
} from "@/redux/api/regionApi";
import { useGetUsersQuery } from "@/redux/api/userApi";
import { useGetRegionalAssignedRequirementsQuery } from "@/redux/api/nationalReportingApi";
import { useGetRegionalIssuesQuery } from "@/redux/api/regionalIssueApi";
import Loading01 from "@/features/template/component/Loading/Loading01";
import RegionalStructureHierarchy from "@/features/regional-management/RegionalStructureHierarchy";
import ExternalStructureTree from "./ExternalStructureTree";
import type { ExternalUnitNode } from "@/redux/types/region";
import { getUnitLevelLabel, pluralizeUnitLabel, resolveStructureLabels } from "@/lib/structureLabels";

function fmt(n: unknown) {
  const v = Number(n);
  return n === null || n === undefined || Number.isNaN(v) ? "—" : v.toLocaleString();
}

/**
 * Read-only view of a zone / woreda below the signed-in user's own unit.
 * Everything here is GET only; the backend refuses any change.
 */
export default function ExternalUnitDrillDown() {
  const params = useParams<{ id: string; unitId: string }>();
  const ownId = params.id;
  const unitId = params.unitId;
  const router = useRouter();
  const [tab, setTab] = useState("overview");

  const { data: unit, isLoading, isError } = useGetRegionByIdQuery(unitId, { skip: !unitId });
  const { data: subTree } = useGetExternalStructureQuery(unitId, { skip: !unitId });
  const { data: departments = [], isLoading: deptLoading } = useGetRegionalStructuresQuery(
    { region_id: unitId },
    { skip: !unitId || tab !== "departments" }
  );
  const { data: users = [], isLoading: usersLoading } = useGetUsersQuery(
    { region_id: unitId } as any,
    { skip: !unitId || tab !== "users" }
  );
  const { data: assignments = [], isLoading: nrLoading } = useGetRegionalAssignedRequirementsQuery(
    { regionId: unitId },
    { skip: !unitId || tab !== "reporting" }
  );
  const { data: issues, isLoading: issuesLoading } = useGetRegionalIssuesQuery(
    { regionId: unitId, page: 1, limit: 50 } as any,
    { skip: !unitId || tab !== "issues" }
  );

  if (isLoading) return <Loading01 />;
  if (isError || !unit) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Unit not available</CardTitle>
          <CardDescription>You can only view units below your own unit.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const prefs = unit.structure_preferences || subTree?.structure_preferences || null;
  const labels = resolveStructureLabels(prefs);
  const label = getUnitLevelLabel(unit.unit_level || "region", prefs);
  const childLabel = unit.child_unit_level ? getUnitLevelLabel(unit.child_unit_level, prefs) : "";
  const path = [...(unit.ancestors || [])].reverse();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Button variant="ghost" size="sm" onClick={() => router.push(`/${ownId}/external-structure` as any)}>
          <ArrowLeft className="mr-1 h-4 w-4" /> {labels.externalStructureLabel}
        </Button>
        <span className="truncate">
          {path.map((a) => a.name).join(" › ")}
          {path.length ? " › " : ""}
          <span className="font-semibold text-foreground">{unit.name}</span>
        </span>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Network className="h-5 w-5 text-primary" /> {unit.name} {label}
            </CardTitle>
            <CardDescription>
              Code {unit.code} · {unit.is_active ? "Active" : "Inactive"}
              {unit.description ? ` · ${unit.description}` : ""}
            </CardDescription>
          </div>
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
            <Eye className="h-3.5 w-3.5" /> View only
          </span>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Active users" value={unit.active_users_count ?? 0} />
            <Stat label="Departments" value={(unit as any).structures?.length ?? 0} />
            {unit.child_unit_level && (
              <Stat label={pluralizeUnitLabel(childLabel)} value={unit.child_units_count ?? 0} />
            )}
          </div>
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="departments">Departments</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="reporting">Reporting</TabsTrigger>
          <TabsTrigger value="issues">Issues</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="pt-4">
          {unit.child_unit_level ? (
            <ExternalStructureTree
              roots={subTree ? [subTree] : []}
              fixedRootId={unitId}
              onView={(u: ExternalUnitNode) =>
                router.push(`/${ownId}/external-structure/${u.region_id}` as any)
              }
              structurePreferences={prefs}
              emptyText={`No ${pluralizeUnitLabel(childLabel).toLowerCase()} yet.`}
            />
          ) : (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                {pluralizeUnitLabel(labels.woredaLabel)} have no units below them.
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="departments" className="pt-4">
          <RegionalStructureHierarchy
            data={departments}
            isLoading={deptLoading}
            regionName={unit.name}
            canAddChild={false}
            canUpdate={false}
            canViewDetails={false}
          />
        </TabsContent>

        <TabsContent value="users" className="pt-4">
          <Card>
            <CardContent className="pt-6">
              {usersLoading ? (
                <Loading01 />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Roles</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                          No users yet.
                        </TableCell>
                      </TableRow>
                    )}
                    {users.map((u: any) => (
                      <TableRow key={u.user_id}>
                        <TableCell className="font-medium">{u.full_name}</TableCell>
                        <TableCell>{u.email}</TableCell>
                        <TableCell>{u.regionalStructure?.name || u.regional_structure?.name || "—"}</TableCell>
                        <TableCell>{(u.roles || []).map((r: any) => r.name).join(", ") || "—"}</TableCell>
                        <TableCell>{u.is_active ? "Active" : "Inactive"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reporting" className="pt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">KPIs assigned to {unit.name}</CardTitle>
              <CardDescription>Targets and progress as reported by the {label.toLowerCase()}.</CardDescription>
            </CardHeader>
            <CardContent>
              {nrLoading ? (
                <Loading01 />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>KPI</TableHead>
                      <TableHead>Unit</TableHead>
                      <TableHead className="text-right">Annual target</TableHead>
                      <TableHead className="text-right">Reported so far</TableHead>
                      <TableHead className="text-right">Achievement</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assignments.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                          No KPIs assigned yet.
                        </TableCell>
                      </TableRow>
                    )}
                    {assignments.map((a: any) => (
                      <TableRow key={a.assignment_id}>
                        <TableCell className="font-mono text-xs">{a.requirement?.code || "—"}</TableCell>
                        <TableCell className="max-w-[360px]">{a.requirement?.title || "—"}</TableCell>
                        <TableCell>{a.requirement?.expected_unit || "—"}</TableCell>
                        <TableCell className="text-right">{fmt(a.annual_target)}</TableCell>
                        <TableCell className="text-right">{fmt(a.cumulative_actual)}</TableCell>
                        <TableCell className="text-right">
                          {a.annual_realization_rate != null ? `${Number(a.annual_realization_rate).toFixed(1)}%` : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="issues" className="pt-4">
          <Card>
            <CardContent className="pt-6">
              {issuesLoading ? (
                <Loading01 />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Number</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Created</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(issues?.data || []).length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                          No issues.
                        </TableCell>
                      </TableRow>
                    )}
                    {(issues?.data || []).map((i: any) => (
                      <TableRow key={i.regional_issue_id}>
                        <TableCell className="font-mono text-xs">{i.issue_number}</TableCell>
                        <TableCell>{i.title}</TableCell>
                        <TableCell>{i.priority?.name || "—"}</TableCell>
                        <TableCell className="capitalize">{String(i.status || "").replace(/_/g, " ")}</TableCell>
                        <TableCell>{i.created_at ? new Date(i.created_at).toLocaleDateString() : "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <p className="text-xs text-muted-foreground">
        Changes to this {label.toLowerCase()} are made by its own administrators.{" "}
        <Link href={`/${ownId}/external-structure` as any} className="underline">
          Back to {labels.externalStructureLabel}
        </Link>
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-bold text-foreground">{value}</p>
    </div>
  );
}

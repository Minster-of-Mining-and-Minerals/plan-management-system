"use client";

import React, { useMemo, useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { MapPin, Plus, Building2 } from "lucide-react";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { ActiveStatusBadge } from "@/components/ui/active-status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { actionFeedback } from "@/components/action-feedback";
import {
  useGetGclSitesQuery,
  useCreateGclSiteMutation,
  useCreateGclFacilityMutation,
  useGetGclProducersQuery,
  type GclSite,
} from "@/redux/api/gclApi";
import type { ActionButton } from "@/types/tableLayout";

export function GclSitesView() {
  const { data: sites = [], isLoading, refetch } = useGetGclSitesQuery();
  const { data: producers = [] } = useGetGclProducersQuery();
  const [createSite, { isLoading: isCreatingSite }] = useCreateGclSiteMutation();
  const [createFacility, { isLoading: isCreatingFac }] = useCreateGclFacilityMutation();

  const [siteModalOpen, setSiteModalOpen] = useState(false);
  const [siteName, setSiteName] = useState("");
  const [siteCode, setSiteCode] = useState("");
  const [siteRegion, setSiteRegion] = useState("Somali");
  const [siteProducerId, setSiteProducerId] = useState("");

  const [facSiteId, setFacSiteId] = useState<string | null>(null);
  const [facName, setFacName] = useState("");
  const [facCode, setFacCode] = useState("");
  const [facType, setFacType] = useState("lng_plant");

  const handleCreateSite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createSite({
        name: siteName,
        code: siteCode,
        region: siteRegion,
        gcl_producer_id: siteProducerId || null,
      }).unwrap();
      actionFeedback.success("GCL site created.");
      setSiteModalOpen(false);
      setSiteName("");
      setSiteCode("");
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to create site.");
    }
  };

  const handleCreateFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!facSiteId) return;
    try {
      await createFacility({
        siteId: facSiteId,
        data: { name: facName, code: facCode, facility_type: facType },
      }).unwrap();
      actionFeedback.success("Facility added.");
      setFacSiteId(null);
      setFacName("");
      setFacCode("");
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to add facility.");
    }
  };

  const columns = useMemo<ColumnDef<GclSite>[]>(() => [
    {
      accessorKey: "name",
      header: "Site",
      cell: ({ row }) => (
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg border border-border bg-muted flex items-center justify-center shrink-0">
            <MapPin className="h-4 w-4 text-primary" />
          </div>
          <div>
            <div className="font-semibold text-foreground flex items-center gap-2">
              <span>{row.original.name}</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-mono">
                {row.original.code}
              </span>
            </div>
            <div className="text-xs text-muted-foreground">Region: {row.original.region || "—"}</div>
          </div>
        </div>
      ),
    },
    {
      id: "producer",
      header: "GCL Producer",
      cell: ({ row }) => (
        <span className="text-xs font-medium">
          {row.original.gclProducer?.name || "Global / Unassigned"}
        </span>
      ),
    },
    {
      id: "facilities",
      header: "Facilities",
      cell: ({ row }) => {
        const facs = row.original.facilities || [];
        if (facs.length === 0) return <span className="text-xs text-muted-foreground italic">None</span>;
        return (
          <div className="flex flex-wrap gap-1">
            {facs.map((f) => (
              <Badge key={f.facility_id} variant="outline" className="text-[11px] gap-1">
                <Building2 className="h-3 w-3" />
                {f.name}
              </Badge>
            ))}
          </div>
        );
      },
    },
    {
      accessorKey: "is_active",
      header: "Status",
      cell: ({ row }) => <ActiveStatusBadge isActive={row.original.is_active} />,
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <Button
          size="sm"
          variant="outline"
          className="h-8 text-xs gap-1"
          onClick={() => setFacSiteId(row.original.site_id)}
        >
          <Plus className="h-3.5 w-3.5" />
          Add Facility
        </Button>
      ),
    },
  ], []);

  const actionButtons = useMemo<ActionButton[]>(() => [
    {
      label: "New Site",
      icon: <Plus className="h-4 w-4" />,
      variant: "default",
      onClick: () => setSiteModalOpen(true),
    },
  ], []);

  return (
    <div className="space-y-6">
      <TableLayout
        title="GCL Sites & Facilities"
        description="Configurable site and facility hierarchy (Calub initial deployment, Hilala & future sites)."
        actions={actionButtons}
      >
        <DataTable columns={columns} data={sites} isLoading={isLoading} />
      </TableLayout>

      <Dialog open={siteModalOpen} onOpenChange={setSiteModalOpen}>
        <DialogContent className="sm:max-w-[460px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create GCL Site</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateSite} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Site Name *</Label>
              <Input value={siteName} onChange={(e) => setSiteName(e.target.value)} required className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Site Code *</Label>
              <Input value={siteCode} onChange={(e) => setSiteCode(e.target.value)} required className="h-9 text-xs font-mono" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Region</Label>
              <Input value={siteRegion} onChange={(e) => setSiteRegion(e.target.value)} className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">GCL Producer</Label>
              <select
                value={siteProducerId}
                onChange={(e) => setSiteProducerId(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="">Unassigned</option>
                {producers.map((p) => (
                  <option key={p.producer_id} value={p.producer_id}>{p.name}</option>
                ))}
              </select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setSiteModalOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isCreatingSite}>Create Site</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!facSiteId} onOpenChange={(o) => !o && setFacSiteId(null)}>
        <DialogContent className="sm:max-w-[460px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Facility</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateFacility} className="space-y-3">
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
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setFacSiteId(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isCreatingFac}>Add Facility</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { MapPin, Plus, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { actionFeedback } from "@/components/action-feedback";
import Loading01 from "@/features/template/component/Loading/Loading01";
import {
  useGetGclSitesQuery,
  useCreateGclSiteMutation,
  useCreateGclFacilityMutation,
  useGetGclProducersQuery,
} from "@/redux/api/gclApi";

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

  if (isLoading) return <Loading01 />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">GCL Sites &amp; Facilities</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Configurable site and facility hierarchy (Calub initial deployment, Hilala &amp; future sites).
          </p>
        </div>
        <Button size="sm" onClick={() => setSiteModalOpen(true)} className="gap-1.5 text-xs">
          <Plus className="h-4 w-4" />
          New Site
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {sites.map((site) => (
          <Card key={site.site_id}>
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-teal-600" />
                  {site.name} <span className="font-mono text-xs text-muted-foreground">({site.code})</span>
                </CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Region: {site.region || "—"} {site.gclProducer ? `• Producer: ${site.gclProducer.name}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={site.is_active ? "default" : "secondary"}>
                  {site.is_active ? "Active" : "Inactive"}
                </Badge>
                <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => setFacSiteId(site.site_id)}>
                  <Plus className="h-3 w-3" />
                  Facility
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {!(site.facilities?.length) ? (
                <p className="text-xs text-muted-foreground">No facilities configured yet.</p>
              ) : (
                site.facilities.map((f) => (
                  <div key={f.facility_id} className="flex items-center justify-between p-2.5 rounded-lg border text-xs">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                      <div>
                        <div className="font-semibold">{f.name}</div>
                        <div className="text-[11px] text-muted-foreground font-mono">
                          {f.code} &bull; {f.facility_type}
                        </div>
                      </div>
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      {f.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={siteModalOpen} onOpenChange={setSiteModalOpen}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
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
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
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

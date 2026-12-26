"use client";

import React, { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { actionFeedback } from "@/components/action-feedback";
import Loading01 from "@/features/template/component/Loading/Loading01";
import {
  useGetGclBrandingQuery,
  useUpdateGclBrandingMutation,
} from "@/redux/api/gclApi";

export default function GclProducerSettingsPage() {
  const params = useParams<{ id: string }>();
  const producerId = params?.id || "";

  const { data: branding, isLoading } = useGetGclBrandingQuery(producerId, { skip: !producerId });
  const [updateBranding, { isLoading: isSaving }] = useUpdateGclBrandingMutation();

  const [systemNameFull, setSystemNameFull] = useState("");
  const [systemNameShort, setSystemNameShort] = useState("");
  const [tagline, setTagline] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#0f766e");
  const [secondaryColor, setSecondaryColor] = useState("#0ea5e9");

  useEffect(() => {
    if (branding) {
      setSystemNameFull(branding.system_name_full || "");
      setSystemNameShort(branding.system_name_short || "");
      setTagline(branding.system_tagline || "");
      setPrimaryColor(branding.primary_color || "#0f766e");
      setSecondaryColor(branding.secondary_color || "#0ea5e9");
    }
  }, [branding]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateBranding({
        producerId,
        data: {
          system_name_full: systemNameFull,
          system_name_short: systemNameShort,
          system_tagline: tagline,
          primary_color: primaryColor,
          secondary_color: secondaryColor,
        },
      }).unwrap();
      actionFeedback.success("GCL producer settings saved.");
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to save settings.");
    }
  };

  if (isLoading) return <Loading01 />;

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings &amp; Branding</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Configure workspace display name, tagline, and theme colors for this GCL producer.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-semibold">Workspace Branding</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-xs">Full Workspace Name</Label>
                <Input value={systemNameFull} onChange={(e) => setSystemNameFull(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Short Name</Label>
                <Input value={systemNameShort} onChange={(e) => setSystemNameShort(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Tagline</Label>
                <Input value={tagline} onChange={(e) => setTagline(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Primary Color</Label>
                <Input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="h-9 w-24 p-1" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Secondary Color</Label>
                <Input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="h-9 w-24 p-1" />
              </div>
            </div>
            <Button type="submit" size="sm" disabled={isSaving} className="gap-1.5 text-xs">
              <Save className="h-3.5 w-3.5" />
              {isSaving ? "Saving..." : "Save Settings"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

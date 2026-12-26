"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Building2, ExternalLink, MapPin, Users, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActiveStatusBadge } from "@/components/ui/active-status-badge";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { useGetGclProducerByIdQuery, useGetGclStructuresQuery } from "@/redux/api/gclApi";

export default function GclProducerDetailPage() {
  const params = useParams<{ id: string }>();
  const producerId = params?.id || "";

  const { data: producer, isLoading } = useGetGclProducerByIdQuery(producerId, { skip: !producerId });
  const { data: structures = [] } = useGetGclStructuresQuery(producerId, { skip: !producerId });

  if (isLoading) return <Loading01 />;
  if (!producer) return <div className="p-8 text-center text-sm text-muted-foreground">GCL Producer not found.</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" asChild className="h-8 text-xs gap-1">
            <Link href="/admin/gcl-operations/producers">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to GCL Producers
            </Link>
          </Button>
          <div>
            <h1 className="text-xl font-bold flex items-center gap-2">
              {producer.name}
              <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-mono">
                {producer.code}
              </span>
              <ActiveStatusBadge isActive={producer.is_active} />
            </h1>
            <p className="text-xs text-muted-foreground">{producer.email || producer.address || "GCL Producer Organization"}</p>
          </div>
        </div>

        <Button size="sm" asChild className="gap-1.5 text-xs">
          <Link href={`/gcl-producers/${producer.producer_id}`}>
            <ExternalLink className="h-3.5 w-3.5" />
            Open /gcl-producers Portal
          </Link>
        </Button>
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview" className="text-xs gap-1.5">
            <Building2 className="h-3.5 w-3.5" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="sites" className="text-xs gap-1.5">
            <MapPin className="h-3.5 w-3.5" />
            Sites ({producer.sites?.length ?? 0})
          </TabsTrigger>
          <TabsTrigger value="departments" className="text-xs gap-1.5">
            <Layers className="h-3.5 w-3.5" />
            Departments ({structures.length})
          </TabsTrigger>
          <TabsTrigger value="users" className="text-xs gap-1.5">
            <Users className="h-3.5 w-3.5" />
            Users ({producer.users?.length ?? 0})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Producer Information</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div><span className="text-muted-foreground">Name:</span> <span className="font-semibold">{producer.name}</span></div>
              <div><span className="text-muted-foreground">Code:</span> <span className="font-mono font-semibold">{producer.code}</span></div>
              <div><span className="text-muted-foreground">Email:</span> <span>{producer.email || "—"}</span></div>
              <div><span className="text-muted-foreground">Phone:</span> <span>{producer.phone_number || "—"}</span></div>
              <div className="sm:col-span-2"><span className="text-muted-foreground">Address:</span> <span>{producer.address || "—"}</span></div>
              <div className="sm:col-span-2"><span className="text-muted-foreground">Description:</span> <span>{producer.description || "—"}</span></div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sites">
          <Card>
            <CardContent className="p-4 space-y-2 text-xs">
              {!(producer.sites?.length) ? (
                <p className="text-muted-foreground">No sites linked to this producer yet.</p>
              ) : (
                producer.sites.map((s) => (
                  <div key={s.site_id} className="p-3 border rounded-lg flex items-center justify-between">
                    <div>
                      <div className="font-semibold">{s.name} ({s.code})</div>
                      <div className="text-muted-foreground">Region: {s.region || "—"}</div>
                    </div>
                    <ActiveStatusBadge isActive={s.is_active} />
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="departments">
          <Card>
            <CardContent className="p-4 space-y-2 text-xs">
              {structures.length === 0 ? (
                <p className="text-muted-foreground">No departments created yet.</p>
              ) : (
                structures.map((d) => (
                  <div key={d.gcl_structure_id} className="p-3 border rounded-lg flex items-center justify-between">
                    <span className="font-semibold">{d.name}</span>
                    <span className="font-mono text-muted-foreground">Level {d.level}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users">
          <Card>
            <CardContent className="p-4 space-y-2 text-xs">
              {!(producer.users?.length) ? (
                <p className="text-muted-foreground">No users assigned yet.</p>
              ) : (
                producer.users.map((u: any) => (
                  <div key={u.user_id} className="p-3 border rounded-lg flex items-center justify-between">
                    <div>
                      <div className="font-semibold">{u.full_name}</div>
                      <div className="text-muted-foreground">{u.email}</div>
                    </div>
                    <ActiveStatusBadge isActive={u.is_active} />
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FolderTree, Clock } from "lucide-react";
import GclCategoriesView from "@/features/gcl-operations/GclCategoriesView";
import GclFrequenciesConfigView from "@/features/gcl-operations/GclFrequenciesConfigView";

export default function AdminGclConfigurationPage() {
  const [tab, setTab] = useState("categories");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">GCL Configuration</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Manage GCL production categories and reporting frequency windows &amp; divisions.
        </p>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <TabsList>
          <TabsTrigger value="categories" className="gap-1.5 text-xs">
            <FolderTree className="h-3.5 w-3.5" />
            Categories Configuration
          </TabsTrigger>
          <TabsTrigger value="frequencies" className="gap-1.5 text-xs">
            <Clock className="h-3.5 w-3.5" />
            Reporting Frequency Configuration
          </TabsTrigger>
        </TabsList>

        <TabsContent value="categories" className="mt-4">
          <GclCategoriesView />
        </TabsContent>

        <TabsContent value="frequencies" className="mt-4">
          <GclFrequenciesConfigView />
        </TabsContent>
      </Tabs>
    </div>
  );
}

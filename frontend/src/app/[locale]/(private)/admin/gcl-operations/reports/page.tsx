"use client";

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GclDailyReportsView } from "@/features/gcl-operations/GclDailyReportsView";
import GclAssignmentReportsReviewView from "@/features/gcl-operations/GclAssignmentReportsReviewView";

export default function GclDailyReportsPage() {
  const [tab, setTab] = useState("assignments");
  return (
    <Tabs value={tab} onValueChange={setTab} className="space-y-4">
      <TabsList>
        <TabsTrigger value="assignments">Assignment Reports (Frequency-Based)</TabsTrigger>
        <TabsTrigger value="daily-sheet">Daily Production Sheet</TabsTrigger>
      </TabsList>
      <TabsContent value="assignments">
        <GclAssignmentReportsReviewView />
      </TabsContent>
      <TabsContent value="daily-sheet">
        <GclDailyReportsView />
      </TabsContent>
    </Tabs>
  );
}

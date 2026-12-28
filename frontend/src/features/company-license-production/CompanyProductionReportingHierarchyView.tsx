"use strict";

import React, { useState } from "react";
import {
  Layers,
  Calendar,
  ChevronRight,
  ChevronLeft,
  Factory,
  FileBadge,
  CheckCircle2,
  Clock,
  Lock,
  AlertCircle,
  Plus,
  ArrowRight,
  TrendingUp,
  RotateCcw,
  Scale,
  Sparkles,
  Eye,
  Paperclip,
  RefreshCw,
  FileText,
} from "lucide-react";
import {
  AttachmentPreviewModal,
  type PreviewableAttachment,
} from "@/components/common/AttachmentPreviewModal";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  useGetReportingHierarchyQuery,
} from "@/redux/api/productionApi";
import type {
  ReportingHierarchyNode,
  ReportingPeriodClassification,
} from "@/redux/types/production";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { CompanyProductionDailyMatrix } from "./CompanyProductionDailyMatrix";
import { formatDateRangeByCalendar } from "@/utils/calendarUtils";

interface CompanyProductionReportingHierarchyViewProps {
  assignmentId: string;
  calendarSystem?: "EC" | "GC";
  onOpenReportModal: (prefilled: {
    reportDate: string;
    periodLabel?: string;
    targetPeriodId?: string | null;
    isUpdate?: boolean;
    isRejectedAmendment?: boolean;
    rejectedReason?: string | null;
    existingQuantity?: number;
    currentVersion?: number;
    parentReportId?: string;
  }) => void;
  onViewReportDetail?: (report: any) => void;
}

export function CompanyProductionReportingHierarchyView({
  assignmentId,
  calendarSystem = "EC",
  onOpenReportModal,
  onViewReportDetail,
}: CompanyProductionReportingHierarchyViewProps) {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);

  // Navigation path: array of selected nodes [root, quarterNode, monthNode]
  const [activePath, setActivePath] = useState<ReportingHierarchyNode[]>([]);
  const [activeDailyMatrixMonth, setActiveDailyMatrixMonth] = useState<string | null>(null);
  const [previewNode, setPreviewNode] = useState<ReportingHierarchyNode | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<PreviewableAttachment | null>(null);

  const { data: hierarchyBundle, isLoading, refetch } = useGetReportingHierarchyQuery({
    assignmentId,
    year: selectedYear,
  });

  if (isLoading) {
    return (
      <Card className="p-12 flex items-center justify-center">
        <Loading01 />
      </Card>
    );
  }

  if (!hierarchyBundle || !hierarchyBundle.hierarchy) {
    return (
      <Card className="p-8 text-center space-y-4">
        <AlertCircle className="h-8 w-8 text-amber-500 mx-auto" />
        <h4 className="font-semibold text-sm">No Reporting Hierarchy Available</h4>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">
          This production assignment requires an approved annual target allocation before periodic reporting can be structured.
        </p>
      </Card>
    );
  }

  const { assignment, today, allowanceWindow, approvedTargetVersion, hierarchy } = hierarchyBundle;
  const unitSymbol = assignment.unit_symbol;

  // Currently displayed node: deepest in activePath, or root hierarchy
  const currentNode: ReportingHierarchyNode =
    activePath.length > 0 ? activePath[activePath.length - 1] : hierarchy;

  const handleNavigateDown = (node: ReportingHierarchyNode) => {
    if (node.requiresDailyMatrix) {
      setActiveDailyMatrixMonth(node.monthKey || node.startDate.slice(0, 7));
      setActivePath((prev) => [...prev, node]);
    } else if (node.children && node.children.length > 0) {
      setActivePath((prev) => [...prev, node]);
    } else {
      // Direct reporting action
      onOpenReportModal({
        reportDate: node.startDate,
        periodLabel: node.label,
        targetPeriodId: node.targetPeriodId,
      });
    }
  };

  const handleBreadcrumbClick = (index: number) => {
    if (index === -1) {
      setActivePath([]);
      setActiveDailyMatrixMonth(null);
    } else {
      setActivePath((prev) => prev.slice(0, index + 1));
      const targetNode = activePath[index];
      if (!targetNode.requiresDailyMatrix) {
        setActiveDailyMatrixMonth(null);
      }
    }
  };

  const getStatusBadge = (
    classification: { status: ReportingPeriodClassification; isAccessible: boolean; reason?: string; windowDetails?: any },
    actualQuantity: number = 0,
    hasReport: boolean = false,
    hasPendingRevision: boolean = false
  ) => {
    const { status, isAccessible, windowDetails } = classification;
    if (hasPendingRevision) {
      return (
        <Badge className="bg-amber-600 text-white text-[10px] font-semibold gap-1 shadow-xs">
          <Clock className="h-3 w-3 animate-pulse" /> Revision Pending (Locked)
        </Badge>
      );
    }
    if (hasReport || actualQuantity > 0 || status === "COMPLETED" || status === "SUBMITTED") {
      return (
        <Badge className="bg-emerald-600 text-white text-[10px] font-semibold gap-1 shadow-xs">
          <CheckCircle2 className="h-3 w-3" /> Reported (Locked)
        </Badge>
      );
    }
    if (status === "GRACE_PERIOD") {
      const graceLeft = windowDetails?.graceDaysLeft;
      const graceLabel =
        graceLeft !== undefined
          ? graceLeft === 0
            ? "Closes today"
            : `${graceLeft}d left`
          : `Closes ${windowDetails?.closeDate || "soon"}`;
      return (
        <Badge className="bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-200 border border-amber-300 dark:border-amber-700 text-[10px] font-semibold gap-1">
          <Clock className="h-3 w-3 text-amber-600 animate-pulse" /> Grace Period ({graceLabel})
        </Badge>
      );
    }
    if (status === "AVAILABLE_PAST" && windowDetails?.phase === "opened_on_demand") {
      return (
        <Badge className="bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-300 dark:border-blue-700 text-[10px] font-semibold gap-1">
          <Clock className="h-3 w-3" /> Open on Demand{windowDetails?.openUntil ? ` (until ${windowDetails.openUntil})` : ""}
        </Badge>
      );
    }
    if (status === "CURRENT" || isAccessible) {
      const daysLeft = windowDetails?.daysRemaining;
      const openLabel =
        daysLeft !== undefined
          ? daysLeft === 0
            ? "Reporting Open (Closes today)"
            : `Reporting Open (${daysLeft}d left to close)`
          : "Reporting Open";
      return (
        <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 text-[10px] font-semibold gap-1">
          <Clock className="h-3 w-3" /> {openLabel}
        </Badge>
      );
    }
    if (status === "LOCKED_FUTURE") {
      const daysUntil = windowDetails?.daysUntilOpen;
      const futureLabel =
        daysUntil !== undefined
          ? daysUntil === 0
            ? "Opens today"
            : `Opens in ${daysUntil}d`
          : `Opens ${windowDetails?.openDate || "upcoming"}`;
      return (
        <Badge className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold gap-1">
          <Lock className="h-3 w-3" /> {futureLabel}
        </Badge>
      );
    }
    return (
      <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800 text-[10px] font-semibold gap-1">
        <Lock className="h-3 w-3" /> Window Closed
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <Card className="border border-slate-200 dark:border-slate-800 shadow-xs bg-gradient-to-r from-white via-slate-50/40 to-amber-50/20 dark:from-slate-900 dark:via-slate-900/90 dark:to-amber-950/10">
        <CardContent className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="p-1.5 rounded-lg bg-primary/10 text-primary">
                  <Factory className="h-5 w-5 shrink-0" />
                </div>
                <h3 className="text-base font-bold text-foreground tracking-tight">
                  {assignment.production_item_name} Reporting Schedule
                </h3>
                {assignment.license_number && (
                  <Badge variant="outline" className="font-mono text-xs font-semibold border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300">
                    License #{assignment.license_number}
                  </Badge>
                )}
                {approvedTargetVersion && (
                  <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 text-xs font-mono">
                    Baseline v{approvedTargetVersion}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Configured Cycle: <strong className="text-foreground font-mono">{assignment.effective_from || "N/A"} to {assignment.effective_to || "Indefinite"}</strong> | 
                Target Depth: <strong className="text-foreground capitalize">{assignment.target_allocation_depth.replace("_", "-")}</strong> | 
                Frequency: <strong className="text-foreground capitalize">{assignment.reporting_frequency}</strong>
              </p>
            </div>

            {/* Allowance summary */}
            <div className="text-left sm:text-right space-y-1">
              <Badge variant="outline" className="text-[11px] font-mono border-primary/30 text-foreground bg-white/80 dark:bg-slate-950">
                Allowance: {allowanceWindow.allowPast ? `Past ${allowanceWindow.duration} ${allowanceWindow.unit}` : "Same-day only"}
              </Badge>
              <div className="text-[11px] text-muted-foreground font-mono">
                Today: <strong className="text-foreground">{today}</strong>
              </div>
            </div>
          </div>

          {/* Annual Target Completion Progress Bar */}
          <div className="p-4 rounded-xl border border-border/70 bg-card shadow-2xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-foreground">
                <TrendingUp className="h-4 w-4 text-primary" />
                Schedule Performance ({hierarchy.label || selectedYear})
              </span>
              <span className="font-mono">
                {hierarchy.actualQuantity.toLocaleString()} / {hierarchy.targetQuantity.toLocaleString()} {unitSymbol}{" "}
                <span className="text-emerald-600 font-bold">({hierarchy.achievementPct?.toFixed(1)}%)</span>
              </span>
            </div>
            <div className="w-full h-2.5 bg-muted rounded-full overflow-hidden shadow-inner">
              <div
                className={`h-full transition-all duration-500 rounded-full ${
                  (hierarchy.achievementPct || 0) >= 100 ? "bg-emerald-500" : "bg-gradient-to-r from-primary to-emerald-500"
                }`}
                style={{ width: `${Math.min(100, Math.max(0, hierarchy.achievementPct || 0))}%` }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Regional-Style Breadcrumb Navigation */}
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground px-1 overflow-x-auto">
        <button
          onClick={() => handleBreadcrumbClick(-1)}
          className={`hover:text-primary transition-colors flex items-center gap-1 shrink-0 ${
            activePath.length === 0 ? "font-bold text-foreground" : ""
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>{hierarchy.label || `Annual ${selectedYear}`}</span>
        </button>

        {activePath.map((node, idx) => {
          const isLast = idx === activePath.length - 1;
          return (
            <React.Fragment key={node.id}>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
              <button
                onClick={() => handleBreadcrumbClick(idx)}
                className={`hover:text-primary transition-colors shrink-0 ${
                  isLast ? "font-bold text-foreground" : ""
                }`}
              >
                {node.label}
              </button>
            </React.Fragment>
          );
        })}

        {activeDailyMatrixMonth && (
          <>
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
            <span className="font-bold text-primary shrink-0 flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              Daily Matrix
            </span>
          </>
        )}
      </div>

      {/* Main View: Daily Matrix OR Level Cards */}
      {activeDailyMatrixMonth ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setActiveDailyMatrixMonth(null);
                setActivePath((prev) => prev.slice(0, -1));
              }}
              className="text-xs gap-1.5 h-8"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Back to Parent Hierarchy
            </Button>
          </div>

          <CompanyProductionDailyMatrix
            assignmentId={assignmentId}
            initialMonth={activeDailyMatrixMonth}
            onSelectDateToReport={(dateStr) => {
              onOpenReportModal({
                reportDate: dateStr,
                periodLabel: dateStr,
                targetPeriodId: currentNode.targetPeriodId,
              });
            }}
            onViewReportDetail={onViewReportDetail}
          />
        </div>
      ) : (
        /* Period Cards Grid (Compact, Polished & Calendar-Aware) */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(currentNode.children || []).map((node) => {
            const hasChildren = node.children && node.children.length > 0;
            const isDaily = node.requiresDailyMatrix;
            const isCompleted = node.targetQuantity > 0 && (node.achievementPct || 0) >= 100;
            const isOpenNow = node.classification.isAccessible;
            const status = node.classification.status;
            const isGrace = status === "GRACE_PERIOD";
            const isFuture = status === "LOCKED_FUTURE";
            const isPastLocked = status === "LOCKED_PAST" || (!isOpenNow && !isFuture);

            return (
              <Card
                key={node.id}
                className={`rounded-xl transition-all duration-200 flex flex-col justify-between hover:shadow-lg ${
                  isCompleted
                    ? "border-emerald-500/50 bg-gradient-to-b from-emerald-50/50 to-card dark:from-emerald-950/20 shadow-md shadow-emerald-500/10"
                    : isGrace
                    ? "border-amber-500/50 bg-gradient-to-b from-amber-50/50 to-card dark:from-amber-950/20 shadow-md shadow-amber-500/10"
                    : isOpenNow
                    ? "border-emerald-500/45 bg-gradient-to-b from-emerald-50/45 to-card dark:from-emerald-950/20 shadow-md shadow-emerald-500/10"
                    : isFuture
                    ? "border-indigo-300/80 dark:border-indigo-800/60 bg-gradient-to-b from-indigo-50/50 via-slate-50/30 to-card dark:from-indigo-950/25 shadow-md shadow-indigo-500/10"
                    : isPastLocked
                    ? "border-rose-300/80 dark:border-rose-800/60 bg-gradient-to-b from-rose-50/55 via-rose-50/20 to-card dark:from-rose-950/25 shadow-md shadow-rose-500/10"
                    : "border-border/70 bg-muted/20 shadow-sm"
                }`}
              >
                <CardHeader className="p-3 pb-2 border-b bg-muted/10 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        {isOpenNow && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />}
                        {node.label}
                      </CardTitle>
                      <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                        {formatDateRangeByCalendar(node.startDate, node.endDate, calendarSystem, { showSuffix: true })}
                      </div>
                    </div>
                    {getStatusBadge(node.classification, node.actualQuantity, node.hasReport, Boolean(node.pendingRevision))}
                  </div>
                </CardHeader>

                <CardContent className="p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 font-mono">
                    <span className="text-muted-foreground">
                      Target: <strong className="text-foreground">{node.targetQuantity.toLocaleString()}</strong> {unitSymbol}
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400">
                      Actual: <strong>{node.actualQuantity.toLocaleString()}</strong> {unitSymbol}
                    </span>
                  </div>

                  {node.targetQuantity > 0 && (
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            (node.achievementPct || 0) >= 100
                              ? "bg-emerald-500"
                              : (node.achievementPct || 0) >= 70
                              ? "bg-amber-500"
                              : "bg-rose-500"
                          }`}
                          style={{ width: `${Math.min(100, Math.max(2, node.achievementPct || 0))}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-mono font-semibold text-muted-foreground shrink-0">
                        {node.achievementPct !== undefined ? node.achievementPct.toFixed(0) : 0}%
                      </span>
                    </div>
                  )}

                  {node.hasReport && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] flex items-center justify-between text-muted-foreground">
                        <span className="flex items-center gap-1">
                          {node.pendingRevision ? (
                            <>
                              <Clock className="h-3 w-3 text-amber-600" />
                              <span>Rev v{node.pendingRevision.versionNumber} pending</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                              <span>Reported (v{node.activeReport?.versionNumber || 1})</span>
                            </>
                          )}
                        </span>
                        <span className="font-mono font-semibold text-foreground">
                          {(node.pendingRevision?.quantityReported ?? node.activeReport?.quantityReported ?? node.actualQuantity).toLocaleString()} {unitSymbol}
                        </span>
                      </div>
                      {(node.activeReport?.attachments?.length || 0) > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {node.activeReport!.attachments!.map((att, idx) => (
                            <Button
                              key={`${node.id}-att-${idx}`}
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-6 px-2 text-[10px] gap-1"
                              onClick={() =>
                                setPreviewAttachment({
                                  name: att.file_name || att.label || "Attachment",
                                  url: att.file_path,
                                  mimeType: att.mime_type,
                                  label: att.label,
                                  description: att.description,
                                })
                              }
                            >
                              <Paperclip className="h-2.5 w-2.5 text-primary" />
                              <span className="max-w-[110px] truncate">
                                {att.label || att.file_name || "Attachment"}
                              </span>
                              <Eye className="h-2.5 w-2.5 text-muted-foreground" />
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>

                <CardFooter className="p-3 pt-2 border-t bg-muted/5 flex items-center justify-between">
                  {isDaily ? (
                    <Button
                      size="sm"
                      onClick={() => handleNavigateDown(node)}
                      className="w-full text-[11px] font-semibold gap-1 bg-amber-600 hover:bg-amber-700 text-white h-7.5 shadow-xs hover:shadow transition-all duration-150 active:scale-[0.98]"
                    >
                      <Calendar className="h-3 w-3" />
                      Open Daily Matrix
                      <ChevronRight className="h-3 w-3 ml-auto" />
                    </Button>
                  ) : hasChildren ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleNavigateDown(node)}
                      className="w-full text-[11px] font-semibold gap-1 h-7"
                    >
                      <Layers className="h-3 w-3" />
                      Breakdown
                      <ChevronRight className="h-3 w-3 ml-auto" />
                    </Button>
                  ) : node.pendingRevision ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPreviewNode(node)}
                      className="w-full text-[11px] font-semibold gap-1 border-amber-300 text-amber-800 dark:text-amber-200 h-7"
                    >
                      <Eye className="h-3 w-3 text-amber-600" />
                      Pending Rev v{node.pendingRevision.versionNumber}
                    </Button>
                  ) : node.canAmendRejected && node.rejectedReport ? (
                    <div className="flex items-center gap-1.5 w-full">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setPreviewNode(node)}
                        title="Preview rejected & active data"
                        className="px-2 h-7 text-[11px] shrink-0 border-rose-300 text-rose-700"
                      >
                        <Eye className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          onOpenReportModal({
                            reportDate: node.startDate,
                            periodLabel: node.label,
                            targetPeriodId: node.targetPeriodId,
                            isUpdate: true,
                            isRejectedAmendment: true,
                            rejectedReason: node.rejectedReport?.reviewComments,
                            existingQuantity: node.rejectedReport?.quantityReported,
                            currentVersion: node.rejectedReport?.versionNumber || 1,
                            parentReportId: node.activeReport?.reportId || node.rejectedReport?.reportId,
                          });
                        }}
                        className="flex-1 text-[11px] font-semibold gap-1 bg-rose-600 hover:bg-rose-700 text-white h-7.5 shadow-xs"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Amend Rejected
                      </Button>
                    </div>
                  ) : node.hasReport ? (
                    node.canRequestUpdate ? (
                      <div className="flex items-center gap-1.5 w-full">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPreviewNode(node)}
                          title="Preview reported data"
                          className="px-2 h-7 text-[11px] shrink-0"
                        >
                          <Eye className="h-3 w-3" />
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            onOpenReportModal({
                              reportDate: node.startDate,
                              periodLabel: node.label,
                              targetPeriodId: node.targetPeriodId,
                              isUpdate: true,
                              existingQuantity: node.activeReport?.quantityReported,
                              currentVersion: node.activeReport?.versionNumber || 1,
                              parentReportId: node.activeReport?.reportId,
                            });
                          }}
                          className="flex-1 text-[11px] font-semibold gap-1 bg-amber-600 hover:bg-amber-700 text-white h-7.5 shadow-xs hover:shadow transition-all duration-150 active:scale-[0.98]"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Request Update
                        </Button>
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setPreviewNode(node)}
                        className="w-full text-[11px] font-semibold gap-1 h-7"
                      >
                        <Eye className="h-3 w-3 text-primary" />
                        {node.hasApprovedUpdate ? "View (Update Used)" : "Preview (Locked)"}
                      </Button>
                    )
                  ) : !node.classification.isAccessible ? (
                    <Button
                      size="sm"
                      disabled={true}
                      title={node.classification.reason || "Reporting window is locked for this period."}
                      className="w-full text-[11px] font-semibold gap-1 opacity-60 cursor-not-allowed bg-muted text-muted-foreground h-7"
                    >
                      <Lock className="h-3 w-3" />
                      Locked
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => handleNavigateDown(node)}
                      className="w-full text-[11px] font-semibold gap-1 bg-emerald-600 hover:bg-emerald-700 text-white h-7.5 shadow-xs hover:shadow transition-all duration-150 active:scale-[0.98]"
                    >
                      <Plus className="h-3 w-3" />
                      Submit Report
                    </Button>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Preview Reported Data Dialog */}
      <Dialog open={Boolean(previewNode)} onOpenChange={(open) => !open && setPreviewNode(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Eye className="h-5 w-5 text-primary" />
              <span>{previewNode?.label} Reported Data Details</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground font-mono">
              Period: {previewNode?.startDate} to {previewNode?.endDate}
            </DialogDescription>
          </DialogHeader>

          {previewNode && (
            <div className="space-y-4 py-1">
              {/* Target & Current Approved Baseline */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-muted/40 border">
                  <div className="text-[10px] text-muted-foreground uppercase font-semibold">Scheduled Target</div>
                  <div className="font-mono font-bold text-sm text-foreground mt-0.5">
                    {previewNode.targetQuantity.toLocaleString()} {unitSymbol}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
                  <div className="text-[10px] text-emerald-800 dark:text-emerald-300 uppercase font-semibold">Active Official Actual</div>
                  <div className="font-mono font-bold text-sm text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {previewNode.activeReport
                      ? `${previewNode.activeReport.quantityReported.toLocaleString()} ${unitSymbol}`
                      : `${previewNode.actualQuantity.toLocaleString()} ${unitSymbol}`}
                  </div>
                </div>
              </div>

              {/* Active Report Details (GREEN = Used in Dashboard & Reports) */}
              {previewNode.activeReport && (
                <div className="p-3 rounded-lg border border-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Active / Used Report (v{previewNode.activeReport.versionNumber})
                    </span>
                    <Badge className="bg-emerald-600 text-white text-[10px] font-mono capitalize">
                      {previewNode.activeReport.status} • Used
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-muted-foreground">
                    <div>
                      Submitted by: <strong className="text-foreground">{previewNode.activeReport.submittedByName || "Company Reporter"}</strong>
                    </div>
                    <div>
                      Quantity: <strong className="font-mono text-emerald-700 dark:text-emerald-300">{previewNode.activeReport.quantityReported.toLocaleString()} {unitSymbol}</strong>
                    </div>
                  </div>
                  {previewNode.activeReport.notes && (
                    <div className="text-[11px] bg-background/80 p-2 rounded border text-muted-foreground">
                      <strong className="text-foreground">Notes: </strong>{previewNode.activeReport.notes}
                    </div>
                  )}
                </div>
              )}

              {/* Superseded / Replaced Previous Report(s) (RED = Not Used) */}
              {Array.isArray(previewNode.supersededReports) &&
                previewNode.supersededReports.map((sup: any) => (
                  <div
                    key={sup.reportId}
                    className="p-3 rounded-lg border border-rose-300 bg-rose-50/60 dark:bg-rose-950/30 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-rose-900 dark:text-rose-200">
                        Previous Report (v{sup.versionNumber})
                      </span>
                      <Badge variant="destructive" className="text-[10px]">
                        Superseded • Not Used
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground">Previously Reported:</span>
                      <span className="font-mono font-bold text-rose-700 dark:text-rose-300 line-through">
                        {Number(sup.quantityReported).toLocaleString()} {unitSymbol}
                      </span>
                    </div>
                  </div>
                ))}

              {/* Rejected Update / Report (RED = Rejected, 1 Amendment Available) */}
              {previewNode.rejectedReport && (
                <div className="p-3 rounded-lg border border-rose-400 bg-rose-50/70 dark:bg-rose-950/40 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-rose-900 dark:text-rose-200">
                      Rejected Submission (v{previewNode.rejectedReport.versionNumber})
                    </span>
                    <Badge variant="destructive" className="text-[10px]">
                      Rejected
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-muted-foreground">Rejected Quantity:</span>
                    <span className="font-mono font-bold text-rose-700 dark:text-rose-300">
                      {Number(previewNode.rejectedReport.quantityReported).toLocaleString()} {unitSymbol}
                    </span>
                  </div>
                  {previewNode.rejectedReport.reviewComments && (
                    <div className="text-[11px] bg-background/80 p-2 rounded border border-rose-300 text-rose-900 dark:text-rose-200">
                      <strong>Rejection Reason: </strong>
                      {previewNode.rejectedReport.reviewComments}
                    </div>
                  )}
                </div>
              )}

              {/* Pending Revision Callout */}
              {previewNode.pendingRevision && (
                <div className="p-3 rounded-lg border border-amber-400 bg-amber-500/10 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <Clock className="h-4 w-4 text-amber-600" />
                      Pending Revision (v{previewNode.pendingRevision.versionNumber})
                    </span>
                    <Badge className="bg-amber-500 text-white text-[10px]">
                      Awaiting Review
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Proposed Quantity:</span>
                    <span className="font-mono font-bold text-amber-800 dark:text-amber-300">
                      {previewNode.pendingRevision.quantityReported.toLocaleString()} {unitSymbol}
                    </span>
                  </div>
                  {previewNode.pendingRevision.revisionReason && (
                    <div className="text-[11px] bg-background/80 p-2 rounded border border-amber-300 dark:border-amber-800 text-foreground">
                      <span className="font-semibold text-amber-800 dark:text-amber-300">Revision Reason: </span>
                      {previewNode.pendingRevision.revisionReason}
                    </div>
                  )}
                  <p className="text-[10px] text-amber-800/90 dark:text-amber-300/90 italic">
                    * Not included in official calculation totals until approved by the Federal Ministry.
                  </p>
                </div>
              )}

              {/* Update Limit Notice */}
              {previewNode.hasApprovedUpdate && (
                <div className="p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 text-[11px] text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span>Update limit reached (1 initial report + 1 approved update used for this period).</span>
                </div>
              )}
              {!previewNode.allowUpdate && !previewNode.hasApprovedUpdate && (
                <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/60 text-[11px] text-muted-foreground flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                  <span>Report revisions are currently locked by the Federal Ministry for this assignment.</span>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="pt-2 flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPreviewNode(null)}
              className="text-xs h-8"
            >
              Close
            </Button>
            {previewNode?.canAmendRejected && previewNode?.rejectedReport ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const node = previewNode;
                  setPreviewNode(null);
                  onOpenReportModal({
                    reportDate: node.startDate,
                    periodLabel: node.label,
                    targetPeriodId: node.targetPeriodId,
                    isUpdate: true,
                    isRejectedAmendment: true,
                    rejectedReason: node.rejectedReport?.reviewComments,
                    existingQuantity: node.rejectedReport?.quantityReported,
                    currentVersion: node.rejectedReport?.versionNumber || 1,
                    parentReportId: node.activeReport?.reportId || node.rejectedReport?.reportId,
                  });
                }}
                className="text-xs h-8 gap-1.5 bg-rose-600 hover:bg-rose-700 text-white shadow-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Amend Rejected Update
              </Button>
            ) : previewNode?.canRequestUpdate && !previewNode?.pendingRevision ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const node = previewNode;
                  setPreviewNode(null);
                  onOpenReportModal({
                    reportDate: node.startDate,
                    periodLabel: node.label,
                    targetPeriodId: node.targetPeriodId,
                    isUpdate: true,
                    existingQuantity: node.activeReport?.quantityReported,
                    currentVersion: node.activeReport?.versionNumber || 1,
                    parentReportId: node.activeReport?.reportId,
                  });
                }}
                className="text-xs h-8 gap-1.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white shadow-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Request Update
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AttachmentPreviewModal
        open={!!previewAttachment}
        onOpenChange={(open) => {
          if (!open) setPreviewAttachment(null);
        }}
        file={previewAttachment}
      />
    </div>
  );
}

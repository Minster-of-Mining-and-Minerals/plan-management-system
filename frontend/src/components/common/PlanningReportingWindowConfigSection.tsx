"use client";

import { useMemo, useState } from "react";
import { Clock, RotateCcw, ShieldCheck, SlidersHorizontal, Sparkles } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DEFAULT_REPORTING_WINDOW_CONFIGS,
  type BreakdownMode,
  type CustomPeriod,
  type ReportingWindowConfigs,
  type ReportingWindowRule,
} from "@/redux/types/planningConfig";

const BREAKDOWN_LABELS: Record<BreakdownMode, string> = {
  quarterly: "Quarterly",
  semi_annual: "Semi-Annual",
  monthly: "Monthly",
  custom: "Custom Periods",
};

const PERIOD_LABELS_BY_MODE: Record<Exclude<BreakdownMode, "custom">, string[]> = {
  quarterly: ["Q1", "Q2", "Q3", "Q4"],
  semi_annual: ["H1", "H2"],
  monthly: [
    "Month 1",
    "Month 2",
    "Month 3",
    "Month 4",
    "Month 5",
    "Month 6",
    "Month 7",
    "Month 8",
    "Month 9",
    "Month 10",
    "Month 11",
    "Month 12",
  ],
};

interface Props {
  enforceReportingWindow: boolean;
  reportingWindowConfigs?: ReportingWindowConfigs | null;
  breakdownMode: BreakdownMode;
  customPeriods?: CustomPeriod[];
  disabled?: boolean;
  onChangeEnforce: (val: boolean) => void;
  onChangeConfigs: (configs: ReportingWindowConfigs) => void;
}

export function PlanningReportingWindowConfigSection({
  enforceReportingWindow,
  reportingWindowConfigs,
  breakdownMode,
  customPeriods = [],
  disabled = false,
  onChangeEnforce,
  onChangeConfigs,
}: Props) {
  const [selectedModeTab, setSelectedModeTab] = useState<BreakdownMode>(breakdownMode);

  const normalized: ReportingWindowConfigs = useMemo(() => {
    const src = reportingWindowConfigs || DEFAULT_REPORTING_WINDOW_CONFIGS;
    return {
      quarterly: { ...DEFAULT_REPORTING_WINDOW_CONFIGS.quarterly, ...(src.quarterly || {}) },
      semi_annual: { ...DEFAULT_REPORTING_WINDOW_CONFIGS.semi_annual, ...(src.semi_annual || {}) },
      monthly: { ...DEFAULT_REPORTING_WINDOW_CONFIGS.monthly, ...(src.monthly || {}) },
      custom: { ...DEFAULT_REPORTING_WINDOW_CONFIGS.custom, ...(src.custom || {}) },
      periods: { ...(src.periods || {}) },
    };
  }, [reportingWindowConfigs]);

  const activePeriodLabels = useMemo(() => {
    if (breakdownMode === "custom") {
      return customPeriods.map((p) => p.label.trim()).filter(Boolean);
    }
    return PERIOD_LABELS_BY_MODE[breakdownMode] || PERIOD_LABELS_BY_MODE.quarterly;
  }, [breakdownMode, customPeriods]);

  const updateModeRule = (mode: BreakdownMode, patch: Partial<ReportingWindowRule>) => {
    onChangeConfigs({
      ...normalized,
      [mode]: {
        ...normalized[mode],
        ...patch,
      },
    });
  };

  const updatePeriodOverride = (periodLabel: string, patch: Partial<ReportingWindowRule>) => {
    const base = normalized.periods?.[periodLabel] || normalized[breakdownMode];
    onChangeConfigs({
      ...normalized,
      periods: {
        ...(normalized.periods || {}),
        [periodLabel]: {
          ...base,
          ...patch,
        },
      },
    });
  };

  const clearPeriodOverride = (periodLabel: string) => {
    const nextPeriods = { ...(normalized.periods || {}) };
    delete nextPeriods[periodLabel];
    onChangeConfigs({
      ...normalized,
      periods: nextPeriods,
    });
  };

  return (
    <Card className="lg:col-span-2 border-primary/20">
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              Reporting Period Window Configuration
            </CardTitle>
            <CardDescription className="mt-1">
              Configure when execution periods automatically open and close for achievement reporting (matching National KPI & Company Production reporting windows).
            </CardDescription>
          </div>
          <div className="flex items-center gap-2.5 rounded-lg border px-3 py-2 bg-muted/30">
            <Label htmlFor="enforce-reporting-window" className="text-xs font-semibold cursor-pointer">
              Enforce Reporting Window
            </Label>
            <Switch
              id="enforce-reporting-window"
              checked={enforceReportingWindow}
              onCheckedChange={onChangeEnforce}
              disabled={disabled}
            />
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {!enforceReportingWindow && (
          <div className="rounded-lg border border-dashed bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
            Date-based reporting windows are currently <strong>disabled</strong> (using sequential manual period progression). Enable <strong>Enforce Reporting Window</strong> above to automatically open and lock periods according to the schedule below.
          </div>
        )}

        {/* Per-Breakdown Default Rules */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Default Window by Period Frequency
            </Label>
            <Badge variant="outline" className="text-[11px]">
              Active Breakdown: {BREAKDOWN_LABELS[breakdownMode]}
            </Badge>
          </div>

          <Tabs
            value={selectedModeTab}
            onValueChange={(v) => setSelectedModeTab(v as BreakdownMode)}
          >
            <TabsList className="grid grid-cols-4 max-w-lg">
              {(["quarterly", "semi_annual", "monthly", "custom"] as BreakdownMode[]).map((mode) => (
                <TabsTrigger key={mode} value={mode} className="text-xs">
                  {BREAKDOWN_LABELS[mode]}
                </TabsTrigger>
              ))}
            </TabsList>

            {(["quarterly", "semi_annual", "monthly", "custom"] as BreakdownMode[]).map((mode) => {
              const rule = normalized[mode];
              return (
                <TabsContent key={mode} value={mode} className="pt-3">
                  <div className="grid gap-4 sm:grid-cols-3 rounded-xl border bg-muted/10 p-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 text-blue-500" />
                        Open Days Before Period End
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        max={180}
                        disabled={disabled}
                        value={rule.reporting_phase_open_days_before}
                        onChange={(e) =>
                          updateModeRule(mode, {
                            reporting_phase_open_days_before: Math.max(0, parseInt(e.target.value, 10) || 0),
                          })
                        }
                        className="font-mono text-sm"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Days before period finish when reporting opens.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-amber-500" />
                        Grace Days After Period End
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        max={180}
                        disabled={disabled}
                        value={rule.reporting_phase_close_days_after}
                        onChange={(e) =>
                          updateModeRule(mode, {
                            reporting_phase_close_days_after: Math.max(0, parseInt(e.target.value, 10) || 0),
                          })
                        }
                        className="font-mono text-sm"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Days after period finish before reporting locks.
                      </p>
                    </div>

                    <div className="flex flex-col justify-between rounded-lg border bg-background p-3">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-xs font-semibold flex items-center gap-1.5">
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                          Allow Grace Period
                        </Label>
                        <Switch
                          disabled={disabled}
                          checked={rule.allow_grace_period !== false}
                          onCheckedChange={(checked) =>
                            updateModeRule(mode, { allow_grace_period: checked })
                          }
                        />
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-2">
                        {rule.allow_grace_period !== false
                          ? "Late submissions within grace days are permitted."
                          : "Strict lock immediately on period end date."}
                      </p>
                    </div>
                  </div>
                </TabsContent>
              );
            })}
          </Tabs>
        </div>

        {/* Per-Period Overrides for Active Breakdown */}
        {activePeriodLabels.length > 0 && (
          <div className="space-y-3 pt-2 border-t">
            <div>
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Per-Period Window Overrides ({BREAKDOWN_LABELS[breakdownMode]})
              </Label>
              <p className="text-xs text-muted-foreground mt-0.5">
                Optionally customize opening/closing days for individual periods (e.g., extend Q4 close). Periods without an override inherit the {BREAKDOWN_LABELS[breakdownMode]} default above.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {activePeriodLabels.map((label) => {
                const hasOverride = Boolean(normalized.periods?.[label]);
                const effective = normalized.periods?.[label] || normalized[breakdownMode];
                return (
                  <div
                    key={label}
                    className={`rounded-xl border p-3 space-y-2.5 ${
                      hasOverride ? "border-amber-300 bg-amber-50/30 dark:bg-amber-950/20" : "bg-card"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold">{label}</span>
                      {hasOverride ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={disabled}
                          className="h-6 px-1.5 text-[10px] text-muted-foreground hover:text-foreground"
                          onClick={() => clearPeriodOverride(label)}
                          title="Reset to frequency default"
                        >
                          <RotateCcw className="h-3 w-3 mr-1" />
                          Reset
                        </Button>
                      ) : (
                        <Badge variant="secondary" className="text-[10px] h-5">
                          Default
                        </Badge>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Open (-d)</Label>
                        <Input
                          type="number"
                          min={0}
                          max={180}
                          disabled={disabled}
                          value={effective.reporting_phase_open_days_before}
                          onChange={(e) =>
                            updatePeriodOverride(label, {
                              reporting_phase_open_days_before: Math.max(0, parseInt(e.target.value, 10) || 0),
                            })
                          }
                          className="h-7 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Grace (+d)</Label>
                        <Input
                          type="number"
                          min={0}
                          max={180}
                          disabled={disabled}
                          value={effective.reporting_phase_close_days_after}
                          onChange={(e) =>
                            updatePeriodOverride(label, {
                              reporting_phase_close_days_after: Math.max(0, parseInt(e.target.value, 10) || 0),
                            })
                          }
                          className="h-7 text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

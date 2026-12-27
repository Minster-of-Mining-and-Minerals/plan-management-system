"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import {
  Paintbrush,
  Save,
  Loader2,
  Sparkles,
  RotateCcw,
  Building2,
  Palette,
  LayoutTemplate,
  ImageIcon,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LogoUploadField } from "@/components/common/LogoUploadField";
import { getFileUrl } from "@/utils/fileUrl";
import { DEFAULT_BRANDING } from "@/lib/branding/defaults";

export interface EntityBrandingValues {
  system_name_full: string;
  system_name_short: string;
  system_tagline: string;
  logo_primary_path: string;
  logo_secondary_path: string;
  favicon_path: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  success_color: string;
  warning_color: string;
  error_color: string;
  info_color: string;
  background_color: string;
  surface_color: string;
  sidebar_color: string;
  header_color: string;
  text_primary_color: string;
  text_secondary_color: string;
  border_color: string;
  sidebar_nav_hover_color: string;
  sidebar_nav_active_color: string;
  sidebar_nav_active_text_color: string;
  sidebar_subnav_active_color: string;
  sidebar_subnav_active_text_color: string;
  sidebar_header_text_color: string;
  toolbar_button_color: string;
  toolbar_button_hover_color: string;
  toolbar_button_text_color: string;
  table_header_color: string;
  table_header_hover_color: string;
  table_header_text_color: string;
}

const COLOR_PRESETS = [
  {
    name: "Ministry Gold",
    primary: "#0C4A6E",
    secondary: "#64748B",
    accent: "#CA8A04",
    navActive: "#CA8A04",
    navHover: "#F5E6C8",
    subnavText: "#0C4A6E",
    toolbar: "#CA8A04",
    toolbarHover: "#A16207",
  },
  {
    name: "Emerald Operations",
    primary: "#0F766E",
    secondary: "#64748B",
    accent: "#D97706",
    navActive: "#0F766E",
    navHover: "#CCFBF1",
    subnavText: "#0F766E",
    toolbar: "#0F766E",
    toolbarHover: "#115E59",
  },
  {
    name: "Ocean Slate",
    primary: "#1D4ED8",
    secondary: "#475569",
    accent: "#0EA5E9",
    navActive: "#1D4ED8",
    navHover: "#DBEAFE",
    subnavText: "#1E40AF",
    toolbar: "#1D4ED8",
    toolbarHover: "#1E40AF",
  },
  {
    name: "Royal Indigo",
    primary: "#4338CA",
    secondary: "#64748B",
    accent: "#8B5CF6",
    navActive: "#4338CA",
    navHover: "#E0E7FF",
    subnavText: "#3730A3",
    toolbar: "#4338CA",
    toolbarHover: "#3730A3",
  },
  {
    name: "Charcoal Amber",
    primary: "#1E293B",
    secondary: "#64748B",
    accent: "#B45309",
    navActive: "#1E293B",
    navHover: "#F1F5F9",
    subnavText: "#0F172A",
    toolbar: "#B45309",
    toolbarHover: "#92400E",
  },
];

function ColorField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
}) {
  const safeHex = /^#[0-9A-Fa-f]{6}$/.test(value) ? value : "#000000";
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-foreground">{label}</label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={safeHex}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className="h-9 w-11 shrink-0 rounded cursor-pointer border border-border bg-transparent p-0.5 disabled:opacity-50"
        />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className="font-mono text-xs uppercase h-9"
          maxLength={7}
        />
      </div>
    </div>
  );
}

function buildInitialValues(
  initialData?: Partial<EntityBrandingValues> | null,
  defaults?: Partial<EntityBrandingValues>
): EntityBrandingValues {
  return {
    system_name_full: initialData?.system_name_full || defaults?.system_name_full || "",
    system_name_short: initialData?.system_name_short || defaults?.system_name_short || "",
    system_tagline: initialData?.system_tagline || defaults?.system_tagline || "",
    logo_primary_path: initialData?.logo_primary_path || "",
    logo_secondary_path: initialData?.logo_secondary_path || "",
    favicon_path: initialData?.favicon_path || "",
    primary_color: initialData?.primary_color || defaults?.primary_color || DEFAULT_BRANDING.primary_color,
    secondary_color: initialData?.secondary_color || defaults?.secondary_color || DEFAULT_BRANDING.secondary_color,
    accent_color: initialData?.accent_color || defaults?.accent_color || DEFAULT_BRANDING.accent_color,
    success_color: initialData?.success_color || DEFAULT_BRANDING.success_color,
    warning_color: initialData?.warning_color || DEFAULT_BRANDING.warning_color,
    error_color: initialData?.error_color || DEFAULT_BRANDING.error_color,
    info_color: initialData?.info_color || DEFAULT_BRANDING.info_color,
    background_color: initialData?.background_color || DEFAULT_BRANDING.background_color,
    surface_color: initialData?.surface_color || DEFAULT_BRANDING.surface_color,
    sidebar_color: initialData?.sidebar_color || DEFAULT_BRANDING.sidebar_color,
    header_color: initialData?.header_color || DEFAULT_BRANDING.header_color,
    text_primary_color: initialData?.text_primary_color || DEFAULT_BRANDING.text_primary_color,
    text_secondary_color: initialData?.text_secondary_color || DEFAULT_BRANDING.text_secondary_color,
    border_color: initialData?.border_color || DEFAULT_BRANDING.border_color,
    sidebar_nav_hover_color:
      initialData?.sidebar_nav_hover_color || DEFAULT_BRANDING.sidebar_nav_hover_color,
    sidebar_nav_active_color:
      initialData?.sidebar_nav_active_color ||
      initialData?.primary_color ||
      DEFAULT_BRANDING.sidebar_nav_active_color,
    sidebar_nav_active_text_color:
      initialData?.sidebar_nav_active_text_color || DEFAULT_BRANDING.sidebar_nav_active_text_color,
    sidebar_subnav_active_color:
      initialData?.sidebar_subnav_active_color || DEFAULT_BRANDING.sidebar_subnav_active_color,
    sidebar_subnav_active_text_color:
      initialData?.sidebar_subnav_active_text_color ||
      DEFAULT_BRANDING.sidebar_subnav_active_text_color,
    sidebar_header_text_color:
      initialData?.sidebar_header_text_color || DEFAULT_BRANDING.sidebar_header_text_color,
    toolbar_button_color:
      initialData?.toolbar_button_color ||
      initialData?.primary_color ||
      DEFAULT_BRANDING.toolbar_button_color,
    toolbar_button_hover_color:
      initialData?.toolbar_button_hover_color || DEFAULT_BRANDING.toolbar_button_hover_color,
    toolbar_button_text_color:
      initialData?.toolbar_button_text_color || DEFAULT_BRANDING.toolbar_button_text_color,
    table_header_color:
      initialData?.table_header_color ||
      initialData?.primary_color ||
      DEFAULT_BRANDING.table_header_color,
    table_header_hover_color:
      initialData?.table_header_hover_color || DEFAULT_BRANDING.table_header_hover_color,
    table_header_text_color:
      initialData?.table_header_text_color || DEFAULT_BRANDING.table_header_text_color,
  };
}

export function EntityBrandingSettings({
  title,
  subtitle,
  identityCardTitle = "Workspace Identity",
  identityCardDescription = "Official system names, tagline, and logos displayed across navigation and headers.",
  fallbackShortCode = "PMS",
  initialData,
  defaults,
  canManageBranding,
  isSaving,
  onSave,
}: {
  title: string;
  subtitle: string;
  identityCardTitle?: string;
  identityCardDescription?: string;
  fallbackShortCode?: string;
  initialData?: Partial<EntityBrandingValues> | null;
  defaults?: Partial<EntityBrandingValues>;
  canManageBranding: boolean;
  isSaving: boolean;
  onSave: (values: EntityBrandingValues) => Promise<void>;
}) {
  const [form, setForm] = useState<EntityBrandingValues>(() =>
    buildInitialValues(initialData, defaults)
  );

  useEffect(() => {
    if (initialData) {
      setForm(buildInitialValues(initialData, defaults));
    }
  }, [initialData, defaults]);

  const setField = <K extends keyof EntityBrandingValues>(
    key: K,
    val: EntityBrandingValues[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const handleResetColors = () => {
    setForm((prev) => ({
      ...prev,
      primary_color: defaults?.primary_color || DEFAULT_BRANDING.primary_color,
      secondary_color: defaults?.secondary_color || DEFAULT_BRANDING.secondary_color,
      accent_color: defaults?.accent_color || DEFAULT_BRANDING.accent_color,
      success_color: DEFAULT_BRANDING.success_color,
      warning_color: DEFAULT_BRANDING.warning_color,
      error_color: DEFAULT_BRANDING.error_color,
      info_color: DEFAULT_BRANDING.info_color,
      background_color: DEFAULT_BRANDING.background_color,
      surface_color: DEFAULT_BRANDING.surface_color,
      sidebar_color: DEFAULT_BRANDING.sidebar_color,
      header_color: DEFAULT_BRANDING.header_color,
      text_primary_color: DEFAULT_BRANDING.text_primary_color,
      text_secondary_color: DEFAULT_BRANDING.text_secondary_color,
      border_color: DEFAULT_BRANDING.border_color,
      sidebar_nav_hover_color: DEFAULT_BRANDING.sidebar_nav_hover_color,
      sidebar_nav_active_color: DEFAULT_BRANDING.sidebar_nav_active_color,
      sidebar_nav_active_text_color: DEFAULT_BRANDING.sidebar_nav_active_text_color,
      sidebar_subnav_active_color: DEFAULT_BRANDING.sidebar_subnav_active_color,
      sidebar_subnav_active_text_color: DEFAULT_BRANDING.sidebar_subnav_active_text_color,
      sidebar_header_text_color: DEFAULT_BRANDING.sidebar_header_text_color,
      toolbar_button_color: DEFAULT_BRANDING.toolbar_button_color,
      toolbar_button_hover_color: DEFAULT_BRANDING.toolbar_button_hover_color,
      toolbar_button_text_color: DEFAULT_BRANDING.toolbar_button_text_color,
      table_header_color: DEFAULT_BRANDING.table_header_color,
      table_header_hover_color: DEFAULT_BRANDING.table_header_hover_color,
      table_header_text_color: DEFAULT_BRANDING.table_header_text_color,
    }));
  };

  const normalizeHex = (val: string, fallback: string): string => {
    const trimmed = (val || "").trim();
    if (/^#[0-9A-Fa-f]{6}$/.test(trimmed)) return trimmed.toUpperCase();
    if (/^#[0-9A-Fa-f]{3}$/.test(trimmed)) {
      const h = trimmed.slice(1);
      return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toUpperCase();
    }
    if (/^[0-9A-Fa-f]{6}$/.test(trimmed)) return `#${trimmed.toUpperCase()}`;
    return fallback;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageBranding) return;
    await onSave({
      ...form,
      system_name_full: form.system_name_full.trim(),
      system_name_short: form.system_name_short.trim(),
      system_tagline: form.system_tagline.trim(),
      primary_color: normalizeHex(form.primary_color, defaults?.primary_color || DEFAULT_BRANDING.primary_color),
      secondary_color: normalizeHex(form.secondary_color, defaults?.secondary_color || DEFAULT_BRANDING.secondary_color),
      accent_color: normalizeHex(form.accent_color, defaults?.accent_color || DEFAULT_BRANDING.accent_color),
      success_color: normalizeHex(form.success_color, DEFAULT_BRANDING.success_color),
      warning_color: normalizeHex(form.warning_color, DEFAULT_BRANDING.warning_color),
      error_color: normalizeHex(form.error_color, DEFAULT_BRANDING.error_color),
      info_color: normalizeHex(form.info_color, DEFAULT_BRANDING.info_color),
      background_color: normalizeHex(form.background_color, DEFAULT_BRANDING.background_color),
      surface_color: normalizeHex(form.surface_color, DEFAULT_BRANDING.surface_color),
      sidebar_color: normalizeHex(form.sidebar_color, DEFAULT_BRANDING.sidebar_color),
      header_color: normalizeHex(form.header_color, DEFAULT_BRANDING.header_color),
      text_primary_color: normalizeHex(form.text_primary_color, DEFAULT_BRANDING.text_primary_color),
      text_secondary_color: normalizeHex(form.text_secondary_color, DEFAULT_BRANDING.text_secondary_color),
      border_color: normalizeHex(form.border_color, DEFAULT_BRANDING.border_color),
      sidebar_nav_hover_color: normalizeHex(form.sidebar_nav_hover_color, DEFAULT_BRANDING.sidebar_nav_hover_color),
      sidebar_nav_active_color: normalizeHex(form.sidebar_nav_active_color, DEFAULT_BRANDING.sidebar_nav_active_color),
      sidebar_nav_active_text_color: normalizeHex(form.sidebar_nav_active_text_color, DEFAULT_BRANDING.sidebar_nav_active_text_color),
      sidebar_subnav_active_color: normalizeHex(form.sidebar_subnav_active_color, DEFAULT_BRANDING.sidebar_subnav_active_color),
      sidebar_subnav_active_text_color: normalizeHex(form.sidebar_subnav_active_text_color, DEFAULT_BRANDING.sidebar_subnav_active_text_color),
      sidebar_header_text_color: normalizeHex(form.sidebar_header_text_color, DEFAULT_BRANDING.sidebar_header_text_color),
      toolbar_button_color: normalizeHex(form.toolbar_button_color, DEFAULT_BRANDING.toolbar_button_color),
      toolbar_button_hover_color: normalizeHex(form.toolbar_button_hover_color, DEFAULT_BRANDING.toolbar_button_hover_color),
      toolbar_button_text_color: normalizeHex(form.toolbar_button_text_color, DEFAULT_BRANDING.toolbar_button_text_color),
      table_header_color: normalizeHex(form.table_header_color, DEFAULT_BRANDING.table_header_color),
      table_header_hover_color: normalizeHex(form.table_header_hover_color, DEFAULT_BRANDING.table_header_hover_color),
      table_header_text_color: normalizeHex(form.table_header_text_color, DEFAULT_BRANDING.table_header_text_color),
    });
  };

  const resolvedLogoUrl = form.logo_primary_path ? getFileUrl(form.logo_primary_path) : null;
  const resolvedSecondaryLogoUrl = form.logo_secondary_path
    ? getFileUrl(form.logo_secondary_path)
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Paintbrush className="h-6 w-6 text-primary" />
            {title}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>
        </div>
        {!canManageBranding && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            Read-only view (branding update permission required)
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-3">
        {/* Left 2 Columns: Tabbed Configuration */}
        <div className="lg:col-span-2 space-y-6">
          <Tabs defaultValue="identity" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="identity" className="gap-1.5 text-xs sm:text-sm">
                <ImageIcon className="h-4 w-4" />
                <span className="truncate">Naming &amp; Logos</span>
              </TabsTrigger>
              <TabsTrigger value="colors" className="gap-1.5 text-xs sm:text-sm">
                <Palette className="h-4 w-4" />
                <span className="truncate">Brand &amp; Status</span>
              </TabsTrigger>
              <TabsTrigger value="ui" className="gap-1.5 text-xs sm:text-sm">
                <LayoutTemplate className="h-4 w-4" />
                <span className="truncate">Layout &amp; UI</span>
              </TabsTrigger>
            </TabsList>

            {/* Tab 1: Naming & Logos */}
            <TabsContent value="identity" className="space-y-6 mt-4">
              <Card className="border border-border/70 shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-primary" />
                    {identityCardTitle}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {identityCardDescription}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">
                        Full System Name <span className="text-destructive">*</span>
                      </label>
                      <Input
                        value={form.system_name_full}
                        onChange={(e) => setField("system_name_full", e.target.value)}
                        disabled={!canManageBranding}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">
                        Short Name / Acronym <span className="text-destructive">*</span>
                      </label>
                      <Input
                        value={form.system_name_short}
                        onChange={(e) => setField("system_name_short", e.target.value)}
                        disabled={!canManageBranding}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      Tagline / Subtitle
                    </label>
                    <Input
                      value={form.system_tagline}
                      onChange={(e) => setField("system_tagline", e.target.value)}
                      disabled={!canManageBranding}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className="border border-border/70 shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <ImageIcon className="h-4 w-4 text-primary" />
                    Logos &amp; Favicon
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Upload primary emblem, secondary badge, and browser tab icon (PNG, JPG, SVG, WEBP).
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-6 sm:grid-cols-3">
                  <LogoUploadField
                    label="Primary Logo"
                    value={form.logo_primary_path}
                    onChange={(val) => setField("logo_primary_path", val || "")}
                    disabled={!canManageBranding}
                    successMessage="Primary logo uploaded"
                    errorMessage="Failed to upload primary logo"
                  />
                  <LogoUploadField
                    label="Secondary Emblem"
                    value={form.logo_secondary_path}
                    onChange={(val) => setField("logo_secondary_path", val || "")}
                    disabled={!canManageBranding}
                    successMessage="Secondary emblem uploaded"
                    errorMessage="Failed to upload secondary emblem"
                  />
                  <LogoUploadField
                    label="Browser Favicon"
                    value={form.favicon_path}
                    onChange={(val) => setField("favicon_path", val || "")}
                    disabled={!canManageBranding}
                    successMessage="Favicon uploaded"
                    errorMessage="Failed to upload favicon"
                  />
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab 2: Brand & Status Colors */}
            <TabsContent value="colors" className="space-y-6 mt-4">
              <Card className="border border-border/70 shadow-xs">
                <CardHeader className="flex flex-row items-center justify-between pb-3">
                  <div>
                    <CardTitle className="text-base font-semibold flex items-center gap-2">
                      <Palette className="h-4 w-4 text-primary" />
                      Brand &amp; Status Palette
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Core brand colors and semantic status indicators.
                    </CardDescription>
                  </div>
                  {canManageBranding && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleResetColors}
                      className="text-xs gap-1"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset All Colors
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="space-y-5">
                  {canManageBranding && (
                    <div>
                      <span className="text-xs font-medium text-muted-foreground">
                        Quick Theme Presets:
                      </span>
                      <div className="flex flex-wrap gap-2 mt-1.5">
                        {COLOR_PRESETS.map((preset) => (
                          <button
                            key={preset.name}
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                primary_color: preset.primary,
                                secondary_color: preset.secondary,
                                accent_color: preset.accent,
                                sidebar_nav_active_color: preset.navActive,
                                sidebar_nav_hover_color: preset.navHover,
                                sidebar_subnav_active_color: preset.navHover,
                                sidebar_subnav_active_text_color: preset.subnavText,
                                sidebar_header_text_color: preset.navActive,
                                toolbar_button_color: preset.toolbar,
                                toolbar_button_hover_color: preset.toolbarHover,
                                table_header_color: preset.toolbar,
                                table_header_hover_color: preset.toolbarHover,
                              }))
                            }
                            className="flex items-center gap-1.5 px-2.5 py-1 text-xs border rounded-lg bg-card hover:bg-muted/50 transition-colors"
                          >
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: preset.primary }}
                            />
                            <span>{preset.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-3">
                    <ColorField
                      label="Primary Color"
                      value={form.primary_color}
                      onChange={(v) => setField("primary_color", v)}
                      disabled={!canManageBranding}
                    />
                    <ColorField
                      label="Secondary Color"
                      value={form.secondary_color}
                      onChange={(v) => setField("secondary_color", v)}
                      disabled={!canManageBranding}
                    />
                    <ColorField
                      label="Accent Color"
                      value={form.accent_color}
                      onChange={(v) => setField("accent_color", v)}
                      disabled={!canManageBranding}
                    />
                  </div>

                  <div className="border-t pt-4">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                      Status Indicators
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
                      <ColorField
                        label="Success"
                        value={form.success_color}
                        onChange={(v) => setField("success_color", v)}
                        disabled={!canManageBranding}
                      />
                      <ColorField
                        label="Warning"
                        value={form.warning_color}
                        onChange={(v) => setField("warning_color", v)}
                        disabled={!canManageBranding}
                      />
                      <ColorField
                        label="Error"
                        value={form.error_color}
                        onChange={(v) => setField("error_color", v)}
                        disabled={!canManageBranding}
                      />
                      <ColorField
                        label="Info"
                        value={form.info_color}
                        onChange={(v) => setField("info_color", v)}
                        disabled={!canManageBranding}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab 3: Layout, Navigation & UI */}
            <TabsContent value="ui" className="space-y-6 mt-4">
              <Card className="border border-border/70 shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base font-semibold">
                    Layout &amp; Surface Colors
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Background, card surfaces, sidebar, header, text, and border tokens.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-3 md:grid-cols-4">
                  <ColorField
                    label="Page Background"
                    value={form.background_color}
                    onChange={(v) => setField("background_color", v)}
                    disabled={!canManageBranding}
                  />
                  <ColorField
                    label="Card Surface"
                    value={form.surface_color}
                    onChange={(v) => setField("surface_color", v)}
                    disabled={!canManageBranding}
                  />
                  <ColorField
                    label="Sidebar Surface"
                    value={form.sidebar_color}
                    onChange={(v) => setField("sidebar_color", v)}
                    disabled={!canManageBranding}
                  />
                  <ColorField
                    label="Header Surface"
                    value={form.header_color}
                    onChange={(v) => setField("header_color", v)}
                    disabled={!canManageBranding}
                  />
                  <ColorField
                    label="Primary Text"
                    value={form.text_primary_color}
                    onChange={(v) => setField("text_primary_color", v)}
                    disabled={!canManageBranding}
                  />
                  <ColorField
                    label="Secondary Text"
                    value={form.text_secondary_color}
                    onChange={(v) => setField("text_secondary_color", v)}
                    disabled={!canManageBranding}
                  />
                  <ColorField
                    label="Border Color"
                    value={form.border_color}
                    onChange={(v) => setField("border_color", v)}
                    disabled={!canManageBranding}
                  />
                </CardContent>
              </Card>

              <Card className="border border-border/70 shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base font-semibold">
                    Navigation, Toolbar &amp; Table Styling
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Customize active sidebar items, action buttons, and table headers.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <ColorField
                      label="Nav Active Bg"
                      value={form.sidebar_nav_active_color}
                      onChange={(v) => setField("sidebar_nav_active_color", v)}
                      disabled={!canManageBranding}
                    />
                    <ColorField
                      label="Nav Active Text"
                      value={form.sidebar_nav_active_text_color}
                      onChange={(v) => setField("sidebar_nav_active_text_color", v)}
                      disabled={!canManageBranding}
                    />
                    <ColorField
                      label="Nav Hover Bg"
                      value={form.sidebar_nav_hover_color}
                      onChange={(v) => setField("sidebar_nav_hover_color", v)}
                      disabled={!canManageBranding}
                    />
                    <ColorField
                      label="Subnav Active Bg"
                      value={form.sidebar_subnav_active_color}
                      onChange={(v) => setField("sidebar_subnav_active_color", v)}
                      disabled={!canManageBranding}
                    />
                    <ColorField
                      label="Subnav Active Text"
                      value={form.sidebar_subnav_active_text_color}
                      onChange={(v) => setField("sidebar_subnav_active_text_color", v)}
                      disabled={!canManageBranding}
                    />
                    <ColorField
                      label="Sidebar Category Text"
                      value={form.sidebar_header_text_color}
                      onChange={(v) => setField("sidebar_header_text_color", v)}
                      disabled={!canManageBranding}
                    />
                  </div>

                  <div className="border-t pt-4 grid gap-4 sm:grid-cols-3">
                    <ColorField
                      label="Toolbar Button Bg"
                      value={form.toolbar_button_color}
                      onChange={(v) => setField("toolbar_button_color", v)}
                      disabled={!canManageBranding}
                    />
                    <ColorField
                      label="Toolbar Button Hover"
                      value={form.toolbar_button_hover_color}
                      onChange={(v) => setField("toolbar_button_hover_color", v)}
                      disabled={!canManageBranding}
                    />
                    <ColorField
                      label="Toolbar Button Text"
                      value={form.toolbar_button_text_color}
                      onChange={(v) => setField("toolbar_button_text_color", v)}
                      disabled={!canManageBranding}
                    />
                    <ColorField
                      label="Table Header Bg"
                      value={form.table_header_color}
                      onChange={(v) => setField("table_header_color", v)}
                      disabled={!canManageBranding}
                    />
                    <ColorField
                      label="Table Header Hover"
                      value={form.table_header_hover_color}
                      onChange={(v) => setField("table_header_hover_color", v)}
                      disabled={!canManageBranding}
                    />
                    <ColorField
                      label="Table Header Text"
                      value={form.table_header_text_color}
                      onChange={(v) => setField("table_header_text_color", v)}
                      disabled={!canManageBranding}
                    />
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          {canManageBranding && (
            <div className="flex justify-end">
              <Button type="submit" disabled={isSaving} className="gap-2">
                {isSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Settings &amp; Branding
              </Button>
            </div>
          )}
        </div>

        {/* Right Column: Live Interactive Preview */}
        <div>
          <Card className="border border-border/70 shadow-xs sticky top-6">
            <CardHeader>
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                Live UI &amp; Branding Preview
              </CardTitle>
              <CardDescription className="text-xs">
                Real-time preview of logos, sidebar, buttons, tables, and status colors.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Mini Workspace Shell */}
              <div
                className="rounded-xl border overflow-hidden shadow-xs"
                style={{
                  backgroundColor: form.background_color,
                  borderColor: form.border_color,
                }}
              >
                {/* Mini Header */}
                <div
                  className="px-3 py-2 border-b flex items-center justify-between"
                  style={{
                    backgroundColor: form.header_color,
                    borderColor: form.border_color,
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {resolvedLogoUrl ? (
                      <div className="relative h-7 w-7 rounded-md overflow-hidden border bg-white shrink-0">
                        <Image
                          src={resolvedLogoUrl}
                          alt="Primary logo"
                          fill
                          className="object-contain p-0.5"
                          unoptimized
                        />
                      </div>
                    ) : (
                      <div
                        className="h-7 w-7 rounded-md flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                        style={{ backgroundColor: form.primary_color }}
                      >
                        {(form.system_name_short || fallbackShortCode).slice(0, 3)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p
                        className="text-xs font-bold truncate"
                        style={{ color: form.text_primary_color }}
                      >
                        {form.system_name_short || fallbackShortCode}
                      </p>
                      <p
                        className="text-[10px] truncate"
                        style={{ color: form.text_secondary_color }}
                      >
                        {form.system_tagline || form.system_name_full || "Workspace"}
                      </p>
                    </div>
                  </div>
                  {resolvedSecondaryLogoUrl && (
                    <div className="relative h-6 w-6 rounded overflow-hidden border bg-white shrink-0">
                      <Image
                        src={resolvedSecondaryLogoUrl}
                        alt="Secondary emblem"
                        fill
                        className="object-contain p-0.5"
                        unoptimized
                      />
                    </div>
                  )}
                </div>

                {/* Mini Sidebar + Content */}
                <div className="grid grid-cols-3 min-h-[140px]">
                  <div
                    className="col-span-1 p-2 border-r space-y-1.5"
                    style={{
                      backgroundColor: form.sidebar_color,
                      borderColor: form.border_color,
                    }}
                  >
                    <div
                      className="text-[9px] font-bold uppercase tracking-wider px-1.5"
                      style={{ color: form.sidebar_header_text_color }}
                    >
                      Menu
                    </div>
                    <div
                      className="rounded px-2 py-1 text-[10px] font-semibold"
                      style={{
                        backgroundColor: form.sidebar_nav_active_color,
                        color: form.sidebar_nav_active_text_color,
                      }}
                    >
                      Dashboard
                    </div>
                    <div
                      className="rounded px-2 py-1 text-[10px]"
                      style={{
                        backgroundColor: form.sidebar_nav_hover_color,
                        color: form.sidebar_subnav_active_text_color,
                      }}
                    >
                      Reports
                    </div>
                  </div>

                  <div className="col-span-2 p-2.5 space-y-2">
                    <div className="flex justify-end">
                      <span
                        className="rounded px-2 py-1 text-[10px] font-semibold"
                        style={{
                          backgroundColor: form.toolbar_button_color,
                          color: form.toolbar_button_text_color,
                        }}
                      >
                        + Action
                      </span>
                    </div>
                    <div
                      className="rounded border overflow-hidden"
                      style={{
                        backgroundColor: form.surface_color,
                        borderColor: form.border_color,
                      }}
                    >
                      <div
                        className="px-2 py-1 text-[10px] font-semibold"
                        style={{
                          backgroundColor: form.table_header_color,
                          color: form.table_header_text_color,
                        }}
                      >
                        Table Header
                      </div>
                      <div
                        className="px-2 py-1.5 text-[10px]"
                        style={{ color: form.text_primary_color }}
                      >
                        Sample record row
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Status Pills */}
              <div className="grid grid-cols-4 gap-1.5">
                <div
                  className="rounded py-1 text-center text-[10px] font-semibold text-white"
                  style={{ backgroundColor: form.success_color }}
                >
                  Success
                </div>
                <div
                  className="rounded py-1 text-center text-[10px] font-semibold text-white"
                  style={{ backgroundColor: form.warning_color }}
                >
                  Warn
                </div>
                <div
                  className="rounded py-1 text-center text-[10px] font-semibold text-white"
                  style={{ backgroundColor: form.error_color }}
                >
                  Error
                </div>
                <div
                  className="rounded py-1 text-center text-[10px] font-semibold text-white"
                  style={{ backgroundColor: form.info_color }}
                >
                  Info
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}

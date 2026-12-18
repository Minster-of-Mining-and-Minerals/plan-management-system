export interface RegionalBrandingData {
  branding_id?: string;
  region_id: string;
  system_name_full: string;
  system_name_short: string;
  system_tagline?: string | null;
  logo_primary_path?: string | null;
  logo_secondary_path?: string | null;
  favicon_path?: string | null;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  success_color?: string;
  warning_color?: string;
  error_color?: string;
  info_color?: string;
  background_color?: string;
  surface_color?: string;
  sidebar_color?: string;
  header_color?: string;
  text_primary_color?: string;
  text_secondary_color?: string;
  border_color?: string;
  sidebar_nav_hover_color?: string;
  sidebar_nav_active_color?: string;
  sidebar_nav_active_text_color?: string;
  sidebar_subnav_active_color?: string;
  sidebar_subnav_active_text_color?: string;
  sidebar_header_text_color?: string;
  toolbar_button_color?: string;
  toolbar_button_hover_color?: string;
  toolbar_button_text_color?: string;
  table_header_color?: string;
  table_header_hover_color?: string;
  table_header_text_color?: string;
  css_variables?: Record<string, string>;
  is_using_default?: boolean;
  scope?: "region" | "global";
  region_name?: string;
  region_code?: string;
}

export interface StructurePreferences {
  external_structure_label?: string | null;
  region_label?: string | null;
  zone_label?: string | null;
  woreda_label?: string | null;
  allow_sub_units?: boolean;
}

export interface Region {
  region_id: string;
  name: string;
  code: string;
  description?: string | null;
  logo_path?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  branding?: RegionalBrandingData | null;
  structures_count?: number;
  active_users_count?: number;
  /** Administrative level: region (default), zone or woreda */
  unit_level?: UnitLevel;
  unit_level_label?: string;
  parent_region_id?: string | null;
  /** Level of the units this unit can create (null for woredas) */
  child_unit_level?: UnitLevel | null;
  child_units_count?: number;
  structure_preferences?: StructurePreferences | null;
  /** Units above this one, nearest first */
  ancestors?: { region_id: string; name: string; code?: string; unit_level: UnitLevel }[];
}

export type UnitLevel = "region" | "zone" | "woreda";

/** Node of the external structure tree (region -> zone -> woreda) */
export interface ExternalUnitNode {
  region_id: string;
  name: string;
  code: string;
  description?: string | null;
  unit_level: UnitLevel;
  unit_level_label: string;
  child_unit_level: UnitLevel | null;
  parent_region_id: string | null;
  structure_preferences?: StructurePreferences | null;
  is_active: boolean;
  created_at?: string;
  users_count: number;
  departments_count: number;
  descendants_count: number;
  children: ExternalUnitNode[];
}

export interface ExternalUnitPayload {
  name?: string;
  code?: string;
  description?: string | null;
  allow_sub_units?: boolean;
}

export interface RegionalStructure {
  regional_structure_id: string;
  region_id: string;
  parent_id?: string | null;
  name: string;
  description?: string | null;
  level: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  region?: { region_id: string; name: string; code?: string } | null;
  parent?: { regional_structure_id: string; name: string; level?: number } | null;
  children?: RegionalStructure[];
  users?: Array<{
    user_id: string;
    full_name: string;
    email: string;
    phone_number?: string;
    is_active: boolean;
  }>;
  users_count?: number;
}

export interface CreateRegionPayload {
  name: string;
  code: string;
  description?: string;
  logo_path?: string;
}

export interface UpdateRegionPayload {
  name?: string;
  code?: string;
  description?: string;
  logo_path?: string;
  is_active?: boolean;
}

export interface CreateRegionalStructurePayload {
  region_id: string;
  name: string;
  parent_id?: string | null;
}

export interface UpdateRegionalStructurePayload {
  name?: string;
  parent_id?: string | null;
  is_active?: boolean;
}

export interface RegionalDashboardData {
  region: {
    region_id: string;
    name: string;
    code: string;
    description?: string | null;
    is_active: boolean;
    created_at: string;
  };
  branding: RegionalBrandingData;
  counts: {
    departments: {
      total: number;
      root: number;
      active: number;
    };
    users: {
      total: number;
      active: number;
      assigned: number;
      unassigned: number;
    };
  };
  recent_departments: Array<{
    regional_structure_id: string;
    name: string;
    level: number;
    is_active: boolean;
    created_at: string;
  }>;
  recent_users: Array<{
    user_id: string;
    full_name: string;
    email: string;
    is_active: boolean;
    created_at: string;
    roles?: Array<{ role_id: string; name: string; scope: string }>;
    regional_structure?: { regional_structure_id: string; name: string } | null;
    regionalStructure?: { regional_structure_id: string; name: string } | null;
  }>;
}


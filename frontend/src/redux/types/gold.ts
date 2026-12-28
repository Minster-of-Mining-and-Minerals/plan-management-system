export type OperationScope = "gcl_operation" | "gold_operation" | "production";

export interface UnitCategory {
  unit_category_id: string;
  name: string;
  code: string;
  description?: string | null;
  is_system_default: boolean;
  assigned_operations?: OperationScope[];
  unit_count?: number;
  is_active: boolean;
  units?: GoldMeasurementUnit[];
  created_at?: string;
  updated_at?: string;
}

export interface CreateUnitCategoryPayload {
  name: string;
  code?: string;
  description?: string;
  assigned_operations?: OperationScope[];
  base_unit_name: string;
  base_unit_code?: string;
  base_unit_symbol: string;
  base_unit_description?: string;
}

export interface GoldMeasurementUnit {
  unit_id: string;
  name: string;
  code: string;
  symbol: string;
  description?: string | null;
  conversion_factor: number | string;
  is_canonical_base: boolean;
  unit_category_id?: string | null;
  unitCategory?: Pick<UnitCategory, "unit_category_id" | "name" | "code" | "is_system_default" | "assigned_operations" | "is_active"> | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface GoldPriceConfiguration {
  price_config_id: string;
  gold_type: string;
  karat: string;
  purity_percentage?: number | string | null;
  quality_grade: string;
  measurement_unit_id?: string | null;
  price_per_unit: number | string;
  min_price_per_unit?: number | string | null;
  max_price_per_unit?: number | string | null;
  currency: string;
  effective_date: string;
  is_active: boolean;
  notes?: string | null;
  created_by_id?: string | null;
  created_at?: string;
  updated_at?: string;
  measurementUnit?: GoldMeasurementUnit | null;
  createdBy?: {
    user_id: string;
    full_name: string;
    email: string;
  } | null;
}

export interface CreateGoldPricePayload {
  gold_type: string;
  karat: string;
  purity_percentage?: number | string;
  quality_grade?: string;
  measurement_unit_id?: string;
  price_per_unit: number | string;
  min_price_per_unit?: number | string;
  max_price_per_unit?: number | string;
  currency?: string;
  effective_date?: string;
  is_active?: boolean;
  notes?: string;
}

export interface AsmMiner {
  asm_id: string;
  full_name: string;
  national_id_number?: string | null;
  mining_license_number?: string | null;
  phone_number?: string | null;
  region?: string | null;
  zone_or_woreda?: string | null;
  kebele?: string | null;
  is_active: boolean;
  registered_center_id?: string | null;
  registered_by_id?: string | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
  registeredCenter?: {
    purchasing_center_id: string;
    name: string;
    code: string;
    description?: string | null;
  } | null;
  registeredBy?: {
    user_id: string;
    full_name: string;
    email: string;
  } | null;
}

export interface AsmSearchCandidatesResponse {
  exact_matches: AsmMiner[];
  potential_matches: AsmMiner[];
}

export interface GoldPurchase {
  purchase_id: string;
  purchase_reference: string;
  purchasing_center_id: string;
  seller_type: "company" | "asm";
  company_id?: string | null;
  asm_id?: string | null;
  seller_name_snapshot: string;
  seller_identifier_snapshot?: string | null;
  purchase_date: string;
  business_date: string;
  quantity: number | string;
  measurement_unit_id: string;
  unit_code_snapshot: string;
  conversion_factor_snapshot: number | string;
  quantity_in_canonical_unit: number | string;
  unit_price?: number | string | null;
  amount_before_premium?: number | string | null;
  premium_percentage?: number | string | null;
  premium_amount?: number | string | null;
  total_amount: number | string;
  currency: string;
  gold_type?: string | null;
  karat?: string | null;
  quality_grade?: string | null;
  purity_percentage?: number | string | null;
  is_custom_price?: boolean;
  price_configuration_id?: string | null;
  priceConfiguration?: GoldPriceConfiguration | null;
  notes?: string | null;
  status: "completed" | "cancelled";
  cancelled_reason?: string | null;
  cancelled_at?: string | null;
  cancelled_by_id?: string | null;
  created_by_id: string;
  created_at?: string;
  updated_at?: string;
  purchasingCenter?: {
    purchasing_center_id: string;
    name: string;
    code: string;
    description?: string | null;
  };
  companySeller?: {
    company_id: string;
    name: string;
    code: string;
    is_active: boolean;
    logo_path?: string | null;
  } | null;
  asmSeller?: {
    asm_id: string;
    full_name: string;
    national_id_number?: string | null;
    mining_license_number?: string | null;
    phone_number?: string | null;
    region?: string | null;
    zone_or_woreda?: string | null;
    kebele?: string | null;
    is_active: boolean;
  } | null;
  measurementUnit?: GoldMeasurementUnit | null;
  createdBy?: {
    user_id: string;
    full_name: string;
    email: string;
  };
  cancelledBy?: {
    user_id: string;
    full_name: string;
    email: string;
  } | null;
}

export interface UnitBreakdownItem {
  unit_id: string;
  code: string;
  name: string;
  symbol: string;
  total_quantity: number;
  purchase_count: number;
  conversion_factor?: number;
}

export interface SellerCategorySummary {
  purchase_count?: number;
  count?: number;
  total_canonical_quantity?: number;
  canonical_quantity?: number;
  total_amount?: number;
  amount?: number;
}

export interface DailyReportSummary {
  total_purchases: number;
  cancelled_purchases_count?: number;
  total_quantity_canonical: number;
  total_amount: number;
  currency: string;
  unit_breakdown: UnitBreakdownItem[];
  seller_breakdown: {
    company: SellerCategorySummary;
    asm: SellerCategorySummary;
  };
}

export interface DailyReportSubmission {
  report_id?: string;
  status: "unsubmitted" | "draft" | "submitted" | "reviewed";
  submitted_at?: string | null;
  submitted_by?: {
    user_id: string;
    full_name: string;
    email: string;
  } | null;
  reviewed_at?: string | null;
  reviewed_by?: {
    user_id: string;
    full_name: string;
    email: string;
  } | null;
  notes?: string | null;
  is_divergent: boolean;
}

export interface GoldDailyReportResponse {
  purchasing_center: {
    purchasing_center_id: string;
    name: string;
    code: string;
    description?: string | null;
    is_active: boolean;
  };
  business_date: string;
  summary: DailyReportSummary;
  submission: DailyReportSubmission;
  transactions: GoldPurchase[];
}

export interface GoldDailyReportRecord {
  report_id: string;
  purchasing_center_id: string;
  business_date: string;
  total_purchases: number;
  total_quantity_canonical: number | string;
  total_amount: number | string;
  unit_breakdown: UnitBreakdownItem[];
  seller_breakdown: {
    company: SellerCategorySummary;
    asm: SellerCategorySummary;
  };
  status: "draft" | "submitted" | "reviewed";
  submitted_by_id?: string | null;
  submitted_at?: string | null;
  reviewed_by_id?: string | null;
  reviewed_at?: string | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
  purchasingCenter?: {
    purchasing_center_id: string;
    name: string;
    code: string;
    description?: string | null;
  };
  submittedBy?: {
    user_id: string;
    full_name: string;
    email: string;
  } | null;
  reviewedBy?: {
    user_id: string;
    full_name: string;
    email: string;
  } | null;
}

export interface PurchasingCenterDashboardData {
  purchasing_center: {
    purchasing_center_id: string;
    name: string;
    code: string;
    description?: string | null;
    is_active: boolean;
  };
  time_range?: string;
  configured_units?: Array<{
    unit_id?: string;
    name: string;
    code: string;
    symbol: string;
    conversion_factor: number;
    is_canonical_base?: boolean;
  }>;
  today: {
    business_date: string;
    purchases_count: number;
    canonical_quantity: number;
    amount: number;
    report_status: string;
    submitted_at?: string | null;
  };
  period_summary: {
    total_purchases: number;
    total_canonical_quantity: number;
    total_amount: number;
    currency: string;
    distinct_sellers: {
      total: number;
      companies: number;
      asm: number;
    };
    unit_breakdown: UnitBreakdownItem[];
    seller_distribution: {
      company: { count: number; canonical_quantity: number; amount: number };
      asm: { count: number; canonical_quantity: number; amount: number };
    };
    company_breakdown?: Array<{
      company_id: string;
      name: string;
      code: string;
      count: number;
      canonical_quantity: number;
      amount: number;
    }>;
    asm_breakdown?: Array<{
      asm_id: string;
      full_name: string;
      mining_license_number?: string | null;
      count: number;
      canonical_quantity: number;
      amount: number;
    }>;
    karat_breakdown?: Array<{
      karat: string;
      count: number;
      canonical_quantity: number;
      amount: number;
    }>;
    quality_breakdown?: Array<{
      quality_grade: string;
      count: number;
      canonical_quantity: number;
      amount: number;
    }>;
  };
  daily_trends: Array<{
    date: string;
    count: number;
    canonical_quantity: number;
    amount: number;
    company_quantity?: number;
    asm_quantity?: number;
  }>;
  recent_purchases: GoldPurchase[];
}

export interface CenterOversightSummary {
  purchasing_center_id: string;
  name: string;
  code: string;
  description?: string | null;
  is_active: boolean;
  total_purchases: number;
  total_quantity_canonical: number;
  total_amount: number;
  today_purchases: number;
  today_quantity_canonical: number;
  today_amount: number;
  today_report_status: string;
  today_report_submitted_at?: string | null;
  /** Days in the selected window with purchases / with a submitted report. */
  active_days?: number;
  submitted_days?: number;
}

export interface FederalOversightDashboardData {
  overview: {
    total_centers: number;
    active_centers: number;
    inactive_centers: number;
    total_purchases: number;
    total_quantity_canonical: number;
    total_amount: number;
    currency: string;
  };
  today: {
    business_date: string;
    date_from?: string;
    date_to?: string;
    days?: number;
    expected_reports?: number;
    purchases_count: number;
    canonical_quantity: number;
    amount: number;
    submitted_reports_count: number;
    reporting_completion_rate: number;
  };
  seller_distribution: {
    company: { count: number; canonical_quantity: number; amount: number };
    asm: { count: number; canonical_quantity: number; amount: number };
  };
  period_seller_distribution?: {
    company: { count: number; canonical_quantity: number; amount: number };
    asm: { count: number; canonical_quantity: number; amount: number };
  };
  centers: Array<CenterOversightSummary & { region_id?: string | null; region_name?: string | null }>;
  region_breakdown?: Array<{
    region_id: string | null;
    region_name: string;
    centers_count: number;
    active_centers_count: number;
    total_purchases: number;
    total_quantity_canonical: number;
    total_amount: number;
    today_purchases: number;
    today_quantity_canonical: number;
    today_amount: number;
  }>;
  daily_trend?: Array<{
    date: string;
    purchases_count: number;
    canonical_quantity: number;
    amount: number;
    company_quantity: number;
    asm_quantity: number;
  }>;
  unit_breakdown?: UnitBreakdownItem[];
  configured_units?: Array<{
    unit_id?: string;
    name: string;
    code: string;
    symbol: string;
    conversion_factor: number;
    is_canonical_base?: boolean;
  }>;
  recent_purchases: GoldPurchase[];
}

export interface CreateGoldPurchasePayload {
  purchasing_center_id?: string;
  seller_type: "company" | "asm";
  company_id?: string;
  asm_id?: string;
  quantity: number | string;
  measurement_unit_id: string;
  unit_price?: number | string;
  amount_before_premium?: number | string;
  premium_percentage?: number | string;
  premium_amount?: number | string;
  total_amount?: number | string;
  gold_type?: string;
  karat?: string;
  quality_grade?: string;
  purity_percentage?: number | string;
  is_custom_price?: boolean;
  price_configuration_id?: string;
  business_date?: string;
  notes?: string;
}

export interface RegisterAsmMinerPayload {
  full_name: string;
  national_id_number?: string;
  mining_license_number?: string;
  phone_number?: string;
  region?: string;
  zone_or_woreda?: string;
  kebele?: string;
  notes?: string;
}

export interface CreateMeasurementUnitPayload {
  name: string;
  code: string;
  symbol: string;
  description?: string;
  conversion_factor: number | string;
  is_canonical_base?: boolean;
  unit_category_id?: string;
}

export interface GoldMarketBenchmarksData {
  is_live: boolean;
  feed_status: string;
  last_synced_at: string;
  currency_pair: string;
  usd_etb_rate: number;
  spot_benchmark: {
    current_usd_per_oz: number;
    spot_etb_per_gram: number;
    source: string;
    change_24h_usd: string;
    change_24h_pct: string;
    history: Array<{ label: string; date_offset?: number; value: number; change?: string }>;
  };
  nbe_incentive_policy: {
    directive_code: string;
    title: string;
    active_baseline_rate_etb: number;
    tiers: Array<{ label: string; value: number; description: string; tier_code: string }>;
  };
  meta: {
    grams_per_troy_oz: number;
    regulatory_authority: string;
    mode: string;
  };
}

export interface GoldTypeItem {
  id: string;
  name: string;
  description: string;
  is_available: boolean;
  is_system?: boolean;
}

export interface KaratGradeItem {
  id: string;
  karat: string;
  label: string;
  default_purity_percentage: number;
  min_purity?: number;
  max_purity?: number;
  is_available: boolean;
  is_system?: boolean;
}

export interface QualityGradeItem {
  id: string;
  grade: string;
  label: string;
  description: string;
  is_available: boolean;
  is_system?: boolean;
}

export interface GoldParametersSettingsData {
  is_specs_module_enabled: boolean;
  is_purchasing_premium_enabled?: boolean;
  purchasing_premium_rate?: number;
  purchasing_premium_name?: string;
  gold_types: GoldTypeItem[];
  karat_grades: KaratGradeItem[];
  quality_grades: QualityGradeItem[];
  updated_at?: string;
}

export interface UpdateGoldParametersSettingsPayload {
  is_specs_module_enabled?: boolean;
  is_purchasing_premium_enabled?: boolean;
  purchasing_premium_rate?: number;
  purchasing_premium_name?: string;
  gold_types?: GoldTypeItem[];
  karat_grades?: KaratGradeItem[];
  quality_grades?: QualityGradeItem[];
}

export type LicenseReportingMode = "production" | "document_only";

export interface LicenseType {
  license_type_id: string;
  name: string;
  code: string;
  description?: string | null;
  reporting_mode?: LicenseReportingMode;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface LicenseDocumentAttachment {
  label?: string;
  description?: string;
  file_path: string;
  file_name?: string;
  file_size?: number;
  mime_type?: string;
  uploaded_at?: string;
}

export interface LicenseDocumentReport {
  report_id: string;
  company_id: string;
  license_id: string;
  assignment_id?: string | null;
  submitted_by?: string | null;
  reporting_year?: number | null;
  reporting_period_label?: string | null;
  report_date: string;
  title: string;
  notes?: string | null;
  attachments: LicenseDocumentAttachment[];
  status: "submitted" | "reviewed";
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  review_comment?: string | null;
  created_at?: string;
  updated_at?: string;
  company?: {
    company_id: string;
    name: string;
    code?: string | null;
    abbreviation?: string | null;
  };
  license?: {
    license_id: string;
    license_number: string;
    license_name?: string | null;
    licenseType?: {
      license_type_id: string;
      name: string;
      code: string;
      reporting_mode?: LicenseReportingMode;
    };
  };
  assignment?: {
    assignment_id: string;
    production_item_id: string;
    productionItem?: {
      production_item_id: string;
      name: string;
      code?: string;
    };
  } | null;
  submitter?: {
    user_id: string;
    full_name: string;
    email?: string;
  } | null;
  reviewer?: {
    user_id: string;
    full_name: string;
    email?: string;
  } | null;
}

export interface CreateLicenseDocumentReportPayload {
  assignment_id?: string;
  title: string;
  report_date?: string;
  reporting_year?: number;
  reporting_period_label?: string;
  notes?: string;
  attachments: LicenseDocumentAttachment[];
}

export interface GeoJSONPolygon {
  type: "Polygon";
  coordinates: number[][][]; // [ [ [lon, lat], [lon, lat], ... ] ]
}

export interface CompanyLicense {
  license_id: string;
  company_id: string;
  license_type_id: string;
  license_number: string;
  license_name?: string | null;
  status: "active" | "expired" | "suspended" | "inactive";
  issued_date?: string | null;
  effective_start_date?: string | null;
  effective_end_date?: string | null;
  effective_year_from?: number | null;
  effective_year_to?: number | null;
  mineral_type?: string | null;
  mineral_type_original?: string | null;
  minerals?: { mineral_id: string; name: string; code: string; category?: string | null; is_active: boolean }[];
  region?: string | null;
  zone?: string | null;
  woreda?: string | null;
  location_details?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  boundary_geojson?: GeoJSONPolygon | null;
  spatial_reference?: string;
  description?: string | null;
  supporting_document_ids?: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
  company?: {
    company_id: string;
    name: string;
    code: string;
    abbreviation?: string | null;
    registration_number?: string | null;
    contact_person?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    logo_path?: string | null;
  };
  licenseType?: {
    license_type_id: string;
    name: string;
    code: string;
    description?: string | null;
    reporting_mode?: LicenseReportingMode;
  };
  productionAssignments?: Array<{
    assignment_id: string;
    production_item_id: string;
    productionItem?: {
      item_id: string;
      name: string;
      code: string;
      baseUnit?: { unit_id: string; name: string; symbol: string };
    };
    defaultReportingUnit?: {
      unit_id: string;
      name: string;
      symbol: string;
    };
  }>;
  production_items_count?: number;
  vertices?: Array<{
    order: number;
    latitude: number;
    longitude: number;
  }>;
}

export interface CreateLicensePayload {
  company_id: string;
  license_type_id: string;
  license_number: string;
  license_name?: string;
  status?: string;
  issued_date?: string;
  effective_start_date?: string;
  effective_end_date?: string;
  effective_year_from?: number;
  effective_year_to?: number;
  mineral_type?: string;
  mineral_ids?: string[];
  region?: string;
  zone?: string;
  woreda?: string;
  location_details?: string;
  latitude?: number;
  longitude?: number;
  boundary_geojson?: GeoJSONPolygon;
  spatial_reference?: string;
  description?: string;
  is_active?: boolean;
}

export interface UpdateLicensePayload extends Partial<CreateLicensePayload> {}

export interface CreateLicenseTypePayload {
  name: string;
  code: string;
  description?: string;
  reporting_mode?: LicenseReportingMode;
  is_active?: boolean;
}

export interface UpdateLicenseTypePayload extends Partial<CreateLicenseTypePayload> {}

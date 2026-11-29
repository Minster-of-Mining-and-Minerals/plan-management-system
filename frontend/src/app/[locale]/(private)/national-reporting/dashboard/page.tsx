import { NationalReportingView } from "@/features/national-reporting/NationalReportingView";

export const metadata = {
  title: "National Reporting Dashboard | Plan Management System",
  description: "Monitor provincial compliance, standardized KPI performance rollups, and over-achievements across all regional states.",
};

export default function NationalReportingDashboardPage() {
  return <NationalReportingView defaultTab="dashboard" />;
}

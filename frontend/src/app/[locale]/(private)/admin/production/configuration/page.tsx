import { ProductionReportingConfigView } from "@/features/production/ProductionReportingConfigView";

export const metadata = {
  title: "Production Reporting Configuration | Plan Management System",
  description: "Configure reporting frequencies, opening windows, grace periods, and company schedule overrides.",
};

export default function ProductionReportingConfigPage() {
  return <ProductionReportingConfigView />;
}

import { FederalCenterReportAnalyticsView } from "@/features/gold-purchasing/FederalCenterReportAnalyticsView";

export const metadata = {
  title: "Center Company & Production Variance Analytics | Plan Management System",
  description: "Federal oversight analytics comparing company production reports against purchasing center gold sales.",
};

export default function FederalCenterReportAnalyticsPage() {
  return <FederalCenterReportAnalyticsView />;
}

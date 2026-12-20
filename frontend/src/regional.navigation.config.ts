import { PermissionKey } from "@/lib/permissions";
import {
  LayoutDashboard,
  Building2,
  Users2,
  User2,
  Shield,
  Key,
  Paintbrush,
  Layers,
  ListTree,
  ClipboardCheck,
  Settings,
  Scale,
  Palette,
  BarChart3,
  AlertCircle,
  Network,
  ClipboardList,
  Send,
  Settings2,
  ScrollText,
} from "lucide-react";

export type NavItem = {
  title: string;
  url: string;
  icon: any;
  anyPermissions?: PermissionKey[];
  allPermissions?: PermissionKey[];
  onlyPermissions?: PermissionKey[];
  /** Show only for these unit levels (region / zone / woreda). Default: all. */
  unitLevels?: UnitLevel[];
  /** Different label for some unit levels */
  titleForUnit?: Partial<Record<UnitLevel, string>>;
  children?: NavItem[];
};

export type UnitLevel = "region" | "zone" | "woreda";

export type NavCategory = {
  category: string;
  items: NavItem[];
};

export const REGIONAL_CATEGORIZED_NAVIGATION: NavCategory[] = [
  {
    category: "OVERVIEW",
    items: [
      {
        title: "Dashboard",
        url: "/regional/dashboard",
        icon: LayoutDashboard,
        anyPermissions: ["REGIONAL_DASHBOARD:VIEW"],
      },
    ],
  },
  {
    category: "PLANNING & PERFORMANCE",
    items: [
      {
        title: "Plan Management",
        url: "/regional/plans",
        icon: ListTree,
        // Annual / period plan management is hidden for zones and woredas for now
        unitLevels: ["region"],
        anyPermissions: [
          "REGIONAL_PLANS:READ",
          "REGIONAL_PLANS:MANAGE",
        ],
        children: [
          {
            title: "Plan Drafts",
            url: "/regional/plans",
            icon: ListTree,
            anyPermissions: [
              "REGIONAL_PLANS:READ",
              "REGIONAL_PLANS:MANAGE",
            ],
          },
          {
            title: "Plan Review",
            url: "/regional/plans/review",
            icon: ClipboardCheck,
            anyPermissions: [
              "REGIONAL_PLANS:REVIEW",
              "REGIONAL_PLANS:READ",
              "REGIONAL_PLANS:MANAGE",
            ],
          },
          {
            title: "Planning Configuration",
            url: "/regional/plans/configuration",
            icon: Settings,
            anyPermissions: [
              "REGIONAL_PLANNING_CONFIG:READ",
              "REGIONAL_PLANS:READ",
              "REGIONAL_PLANS:MANAGE",
            ],
          },
          {
            title: "Plan Rules",
            url: "/regional/plans/rules",
            icon: Scale,
            anyPermissions: [
              "REGIONAL_PLAN_RULES:READ",
              "REGIONAL_PLANS:UPDATE",
              "REGIONAL_PLANS:MANAGE",
            ],
          },
          {
            title: "Performance Colors",
            url: "/regional/plans/performance-colors",
            icon: Palette,
            anyPermissions: [
              "REGIONAL_PERFORMANCE_COLORS:READ",
              "REGIONAL_PLANS:READ",
              "REGIONAL_PLANS:MANAGE",
            ],
          },
        ],
      },
      {
        title: "National Reporting",
        // Zones / woredas receive their KPIs from the unit above
        titleForUnit: { zone: "Assigned Reporting", woreda: "Assigned Reporting" },
        url: "/regional/national-reporting",
        icon: BarChart3,
        anyPermissions: [
          "REGIONAL_NATIONAL_REPORTING:READ_ASSIGNED",
          "REGIONAL_NATIONAL_REPORTING:MANAGE",
          "REGIONAL_PLANS:READ",
        ],
      },
      {
        title: "Issues",
        url: "/regional/issues",
        icon: AlertCircle,
        anyPermissions: [
          "REGIONAL_ISSUES:READ",
          "REGIONAL_ISSUES:READ_ALL",
          "REGIONAL_ISSUES:CREATE",
          "REGIONAL_ISSUES:VIEW_DASHBOARD",
          "REGIONAL_ISSUES:MANAGE",
        ],
      },
    ],
  },
  {
    category: "REGIONAL & SUB-UNIT OVERSIGHT",
    items: [
      {
        title: "Regional KPI",
        url: "/regional/our-reporting",
        icon: ClipboardCheck,
        // Regions report to zones, zones to woredas; woredas have no units below
        unitLevels: ["region", "zone"],
        anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"],
        children: [
          {
            title: "Dashboard",
            url: "/regional/our-reporting/dashboard",
            icon: LayoutDashboard,
            anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"],
          },
          {
            title: "Plan",
            url: "/regional/our-reporting",
            icon: ClipboardList,
            anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"],
          },
          {
            title: "Assignments",
            url: "/regional/our-reporting/assignments",
            icon: Layers,
            anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"],
          },
          {
            title: "Submissions",
            url: "/regional/our-reporting/submissions",
            icon: Send,
            anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"],
          },
          {
            title: "Configuration",
            url: "/regional/our-reporting/configuration",
            icon: Settings2,
            anyPermissions: ["REGIONAL_SUB_REPORTING:READ", "REGIONAL_SUB_REPORTING:MANAGE"],
          },
        ],
      },
      {
        title: "External Structure",
        url: "/regional/external-structure",
        icon: Network,
        // Regions manage zones, zones manage woredas; woredas have no external structure
        unitLevels: ["region", "zone"],
        anyPermissions: [
          "REGIONAL_EXTERNAL_STRUCTURE:READ",
          "REGIONAL_EXTERNAL_STRUCTURE:MANAGE",
        ],
      },
    ],
  },
  {
    category: "ORGANIZATION",
    items: [
      {
        title: "Departments",
        url: "/regional/departments",
        icon: Building2,
        anyPermissions: ["REGIONAL_STRUCTURES:READ", "REGIONAL_STRUCTURES:MANAGE"],
      },
      {
        title: "Users",
        url: "/regional/users",
        icon: Users2,
        anyPermissions: [
          "REGIONAL_USERS:READ",
          "REGIONAL_USERS:MANAGE",
          "REGIONAL_ROLES:READ",
          "REGIONAL_ROLES:MANAGE",
          "REGIONAL_PERMISSION_GROUPS:READ",
          "REGIONAL_PERMISSION_GROUPS:MANAGE",
          "REGIONAL_PERMISSIONS:READ",
          "REGIONAL_PERMISSIONS:MANAGE",
          "USER_SESSION:VIEW",
        ],
        children: [
          {
            title: "Users List",
            url: "/regional/users",
            icon: User2,
            anyPermissions: ["REGIONAL_USERS:READ", "REGIONAL_USERS:MANAGE"],
          },
          {
            title: "User Sessions",
            url: "/regional/users/sessions",
            icon: Shield,
            anyPermissions: ["USER_SESSION:VIEW", "REGIONAL_USERS:READ"],
          },
          {
            title: "Role Management",
            url: "/regional/users/roles",
            icon: Shield,
            anyPermissions: ["REGIONAL_ROLES:READ", "REGIONAL_ROLES:MANAGE"],
          },
          {
            title: "Permission Group Management",
            url: "/regional/users/permission-groups",
            icon: Shield,
            anyPermissions: [
              "REGIONAL_PERMISSION_GROUPS:READ",
              "REGIONAL_PERMISSION_GROUPS:MANAGE",
            ],
          },
          {
            title: "Permission Management",
            url: "/regional/users/permissions",
            icon: Key,
            anyPermissions: [
              "REGIONAL_PERMISSIONS:READ",
              "REGIONAL_PERMISSIONS:MANAGE",
              "REGIONAL_USERS:READ",
              "REGIONAL_USERS:MANAGE",
            ],
          },
        ],
      },
    ],
  },
  {
    category: "SETTINGS",
    items: [
      {
        title: "Settings & Branding",
        url: "/regional/settings",
        icon: Paintbrush,
        anyPermissions: ["REGIONAL_BRANDING:READ", "REGIONAL_BRANDING:MANAGE"],
      },
      {
        title: "Audit Logs",
        url: "/regional/settings/audit-logs",
        icon: ScrollText,
        unitLevels: ["region", "zone", "woreda"],
        anyPermissions: ["REGIONAL_AUDIT_LOGS:READ", "SYSTEM_AUDIT_LOGS:READ"],
      },
    ],
  },
];

export const REGIONAL_NAVIGATION: NavItem[] = REGIONAL_CATEGORIZED_NAVIGATION.flatMap((c) => c.items);

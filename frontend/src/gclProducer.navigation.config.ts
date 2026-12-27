import { PermissionKey } from "@/lib/permissions";
import {
  LayoutDashboard,
  Building2,
  Users2,
  User2,
  Shield,
  Key,
  Paintbrush,
  ScrollText,
  ClipboardCheck,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  title: string;
  url: string;
  icon: LucideIcon;
  anyPermissions?: PermissionKey[];
  allPermissions?: PermissionKey[];
  onlyPermissions?: PermissionKey[];
  children?: NavItem[];
};

export type NavCategory = {
  category: string;
  items: NavItem[];
};

export const GCL_PRODUCER_CATEGORIZED_NAVIGATION: NavCategory[] = [
  {
    category: "OVERVIEW",
    items: [
      {
        title: "Dashboard",
        url: "/gcl-producer/dashboard",
        icon: LayoutDashboard,
        anyPermissions: ["GCL_DASHBOARD:VIEW"],
      },
    ],
  },
  {
    category: "PRODUCTION REPORTING",
    items: [
      {
        title: "Production Reporting",
        url: "/gcl-producer/reporting",
        icon: ClipboardCheck,
        anyPermissions: ["GCL_DAILY_REPORTS:READ", "GCL_DAILY_REPORTS:CREATE", "GCL_ASSIGNMENTS:READ", "GCL_DASHBOARD:VIEW"],
      },
    ],
  },
  {
    category: "ORGANIZATION",
    items: [
      {
        title: "Departments",
        url: "/gcl-producer/departments",
        icon: Building2,
        anyPermissions: ["GCL_STRUCTURES:READ", "GCL_STRUCTURES:MANAGE"],
      },
      {
        title: "Users",
        url: "/gcl-producer/users",
        icon: Users2,
        anyPermissions: [
          "GCL_USERS:READ",
          "GCL_USERS:MANAGE",
          "GCL_ROLES:READ",
          "GCL_ROLES:MANAGE",
          "GCL_PERMISSION_GROUPS:READ",
          "GCL_PERMISSION_GROUPS:MANAGE",
          "GCL_PERMISSIONS:READ",
          "GCL_PERMISSIONS:MANAGE",
          "USER_SESSION:VIEW",
        ],
        children: [
          {
            title: "Users List",
            url: "/gcl-producer/users",
            icon: User2,
            anyPermissions: ["GCL_USERS:READ", "GCL_USERS:MANAGE"],
          },
          {
            title: "User Sessions",
            url: "/gcl-producer/users/sessions",
            icon: Shield,
            anyPermissions: ["USER_SESSION:VIEW", "GCL_USERS:READ"],
          },
          {
            title: "Role Management",
            url: "/gcl-producer/users/roles",
            icon: Shield,
            anyPermissions: ["GCL_ROLES:READ", "GCL_ROLES:MANAGE"],
          },
          {
            title: "Permission Groups",
            url: "/gcl-producer/users/permission-groups",
            icon: Shield,
            anyPermissions: [
              "GCL_PERMISSION_GROUPS:READ",
              "GCL_PERMISSION_GROUPS:MANAGE",
            ],
          },
          {
            title: "Permissions",
            url: "/gcl-producer/users/permissions",
            icon: Key,
            anyPermissions: ["GCL_PERMISSIONS:READ", "GCL_PERMISSIONS:MANAGE"],
          },
        ],
      },
    ],
  },
  {
    category: "CONFIGURATION",
    items: [
      {
        title: "Settings",
        url: "/gcl-producer/settings",
        icon: Paintbrush,
        anyPermissions: ["GCL_BRANDING:READ", "GCL_BRANDING:MANAGE"],
      },
      {
        title: "Audit Logs",
        url: "/gcl-producer/settings/audit-logs",
        icon: ScrollText,
        anyPermissions: ["GCL_AUDIT_LOGS:READ", "SYSTEM_AUDIT_LOGS:READ"],
      },
    ],
  },
];

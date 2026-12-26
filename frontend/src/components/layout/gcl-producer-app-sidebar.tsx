"use strict";
"use client";

import { useState, useMemo } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { useParams } from "next/navigation";
import Image from "next/image";
import { Factory, ChevronRight } from "lucide-react";
import { canAccessItem } from "@/lib/can-access";
import { usePermissions } from "@/hooks/usePermissions";
import { useBranding } from "@/providers/BrandingProvider";
import {
  GCL_PRODUCER_CATEGORIZED_NAVIGATION,
  type NavCategory,
  type NavItem,
} from "@/gclProducer.navigation.config";
import { isNavChildActive, isTopLevelNavItemActive } from "@/lib/navigationActive";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

export function GclProducerAppSidebar({ producerId, producerName }: { producerId?: string; producerName?: string }) {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const { branding, logoPrimaryUrl } = useBranding();
  const { permissions: userPermissions } = usePermissions();
  const pathname = usePathname();
  const params = useParams<{ id?: string }>();

  const activeProducerId = producerId || params?.id;
  const basePath = `/gcl-producers/${activeProducerId}`;

  const categorizedNav = useMemo<NavCategory[]>(() => {
    return GCL_PRODUCER_CATEGORIZED_NAVIGATION.map((cat) => {
      const mappedItems = cat.items.map((item) => {
        const mappedUrl =
          item.url === "/gcl-producer" || item.url === "/gcl-producer/dashboard"
            ? basePath
            : item.url.replace(/^\/gcl-producer/, basePath);

        const mappedChildren = item.children?.map((child) => ({
          ...child,
          url: child.url.replace(/^\/gcl-producer/, basePath),
        }));

        return {
          ...item,
          url: mappedUrl,
          children: mappedChildren,
        };
      });

      return { category: cat.category, items: mappedItems };
    });
  }, [basePath]);

  const visibleCategories = useMemo<NavCategory[]>(() => {
    return categorizedNav
      .map((cat) => {
        const visibleItems = cat.items
          .map((item) => {
            if (item.children && item.children.length > 0) {
              const visibleChildren = item.children.filter((child) =>
                canAccessItem(child, userPermissions)
              );
              if (visibleChildren.length === 0) return null;
              return { ...item, children: visibleChildren };
            }
            if (!canAccessItem(item, userPermissions)) return null;
            return item;
          })
          .filter((item): item is NavItem => item !== null);
        return { category: cat.category, items: visibleItems };
      })
      .filter((cat) => cat.items.length > 0);
  }, [categorizedNav, userPermissions]);

  const isDashboardUrl = (url: string) =>
    url === basePath || url === `${basePath}/dashboard`;

  const allTopLevelUrls = useMemo(
    () =>
      visibleCategories
        .flatMap((c) => c.items)
        .filter((item) => item.url !== basePath && item.url !== `${basePath}/dashboard`)
        .map((item) => item.url),
    [visibleCategories, basePath]
  );

  const isItemActive = (itemUrl: string) => {
    if (isDashboardUrl(itemUrl)) {
      return pathname === basePath || pathname === `${basePath}/dashboard` || pathname === `${basePath}/`;
    }
    return isTopLevelNavItemActive(pathname, itemUrl, allTopLevelUrls);
  };

  const isAnyChildActive = (item: NavItem) => {
    if (!item.children || item.children.length === 0) return false;
    const childUrls = [...item.children.map((child) => child.url), ...allTopLevelUrls];
    return item.children.some((child) => isNavChildActive(pathname, child.url, childUrls));
  };

  const toggleSection = (title: string, defaultOpen: boolean) => {
    setOpenSections((prev) => ({
      ...prev,
      [title]: prev[title] !== undefined ? !prev[title] : !defaultOpen,
    }));
  };

  return (
    <Sidebar
      collapsible="icon"
      variant="floating"
      className="bg-sidebar border-r border-border text-sidebar-foreground hide-scrollbar shadow-xs"
    >
      <SidebarHeader className="py-5 px-4 border-b border-border/80 bg-sidebar">
        <SidebarMenu>
          <SidebarMenuItem>
            <Link href={basePath} className="flex items-center gap-3">
              {logoPrimaryUrl ? (
                <div className="relative w-10 h-10 rounded-full border border-border bg-muted/20 p-1 shadow-xs shrink-0 overflow-hidden">
                  <Image
                    src={logoPrimaryUrl}
                    alt={`${producerName || branding.system_name_short || "GCL"} logo`}
                    fill
                    className="object-contain p-0.5"
                    unoptimized
                  />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0 shadow-xs font-bold">
                  <Factory className="w-5 h-5" />
                </div>
              )}
              <div className="grid flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate font-bold text-sm text-foreground tracking-tight">
                  {producerName || branding.system_name_short || "GCL Producer"}
                </span>
                <span className="truncate text-[11px] text-muted-foreground">
                  {branding.system_tagline || "Natural Gas & LNG Operations"}
                </span>
              </div>
            </Link>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="px-3 py-3 space-y-4 hide-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden bg-sidebar">
        {visibleCategories.map((cat, catIdx) => (
          <div key={cat.category || catIdx} className="space-y-1">
            <div className="px-3 pt-2 pb-1 text-[10px] font-bold tracking-wider text-muted-foreground uppercase select-none group-data-[collapsible=icon]:hidden">
              {cat.category}
            </div>
            <div className="space-y-1">
              {cat.items.map((item) => {
                const hasChildren = item.children && item.children.length > 0;
                const hasActiveChild = isAnyChildActive(item);
                const active = isItemActive(item.url) || hasActiveChild;
                const defaultOpen = hasActiveChild;
                const isOpen =
                  openSections[item.title] !== undefined ? openSections[item.title] : defaultOpen;
                const childUrls = [
                  ...(item.children?.map((c) => c.url) ?? []),
                  ...allTopLevelUrls,
                ];

                return (
                  <div key={item.title} className="space-y-1">
                    <div className="flex items-center gap-1">
                      <Link
                        href={item.url}
                        className={`flex-1 flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all group-data-[collapsible=icon]:justify-center ${
                          active
                            ? "bg-sidebar-nav-active text-sidebar-nav-active-foreground font-bold shadow-xs hover:opacity-95"
                            : "text-sidebar-foreground/85 hover:text-sidebar-foreground hover:bg-sidebar-nav-hover"
                        }`}
                        title={item.title}
                      >
                        <item.icon
                          className={`size-4.5 shrink-0 ${
                            active
                              ? "text-sidebar-nav-active-foreground"
                              : "text-sidebar-foreground/60"
                          }`}
                        />
                        <span className="truncate group-data-[collapsible=icon]:hidden">
                          {item.title}
                        </span>
                      </Link>
                      {hasChildren && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            toggleSection(item.title, defaultOpen);
                          }}
                          className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors group-data-[collapsible=icon]:hidden"
                          aria-label={`Toggle ${item.title}`}
                        >
                          <ChevronRight
                            className={`size-3.5 transition-transform ${isOpen ? "rotate-90" : ""}`}
                          />
                        </button>
                      )}
                    </div>

                    {hasChildren && isOpen && (
                      <div className="ml-6 pl-3 border-l border-border/60 space-y-1 group-data-[collapsible=icon]:hidden">
                        {item.children!.map((child) => {
                          const childActive = isNavChildActive(pathname, child.url, childUrls);
                          return (
                            <Link
                              key={child.url}
                              href={child.url}
                              className={`flex items-center gap-2.5 px-3 py-1.5 rounded-md text-xs transition-colors ${
                                childActive
                                  ? "bg-sidebar-subnav-active text-sidebar-subnav-active-foreground font-semibold"
                                  : "text-sidebar-foreground/75 hover:text-sidebar-foreground hover:bg-sidebar-nav-hover"
                              }`}
                            >
                              <child.icon className="size-3.5 shrink-0" />
                              <span className="truncate">{child.title}</span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </SidebarContent>
    </Sidebar>
  );
}

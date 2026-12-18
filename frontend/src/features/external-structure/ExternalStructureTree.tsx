"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Tree, { RawNodeDatum } from "react-d3-tree";
import { Building2, Edit, Eye, Plus, Users } from "lucide-react";
import {
  departmentHierarchyPathFunc,
  DEPARTMENT_HIERARCHY_TREE_LAYOUT,
  DEPARTMENT_HIERARCHY_LINK_STYLES,
} from "@/utils/departmentHierarchyTreeLayout";
import type { ExternalUnitNode, StructurePreferences } from "@/redux/types/region";
import { getUnitLevelLabel } from "@/lib/structureLabels";

const LEVEL_STYLE: Record<string, string> = {
  region: "bg-sky-100 text-sky-800",
  zone: "bg-amber-100 text-amber-800",
  woreda: "bg-violet-100 text-violet-800",
};

type D3Unit = {
  name: string;
  attributes: { unit: ExternalUnitNode; isRoot: boolean };
  children?: D3Unit[];
};

function toD3(node: ExternalUnitNode, rootId: string | null): D3Unit {
  return {
    name: node.name,
    attributes: { unit: node, isRoot: node.region_id === rootId },
    children: node.children?.length ? node.children.map((c) => toD3(c, rootId)) : undefined,
  };
}

export interface ExternalStructureTreeProps {
  /** One root (own unit) or several roots (federal: every region) */
  roots: ExternalUnitNode[];
  /** The fixed root that cannot be edited (own unit). null = no fixed root. */
  fixedRootId?: string | null;
  /** Unit id under which the user may add / edit units (own unit). */
  manageableParentId?: string | null;
  canCreate?: boolean;
  canUpdate?: boolean;
  onAdd?: (parent: ExternalUnitNode) => void;
  onEdit?: (unit: ExternalUnitNode) => void;
  onView?: (unit: ExternalUnitNode) => void;
  emptyText?: string;
  structurePreferences?: StructurePreferences | null;
}

export default function ExternalStructureTree({
  roots,
  fixedRootId = null,
  manageableParentId = null,
  canCreate = false,
  canUpdate = false,
  onAdd,
  onEdit,
  onView,
  emptyText = "No units yet.",
  structurePreferences = null,
}: ExternalStructureTreeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [translate, setTranslate] = useState({ x: 0, y: 0 });
  const [height, setHeight] = useState(550);

  const data = useMemo(() => {
    if (!roots?.length) return null;
    if (roots.length === 1) return [toD3(roots[0], fixedRootId)];
    // Several roots (federal view): put them under one virtual node
    return [
      {
        name: "All Regions",
        attributes: { unit: null as unknown as ExternalUnitNode, isRoot: true },
        children: roots.map((r) => toD3(r, fixedRootId)),
      },
    ];
  }, [roots, fixedRootId]);

  useEffect(() => {
    const update = () => {
      if (containerRef.current) {
        const { width, height: h } = containerRef.current.getBoundingClientRect();
        setTranslate({ x: width / 2, y: 90 });
        setHeight(h || 550);
      }
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [data]);

  return (
    <div
      ref={containerRef}
      className="relative w-full min-h-[560px] rounded-lg border border-border bg-[#F9FBFC] overflow-hidden"
    >
      <div className="absolute top-4 right-4 z-10 pointer-events-none">
        <div className="bg-white/90 rounded-lg shadow-sm p-3 border border-border text-[11px] text-muted-foreground space-y-0.5">
          <p className="font-bold text-primary mb-1">Navigation:</p>
          <p>• Scroll to zoom</p>
          <p>• Drag to pan</p>
          <p>• Click +/− to toggle branches</p>
        </div>
      </div>
      <style>{DEPARTMENT_HIERARCHY_LINK_STYLES}</style>
      {data ? (
        <div style={{ width: "100%", height }}>
          <Tree
            data={data as unknown as RawNodeDatum[]}
            translate={translate}
            orientation="vertical"
            pathFunc={departmentHierarchyPathFunc}
            separation={DEPARTMENT_HIERARCHY_TREE_LAYOUT.separation}
            nodeSize={DEPARTMENT_HIERARCHY_TREE_LAYOUT.nodeSize}
            zoom={DEPARTMENT_HIERARCHY_TREE_LAYOUT.zoom}
            scaleExtent={{ min: 0.1, max: 2 }}
            enableLegacyTransitions
            transitionDuration={300}
            renderCustomNodeElement={({ nodeDatum, toggleNode }) => {
              const nd = nodeDatum as unknown as D3Unit & { __rd3t?: { collapsed?: boolean } };
              const unit = nd.attributes.unit;
              const hasChildren = !!nd.children?.length;
              const collapsed = nd.__rd3t?.collapsed ?? false;

              if (!unit) {
                return (
                  <g>
                    <foreignObject x={-110} y={-30} width={220} height={60}>
                      <div className="flex h-full items-center justify-center gap-2 rounded-2xl border border-primary/30 bg-primary text-primary-foreground font-bold text-sm shadow-lg">
                        <Building2 className="h-4 w-4" /> All Regions
                      </div>
                    </foreignObject>
                  </g>
                );
              }

              const isFixedRoot = nd.attributes.isRoot && !!fixedRootId;
              const isDirectChild = !!manageableParentId && unit.parent_region_id === manageableParentId;
              const isManageableSubtree =
                Boolean(manageableParentId) &&
                !isFixedRoot &&
                (isDirectChild || unit.unit_level === "woreda");
              const showAdd =
                canCreate &&
                !!onAdd &&
                unit.is_active &&
                !!unit.child_unit_level &&
                (unit.region_id === manageableParentId || isDirectChild);
              const showEdit = canUpdate && !!onEdit && isManageableSubtree;
              const showView = !!onView && !isFixedRoot;

              return (
                <g>
                  {hasChildren && (
                    <g transform="translate(-160, -70)">
                      <foreignObject x={-10} y={-10} width={20} height={20}>
                        <button
                          onClick={toggleNode}
                          className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground shadow-sm"
                          title={collapsed ? "Expand" : "Collapse"}
                        >
                          {collapsed ? "+" : "−"}
                        </button>
                      </foreignObject>
                    </g>
                  )}
                  <foreignObject x={-150} y={-95} width={300} height={195}>
                    <div
                      className={`flex h-full w-full flex-col justify-between overflow-hidden rounded-2xl border bg-card p-4 shadow-lg ${
                        isFixedRoot ? "border-primary" : "border-border hover:border-primary"
                      }`}
                    >
                      <div>
                        <div className="mb-2 flex items-start justify-between gap-2">
                          <h3 className="line-clamp-2 flex-1 text-sm font-bold text-primary">{unit.name}</h3>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              unit.is_active ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                            }`}
                          >
                            {unit.is_active ? "Active" : "Inactive"}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                          <span
                            className={`rounded-md px-1.5 py-0.5 font-semibold ${LEVEL_STYLE[unit.unit_level] || ""}`}
                          >
                            {getUnitLevelLabel(unit.unit_level, unit.structure_preferences || structurePreferences)}
                          </span>
                          <span className="font-mono">{unit.code}</span>
                        </div>
                        <div className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Users className="h-3 w-3 text-blue-600" /> {unit.users_count} users
                          </span>
                          <span className="flex items-center gap-1">
                            <Building2 className="h-3 w-3 text-emerald-600" /> {unit.departments_count} departments
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 flex shrink-0 flex-col gap-1.5 border-t border-border/40 pt-2">
                        {(showEdit || showAdd) && (
                          <div className="flex items-center gap-2">
                            {showEdit && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onEdit?.(unit);
                                }}
                                className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-muted py-1.5 text-xs font-semibold text-primary hover:bg-muted/80"
                              >
                                <Edit className="h-3.5 w-3.5" /> Edit
                              </button>
                            )}
                            {showAdd && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onAdd?.(unit);
                                }}
                                className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-primary py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                              >
                                <Plus className="h-3.5 w-3.5" /> Add{" "}
                                {getUnitLevelLabel(
                                  unit.child_unit_level || "",
                                  unit.structure_preferences || structurePreferences
                                )}
                              </button>
                            )}
                          </div>
                        )}
                        {showView && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onView?.(unit);
                            }}
                            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border/50 bg-muted/80 py-1.5 text-xs font-semibold text-primary hover:bg-muted"
                          >
                            <Eye className="h-3.5 w-3.5" /> View (read-only)
                          </button>
                        )}
                      </div>
                    </div>
                  </foreignObject>
                </g>
              );
            }}
          />
        </div>
      ) : (
        <div className="flex min-h-[550px] items-center justify-center text-sm text-muted-foreground">
          {emptyText}
        </div>
      )}
    </div>
  );
}

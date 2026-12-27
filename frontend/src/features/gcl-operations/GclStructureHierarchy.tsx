"use strict";
"use client";

import React, { useRef, useEffect, useState, useMemo } from "react";
import Tree, { RawNodeDatum } from "react-d3-tree";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectItem,
  SelectContent,
  SelectValue,
} from "@/components/ui/select";
import { shortenText } from "@/utils/shortenText";
import { D3TreeNode } from "@/types/d3treeNode";
import { buildSectorTree } from "@/utils/buildSectorTree";
import {
  departmentHierarchyPathFunc,
  DEPARTMENT_HIERARCHY_TREE_LAYOUT,
  DEPARTMENT_HIERARCHY_LINK_STYLES,
} from "@/utils/departmentHierarchyTreeLayout";
import type { GclStructure } from "@/redux/api/gclApi";
import { Users, Plus, Edit, Building2 } from "lucide-react";

export interface GclStructureHierarchyProps {
  data: GclStructure[];
  isLoading?: boolean;
  producerName?: string;
  onAddChild?: (parentId: string) => void;
  onEdit?: (structure: GclStructure) => void;
  canAddChild?: boolean;
  canUpdate?: boolean;
}

function convertToD3Tree(node: any): D3TreeNode {
  const node_id = node.gcl_structure_id || node.id;
  const builtChildren = Array.isArray(node.children) ? node.children : [];

  return {
    name: node.name || "Unnamed",
    attributes: {
      node_id,
      code: node.code || "",
      description: node.description || "",
      parent_id: node.parent_id ?? null,
      parent_name: node.parent?.name || null,
      level: node.level ?? 1,
      is_active: node.is_active !== undefined ? node.is_active : true,
      users_count: node.users_count || node.users?.length || 0,
      originalNode: node,
    },
    children: builtChildren.length ? builtChildren.map(convertToD3Tree) : undefined,
  };
}

interface GclCustomNodeProps {
  nodeDatum: D3TreeNode & { __rd3t?: { collapsed?: boolean } };
  toggleNode: () => void;
  selectedNodeId: string | null;
  onSelectNode: (node: D3TreeNode) => void;
  onAddChild?: (parentId: string) => void;
  onEdit?: (structure: GclStructure) => void;
  canAddChild?: boolean;
  canUpdate?: boolean;
}

const GclCustomNode: React.FC<GclCustomNodeProps> = ({
  nodeDatum,
  toggleNode,
  selectedNodeId,
  onSelectNode,
  onAddChild,
  onEdit,
  canAddChild,
  canUpdate,
}) => {
  const isSelected = selectedNodeId === nodeDatum.attributes?.node_id;
  const isActive = nodeDatum.attributes?.is_active ?? true;
  const hasChildren = Boolean(nodeDatum.children && nodeDatum.children.length > 0);
  const isRootPlaceholder = nodeDatum.attributes?.node_id === "root-placeholder";

  const width = 260;
  const height = 104;
  const x = -width / 2;
  const y = -height / 2;

  return (
    <g>
      <foreignObject x={x} y={y} width={width} height={height} style={{ overflow: "visible" }}>
        <div
          onClick={() => {
            if (!isRootPlaceholder) {
              onSelectNode(nodeDatum);
            }
          }}
          className={`w-full h-full rounded-xl border-2 p-2.5 shadow-sm transition-all cursor-pointer flex flex-col justify-between bg-card text-card-foreground ${
            isRootPlaceholder
              ? "border-primary bg-primary/5 shadow-md"
              : isSelected
              ? "border-primary ring-2 ring-primary/20 shadow-md"
              : isActive
              ? "border-border hover:border-primary/60"
              : "border-destructive/40 bg-destructive/5 opacity-80"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  isRootPlaceholder
                    ? "bg-primary text-primary-foreground"
                    : "bg-teal-500/10 text-teal-700 dark:text-teal-300"
                }`}
              >
                <Building2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold leading-tight truncate" title={nodeDatum.name}>
                  {shortenText(nodeDatum.name, 26)}
                </p>
                {!isRootPlaceholder && (
                  <p className="text-[10px] text-muted-foreground font-mono">
                    {nodeDatum.attributes?.code || `Level ${nodeDatum.attributes?.level || 1}`}
                  </p>
                )}
              </div>
            </div>

            {hasChildren && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleNode();
                }}
                className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-muted hover:bg-muted/80 text-foreground shrink-0"
              >
                {nodeDatum.__rd3t?.collapsed ? `+${nodeDatum.children?.length}` : "−"}
              </button>
            )}
          </div>

          {!isRootPlaceholder && (
            <div className="flex items-center justify-between pt-1 border-t border-border/60 text-[10px]">
              <div className="flex items-center gap-2 text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  {nodeDatum.attributes?.users_count || 0}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-semibold ${
                    isActive
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                      : "bg-destructive/10 text-destructive"
                  }`}
                >
                  {isActive ? "Active" : "Inactive"}
                </span>
              </div>

              <div className="flex items-center gap-1">
                {canAddChild && onAddChild && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddChild(nodeDatum.attributes!.node_id);
                    }}
                    className="p-1 rounded hover:bg-primary/10 text-primary"
                    title="Add Sub-department"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
                {canUpdate && onEdit && nodeDatum.attributes?.originalNode && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEdit(nodeDatum.attributes!.originalNode);
                    }}
                    className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                    title="Edit Department"
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </foreignObject>
    </g>
  );
};

export default function GclStructureHierarchy({
  data,
  isLoading,
  producerName,
  onAddChild,
  onEdit,
  canAddChild,
  canUpdate,
}: GclStructureHierarchyProps) {
  const treeContainerRef = useRef<HTMLDivElement>(null);
  const [translate, setTranslate] = useState({ x: 300, y: 80 });
  const [orientation, setOrientation] = useState<"vertical" | "horizontal">("vertical");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  useEffect(() => {
    if (treeContainerRef.current) {
      const { width } = treeContainerRef.current.getBoundingClientRect();
      setTranslate({
        x: Math.max(width / 2, 220),
        y: 80,
      });
    }
  }, [orientation]);

  const treeData: RawNodeDatum = useMemo(() => {
    const built = buildSectorTree(
      (data || []).map((d) => ({
        ...d,
        id: d.gcl_structure_id,
      }))
    );
    const converted = built.map(convertToD3Tree);
    return {
      name: producerName || "GCL Producer HQ",
      attributes: {
        node_id: "root-placeholder",
        is_active: true,
      },
      children: converted,
    } as unknown as RawNodeDatum;
  }, [data, producerName]);

  if (isLoading) {
    return <div className="p-8 text-center text-sm text-muted-foreground">Loading hierarchy...</div>;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Orientation:</Label>
          <Select value={orientation} onValueChange={(v) => setOrientation(v as any)}>
            <SelectTrigger className="h-8 w-36 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="vertical">Vertical</SelectItem>
              <SelectItem value="horizontal">Horizontal</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <span className="text-xs text-muted-foreground">
          Drag to pan &middot; Scroll to zoom &middot; Click &ldquo;+&rdquo; on any node to add a child unit
        </span>
      </div>

      <div
        ref={treeContainerRef}
        className="w-full h-[520px] border rounded-xl bg-muted/10 overflow-hidden"
      >
        <Tree
          data={treeData}
          translate={translate}
          orientation={orientation}
          pathFunc={departmentHierarchyPathFunc}
          nodeSize={DEPARTMENT_HIERARCHY_TREE_LAYOUT.nodeSize}
          separation={DEPARTMENT_HIERARCHY_TREE_LAYOUT.separation}
          pathClassFunc={() => DEPARTMENT_HIERARCHY_LINK_STYLES}
          renderCustomNodeElement={(rd3tProps: any) => (
            <GclCustomNode
              nodeDatum={rd3tProps.nodeDatum}
              toggleNode={rd3tProps.toggleNode}
              selectedNodeId={selectedNodeId}
              onSelectNode={(n) => setSelectedNodeId(n.attributes?.node_id || null)}
              onAddChild={onAddChild}
              onEdit={onEdit}
              canAddChild={canAddChild}
              canUpdate={canUpdate}
            />
          )}
        />
      </div>
    </div>
  );
}

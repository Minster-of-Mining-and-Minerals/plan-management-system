"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import { Building2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { actionFeedback } from "@/components/action-feedback";
import Loading01 from "@/features/template/component/Loading/Loading01";
import {
  useGetGclStructuresQuery,
  useCreateGclStructureMutation,
  useDeleteGclStructureMutation,
} from "@/redux/api/gclApi";

export default function GclProducerDepartmentsPage() {
  const params = useParams<{ id: string }>();
  const producerId = params?.id || "";

  const { data: departments = [], isLoading, refetch } = useGetGclStructuresQuery(producerId, {
    skip: !producerId,
  });
  const [createStructure, { isLoading: isCreating }] = useCreateGclStructureMutation();
  const [deleteStructure] = useDeleteGclStructureMutation();

  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [parentId, setParentId] = useState("");
  const [description, setDescription] = useState("");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createStructure({
        producerId,
        data: { name, code: code || undefined, parent_id: parentId || null, description },
      }).unwrap();
      actionFeedback.success("Department created.");
      setIsOpen(false);
      setName("");
      setCode("");
      setParentId("");
      setDescription("");
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to create department.");
    }
  };

  const handleDelete = async (structureId: string, deptName: string) => {
    if (!window.confirm(`Delete department "${deptName}"?`)) return;
    try {
      await deleteStructure({ producerId, structureId }).unwrap();
      actionFeedback.success("Department deleted.");
      refetch();
    } catch (err: any) {
      actionFeedback.error(err?.data?.message || "Failed to delete department.");
    }
  };

  if (isLoading) return <Loading01 />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Departments</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage internal departments and operational units for this GCL producer.
          </p>
        </div>
        <Button size="sm" onClick={() => setIsOpen(true)} className="gap-1.5 text-xs">
          <Plus className="h-4 w-4" />
          New Department
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Building2 className="h-4 w-4 text-teal-600" />
            GCL Producer Departments ({departments.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-3">Code</th>
                <th className="py-3 px-3 text-center">Level</th>
                <th className="py-3 px-3 text-center">Users</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {departments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-muted-foreground">
                    No departments created yet.
                  </td>
                </tr>
              ) : (
                departments.map((d) => (
                  <tr key={d.gcl_structure_id} className="hover:bg-muted/20">
                    <td className="py-3 px-4 font-semibold">{d.name}</td>
                    <td className="py-3 px-3 font-mono">{d.code || "—"}</td>
                    <td className="py-3 px-3 text-center font-mono">L{d.level}</td>
                    <td className="py-3 px-3 text-center font-mono">{d.users?.length || 0}</td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDelete(d.gcl_structure_id, d.name)}
                        className="h-7 px-2 text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create GCL Department</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Department Name *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Code</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value)} className="h-9 text-xs font-mono" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Parent Department</Label>
              <select
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="">Top-Level Department</option>
                {departments.map((d) => (
                  <option key={d.gcl_structure_id} value={d.gcl_structure_id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} className="h-9 text-xs" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isCreating}>Create</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

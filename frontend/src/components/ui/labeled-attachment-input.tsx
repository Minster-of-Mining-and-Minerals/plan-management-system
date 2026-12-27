"use client";

import React, { useRef, useState } from "react";
import { getSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Eye, FileText, Paperclip, RefreshCw, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  AttachmentPreviewModal,
  type PreviewableAttachment,
} from "@/components/common/AttachmentPreviewModal";

export interface LabeledAttachmentItem {
  attachment_id?: string | null;
  file_name: string;
  file_path: string;
  mime_type?: string | null;
  size?: number | null;
  label: string;
  description: string;
}

interface LabeledAttachmentInputProps {
  attachments: LabeledAttachmentItem[];
  onChange: (next: LabeledAttachmentItem[]) => void;
  title?: string;
  required?: boolean;
}

export function LabeledAttachmentInput({
  attachments,
  onChange,
  title,
  required = false,
}: LabeledAttachmentInputProps) {
  const displayTitle = title || (required ? "Supporting Evidence (Required) *" : "Supporting Attachments (Optional)");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceIdx, setReplaceIdx] = useState<number | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [previewFile, setPreviewFile] = useState<PreviewableAttachment | null>(null);

  const handleReplaceSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || replaceIdx === null) return;
    setIsUploading(true);
    try {
      const session = await getSession();
      const token = (session as unknown as { accessToken?: string })?.accessToken;
      const formData = new FormData();
      formData.append("files", file);

      const baseUrl = (process.env.NEXT_PUBLIC_API_URL || "/api").replace(/\/$/, "");
      const res = await fetch(`${baseUrl}/attachments`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data?.attachments?.[0]) {
        throw new Error(data?.message || "Failed to upload replacement file");
      }

      const uploaded = data.attachments[0] as {
        attachment_id: string;
        file_name: string;
        file_path: string;
      };
      updateItem(replaceIdx, {
        attachment_id: uploaded.attachment_id,
        file_name: uploaded.file_name || file.name,
        file_path: uploaded.file_path,
        mime_type: file.type || null,
        size: file.size ?? null,
      });
      toast.success("File replaced. Save or submit the report to persist.");
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message || "File replacement failed";
      toast.error(msg);
    } finally {
      setIsUploading(false);
      setReplaceIdx(null);
      if (replaceInputRef.current) replaceInputRef.current.value = "";
    }
  };

  const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB per file

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const oversized = files.filter((f) => f.size > MAX_FILE_SIZE_BYTES);
    if (oversized.length > 0) {
      toast.error(
        `File(s) exceed the 100 MB per-file limit: ${oversized.map((f) => f.name).join(", ")}`
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setIsUploading(true);
    try {
      const session = await getSession();
      const token = (session as unknown as { accessToken?: string })?.accessToken;
      const baseUrl = (process.env.NEXT_PUBLIC_API_URL || "/api").replace(/\/$/, "");

      const added: LabeledAttachmentItem[] = [];
      // Upload in chunks (max 5 files / <90MB per request) so >10 files or multiple large files never hit request limits
      let batch: File[] = [];
      let batchBytes = 0;
      const batches: File[][] = [];
      for (const f of files) {
        if (batch.length >= 5 || (batch.length > 0 && batchBytes + f.size > 90 * 1024 * 1024)) {
          batches.push(batch);
          batch = [];
          batchBytes = 0;
        }
        batch.push(f);
        batchBytes += f.size;
      }
      if (batch.length > 0) batches.push(batch);

      for (const chunk of batches) {
        const formData = new FormData();
        chunk.forEach((f) => formData.append("files", f));

        const res = await fetch(`${baseUrl}/attachments`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          body: formData,
        });

        const data = await res.json();
        if (!res.ok || !data?.attachments) {
          throw new Error(data?.message || "Failed to upload attachment(s)");
        }

        const uploadedBatch = (data.attachments as Array<{
          attachment_id: string;
          file_name: string;
          file_path: string;
        }>).map((uploaded, i) => ({
          attachment_id: uploaded.attachment_id,
          file_name: uploaded.file_name || chunk[i]?.name || "Attachment",
          file_path: uploaded.file_path,
          mime_type: chunk[i]?.type || null,
          size: chunk[i]?.size ?? null,
          label: chunk[i]?.name?.replace(/\.[^/.]+$/, "") || uploaded.file_name || "",
          description: "",
        }));
        added.push(...uploadedBatch);
      }

      onChange([...attachments, ...added]);
      toast.success(`${added.length} file(s) uploaded. Add a label and relation description.`);
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message || "File upload failed";
      toast.error(msg);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const updateItem = (idx: number, patch: Partial<LabeledAttachmentItem>) => {
    const next = attachments.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    onChange(next);
  };

  const removeItem = (idx: number) => {
    onChange(attachments.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Paperclip className="h-3.5 w-3.5 text-emerald-600" />
          <span className={cn("text-xs font-semibold text-slate-800 dark:text-slate-200", required && "text-amber-700 dark:text-amber-400 font-bold")}>
            {displayTitle}
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFilesSelected}
        />
        <input
          ref={replaceInputRef}
          type="file"
          className="hidden"
          onChange={handleReplaceSelected}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isUploading}
          onClick={() => fileInputRef.current?.click()}
          className="h-7 px-2.5 text-xs gap-1"
        >
          <Upload className="h-3 w-3" />
          {isUploading ? "Uploading..." : "Attach File"}
        </Button>
      </div>

      {attachments.length === 0 ? (
        <p className="text-[11px] text-slate-500">
          Optional: attach supporting documents. Every attached file requires a display label and a description of its relation to the KPI.
        </p>
      ) : (
        <div className="space-y-2.5">
          {attachments.map((att, idx) => (
            <div
              key={`${att.attachment_id || att.file_name}-${idx}`}
              className="rounded-md border bg-white dark:bg-slate-950 p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPreviewFile({
                      name: att.file_name,
                      url: att.file_path,
                      label: att.label,
                      description: att.description,
                      mimeType: att.mime_type,
                    })
                  }
                  className="flex items-center gap-1.5 min-w-0 text-left hover:underline"
                  title="Preview attachment"
                >
                  <FileText className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                  <span className="text-xs font-mono truncate text-slate-700 dark:text-slate-300">
                    {att.file_name}
                  </span>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6 text-slate-600 hover:text-primary"
                    onClick={() =>
                      setPreviewFile({
                        name: att.file_name,
                        url: att.file_path,
                        label: att.label,
                        description: att.description,
                        mimeType: att.mime_type,
                      })
                    }
                    title="Preview attachment"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={isUploading}
                    className="h-6 w-6 text-blue-600 hover:text-blue-700"
                    onClick={() => {
                      setReplaceIdx(idx);
                      replaceInputRef.current?.click();
                    }}
                    title="Replace attachment"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6 text-red-600 hover:text-red-700"
                    onClick={() => removeItem(idx)}
                    title="Remove attachment"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="space-y-2.5">
                <div>
                  <Label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Display Label / Document Title *
                  </Label>
                  <Input
                    value={att.label}
                    onChange={(e) => updateItem(idx, { label: e.target.value })}
                    placeholder="e.g. Q1 Signed Production Sheet / Field Inspection Memo"
                    className="h-8 text-xs mt-1 w-full"
                    required
                  />
                </div>
                <div>
                  <Label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Relation to KPI / Evidence Description *
                  </Label>
                  <Textarea
                    rows={3}
                    value={att.description}
                    onChange={(e) => updateItem(idx, { description: e.target.value })}
                    placeholder="Provide a detailed description of how this evidence document links to the KPI and supports the reported actual values..."
                    className="min-h-[72px] text-xs mt-1 py-2 w-full resize-y"
                    required
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <AttachmentPreviewModal
        file={previewFile}
        open={Boolean(previewFile)}
        onOpenChange={(open) => {
          if (!open) setPreviewFile(null);
        }}
      />
    </div>
  );
}

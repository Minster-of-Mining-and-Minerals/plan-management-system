"use client";

import { useState } from "react";
import { Eye, Paperclip } from "lucide-react";
import { getFileUrl } from "@/utils/fileUrl";
import { cn } from "@/lib/utils";
import {
  AttachmentPreviewModal,
  type PreviewableAttachment,
} from "@/components/common/AttachmentPreviewModal";

export interface NationalEvidenceItem {
  attachment_id?: string;
  id?: string;
  file_name?: string;
  fileName?: string;
  file_path?: string;
  filePath?: string;
  url?: string;
  label?: string | null;
  description?: string | null;
  mime_type?: string | null;
  file_type?: string | null;
}

export function NationalEvidenceList({
  attachments,
  compact = false,
  className,
}: {
  attachments?: NationalEvidenceItem[] | null;
  compact?: boolean;
  className?: string;
}) {
  const [previewFile, setPreviewFile] = useState<PreviewableAttachment | null>(null);
  const items = Array.isArray(attachments) ? attachments : [];
  if (items.length === 0) return null;

  const resolved = items.map((item, idx) => {
    const rawPath = item.file_path || item.filePath || item.url || "";
    const url = rawPath ? (rawPath.startsWith("http") ? rawPath : getFileUrl(rawPath)) : "";
    const name = item.file_name || item.fileName || item.label || `Attachment ${idx + 1}`;
    return {
      key: item.attachment_id || item.id || `${name}-${idx}`,
      name,
      url,
      label: item.label,
      description: item.description,
      mimeType: item.mime_type || item.file_type || null,
    };
  });

  return (
    <>
      <div className={cn("space-y-1", className)} onClick={(e) => e.stopPropagation()}>
        {!compact && (
          <p className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
            <Paperclip className="h-3 w-3" />
            Evidence ({resolved.length})
          </p>
        )}
        <ul className="flex flex-wrap gap-1.5">
          {resolved.map((file) => (
            <li key={file.key}>
              {file.url ? (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewFile({
                      name: file.name,
                      url: file.url,
                      label: file.label,
                      description: file.description,
                      mimeType: file.mimeType,
                    })
                  }
                  className="inline-flex max-w-[200px] items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-primary hover:bg-primary/10 transition-colors"
                  title={file.description ? `${file.label || file.name}: ${file.description}` : `Preview ${file.name}`}
                >
                  <Eye className="h-3 w-3 shrink-0" />
                  <span className="truncate">{file.label || file.name}</span>
                </button>
              ) : (
                <span className="inline-flex items-center rounded-md border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                  {file.label || file.name}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>

      <AttachmentPreviewModal
        file={previewFile}
        open={Boolean(previewFile)}
        onOpenChange={(open) => !open && setPreviewFile(null)}
      />
    </>
  );
}

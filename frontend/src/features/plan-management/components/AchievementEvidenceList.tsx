"use client";

import { useState } from "react";
import { Eye, Paperclip } from "lucide-react";
import { useGetAttachmentsQuery } from "@/redux/api/attachementApi";
import { getFileUrl } from "@/utils/fileUrl";
import { cn } from "@/lib/utils";
import {
  AttachmentPreviewModal,
  type PreviewableAttachment,
} from "@/components/common/AttachmentPreviewModal";

/** Read-only list of evidence documents submitted with an achievement, with modal preview. */
export function AchievementEvidenceList({
  attachmentIds,
  variant = "inline",
  className,
}: {
  attachmentIds?: string[] | null;
  variant?: "inline" | "tile";
  className?: string;
}) {
  const [previewFile, setPreviewFile] = useState<PreviewableAttachment | null>(null);
  const ids = attachmentIds ?? [];
  const { data } = useGetAttachmentsQuery(undefined, { skip: ids.length === 0 });
  if (ids.length === 0) return null;

  const all = data?.attachments ?? [];
  const files = ids.map((id) => {
    const found = all.find((attachment) => attachment.attachment_id === id);
    return {
      id,
      name: found?.file_name ?? "Evidence document",
      url: found ? getFileUrl(found.file_path) : null,
      mimeType: (found as any)?.mime_type ?? (found as any)?.file_type ?? null,
    };
  });

  return (
    <>
      {variant === "tile" ? (
        <div
          className={cn(
            "w-full rounded-xl border border-slate-200/80 bg-white/90 dark:bg-slate-900/50 dark:border-slate-800 p-3 shadow-2xs",
            className
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Paperclip className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-xs font-semibold text-foreground">
                Evidence Attachments ({files.length})
              </p>
              <ul className="flex flex-wrap gap-2">
                {files.map((file) => (
                  <li key={file.id}>
                    {file.url ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewFile({
                            name: file.name,
                            url: file.url!,
                            mimeType: file.mimeType,
                          })
                        }
                        className="inline-flex max-w-[260px] items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
                        title={`Preview ${file.name}`}
                      >
                        <Eye className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{file.name}</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center rounded-lg border border-border px-2.5 py-1 text-xs text-muted-foreground">
                        {file.name}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : (
        <div className={cn("space-y-1", className)} onClick={(e) => e.stopPropagation()}>
          <p className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
            <Paperclip className="h-3 w-3" />
            Evidence ({files.length})
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {files.map((file) => (
              <li key={file.id}>
                {file.url ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewFile({
                        name: file.name,
                        url: file.url!,
                        mimeType: file.mimeType,
                      })
                    }
                    className="inline-flex max-w-[220px] items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-primary hover:bg-primary/10 transition-colors"
                    title={`Preview ${file.name}`}
                  >
                    <Eye className="h-3 w-3 shrink-0" />
                    <span className="truncate">{file.name}</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center rounded-md border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                    {file.name}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <AttachmentPreviewModal
        file={previewFile}
        open={Boolean(previewFile)}
        onOpenChange={(open) => !open && setPreviewFile(null)}
      />
    </>
  );
}

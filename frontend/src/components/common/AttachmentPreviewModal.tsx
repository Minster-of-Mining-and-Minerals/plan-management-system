"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, ExternalLink, FileText, Loader2, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface PreviewableAttachment {
  name: string;
  url: string;
  label?: string | null;
  description?: string | null;
  mimeType?: string | null;
}

function resolveFileKind(
  name: string,
  url: string,
  mimeType?: string | null
): "image" | "pdf" | "text" | "other" {
  const mime = (mimeType || "").toLowerCase();
  const target = `${name} ${url}`.toLowerCase();
  if (
    mime.startsWith("image/") ||
    /\.(png|jpe?g|gif|webp|svg|bmp)(\?|$)/i.test(target)
  ) {
    return "image";
  }
  if (mime === "application/pdf" || /\.pdf(\?|$)/i.test(target)) {
    return "pdf";
  }
  if (
    mime.startsWith("text/") ||
    mime === "application/json" ||
    mime === "application/xml" ||
    /\.(txt|csv|log|md|json|xml)(\?|$)/i.test(target)
  ) {
    return "text";
  }
  return "other";
}

function resolveAttachmentUrl(url?: string | null): string {
  if (!url) return "";
  const normalized = url.replace(/\\/g, "/").trim();
  if (/^(https?:|blob:|data:)/i.test(normalized)) return normalized;
  const withSlash = normalized.startsWith("/") ? normalized : `/${normalized}`;
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
  if (/^https?:\/\//i.test(apiBase)) {
    const origin = apiBase.replace(/\/api(\/v1)?$/i, "");
    return `${origin}${withSlash}`;
  }
  return withSlash;
}

export function AttachmentPreviewModal({
  file,
  open,
  onOpenChange,
}: {
  file: PreviewableAttachment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const resolvedUrl = useMemo(() => resolveAttachmentUrl(file?.url), [file?.url]);

  const fileKind = useMemo(() => {
    if (!file) return "other";
    return resolveFileKind(file.name, resolvedUrl, file.mimeType);
  }, [file, resolvedUrl]);

  const [textContent, setTextContent] = useState<string | null>(null);
  const [textLoading, setTextLoading] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !resolvedUrl || fileKind !== "text") {
      setTextContent(null);
      setTextError(null);
      return;
    }
    let cancelled = false;
    setTextLoading(true);
    setTextError(null);
    fetch(resolvedUrl)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((txt) => {
        if (!cancelled) setTextContent(txt);
      })
      .catch(() => {
        if (!cancelled) setTextError("Could not load text preview.");
      })
      .finally(() => {
        if (!cancelled) setTextLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, resolvedUrl, fileKind]);

  if (!file) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-4xl max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base pr-6">
            <Paperclip className="h-4 w-4 text-primary shrink-0" />
            <span className="truncate">{file.label || file.name}</span>
          </DialogTitle>
          {(file.description || (file.label && file.label !== file.name)) && (
            <DialogDescription className="text-xs space-y-0.5">
              {file.label && file.label !== file.name && (
                <span className="block font-mono text-[11px]">{file.name}</span>
              )}
              {file.description && <span className="block">{file.description}</span>}
            </DialogDescription>
          )}
        </DialogHeader>

        <div className="flex-1 min-h-[300px] max-h-[65vh] overflow-auto rounded-lg border bg-muted/20 flex items-center justify-center p-3">
          {fileKind === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={resolvedUrl}
              alt={file.label || file.name}
              className="max-h-[60vh] max-w-full object-contain rounded"
            />
          ) : fileKind === "pdf" ? (
            <iframe
              src={resolvedUrl}
              title={file.label || file.name}
              className="w-full h-[60vh] rounded border-0 bg-white"
            />
          ) : fileKind === "text" ? (
            textLoading ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-10">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading text preview...
              </div>
            ) : textError ? (
              <div className="text-xs text-rose-600 py-10">{textError}</div>
            ) : (
              <pre className="w-full h-[60vh] overflow-auto rounded bg-background border p-4 text-xs font-mono whitespace-pre-wrap break-words text-foreground">
                {textContent ?? ""}
              </pre>
            )
          ) : (
            <div className="text-center space-y-3 py-10 px-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <FileText className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">{file.name}</p>
                <p className="text-xs text-muted-foreground">
                  Inline preview is not available for this file format. You can open or download the file below.
                </p>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" size="sm" asChild>
            <a href={resolvedUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
              Open in New Tab
            </a>
          </Button>
          <Button size="sm" asChild>
            <a href={resolvedUrl} download={file.name}>
              <Download className="h-3.5 w-3.5 mr-1.5" />
              Download
            </a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

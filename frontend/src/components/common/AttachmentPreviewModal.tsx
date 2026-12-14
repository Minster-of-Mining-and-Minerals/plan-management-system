"use client";

import { useEffect, useMemo, useState } from "react";
import { getSession } from "next-auth/react";
import { DocumentEditor } from "@onlyoffice/document-editor-react";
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

type FileKind = "image" | "browser_frame" | "office" | "audio" | "video" | "other";

function resolveFileKind(
  name: string,
  url: string,
  mimeType?: string | null
): FileKind {
  const mime = (mimeType || "").toLowerCase();
  const target = `${name} ${url}`.toLowerCase();
  if (
    mime.startsWith("image/") ||
    /\.(png|jpe?g|gif|webp|svg|bmp)(\?|$)/i.test(target)
  ) {
    return "image";
  }
  if (
    mime === "application/pdf" ||
    mime.startsWith("text/") ||
    mime === "application/json" ||
    mime === "application/xml" ||
    /\.(pdf|txt|csv|log|md|json|xml|tsv)(\?|$)/i.test(target)
  ) {
    return "browser_frame";
  }
  if (
    mime.includes("wordprocessingml") ||
    mime.includes("msword") ||
    mime.includes("spreadsheetml") ||
    mime.includes("ms-excel") ||
    mime.includes("presentationml") ||
    mime.includes("ms-powerpoint") ||
    /\.(docx?|xlsx?|pptx?|odt|ods|odp|rtf)(\?|$)/i.test(target)
  ) {
    return "office";
  }
  if (mime.startsWith("audio/") || /\.(mp3|wav|ogg)(\?|$)/i.test(target)) {
    return "audio";
  }
  if (mime.startsWith("video/") || /\.(mp4|webm)(\?|$)/i.test(target)) {
    return "video";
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

function resolveDocumentServerUrl(serverUrl?: string | null): string {
  if (typeof window !== "undefined") {
    if (!serverUrl || (/localhost/i.test(serverUrl) && window.location.hostname !== "localhost")) {
      return `${window.location.origin}/onlyoffice/`;
    }
  }
  const base = (serverUrl || "/onlyoffice").replace(/\/+$/, "");
  return `${base}/`;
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

  const [officeLoading, setOfficeLoading] = useState(false);
  const [officeError, setOfficeError] = useState<string | null>(null);
  const [officeConfig, setOfficeConfig] = useState<{
    documentServerUrl: string;
    config: Record<string, unknown>;
  } | null>(null);

  useEffect(() => {
    if (!open || !file?.url || fileKind !== "office") {
      setOfficeConfig(null);
      setOfficeError(null);
      return;
    }

    let cancelled = false;
    setOfficeLoading(true);
    setOfficeError(null);

    (async () => {
      try {
        const session = await getSession();
        const token = (session as unknown as { accessToken?: string })?.accessToken;
        const baseUrl = (process.env.NEXT_PUBLIC_API_URL || "/api").replace(/\/$/, "");
        const res = await fetch(
          `${baseUrl}/attachments/preview?path=${encodeURIComponent(file.url)}`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (cancelled) return;
        if (data?.kind === "onlyoffice" && data?.config) {
          setOfficeConfig({
            documentServerUrl: resolveDocumentServerUrl(data.documentServerUrl),
            config: data.config,
          });
        } else {
          throw new Error("Document viewer configuration unavailable");
        }
      } catch {
        if (!cancelled) {
          setOfficeError("Could not load document viewer. You can open or download the file below.");
        }
      } finally {
        if (!cancelled) setOfficeLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, file?.url, fileKind]);

  if (!file) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-5xl max-h-[92vh] flex flex-col"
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

        <div className="flex-1 min-h-[340px] max-h-[68vh] overflow-auto rounded-lg border bg-muted/20 flex flex-col items-center justify-center p-2">
          {fileKind === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={resolvedUrl}
              alt={file.label || file.name}
              className="max-h-[64vh] max-w-full object-contain rounded"
            />
          ) : fileKind === "browser_frame" ? (
            <iframe
              src={resolvedUrl}
              title={file.label || file.name}
              className="w-full h-[64vh] rounded border-0 bg-white"
            />
          ) : fileKind === "office" ? (
            officeLoading ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-12">
                <Loader2 className="h-4 w-4 animate-spin" />
                Opening document viewer...
              </div>
            ) : officeError || !officeConfig ? (
              <div className="text-center space-y-2 py-10 px-4">
                <FileText className="mx-auto h-6 w-6 text-muted-foreground" />
                <p className="text-xs text-muted-foreground">
                  {officeError || "Document preview unavailable."}
                </p>
              </div>
            ) : (
              <div className="w-full h-[64vh] rounded overflow-hidden bg-white">
                <DocumentEditor
                  id={`att-preview-${String((officeConfig.config as { document?: { key?: string } }).document?.key || "doc")}`}
                  documentServerUrl={officeConfig.documentServerUrl}
                  config={officeConfig.config}
                  height="100%"
                  width="100%"
                />
              </div>
            )
          ) : fileKind === "audio" ? (
            <audio controls src={resolvedUrl} className="w-full max-w-md" />
          ) : fileKind === "video" ? (
            <video controls src={resolvedUrl} className="max-h-[64vh] max-w-full rounded" />
          ) : (
            <iframe
              src={resolvedUrl}
              title={file.label || file.name}
              className="w-full h-[64vh] rounded border-0 bg-white"
            />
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

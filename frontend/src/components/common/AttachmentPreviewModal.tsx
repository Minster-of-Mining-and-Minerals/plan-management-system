"use client";

import { useEffect, useMemo, useState } from "react";
import { getSession } from "next-auth/react";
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

type FileKind = "image" | "pdf" | "text" | "document" | "spreadsheet" | "audio" | "video" | "other";

interface SpreadsheetSheet {
  name: string;
  rows: string[][];
  truncated?: boolean;
}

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
  if (mime === "application/pdf" || /\.pdf(\?|$)/i.test(target)) {
    return "pdf";
  }
  if (
    mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    mime === "application/vnd.ms-excel" ||
    mime === "text/csv" ||
    /\.(xlsx|xls|ods|csv)(\?|$)/i.test(target)
  ) {
    return "spreadsheet";
  }
  if (
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    mime === "application/msword" ||
    /\.(docx|doc)(\?|$)/i.test(target)
  ) {
    return "document";
  }
  if (
    mime.startsWith("text/") ||
    mime === "application/json" ||
    mime === "application/xml" ||
    /\.(txt|log|md|json|xml|tsv)(\?|$)/i.test(target)
  ) {
    return "text";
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

function sanitizePreviewHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/\son\w+="[^"]*"/gi, "")
    .replace(/\son\w+='[^']*'/gi, "");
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

  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [sheets, setSheets] = useState<SpreadsheetSheet[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);

  useEffect(() => {
    const needsServerPreview =
      fileKind === "text" || fileKind === "document" || fileKind === "spreadsheet";
    if (!open || !file?.url || !needsServerPreview) {
      setTextContent(null);
      setHtmlContent(null);
      setSheets([]);
      setActiveSheetIdx(0);
      setPreviewError(null);
      return;
    }

    let cancelled = false;
    setPreviewLoading(true);
    setPreviewError(null);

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

        if (res.ok) {
          const data = await res.json();
          if (cancelled) return;
          if (data?.kind === "html") {
            setHtmlContent(sanitizePreviewHtml(data.html || ""));
            return;
          }
          if (data?.kind === "text") {
            setTextContent(data.text ?? "");
            return;
          }
          if (data?.kind === "spreadsheet") {
            setSheets(Array.isArray(data.sheets) ? data.sheets : []);
            setActiveSheetIdx(0);
            return;
          }
        }

        // Fallback to direct text fetch for text files
        if (fileKind === "text" && resolvedUrl) {
          const rawRes = await fetch(resolvedUrl);
          if (!rawRes.ok) throw new Error(`HTTP ${rawRes.status}`);
          const txt = await rawRes.text();
          if (!cancelled) setTextContent(txt);
          return;
        }

        throw new Error("Preview unavailable");
      } catch {
        if (!cancelled) {
          setPreviewError("Could not render inline preview. You can open or download the file below.");
        }
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, file?.url, resolvedUrl, fileKind]);

  if (!file) return null;

  const activeSheet = sheets[activeSheetIdx] || sheets[0];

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

        <div className="flex-1 min-h-[300px] max-h-[65vh] overflow-auto rounded-lg border bg-muted/20 flex flex-col items-center justify-center p-3">
          {fileKind === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={resolvedUrl}
              alt={file.label || file.name}
              className="max-h-[60vh] max-w-full object-contain rounded"
            />
          ) : fileKind === "pdf" ? (
            <object
              data={resolvedUrl}
              type="application/pdf"
              className="w-full h-[60vh] rounded border-0 bg-white"
            >
              <iframe
                src={resolvedUrl}
                title={file.label || file.name}
                className="w-full h-[60vh] rounded border-0 bg-white"
              />
            </object>
          ) : fileKind === "audio" ? (
            <audio controls src={resolvedUrl} className="w-full max-w-md" />
          ) : fileKind === "video" ? (
            <video controls src={resolvedUrl} className="max-h-[60vh] max-w-full rounded" />
          ) : fileKind === "text" || fileKind === "document" || fileKind === "spreadsheet" ? (
            previewLoading ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-10">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading document preview...
              </div>
            ) : previewError ? (
              <div className="text-center space-y-2 py-10 px-4">
                <FileText className="mx-auto h-6 w-6 text-muted-foreground" />
                <p className="text-xs text-muted-foreground">{previewError}</p>
              </div>
            ) : htmlContent !== null ? (
              <div
                className="w-full h-[60vh] overflow-auto rounded bg-white text-slate-900 border p-6 text-sm leading-relaxed space-y-2 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:text-base [&_h3]:font-semibold [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:bg-slate-100 [&_th]:px-2 [&_th]:py-1 [&_td]:border [&_td]:px-2 [&_td]:py-1"
                dangerouslySetInnerHTML={{ __html: htmlContent }}
              />
            ) : sheets.length > 0 ? (
              <div className="w-full h-[60vh] flex flex-col gap-2">
                {sheets.length > 1 && (
                  <div className="flex flex-wrap gap-1">
                    {sheets.map((s, idx) => (
                      <Button
                        key={s.name}
                        type="button"
                        size="sm"
                        variant={idx === activeSheetIdx ? "default" : "outline"}
                        className="h-7 px-2.5 text-xs"
                        onClick={() => setActiveSheetIdx(idx)}
                      >
                        {s.name}
                      </Button>
                    ))}
                  </div>
                )}
                <div className="flex-1 overflow-auto rounded border bg-white text-slate-900">
                  <table className="w-full text-xs border-collapse">
                    <tbody>
                      {(activeSheet?.rows || []).map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className={rIdx === 0 ? "bg-slate-100 font-semibold" : "border-t hover:bg-slate-50"}
                        >
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="border px-2.5 py-1.5 whitespace-nowrap">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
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

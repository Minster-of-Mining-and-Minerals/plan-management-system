"use client";

import { useState } from "react";
import { FileText, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface NarrationModalTriggerProps {
  narration?: string | null;
  title?: string;
  subtitle?: string;
  variant?: "inline" | "compact" | "table";
  className?: string;
}

export function NarrationModalTrigger({
  narration,
  title = "Performance Narration",
  subtitle,
  variant = "inline",
  className,
}: NarrationModalTriggerProps) {
  const [open, setOpen] = useState(false);
  const text = narration?.trim();
  if (!text) return null;

  return (
    <>
      <div
        className={cn("inline-flex max-w-full", className)}
        onClick={(e) => e.stopPropagation()}
      >
        {variant === "table" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-6 px-2 text-[11px] gap-1 text-slate-700 hover:text-primary"
            onClick={() => setOpen(true)}
            title="View full narration"
          >
            <MessageSquareText className="h-3 w-3 shrink-0" />
            <span>Narration</span>
          </Button>
        ) : (
          <div className="w-full space-y-1">
            <p
              className={cn(
                "text-muted-foreground leading-snug line-clamp-2",
                variant === "compact" ? "text-[11px]" : "text-xs"
              )}
            >
              {text}
            </p>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              <FileText className="h-3 w-3 shrink-0" />
              <span>View full narration</span>
            </button>
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="sm:max-w-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-primary shrink-0" />
              <span>{title}</span>
            </DialogTitle>
            {subtitle && (
              <DialogDescription className="text-xs">{subtitle}</DialogDescription>
            )}
          </DialogHeader>

          <div className="max-h-[60vh] overflow-y-auto rounded-lg border bg-muted/20 p-4">
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
              {text}
            </p>
          </div>

          <DialogFooter className="flex items-center justify-between sm:justify-between">
            <span className="text-xs text-muted-foreground">
              {text.length} characters
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { EnquiryModal } from "@/components/common/EnquiryModal";
import { cn } from "@/lib/utils";

type CardCtaActionsProps = {
  learnMoreHref?: string;
  learnMoreLabel?: string;
  bookLabel?: string;
  contextLabel?: string;
  className?: string;
  compact?: boolean;
  fullWidth?: boolean;
  responsive?: boolean;
};

export function CardCtaActions({
  learnMoreHref,
  learnMoreLabel = "Learn more",
  bookLabel = "Book Now",
  contextLabel,
  className,
  compact = false,
  fullWidth = false,
  responsive = false,
}: CardCtaActionsProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div
        className={cn(
          responsive ? "flex flex-wrap items-stretch gap-2" : "mt-5 flex flex-nowrap items-center gap-2",
          fullWidth && "w-full",
          className
        )}
      >
        {learnMoreHref ? (
          <Link
            href={learnMoreHref}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 whitespace-nowrap border font-semibold text-text-main transition hover:border-orange/50 hover:bg-orange/10 hover:text-orange",
              responsive
                ? "flex-auto rounded-xl border-[#d7e3f4] px-3 py-2.5 text-sm"
                : cn("shrink-0 border-white/15 bg-white/5", compact ? "rounded-lg px-3 py-2 text-xs" : "rounded-xl px-3.5 py-2.5 text-sm", fullWidth && "flex-1")
            )}
          >
            <span>{learnMoreLabel}</span>
            <ArrowRight className={cn("shrink-0", compact ? "h-3.5 w-3.5" : "h-4 w-4")} />
          </Link>
        ) : null}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            "inline-flex items-center justify-center whitespace-nowrap bg-orange font-bold text-white transition hover:bg-orange-secondary",
            responsive
              ? "flex-auto rounded-xl px-3 py-2.5 text-sm"
              : cn("shrink-0", compact ? "rounded-lg px-3 py-2 text-xs" : "rounded-xl px-3.5 py-2.5 text-sm", fullWidth && "flex-1")
          )}
        >
          {bookLabel}
        </button>
      </div>

      <EnquiryModal
        open={open}
        onClose={() => setOpen(false)}
        contextLabel={contextLabel}
      />
    </>
  );
}

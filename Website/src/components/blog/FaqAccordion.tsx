"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

type FaqItem = {
  question: string;
  answer: string;
};

export function FaqAccordion({ items }: { items: FaqItem[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  if (!items?.length) return null;

  return (
    <section className="min-w-0 rounded-xl border border-border bg-bg-card p-4 [overflow-wrap:anywhere] sm:rounded-2xl sm:p-5 md:p-6">
      <h2 className="text-lg font-bold text-text-main sm:text-xl">Frequently asked questions</h2>
      <div className="mt-4 divide-y divide-border rounded-xl border border-border overflow-hidden">
        {items.map((faq, index) => {
          const open = openIndex === index;
          const panelId = `faq-panel-${index}`;
          const buttonId = `faq-button-${index}`;
          return (
            <div key={`${faq.question}-${index}`} className="bg-[#eef3fa]">
              <button
                type="button"
                id={buttonId}
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpenIndex(open ? null : index)}
                className="flex w-full items-center justify-between gap-3 px-3 py-3 sm:px-4 sm:py-3.5 text-left transition-colors hover:bg-white/5"
              >
                <span className="min-w-0 text-sm font-semibold text-text-main md:text-base">{faq.question}</span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 text-orange transition-transform duration-200",
                    open && "rotate-180"
                  )}
                  aria-hidden
                />
              </button>
              <div
                id={panelId}
                role="region"
                aria-labelledby={buttonId}
                className={cn(
                  "grid transition-[grid-template-rows] duration-200 ease-out",
                  open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                )}
              >
                <div className="overflow-hidden">
                  <p className="whitespace-pre-wrap px-3 pb-3 sm:px-4 sm:pb-4 text-sm leading-6 text-text-secondary">
                    {faq.answer}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

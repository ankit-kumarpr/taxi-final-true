import { cn } from "@/lib/utils";

export function Badge({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-[#d7e3f4] bg-white/90 px-3 py-1 text-xs font-medium text-[#0f2744] shadow-sm backdrop-blur-sm",
        className,
      )}
    >
      {children}
    </span>
  );
}

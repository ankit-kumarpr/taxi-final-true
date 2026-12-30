import Link from "next/link";
import { Clock, Gift, MapPin, Route } from "lucide-react";
import { CardCtaActions } from "@/components/common/CardCtaActions";
import { MediaImage } from "@/components/common/MediaImage";
import { packagePath, packageRoute } from "@/lib/packages";
import { formatINR } from "@/lib/utils";
import type { TourPackage } from "@/types";

export function PackageCard({ pkg, headingLevel = "h2" }: { pkg: TourPackage; headingLevel?: "h2" | "h3" }) {
  const Heading = headingLevel;
  const href = packagePath(pkg.slug);
  const label = packageRoute(pkg) || pkg.destinations.slice(0, 2).join(" · ") || "Tour package";

  return (
    <article className="group grid h-full min-w-0 grid-cols-1 overflow-hidden rounded-2xl border border-border bg-bg-card shadow-[0_16px_40px_rgba(15,39,68,0.08)] transition duration-300 hover:shadow-[0_20px_48px_rgba(225,29,46,0.1)] sm:grid-cols-[220px_minmax(0,1fr)] sm:rounded-3xl lg:grid-cols-[190px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)]">
      <Link
        href={href}
        className="relative isolate block aspect-[16/10] w-full overflow-hidden bg-bg-secondary sm:aspect-auto sm:min-h-[260px]"
      >
        {pkg.image ? (
          <MediaImage
            src={pkg.image}
            alt={pkg.title}
            fill
            className="transition duration-700 group-hover:scale-105"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-text-secondary">
            <Gift className="h-10 w-10 opacity-40" aria-hidden />
          </div>
        )}
        {pkg.duration ? (
          <span className="absolute left-3 top-3 z-10 inline-flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-full border border-border bg-bg-card px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-text-main">
            <Clock className="h-3.5 w-3.5 shrink-0 text-orange" aria-hidden />
            <span className="truncate">{pkg.duration}</span>
          </span>
        ) : null}
      </Link>

      <div className="flex min-w-0 flex-col p-4 sm:p-5 xl:p-6">
        <p className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-orange">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">{label}</span>
        </p>

        <Link href={href} className="mt-2">
          <Heading className="blog-card-title line-clamp-2 text-lg font-bold leading-snug text-text-main [overflow-wrap:anywhere] sm:text-xl">
            {pkg.title}
          </Heading>
        </Link>

        {pkg.summary ? (
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
            {pkg.summary}
          </p>
        ) : null}

        {pkg.distance ? (
          <p className="mt-3 flex min-w-0 items-center gap-1.5 text-xs text-text-secondary">
            <Route className="h-3.5 w-3.5 shrink-0 text-orange" aria-hidden />
            <span className="truncate">{pkg.distance}</span>
          </p>
        ) : null}

        <div className="mt-auto pt-4">
          <div className="border-t border-border pt-3">
            <p className="text-[11px] uppercase tracking-wide text-text-secondary">Starting from</p>
            {pkg.priceFrom ? (
              <p className="mt-0.5 text-lg font-bold text-orange">{formatINR(pkg.priceFrom)}</p>
            ) : (
              <p className="mt-0.5 text-sm font-semibold text-text-main">On request</p>
            )}
          </div>
          <CardCtaActions
            learnMoreHref={href}
            learnMoreLabel="Learn more"
            contextLabel={`Package: ${pkg.title}`}
            fullWidth
            responsive
            className="mt-3.5"
          />
        </div>
      </div>
    </article>
  );
}

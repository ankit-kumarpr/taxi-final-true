import Link from "next/link";
import { ChevronLeft, ChevronRight, Gift, Search } from "lucide-react";
import { PageHero } from "@/components/common/PageHero";
import { PackageCard } from "@/components/packages/PackageCard";
import { jsonLdString } from "@/lib/crm";
import { listPublishedPackages } from "@/lib/packages";
import { breadcrumbJsonLd, createMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 8;

export const metadata = createMetadata({
  title: "India Taxi Tour Packages",
  description:
    "Browse TrueWay Taxis packages for popular city breaks, road trips and airport transfers across India.",
  path: "/tour-packages",
});

const breadcrumbs = [
  { name: "Home", path: "/" },
  { name: "Tour Packages", path: "/tour-packages" },
];

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || "";

function listHref(page: number, search: string) {
  const q = new URLSearchParams();
  if (search) q.set("search", search);
  if (page > 1) q.set("page", String(page));
  const qs = q.toString();
  return qs ? `/tour-packages?${qs}` : "/tour-packages";
}

const pageLinkClass =
  "inline-flex h-10 items-center gap-1 rounded-lg border border-border bg-bg-card px-3 text-sm font-semibold text-text-main hover:text-orange";

export default async function TourPackagesPage({ searchParams }: Props) {
  const query = await searchParams;
  const search = first(query.search).trim().slice(0, 100);
  const requestedPage = Math.max(1, parseInt(first(query.page), 10) || 1);

  let result = await listPublishedPackages({ page: requestedPage, limit: PAGE_SIZE, search });
  if (!result.failed && requestedPage > result.pagination.pages) {
    result = await listPublishedPackages({ page: result.pagination.pages, limit: PAGE_SIZE, search });
  }
  const { packages, pagination, failed } = result;
  const plural = pagination.total === 1 ? "" : "s";

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbJsonLd(breadcrumbs)) }} />
      <PageHero
        title="Tour Packages"
        description="Flexible road-trip plans for city breaks, airport transfers and weekend getaways across India."
        crumbs={[{ label: "Home", href: "/" }, { label: "Tour Packages" }]}
      />
      <section className="bg-bg-main py-8 sm:py-10 md:py-14">
        <div className="container-site">
          <div className="mb-6 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-text-secondary [overflow-wrap:anywhere]">
              {failed
                ? "Packages are temporarily unavailable."
                : search
                  ? `${pagination.total} result${plural} for "${search}"`
                  : `${pagination.total} package${plural}`}
              {search ? (
                <Link href="/tour-packages" className="ml-2 font-semibold text-orange hover:underline">
                  Clear
                </Link>
              ) : null}
            </p>
            <form action="/tour-packages" method="get" role="search" className="flex w-full gap-2 sm:max-w-sm">
              <label htmlFor="package-search" className="sr-only">
                Search packages
              </label>
              <input
                id="package-search"
                name="search"
                type="search"
                key={search}
                defaultValue={search}
                maxLength={100}
                placeholder="Search packages or destinations"
                className="input-field h-11 flex-1"
              />
              <button
                type="submit"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-orange text-white transition-colors hover:bg-orange-secondary"
                aria-label="Search"
              >
                <Search className="h-4 w-4" aria-hidden />
              </button>
            </form>
          </div>

          {packages.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-bg-card px-5 py-14 text-center sm:py-20">
              <Gift className="mb-3 h-10 w-10 text-text-secondary opacity-50" aria-hidden />
              <p className="text-lg font-semibold text-text-main">
                {failed ? "Couldn't load packages" : search ? "No matching packages" : "No packages published yet"}
              </p>
              <p className="mt-2 max-w-md text-sm text-text-secondary">
                {failed
                  ? "Please try again in a little while."
                  : search
                    ? "Try a different destination or browse all packages."
                    : "New tour packages will appear here soon."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {packages.map((pkg) => (
                <PackageCard key={pkg.id || pkg.slug} pkg={pkg} />
              ))}
            </div>
          )}

          {pagination.pages > 1 ? (
            <nav aria-label="Package pages" className="mt-10 flex items-center justify-center gap-2 sm:gap-3">
              {pagination.page > 1 ? (
                <Link href={listHref(pagination.page - 1, search)} className={pageLinkClass}>
                  <ChevronLeft className="h-4 w-4" aria-hidden /> Prev
                </Link>
              ) : null}
              <span className="px-2 text-sm text-text-secondary">
                Page {pagination.page} of {pagination.pages}
              </span>
              {pagination.page < pagination.pages ? (
                <Link href={listHref(pagination.page + 1, search)} className={pageLinkClass}>
                  Next <ChevronRight className="h-4 w-4" aria-hidden />
                </Link>
              ) : null}
            </nav>
          ) : null}
        </div>
      </section>
    </>
  );
}

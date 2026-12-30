import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock, Flag, IndianRupee, MapPin, Route, XCircle } from "lucide-react";
import { BookingForm } from "@/components/booking/BookingForm";
import { FaqAccordion } from "@/components/blog/FaqAccordion";
import { MediaImage } from "@/components/common/MediaImage";
import { PackageCard } from "@/components/packages/PackageCard";
import { jsonLdString, resolveCanonical } from "@/lib/crm";
import { getPackageBySlug, listPublishedPackages, packagePath } from "@/lib/packages";
import { breadcrumbJsonLd, createMetadata, faqJsonLd } from "@/lib/seo";
import { siteConfig } from "@/lib/site";
import { formatINR } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const pkg = await getPackageBySlug(slug);
  if (!pkg) {
    return createMetadata({
      title: "Package Not Found",
      description: "The requested tour package could not be found.",
      path: `/tour-packages/${slug}`,
    });
  }

  const path = packagePath(pkg.slug);
  const title = pkg.metaTitle || pkg.title;
  const base = createMetadata({
    title,
    description: pkg.metaDescription,
    path,
    image: pkg.image || undefined,
  });
  const url = resolveCanonical(pkg.canonical, path);

  return {
    ...base,
    title: pkg.metaTitle ? { absolute: pkg.metaTitle } : title,
    ...(pkg.metaKeywords.length ? { keywords: pkg.metaKeywords } : {}),
    alternates: { canonical: url },
    openGraph: { ...base.openGraph, url },
  };
}

function ListCard({ title, items, included }: { title: string; items: string[]; included: boolean }) {
  const Icon = included ? CheckCircle2 : XCircle;
  return (
    <section className="min-w-0 rounded-xl border border-border bg-bg-card p-4 sm:rounded-2xl sm:p-5">
      <h2 className="text-lg font-bold text-text-main">{title}</h2>
      <ul className="mt-3 space-y-3 sm:mt-4">
        {items.map((item, index) => (
          <li key={`${index}-${item}`} className="flex items-start gap-2.5 text-sm leading-6 text-text-secondary">
            <Icon
              className={`mt-1 h-4 w-4 shrink-0 ${included ? "text-emerald-600" : "text-orange"}`}
              aria-hidden
            />
            <span className="min-w-0 [overflow-wrap:anywhere]">{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function PackageDetailPage({ params }: Props) {
  const { slug } = await params;
  const [pkg, latest] = await Promise.all([
    getPackageBySlug(slug),
    listPublishedPackages({ page: 1, limit: 3 }),
  ]);
  if (!pkg) notFound();

  const path = packagePath(pkg.slug);
  const related = latest.packages.filter((p) => p.slug !== pkg.slug).slice(0, 2);
  const breadcrumbs = [
    { name: "Home", path: "/" },
    { name: "Tour Packages", path: "/tour-packages" },
    { name: pkg.title, path },
  ];
  const images = [pkg.image, ...pkg.gallery].filter(Boolean);
  const tripJsonLd = {
    "@context": "https://schema.org",
    "@type": "TouristTrip",
    name: pkg.title,
    description: pkg.metaDescription,
    url: resolveCanonical(pkg.canonical, path),
    ...(images.length ? { image: images } : {}),
    ...(pkg.destinations.length
      ? {
          itinerary: {
            "@type": "ItemList",
            itemListElement: pkg.destinations.map((name, i) => ({
              "@type": "ListItem",
              position: i + 1,
              item: { "@type": "TouristDestination", name },
            })),
          },
        }
      : {}),
    ...(pkg.priceFrom
      ? { offers: { "@type": "Offer", price: pkg.priceFrom, priceCurrency: "INR" } }
      : {}),
    provider: { "@type": "TravelAgency", name: siteConfig.name },
  };

  const facts = [
    { label: "From", value: pkg.fromLocation, Icon: MapPin },
    { label: "To", value: pkg.toLocation, Icon: Flag },
    { label: "Duration", value: pkg.duration, Icon: Clock },
    { label: "Distance", value: pkg.distance, Icon: Route },
  ].filter((f) => f.value);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbJsonLd(breadcrumbs)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(tripJsonLd) }} />
      {pkg.faqs.length ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(faqJsonLd(pkg.faqs)) }} />
      ) : null}

      <header className="border-b border-border bg-gradient-to-b from-[#eaf2ff] to-[#f4f7fb] pt-24 pb-6 sm:pt-28 sm:pb-8 md:pt-32 md:pb-10">
        <div className="container-site">
          <Link
            href="/tour-packages"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-orange hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> All packages
          </Link>
          <h1 className="mt-3 max-w-4xl text-2xl font-bold leading-tight tracking-tight text-text-main [overflow-wrap:anywhere] sm:text-3xl lg:text-4xl">
            {pkg.title}
          </h1>
          {pkg.summary ? (
            <p className="mt-3 max-w-3xl text-sm leading-6 text-text-secondary [overflow-wrap:anywhere] sm:text-base sm:leading-7">
              {pkg.summary}
            </p>
          ) : null}
        </div>
      </header>

      <div className="bg-bg-main py-6 sm:py-10 md:py-12">
        <div className="container-site">
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-10">
            <article className="min-w-0 space-y-5 sm:space-y-6">
              {pkg.image ? (
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-border bg-bg-secondary shadow-sm sm:aspect-[16/9] sm:rounded-2xl">
                  <MediaImage src={pkg.image} alt={pkg.title} fill priority />
                </div>
              ) : null}

              {facts.length ? (
                <dl className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                  {facts.map(({ label, value, Icon }) => (
                    <div key={label} className="min-w-0 rounded-xl border border-border bg-bg-card p-3 sm:p-4">
                      <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
                        <Icon className="h-3.5 w-3.5 shrink-0 text-orange" aria-hidden />
                        {label}
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-text-main [overflow-wrap:anywhere]">{value}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}

              <div className="flex items-start gap-3 rounded-xl border border-orange/30 bg-orange/10 p-4 text-sm leading-6 text-text-secondary">
                <IndianRupee className="mt-1 h-4 w-4 shrink-0 text-orange" aria-hidden />
                <p className="min-w-0">
                  <strong className="text-orange">
                    {pkg.priceFrom ? `Package price from ${formatINR(pkg.priceFrom)}.` : "Price on request."}
                  </strong>{" "}
                  Contact us to confirm pricing for your dates, group size and vehicle choice.
                </p>
              </div>

              {pkg.destinations.length ? (
                <section className="rounded-xl border border-border bg-bg-card p-4 sm:rounded-2xl sm:p-5">
                  <h2 className="text-lg font-bold text-text-main">Places covered</h2>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {pkg.destinations.map((place, index) => (
                      <li
                        key={`${index}-${place}`}
                        className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-bg-secondary px-3 py-1.5 text-xs font-medium text-text-main sm:text-sm"
                      >
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-orange" aria-hidden />
                        <span className="min-w-0 [overflow-wrap:anywhere]">{place}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <div className="min-w-0 overflow-x-clip rounded-xl border border-border bg-bg-card p-4 shadow-sm sm:rounded-2xl sm:p-6 md:p-8">
                {pkg.contentHtml ? (
                  <div
                    className="blog-content blog-article"
                    dangerouslySetInnerHTML={{ __html: pkg.contentHtml }}
                  />
                ) : (
                  <p className="text-text-secondary">No content available.</p>
                )}
              </div>

              {pkg.includes.length || pkg.excludes.length ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {pkg.includes.length ? <ListCard title="Included" items={pkg.includes} included /> : null}
                  {pkg.excludes.length ? <ListCard title="Not included" items={pkg.excludes} included={false} /> : null}
                </div>
              ) : null}

              {pkg.gallery.length ? (
                <section>
                  <h2 className="mb-3 text-lg font-bold text-text-main sm:text-xl">Gallery</h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {pkg.gallery.map((src, index) => (
                      <a
                        key={`${index}-${src}`}
                        href={src}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="relative block aspect-[4/3] overflow-hidden rounded-xl border border-border bg-bg-secondary"
                      >
                        <MediaImage
                          src={src}
                          alt={`${pkg.title} photo ${index + 1}`}
                          fill
                          className="transition-transform duration-500 hover:scale-105"
                        />
                      </a>
                    ))}
                  </div>
                </section>
              ) : null}

              {pkg.faqs.length ? <FaqAccordion items={pkg.faqs} /> : null}

              <div className="border-t border-border pt-5">
                <Link
                  href="/tour-packages"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-orange hover:underline"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden /> Back to all packages
                </Link>
              </div>
            </article>

            <aside aria-label="Request a package quote" className="min-w-0 lg:sticky lg:top-28">
              <BookingForm compact contextLabel={`Package: ${pkg.title}`} />
            </aside>
          </div>

          {related.length ? (
            <section className="mt-10 border-t border-border pt-8 sm:mt-14 sm:pt-10">
              <h2 className="mb-5 text-xl font-bold text-text-main sm:mb-6 sm:text-2xl">More packages</h2>
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {related.map((item) => (
                  <PackageCard key={item.id || item.slug} pkg={item} headingLevel="h3" />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}

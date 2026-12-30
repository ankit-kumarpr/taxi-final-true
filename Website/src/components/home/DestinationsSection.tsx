import Link from "next/link";
import { PackageCard } from "@/components/packages/PackageCard";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { listPublishedPackages } from "@/lib/packages";

/** Home packages showcase (legacy DestinationsSection slot) */
export async function DestinationsSection() {
  const { packages } = await listPublishedPackages({ page: 1, limit: 6, revalidate: 60 });

  return (
    <section className="section-pad relative overflow-hidden bg-bg-secondary">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 70% 50% at 10% 0%, rgba(225,29,46,0.18), transparent 55%), radial-gradient(ellipse 50% 40% at 90% 100%, rgba(37,99,235,0.12), transparent 50%)",
        }}
      />

      <div className="container-site relative">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <SectionHeading
            eyebrow="Packages"
            title="Popular Tour Packages"
            description="Weekend getaways, city breaks and transfer packages — TrueWay Taxis ready."
          />
          <Link
            href="/tour-packages"
            className="shrink-0 text-sm font-semibold text-orange hover:underline"
          >
            View all packages →
          </Link>
        </div>

        {packages.length === 0 ? (
          <p className="mt-10 text-center text-sm text-text-secondary">
            New tour packages will appear here soon.
          </p>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-5 sm:mt-10 lg:grid-cols-2">
            {packages.map((pkg, i) => (
              <Reveal key={pkg.id || pkg.slug} delay={i * 0.05} className="h-full min-w-0">
                <PackageCard pkg={pkg} headingLevel="h3" />
              </Reveal>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

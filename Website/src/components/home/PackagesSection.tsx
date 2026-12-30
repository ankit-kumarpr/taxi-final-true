import Link from "next/link";
import { PackageCard } from "@/components/packages/PackageCard";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { listPublishedPackages } from "@/lib/packages";

export async function PackagesSection() {
  const { packages } = await listPublishedPackages({ page: 1, limit: 4, revalidate: 60 });

  return (
    <section className="section-pad bg-bg-main">
      <div className="container-site">
        <SectionHeading
          eyebrow="Packages"
          title="Popular Tour Packages"
          description="Popular weekend getaways, city breaks and transfer packages across India."
        />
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
        <div className="mt-8 text-center">
          <Link href="/tour-packages" className="btn-outline-orange">
            Browse All Packages
          </Link>
        </div>
      </div>
    </section>
  );
}

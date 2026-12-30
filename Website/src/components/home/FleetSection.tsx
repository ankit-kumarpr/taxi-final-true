import Link from "next/link";
import { VehicleCategoryCard } from "@/components/fleet/VehicleCategoryCard";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import { listPublishedVehicleCategories } from "@/lib/vehicleCategories";

export async function FleetSection() {
  const { categories } = await listPublishedVehicleCategories({ page: 1, limit: 6, revalidate: 60 });

  if (categories.length === 0) return null;

  return (
    <section className="section-pad bg-bg-main">
      <div className="container-site">
        <SectionHeading
          eyebrow="Our Fleet"
          title="Vehicle Categories"
          description="Air-conditioned sedans, SUVs and Innovas for local, airport and outstation trips. Models vary by availability."
        />

        <div className="mt-10 grid gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
          {categories.map((vehicle, i) => (
            <Reveal key={vehicle.id} delay={i * 0.05} className="h-full min-w-0">
              <VehicleCategoryCard vehicle={vehicle} headingLevel="h3" />
            </Reveal>
          ))}
        </div>

        <div className="mt-8 text-center">
          <Link href="/fleet" className="btn-outline-orange">
            View All
          </Link>
        </div>
      </div>
    </section>
  );
}

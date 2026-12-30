import { Car } from "lucide-react";
import { CardCtaActions } from "@/components/common/CardCtaActions";
import { MediaImage } from "@/components/common/MediaImage";
import type { WebsiteVehicleCategory } from "@/lib/vehicleCategories";

export function VehicleCategoryCard({
  vehicle,
  headingLevel = "h2",
}: {
  vehicle: WebsiteVehicleCategory;
  headingLevel?: "h2" | "h3";
}) {
  const Heading = headingLevel;

  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-bg-card shadow-[0_16px_40px_rgba(15,39,68,0.08)] transition duration-300 hover:shadow-[0_20px_48px_rgba(225,29,46,0.1)]">
      <div className="relative isolate aspect-[16/10] overflow-hidden bg-bg-secondary">
        {vehicle.image ? (
          <MediaImage
            src={vehicle.image}
            alt={vehicle.name}
            fill
            className="transition duration-700 group-hover:scale-105"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-text-secondary">
            <Car className="h-10 w-10 opacity-40" aria-hidden />
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-4 [overflow-wrap:anywhere] sm:p-5">
        <Heading className="text-lg font-bold leading-snug text-text-main sm:text-xl">{vehicle.name}</Heading>
        {vehicle.description ? (
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-text-secondary">
            {vehicle.description}
          </p>
        ) : null}
        <div className="mt-auto pt-4">
          <CardCtaActions contextLabel={`Vehicle: ${vehicle.name}`} fullWidth responsive />
        </div>
      </div>
    </article>
  );
}

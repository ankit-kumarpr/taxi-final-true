import {
  Briefcase,
  Car,
  Clock,
  Heart,
  IndianRupee,
  MapPinned,
  Mountain,
  Plane,
  Repeat,
  Route,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { FaqAccordion } from "@/components/blog/FaqAccordion";
import { PageHero } from "@/components/common/PageHero";
import { VehicleCategoryCard } from "@/components/fleet/VehicleCategoryCard";
import { ContactCta } from "@/components/home/ContactCta";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { jsonLdString } from "@/lib/crm";
import { listPublishedVehicleCategories } from "@/lib/vehicleCategories";
import { breadcrumbJsonLd, createMetadata, faqJsonLd } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = createMetadata({
  title: "Our Cab Fleet | Sedan, SUV & Innova Taxi",
  description:
    "Choose from TrueWay Taxis' air-conditioned sedans, SUVs and Innovas for local, airport and outstation trips from Dehradun across North India.",
  path: "/fleet",
});

const highlights = [
  {
    icon: Car,
    title: "Well-maintained cabs",
    text: "Our cars are serviced and cleaned regularly, so they stay comfortable on short city rides and long highway drives.",
  },
  {
    icon: UserCheck,
    title: "Experienced drivers",
    text: "Verified, professional drivers who know the hill roads, highways and local routes around Dehradun.",
  },
  {
    icon: MapPinned,
    title: "24-hour GPS tracking",
    text: "Every cab is GPS-tracked round the clock for a safer journey, including late-night and early-morning trips.",
  },
  {
    icon: Briefcase,
    title: "Room for extra luggage",
    text: "Cabs come with a carrier and rope, so you can bring extra bags on family trips and pilgrimages.",
  },
  {
    icon: Clock,
    title: "On-time pickup",
    text: "Your cab arrives at the scheduled time, and you get the driver details and cab number in advance.",
  },
  {
    icon: IndianRupee,
    title: "Fair, clear pricing",
    text: "We confirm the fare before your trip starts, with no hidden charges along the way.",
  },
];

const tripTypes = [
  {
    icon: Plane,
    title: "Airport transfers",
    text: "Pickups and drops for Jolly Grant Airport, with connections to Dehradun, Mussoorie, Rishikesh and Haridwar.",
  },
  {
    icon: Route,
    title: "One-way trips",
    text: "Direct rides from Dehradun to Delhi, Noida, Gurugram, Chandigarh and other cities without paying for a return.",
  },
  {
    icon: Repeat,
    title: "Round trips",
    text: "Keep the same cab and driver for the whole journey to Mussoorie, Rishikesh, Haridwar or anywhere else.",
  },
  {
    icon: Mountain,
    title: "Outstation & tours",
    text: "Multi-day trips across Uttarakhand and Himachal, including Nainital, Shimla, Manali and the Char Dham Yatra.",
  },
  {
    icon: Heart,
    title: "Weddings & events",
    text: "Cars for the couple and a fleet for guests, planned around your ceremony schedule.",
  },
  {
    icon: ShieldCheck,
    title: "Business travel",
    text: "Reliable cabs for meetings, employee transfers and corporate visits across Delhi NCR and North India.",
  },
];

const faqs = [
  {
    question: "Which cab should I choose for my trip?",
    answer:
      "A sedan suits solo travellers, couples and business trips of up to 4 passengers. An SUV is better for small families who need more space, and an Innova is the most comfortable choice for larger families and long outstation journeys.",
  },
  {
    question: "Are all the cabs air-conditioned?",
    answer: "Yes. Our sedans, SUVs and Innovas are air-conditioned for both local and outstation travel.",
  },
  {
    question: "How is the fare decided?",
    answer:
      "The fare depends on the cab category, route, travel date and pickup time. Share your trip details and our team will confirm the price before you book.",
  },
  {
    question: "Can I carry extra luggage?",
    answer:
      "Yes. Our cabs have a carrier and rope for extra luggage. Let us know how many bags you have so we can suggest the right vehicle.",
  },
  {
    question: "Do you offer cabs for larger groups?",
    answer:
      "Yes. For bigger groups we can arrange multiple cabs or a tempo traveller. Contact us with your group size for the best fare.",
  },
  {
    question: "Is the service available at night?",
    answer:
      "Yes. TrueWay Taxis runs 24/7, including holidays and festival seasons, with GPS tracking on every cab.",
  },
];

export default async function FleetPage() {
  const { categories, failed } = await listPublishedVehicleCategories({ page: 1, limit: 100 });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdString(
            breadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "Fleet", path: "/fleet" },
            ])
          ),
        }}
      />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(faqJsonLd(faqs)) }} />
      <PageHero
        title="Our Taxi Fleet"
        description="Air-conditioned sedans, SUVs and Innovas for every kind of trip, from a quick airport run to a long family holiday."
        crumbs={[{ label: "Home", href: "/" }, { label: "Fleet" }]}
      />
      <section className="section-pad bg-bg-main">
        <div className="container-site">
          <SectionHeading
            eyebrow="Cab Categories"
            title="Choose the Right Cab for Your Trip"
            description="TrueWay Taxis is a government-approved cab company based in Dehradun. Pick a vehicle that fits your group size, luggage and route, and we'll take care of the rest."
            className="mb-8 max-w-3xl"
          />
          {categories.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-bg-card px-6 py-16 text-center sm:py-20">
              <Car className="mb-3 h-10 w-10 text-text-secondary opacity-50" aria-hidden />
              <p className="text-lg font-semibold text-text-main">
                {failed ? "Couldn't load vehicle categories" : "No vehicle categories available yet"}
              </p>
              <p className="mt-2 max-w-md text-sm text-text-secondary">
                {failed ? "Please try again in a little while." : "Please check back soon or contact us for a quote."}
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {categories.map((vehicle) => (
                <VehicleCategoryCard key={vehicle.id} vehicle={vehicle} headingLevel="h3" />
              ))}
            </div>
          )}

        </div>
      </section>

      <section className="section-pad bg-bg-secondary">
        <div className="container-site">
          <SectionHeading
            eyebrow="Why Our Fleet"
            title="Comfort and Safety on Every Ride"
            description="Our fleet is ready for short city trips and long-distance journeys alike."
          />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {highlights.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl border border-border bg-bg-card p-5">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-orange/10">
                  <Icon className="h-5 w-5 text-orange" aria-hidden />
                </span>
                <h3 className="mt-3 text-base font-bold text-text-main">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section-pad bg-bg-main">
        <div className="container-site">
          <SectionHeading
            eyebrow="Where You Can Go"
            title="Cabs for Every Kind of Journey"
            description="From Dehradun we cover Delhi NCR, Haridwar, Rishikesh, Mussoorie, Nainital, Jim Corbett, Auli, Shimla, Chandigarh and destinations across India."
            className="max-w-3xl"
          />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tripTypes.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex gap-3 rounded-2xl border border-border bg-bg-card p-5">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-orange" aria-hidden />
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-text-main">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">{text}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mx-auto mt-12 max-w-3xl">
            <FaqAccordion items={faqs} />
          </div>
        </div>
      </section>

      <ContactCta />
    </>
  );
}

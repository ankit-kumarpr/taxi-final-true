import { Award, MapPinned, Star, Users } from "lucide-react";
import { siteConfig } from "@/lib/site";

const stats = [
  {
    icon: Award,
    value: siteConfig.years,
    label: "Years of Experience",
  },
  {
    icon: Users,
    value: siteConfig.travellers,
    label: "Happy Travellers",
  },
  {
    icon: Star,
    value: siteConfig.rating,
    label: "Google Rating",
  },
  {
    icon: MapPinned,
    value: "All India",
    label: "Service Coverage",
  },
];

export function AboutAchievements() {
  return (
    <section className="bg-bg-secondary py-6 md:py-8" aria-labelledby="about-achievements-heading">
      <div className="container-site">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-orange">
            Milestones
          </p>
          <h2
            id="about-achievements-heading"
            className="mt-2 text-2xl font-extrabold tracking-tight text-text-main sm:text-3xl md:text-4xl"
          >
            Our Achievements
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-text-secondary sm:text-base">
            As a government-approved taxi company from Dehradun, we have earned the trust of
            thousands of travellers with safe, punctual and affordable rides. Our experienced
            drivers, well-maintained fleet, transparent fares and 24x7 support keep customers
            coming back for local, airport and outstation journeys across India.
          </p>
        </div>

        <div className="mt-6 rounded-2xl border border-border bg-white p-3 shadow-[0_12px_40px_rgba(15,39,68,0.08)] sm:rounded-3xl sm:p-5">
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {stats.map((stat) => (
              <li
                key={stat.label}
                className="flex flex-col items-center rounded-xl border border-border bg-bg-secondary/60 px-2.5 py-4 text-center sm:px-4 sm:py-5"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-orange/10 text-orange sm:h-11 sm:w-11">
                  <stat.icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden />
                </span>
                <p className="mt-2 text-xl font-black tracking-tight text-text-main sm:mt-3 sm:text-3xl">
                  {stat.value}
                </p>
                <p className="mt-1 text-[11px] font-medium leading-snug text-text-secondary sm:text-sm">
                  {stat.label}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

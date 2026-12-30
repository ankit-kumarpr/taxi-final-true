import Image from "next/image";
import Link from "next/link";
import { BadgeCheck, HandCoins, Phone, Sparkles } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { siteConfig } from "@/lib/site";

const highlights = [
  {
    icon: BadgeCheck,
    title: "Professional & Courteous Service",
    text: "Polite drivers and clear coordination from enquiry to drop.",
  },
  {
    icon: HandCoins,
    title: "Affordable Travel Options",
    text: "Transparent quotes matched to route, vehicle and travel date.",
  },
  {
    icon: Sparkles,
    title: "Convenient Booking Experience",
    text: "Share trip details online and confirm quickly with our team.",
  },
];

export function AboutIntro() {
  return (
    <section className="section-pad !pt-6 bg-bg-main md:!pt-8">
      <div className="container-site grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
        <Reveal>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-orange">
              Why travellers choose us
            </p>
            <h2 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-text-main md:text-4xl">
              Where You&apos;re Going, We&apos;re Already There.
            </h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-text-secondary">
              Trueway Taxis Pvt. Ltd. is a government-approved taxi and transportation company based
              in Dehradun, Uttarakhand, with a branch office in New Delhi. We provide dependable
              local rides, airport transfers and outstation travel across India, along with
              specialised services for weddings, corporate travel, adventure tours and pilgrimage
              journeys.
            </p>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-text-secondary">
              Our fleet of sedans, SUVs, tempo travellers and buses is regularly serviced and driven
              by licensed, trained drivers. Our mission is to offer seamless, affordable and
              comfortable travel, and our vision is to be the leading taxi service in North India,
              known for professionalism, punctuality and customer care.
            </p>

            <ul className="mt-8 space-y-4">
              {highlights.map((item) => (
                <li key={item.title} className="flex gap-3">
                  <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue/10 text-blue">
                    <item.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-semibold text-text-main">{item.title}</p>
                    <p className="mt-0.5 text-sm text-text-secondary">{item.text}</p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href="/contact" className="btn-orange w-full sm:w-auto">
                Learn More
              </Link>
              <a
                href={`tel:${siteConfig.phoneTel}`}
                className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-text-main transition hover:text-blue"
              >
                <Phone className="h-4 w-4 text-orange" />
                {siteConfig.phoneDisplay}
              </a>
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.08}>
          <div className="relative mx-auto w-full max-w-xl overflow-hidden rounded-[1.75rem] border border-border bg-bg-secondary shadow-[0_20px_50px_rgba(15,39,68,0.1)] lg:mx-0 lg:max-w-none">
            <div className="relative aspect-[4/3] sm:aspect-[16/11]">
              <Image
                src="/images/hero-yellow-taxi.jpg"
                alt="TrueWay Taxis ready for your journey"
                fill
                sizes="(max-width:1024px) 100vw, 520px"
                className="object-cover object-[center_40%]"
                priority
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0f2744]/25 via-transparent to-transparent" />
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

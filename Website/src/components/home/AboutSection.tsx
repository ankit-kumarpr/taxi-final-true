"use client";

import Link from "next/link";
import { Award, MapPinned, ShieldCheck, Star, Users } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { ExperienceCounter } from "@/components/home/ExperienceCounter";
import { siteConfig } from "@/lib/site";

const yearsValue = Number.parseInt(String(siteConfig.years).replace(/\D/g, ""), 10) || 15;

const highlights = [
  {
    icon: ShieldCheck,
    title: "Safe journeys",
    text: "Licensed, trained drivers, regularly serviced cabs and 24-hour GPS tracking keep you safe on city roads, hills and highways.",
  },
  {
    icon: MapPinned,
    title: "Pan-India routes",
    text: "Local rides, Jolly Grant Airport transfers and outstation trips to Delhi NCR, Uttarakhand, Himachal and across India.",
  },
  {
    icon: Star,
    title: "Trusted service",
    text: `Rated ${siteConfig.rating} on Google, with transparent fares, no hidden charges and 24x7 support from booking to drop.`,
  },
];

export function AboutSection() {
  return (
    <section className="relative overflow-hidden border-y border-border bg-bg-secondary">
      <div
        className="pointer-events-none absolute -left-20 top-0 h-52 w-52 rounded-full bg-blue/12 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-16 bottom-0 h-44 w-44 rounded-full bg-orange/10 blur-3xl"
        aria-hidden
      />

      <div className="container-site relative section-pad !py-10 sm:!py-14 lg:!py-16">
        <Reveal>
          <div className="mx-auto max-w-3xl text-center lg:mx-0 lg:max-w-none lg:text-left">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-orange sm:text-xs">
              About Us
            </p>
            <h2 className="mt-2 text-[1.65rem] font-extrabold leading-tight tracking-tight text-text-main sm:text-3xl lg:text-4xl">
              Driving trust across India for{" "}
              <span className="text-orange">{siteConfig.years} years</span>
            </h2>
            <p className="mx-auto mt-3 max-w-3xl text-sm leading-relaxed text-text-secondary sm:text-base lg:mx-0">
              Trueway Taxis Pvt. Ltd. is a government-approved taxi company based in Dehradun,
              Uttarakhand. We offer reliable, comfortable and affordable travel for local rides,
              outstation trips and airport transfers. With well-maintained sedans, SUVs and tempo
              travellers, professional drivers and fares with no hidden charges, we make every
              business or leisure journey smooth and hassle-free.
            </p>
          </div>
        </Reveal>

        <Reveal delay={0.06}>
          <div className="mt-7 overflow-hidden rounded-2xl border border-border bg-bg-card shadow-[0_12px_40px_rgba(15,39,68,0.08)] sm:mt-9">
            <div className="grid lg:grid-cols-[0.95fr_1.05fr]">
              <div className="relative flex flex-col items-center justify-center gap-2 overflow-hidden bg-gradient-to-br from-[#EAF2FF] via-white to-[#FFF5F5] px-5 py-8 text-center sm:py-10 lg:items-start lg:px-8 lg:text-left">
                <div className="inline-flex items-center gap-2 rounded-full border border-border bg-white/90 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-text-main shadow-sm">
                  <Award className="h-3.5 w-3.5 text-orange" />
                  Experience
                </div>
                <ExperienceCounter
                  value={yearsValue}
                  suffix="+"
                  tone="light"
                  className="mt-2 text-6xl font-black leading-none tracking-tight text-text-main sm:text-7xl lg:text-8xl"
                />
                <p className="text-base font-semibold text-text-main sm:text-lg">
                  Years of cab experience
                </p>
                <p className="max-w-md text-xs leading-relaxed text-text-secondary sm:text-sm">
                  Serving families, tourists, pilgrims and corporate travellers with on-time
                  pickups and transparent fares. From daily commutes and weddings to adventure
                  tours and Char Dham Yatra, we handle every ride with care and professionalism.
                </p>
              </div>

              <div className="border-t border-border px-4 py-5 sm:px-6 sm:py-7 lg:border-l lg:border-t-0">
                <ul className="space-y-4">
                  {highlights.map((item) => (
                    <li key={item.title} className="flex gap-3">
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-bg-secondary">
                        <item.icon className="h-4 w-4 text-orange" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-text-main">{item.title}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-text-secondary sm:text-sm">
                          {item.text}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Link href="/about" className="btn-orange w-full sm:w-auto">
                    Know more about us
                  </Link>
                  <a
                    href={`tel:${siteConfig.phoneTel}`}
                    className="inline-flex w-full items-center justify-center rounded-lg border border-border bg-white px-4 py-2.5 text-sm font-semibold text-text-main transition hover:border-blue hover:text-blue sm:w-auto"
                  >
                    Call {siteConfig.phoneDisplay}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.1}>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-5 sm:grid-cols-4 sm:gap-3">
            {[
              { label: "Years", value: siteConfig.years, icon: Award },
              { label: "Happy travellers", value: siteConfig.travellers, icon: Users },
              { label: "Google rating", value: siteConfig.rating, icon: Star },
              { label: "Service area", value: "All India", icon: MapPinned },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-border bg-bg-card px-3 py-3.5 text-center shadow-[0_6px_20px_rgba(15,39,68,0.05)] sm:px-4 sm:py-4"
              >
                <stat.icon className="mx-auto h-4 w-4 text-orange" />
                <p className="mt-2 text-lg font-extrabold tracking-tight text-text-main sm:text-xl">
                  {stat.value}
                </p>
                <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-text-secondary sm:text-[11px]">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

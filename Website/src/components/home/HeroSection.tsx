"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { useReducedMotionSafe } from "@/lib/useReducedMotionSafe";
import { Car, Clock, IndianRupee, ShieldCheck, Star } from "lucide-react";
import { BookingForm } from "@/components/booking/BookingForm";

const HERO_TAXI = "/images/hero-yellow-taxi.jpg";

const features = [
  { icon: ShieldCheck, title: "Verified Drivers", subtitle: "100% Safety" },
  { icon: IndianRupee, title: "Fixed Fare", subtitle: "No Hidden Charges" },
  { icon: Clock, title: "24/7 Support", subtitle: "Always Available" },
  { icon: Car, title: "Clean & Comfy", subtitle: "Well Maintained" },
];

const ratingBadges = [
  {
    name: "App Store",
    icon: "/images/tripadvisor-icon.webp",
    reviews: "Coming Soon",
    showStars: false,
  },
  {
    name: "Google",
    icon: "/images/google-icon.webp",
    reviews: "2K+ reviews",
    showStars: true,
  },
  {
    name: "Play Store",
    icon: "/images/playstore-icon.webp",
    reviews: "Coming Soon",
    showStars: false,
  },
];

function RatingStars() {
  return (
    <span className="inline-flex items-center gap-0.5 text-[#f5a623]" aria-hidden>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} className="h-2.5 w-2.5 fill-current sm:h-3 sm:w-3" />
      ))}
    </span>
  );
}

export function HeroSection() {
  const reduce = useReducedMotionSafe();

  return (
    <section className="relative min-h-[100svh] overflow-hidden bg-[#f4f7fb] pt-16 md:pt-[72px]">
      <Image
        src={HERO_TAXI}
        alt="TrueWay Taxis cab service across India"
        fill
        priority
        quality={90}
        sizes="100vw"
        className="object-cover object-[78%_42%] lg:object-[68%_38%]"
      />
      {/* Strong left wash so copy stays readable over busy taxi art */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#f4f7fb] from-0% via-[#f4f7fb]/95 via-[38%] to-transparent to-[72%]" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#eef3fa]/90 via-transparent to-[#f4f7fb]/45 lg:to-[#f4f7fb]/25" />
      <div className="pointer-events-none absolute inset-y-0 left-0 w-[min(100%,42rem)] bg-gradient-to-r from-[#f4f7fb]/70 to-transparent max-lg:w-full" />

      <div className="container-site relative grid items-start gap-8 py-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12 lg:py-16">
        {/* Mobile: form first · Desktop: content left, form right */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduce ? { duration: 0 } : { duration: 0.55, ease: "easeOut" }}
          className="order-2 lg:order-1"
        >
          <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight text-[#0f2744] [text-shadow:0_1px_0_rgba(255,255,255,0.7)] sm:text-5xl lg:-mt-2.5 lg:text-6xl">
            BOOK YOUR TAXI
            <span className="mt-1 block text-blue">ANYWHERE IN</span>
            <span className="mt-1 block text-orange">INDIA</span>
          </h1>

          <p className="mt-5 max-w-xl rounded-xl bg-[#f4f7fb]/85 px-3 py-2 text-base font-medium text-[#1e3a5f] backdrop-blur-[2px] md:text-lg md:leading-7">
            Safe, reliable & comfortable journeys for local, outstation and airport travel — all over India.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {features.map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-border bg-white/95 p-3 shadow-sm backdrop-blur-sm transition hover:border-blue/40"
              >
                <item.icon className="h-5 w-5 text-orange" />
                <p className="mt-2 text-sm font-semibold text-text-main">{item.title}</p>
                <p className="text-[11px] text-text-secondary">{item.subtitle}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex w-full max-w-xl flex-nowrap items-center justify-between gap-1.5 rounded-full bg-white px-2.5 py-2.5 shadow-[0_8px_24px_rgba(15,39,68,0.12)] sm:gap-4 sm:px-5 sm:py-3.5">
            {ratingBadges.map((badge) => (
              <div key={badge.name} className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5">
                <Image
                  src={badge.icon}
                  alt=""
                  width={36}
                  height={36}
                  className="h-6 w-6 shrink-0 object-contain sm:h-9 sm:w-9"
                />
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-[10px] font-bold text-[#0f2744] sm:text-sm">{badge.name}</p>
                  {badge.showStars ? <RatingStars /> : null}
                  <p className="truncate text-[8px] text-[#334155] sm:text-[11px]">
                    {badge.showStars ? `(${badge.reviews})` : badge.reviews}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduce ? { duration: 0 } : { duration: 0.55, delay: 0.12, ease: "easeOut" }}
          className="order-1 w-full max-w-xl lg:order-2 lg:ml-auto"
        >
          <BookingForm compact />
        </motion.div>
      </div>
    </section>
  );
}

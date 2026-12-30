import Link from "next/link";
import { Phone } from "lucide-react";
import { siteConfig } from "@/lib/site";

export function ContactCta() {
  return (
    <section className="section-pad !pt-4 bg-bg-main md:!pt-5">
      <div className="container-site">
        <div className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-white via-[#eaf2ff] to-[#fff5f5] px-6 py-12 text-center shadow-[0_12px_40px_rgba(15,39,68,0.08)] md:px-12">
          <div className="pointer-events-none absolute -left-10 top-0 h-40 w-40 rounded-full bg-blue/15 blur-3xl" />
          <div className="pointer-events-none absolute -right-10 bottom-0 h-40 w-40 rounded-full bg-orange/10 blur-3xl" />
          <h2 className="text-3xl font-bold text-text-main md:text-4xl">
            Ready to Book TrueWay Taxis?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-text-secondary">
            Share your journey details and our team will help you choose the right cab for travel
            anywhere in India.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/contact" className="btn-orange min-w-[180px]">
              Contact / Booking
            </Link>
            <a href={`tel:${siteConfig.phoneTel}`} className="btn-outline-orange min-w-[180px]">
              <Phone className="h-4 w-4 text-orange" />
              {siteConfig.phoneDisplay}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

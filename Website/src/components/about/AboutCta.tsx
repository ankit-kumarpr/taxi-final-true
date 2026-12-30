import Link from "next/link";
import { Phone } from "lucide-react";
import { siteConfig } from "@/lib/site";

export function AboutCta() {
  return (
    <section className="section-pad bg-bg-secondary">
      <div className="container-site">
        <div className="relative overflow-hidden rounded-[1.75rem] border border-border bg-gradient-to-br from-white via-[#eaf2ff] to-[#fff5f5] px-6 py-12 text-center shadow-[0_16px_44px_rgba(15,39,68,0.08)] md:px-12">
          <div
            aria-hidden
            className="pointer-events-none absolute -left-10 top-0 h-40 w-40 rounded-full bg-blue/15 blur-3xl"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -right-10 bottom-0 h-40 w-40 rounded-full bg-orange/10 blur-3xl"
          />
          <h2 className="relative text-3xl font-extrabold tracking-tight text-text-main md:text-4xl">
            Your Next Journey Starts With TrueWay Taxis.
          </h2>
          <p className="relative mx-auto mt-3 max-w-xl text-text-secondary">
            Whether it&apos;s a local ride, airport transfer or an outstation trip, we&apos;re here
            to help make your journey convenient.
          </p>
          <div className="relative mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/" className="btn-orange min-w-[180px]">
              Book Your Ride
            </Link>
            <Link href="/contact" className="btn-outline-orange min-w-[180px]">
              Contact Us
            </Link>
          </div>
          <a
            href={`tel:${siteConfig.phoneTel}`}
            className="relative mt-5 inline-flex items-center gap-2 text-sm font-semibold text-text-main transition hover:text-blue"
          >
            <Phone className="h-4 w-4 text-orange" />
            {siteConfig.phoneDisplay}
          </a>
        </div>
      </div>
    </section>
  );
}

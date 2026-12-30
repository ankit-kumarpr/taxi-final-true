import { Mail, MapPin, Phone } from "lucide-react";
import { ContactForm } from "@/components/contact/ContactForm";
import { PageHero } from "@/components/common/PageHero";
import { breadcrumbJsonLd, createMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site";

export const metadata = createMetadata({
  title: "Contact & Request a Taxi Quote",
  description:
    "Contact TrueWay Taxis to request a quote for local, airport and outstation travel across India.",
  path: "/contact",
});

const breadcrumbs = [
  { name: "Home", path: "/" },
  { name: "Contact", path: "/contact" },
];

const mapEmbedSrc =
  "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3443.7522588896477!2d78.05055647469618!3d30.32956387478074!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3909294174d7231d%3A0xedfb39e212fcb04a!2sTrueway%20Taxis%20Pvt.%20Ltd.!5e0!3m2!1sen!2sin!4v1796388680083!5m2!1sen!2sin";

export default function ContactPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd(breadcrumbs)) }}
      />
      <PageHero
        title="Contact & Booking Enquiry"
        description="Ask about a route, vehicle or travel date and plan your journey with our team."
        crumbs={[{ label: "Home", href: "/" }, { label: "Contact" }]}
      />

      <section className="section-pad bg-bg-main">
        <div className="container-site space-y-10">
          <div className="grid gap-10 lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-x-8 lg:gap-y-6">
            {/* 1. Map */}
            <div className="mx-auto w-full min-w-0 max-w-2xl lg:row-span-2 lg:grid lg:max-w-none lg:grid-rows-subgrid">
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-orange">Find us</p>
                <h2 className="mt-2 text-2xl font-bold text-text-main md:text-3xl">Service coverage map</h2>
                <p className="mt-3 text-text-secondary">
                  Visit our office in Karanpur, Dehradun.
                </p>
              </div>
              <div className="relative mt-6 h-64 overflow-hidden rounded-2xl border border-border bg-bg-card shadow-sm sm:h-80 md:h-[450px] lg:mt-0 lg:h-auto">
                <iframe
                  title="Trueway Taxis Pvt. Ltd. location map"
                  src={mapEmbedSrc}
                  className="absolute inset-0 h-full w-full border-0"
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              </div>
            </div>

            {/* 2. Form */}
            <div className="mx-auto w-full min-w-0 max-w-2xl lg:row-span-2 lg:grid lg:max-w-none lg:grid-rows-subgrid">
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-orange">Get in touch</p>
                <h2 className="mt-2 text-2xl font-bold text-text-main md:text-3xl">Send a message</h2>
                <p className="mt-3 text-text-secondary">
                  Share your travel details and our team will get back with availability and pricing.
                </p>
              </div>
              <div className="mt-6 lg:mt-0">
                <ContactForm />
              </div>
            </div>
          </div>

          {/* 3. Address, Phone, Email */}
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-orange">Contact details</p>
            <h2 className="mt-2 text-2xl font-bold text-text-main md:text-3xl">Reach us directly</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="flex items-start gap-4 rounded-xl border border-border bg-bg-card p-5">
                <MapPin className="mt-0.5 h-6 w-6 shrink-0 text-orange" aria-hidden />
                <span>
                  <span className="block text-sm text-text-secondary">Address</span>
                  <span className="font-semibold leading-snug text-text-main">
                    {siteConfig.address}
                  </span>
                </span>
              </div>
              <a
                href={`tel:${siteConfig.phoneTel}`}
                className="flex items-start gap-4 rounded-xl border border-border bg-bg-card p-5 transition-colors hover:border-orange"
              >
                <Phone className="mt-0.5 h-6 w-6 shrink-0 text-orange" aria-hidden />
                <span>
                  <span className="block text-sm text-text-secondary">Phone</span>
                  <span className="font-semibold text-text-main">{siteConfig.phoneDisplay}</span>
                </span>
              </a>
              <a
                href={`mailto:${siteConfig.email}`}
                className="flex items-start gap-4 rounded-xl border border-border bg-bg-card p-5 transition-colors hover:border-orange"
              >
                <Mail className="mt-0.5 h-6 w-6 shrink-0 text-orange" aria-hidden />
                <span>
                  <span className="block text-sm text-text-secondary">Email</span>
                  <span className="font-semibold text-text-main">{siteConfig.email}</span>
                </span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

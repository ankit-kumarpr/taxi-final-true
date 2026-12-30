import Link from "next/link";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { FacebookIcon, InstagramIcon, LinkedInIcon, TwitterIcon, YoutubeIcon } from "@/components/common/SocialIcons";
import { siteConfig } from "@/lib/site";

export function BlogGetInTouch() {
  const whatsappUrl = `https://wa.me/${siteConfig.whatsapp}?text=${encodeURIComponent(
    "Hi TrueWay Taxis, I need help with a booking."
  )}`;

  return (
    <aside className="w-full rounded-xl border border-border bg-bg-card p-4 sm:rounded-2xl sm:p-5">
      <p className="text-xs font-semibold uppercase tracking-widest text-orange">Get in touch</p>
      <h2 className="mt-2 text-xl font-bold text-text-main">Plan your journey</h2>
      <p className="mt-2 text-sm leading-6 text-text-secondary">
        Call, message or email us for local, airport and outstation taxi quotes.
      </p>

      <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-1">
        <a
          href={`tel:${siteConfig.phoneTel}`}
          className="flex items-center gap-3 rounded-xl border border-border bg-[#eef3fa] p-3.5 transition-colors hover:border-orange"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-orange/15 text-orange">
            <Phone className="h-4 w-4" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block text-xs text-text-secondary">Phone</span>
            <span className="text-sm font-semibold text-text-main">{siteConfig.phoneDisplay}</span>
          </span>
        </a>

        <a
          href={`mailto:${siteConfig.email}`}
          className="flex items-center gap-3 rounded-xl border border-border bg-[#eef3fa] p-3.5 transition-colors hover:border-orange"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-orange/15 text-orange">
            <Mail className="h-4 w-4" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block text-xs text-text-secondary">Email</span>
            <span className="text-sm font-semibold text-text-main break-all">{siteConfig.email}</span>
          </span>
        </a>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 rounded-xl border border-border bg-[#eef3fa] p-3.5 transition-colors hover:border-orange"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-orange/15 text-orange">
            <MessageCircle className="h-4 w-4" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block text-xs text-text-secondary">WhatsApp</span>
            <span className="text-sm font-semibold text-text-main">{siteConfig.phoneDisplay}</span>
          </span>
        </a>
      </div>

      <div className="mt-5 border-t border-border pt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Social</p>
        <div className="mt-3 flex flex-nowrap items-center gap-2">
          <a
            href={siteConfig.social.facebook}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Facebook"
            className="flex aspect-square w-10 min-w-0 items-center justify-center rounded-lg border border-border text-text-secondary transition-colors hover:border-orange hover:text-orange"
          >
            <FacebookIcon className="h-4 w-4" />
          </a>
          <a
            href={siteConfig.social.instagram}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram"
            className="flex aspect-square w-10 min-w-0 items-center justify-center rounded-lg border border-border text-text-secondary transition-colors hover:border-orange hover:text-orange"
          >
            <InstagramIcon className="h-4 w-4" />
          </a>
          <a
            href={siteConfig.social.youtube}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="YouTube"
            className="flex aspect-square w-10 min-w-0 items-center justify-center rounded-lg border border-border text-text-secondary transition-colors hover:border-orange hover:text-orange"
          >
            <YoutubeIcon className="h-4 w-4" />
          </a>
          <a
            href={siteConfig.social.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="LinkedIn"
            className="flex aspect-square w-10 min-w-0 items-center justify-center rounded-lg border border-border text-text-secondary transition-colors hover:border-orange hover:text-orange"
          >
            <LinkedInIcon className="h-4 w-4" />
          </a>
          <a
            href={siteConfig.social.twitter}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Twitter (X)"
            className="flex aspect-square w-10 min-w-0 items-center justify-center rounded-lg border border-border text-text-secondary transition-colors hover:border-orange hover:text-orange"
          >
            <TwitterIcon className="h-4 w-4" />
          </a>
        </div>
      </div>

      <Link href="/contact" className="btn-orange mt-5 inline-flex w-full justify-center">
        Request a quote
      </Link>
    </aside>
  );
}

import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { BrandLogo } from "@/components/common/BrandLogo";
import {
  FacebookIcon,
  InstagramIcon,
  LinkedInIcon,
  TwitterIcon,
  WhatsAppIcon,
  YoutubeIcon,
} from "@/components/common/SocialIcons";
import { footerLinks } from "@/data/navigation";
import { siteConfig } from "@/lib/site";

const socialLinks = [
  {
    label: "Facebook",
    href: siteConfig.social.facebook,
    icon: FacebookIcon,
    className: "border-[#1877F2] bg-[#1877F2] text-white hover:brightness-110",
  },
  {
    label: "Instagram",
    href: siteConfig.social.instagram,
    icon: InstagramIcon,
    className:
      "border-transparent bg-gradient-to-br from-[#f58529] via-[#dd2a7b] to-[#8134af] text-white hover:brightness-110",
  },
  {
    label: "YouTube",
    href: siteConfig.social.youtube,
    icon: YoutubeIcon,
    className: "border-[#FF0000] bg-[#FF0000] text-white hover:brightness-110",
  },
  {
    label: "LinkedIn",
    href: siteConfig.social.linkedin,
    icon: LinkedInIcon,
    className: "border-[#0A66C2] bg-[#0A66C2] text-white hover:brightness-110",
  },
  {
    label: "Twitter (X)",
    href: siteConfig.social.twitter,
    icon: TwitterIcon,
    className: "border-black bg-black text-white hover:bg-[#222222]",
  },
  {
    label: "WhatsApp",
    href: `https://wa.me/${siteConfig.whatsapp}?text=${encodeURIComponent(
      "Hi TrueWay Taxis, I want to enquire about a cab booking."
    )}`,
    icon: WhatsAppIcon,
    className: "border-[#25D366] bg-[#25D366] text-white hover:brightness-110",
  },
] as const;

export function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-[#d7e3f4] bg-white text-[#0f2744]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(37,99,235,0.06),transparent_50%),radial-gradient(ellipse_at_bottom_right,rgba(225,29,46,0.06),transparent_45%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#2563eb] via-[#e11d2e] to-[#2563eb]"
      />

      <div className="container-site relative grid gap-10 py-12 md:grid-cols-2 md:py-14 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.8fr)_minmax(0,0.9fr)_minmax(0,1.15fr)] lg:gap-8">
        <div className="min-w-0">
          <BrandLogo imageClassName="h-16 sm:h-20" />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#475d78]">
            Safe, reliable & comfortable cab service across India — local, airport, outstation
            and tour rides in major cities.
          </p>

          <div className="mt-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5a6f8a]">
              Follow us
            </p>
            <div className="mt-3 flex flex-nowrap items-center gap-2">
              {socialLinks.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={item.label}
                  title={item.label}
                  className={`inline-flex aspect-square w-10 min-w-0 items-center justify-center rounded-full border shadow-sm transition hover:scale-105 ${item.className}`}
                >
                  <item.icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 md:contents">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#0f2744]">Explore</h3>
            <ul className="mt-4 space-y-2.5">
              {footerLinks.explore.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-[#475d78] transition hover:text-orange"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#0f2744]">Company</h3>
            <ul className="mt-4 space-y-2.5">
              {footerLinks.company.map((link) => (
                <li key={link.href}>
                  {link.href.endsWith(".xml") ? (
                    <a href={link.href} className="text-sm text-[#475d78] transition hover:text-orange">
                      {link.label}
                    </a>
                  ) : (
                    <Link
                      href={link.href}
                      className="text-sm text-[#475d78] transition hover:text-orange"
                    >
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#0f2744]">Contact</h3>
          <ul className="mt-4 space-y-3.5">
            <li>
              <a
                href={`tel:${siteConfig.phoneTel}`}
                className="flex items-start gap-3 text-sm text-[#475d78] transition hover:text-orange"
              >
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-orange" aria-hidden />
                <span>{siteConfig.phoneDisplay}</span>
              </a>
            </li>
            <li>
              <a
                href={`mailto:${siteConfig.email}`}
                className="flex items-start gap-3 text-sm text-[#475d78] transition hover:text-orange"
              >
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-orange" aria-hidden />
                <span className="break-all">{siteConfig.email}</span>
              </a>
            </li>
            <li className="flex items-start gap-3 text-sm text-[#475d78]">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-orange" aria-hidden />
              <span className="min-w-0 leading-relaxed">{siteConfig.address}</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="relative border-t border-[#d7e3f4] bg-[#eef3fa]">
        <div className="container-site flex flex-col items-center justify-center gap-1.5 py-4 text-center text-xs text-[#5a6f8a] sm:flex-row sm:gap-4">
          <p>
            © {new Date().getFullYear()} {siteConfig.name}. All rights reserved.
          </p>
          <p>
            Developed by <span className="font-semibold text-[#0f2744]">Grandeur Net</span>
          </p>
        </div>
      </div>
    </footer>
  );
}

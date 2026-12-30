import { AboutAchievements } from "@/components/about/AboutAchievements";
import { AboutCommitment } from "@/components/about/AboutCommitment";
import { AboutCta } from "@/components/about/AboutCta";
import { AboutHero } from "@/components/about/AboutHero";
import { AboutIntro } from "@/components/about/AboutIntro";
import { breadcrumbJsonLd, createMetadata } from "@/lib/seo";

export const metadata = createMetadata({
  title: "About Our Taxi Service",
  description:
    "Learn about TrueWay Taxis and our approach to safe, reliable cab travel across India.",
  path: "/about",
});

const breadcrumbs = [
  { name: "Home", path: "/" },
  { name: "About", path: "/about" },
];

export default function AboutPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd(breadcrumbs)) }}
      />
      <AboutHero />
      <AboutIntro />
      <AboutAchievements />
      <AboutCommitment />
      <AboutCta />
    </>
  );
}

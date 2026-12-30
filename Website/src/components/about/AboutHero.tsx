import { siteConfig } from "@/lib/site";

export function AboutHero() {
  return (
    <section className="relative overflow-hidden border-b border-border pt-22 pb-6 md:pt-26 md:pb-8">
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-br from-[#e8f0ff] via-[#f4f7fb] to-[#fff1f2]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 18% 30%, rgba(37,99,235,0.16), transparent 42%), radial-gradient(circle at 82% 20%, rgba(225,29,46,0.1), transparent 40%), linear-gradient(115deg, transparent 40%, rgba(37,99,235,0.05) 41%, transparent 42%), linear-gradient(155deg, transparent 55%, rgba(15,39,68,0.04) 56%, transparent 57%)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 top-10 h-56 w-56 rounded-full bg-blue/10 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -left-10 bottom-0 h-44 w-44 rounded-full bg-orange/10 blur-3xl"
      />

      <div className="container-site relative text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-orange">
          About Us
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-text-main sm:text-4xl lg:text-5xl">
          About <span className="text-blue">{siteConfig.name}</span>
        </h1>
        <p className="mx-auto mt-2 max-w-2xl text-base leading-relaxed text-text-secondary md:text-lg">
          Your Trusted Travel Partner for Local, Airport &amp; Outstation Journeys Across India.
        </p>
      </div>
    </section>
  );
}

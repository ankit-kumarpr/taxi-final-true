import { Clock3, HeartHandshake, ShieldCheck } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";

const commitments = [
  {
    icon: ShieldCheck,
    title: "Safety First",
    text: "Verified drivers, maintained vehicles and route-aware planning for city, hill and highway travel.",
  },
  {
    icon: HeartHandshake,
    title: "Clear Communication",
    text: "Quotes, vehicle options and pickup details confirmed before you travel — no last-minute surprises.",
  },
  {
    icon: Clock3,
    title: "On-Time Focus",
    text: "Reliable coordination for airport transfers, local rides and long outstation journeys across India.",
  },
];

export function AboutCommitment() {
  return (
    <section className="section-pad bg-bg-main">
      <div className="container-site">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-orange">
              Our promise
            </p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-text-main md:text-4xl">
              Our Commitment to Better Travel
            </h2>
            <p className="mt-3 text-base text-text-secondary">The People Behind Your Journey.</p>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-text-secondary">
              We do not publish individual staff profiles here. What we do share is the service
              standard every TrueWay Taxis journey is built on.
            </p>
          </div>
        </Reveal>

        <div className="mx-auto mt-10 grid max-w-5xl gap-5 md:grid-cols-3">
          {commitments.map((item, index) => (
            <Reveal key={item.title} delay={index * 0.06}>
              <article className="h-full rounded-2xl border border-border bg-white p-6 shadow-[0_8px_24px_rgba(15,39,68,0.06)] transition duration-300 hover:border-blue/30 md:p-5 lg:p-7">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#eaf2ff] text-blue">
                  <item.icon className="h-6 w-6" aria-hidden />
                </span>
                <h3 className="mt-5 text-lg font-bold text-text-main">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-text-secondary">{item.text}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

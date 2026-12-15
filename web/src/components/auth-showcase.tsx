import Image from "@/components/next-image";

// Real KmerHosting screens drifting slowly on a tilted plane, one after another, with a smaller
// related screen below each. Decorative only: hidden from assistive technology, never focusable.
const slides = [
  { name: "DirectAdmin", main: "/auth/panel-dark-960.webp", detail: "/auth/softaculous-960.webp" },
  { name: "Webmail", main: "/auth/webmail-960.webp", detail: "/auth/panel-apps-960.webp" },
  { name: "LXC", main: "/auth/lxc-overview-960.webp", detail: "/auth/lxc-terminal-960.webp" },
] as const;

export function AuthShowcase() {
  return (
    <div class="auth-showcase" aria-hidden="true">
      {slides.map((slide, index) => (
        <figure class={`auth-showcase__slide auth-showcase__slide--${index + 1}`}>
          <div class="auth-showcase__plane">
            <Image class="auth-showcase__main" src={slide.main} alt="" width={960} height={460} unoptimized priority={index === 0} draggable={false} />
            <Image class="auth-showcase__detail" src={slide.detail} alt="" width={960} height={460} unoptimized draggable={false} />
          </div>
          <figcaption class="auth-showcase__caption">{slide.name}</figcaption>
        </figure>
      ))}
    </div>
  );
}

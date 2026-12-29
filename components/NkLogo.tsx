import { NK_LOGO_SRC } from "@/lib/nkLogo";

/** The shield on a clear background, with a soft shadow that follows its outline. */
export default function NkLogo({
  className = "h-10 w-10",
  alt = "N.K. Enterprise",
}: {
  /** Size and spacing only. */
  className?: string;
  alt?: string;
}) {
  return (
    <img
      src={NK_LOGO_SRC}
      alt={alt}
      className={`shrink-0 object-contain drop-shadow-[0_2px_3px_rgba(15,23,42,0.22)] ${className}`}
    />
  );
}

import Image from "next/image";

const hasLogo = process.env.NEXT_PUBLIC_HAS_LOGO === "true";

/** The logo uploaded in Settings, else the bundled file, else the name. */
export function Brand({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  if (logoUrl) {
    // An uploaded file of unknown size: shown as is, without the image optimiser.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logoUrl} alt={name} className="max-h-10 max-w-37 object-contain" />;
  }
  if (hasLogo) {
    return (
      <Image src="/brand/urbanlink-logo.png" alt={name} width={1600} height={455} sizes="148px" priority className="h-auto w-37" />
    );
  }
  return <span className="font-heading text-lg leading-tight font-bold tracking-tight text-navy">{name}</span>;
}

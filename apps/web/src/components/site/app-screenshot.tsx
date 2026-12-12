import Image from 'next/image';

/** A real picture of the app, with invented data, in a riso card frame. Loaded when scrolled near. */
export function AppScreenshot({
  src,
  alt,
  width,
  height,
}: {
  readonly src: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
}) {
  return (
    <div className="bg-card border-outline shadow-card overflow-hidden rounded-[22px] border-2">
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        sizes="(min-width: 1440px) 1120px, (min-width: 640px) calc(100vw - 80px), calc(100vw - 32px)"
        loading="lazy"
        className="h-auto w-full"
      />
    </div>
  );
}

import Image from 'next/image';

/** The size every app picture is taken at: `e2e/site-screenshots.spec.ts` captures at this viewport. */
export const APP_SCREENSHOT_SIZE = { width: 1440, height: 900 } as const;

/** A real picture of the app, with invented data, in a riso card frame. Loaded when scrolled near. */
export function AppScreenshot({ src, alt }: { readonly src: string; readonly alt: string }) {
  return (
    <div className="bg-card border-outline shadow-card overflow-hidden rounded-[22px] border-2">
      <Image
        src={src}
        alt={alt}
        width={APP_SCREENSHOT_SIZE.width}
        height={APP_SCREENSHOT_SIZE.height}
        sizes="(min-width: 1440px) 1120px, (min-width: 640px) calc(100vw - 80px), calc(100vw - 32px)"
        loading="lazy"
        className="h-auto w-full"
      />
    </div>
  );
}

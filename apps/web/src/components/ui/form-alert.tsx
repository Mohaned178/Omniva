/** A form-level message, announced as soon as it appears. */
export function FormAlert({ children }: { readonly children: string }) {
  return (
    <p
      role="alert"
      className="border-outline bg-destructive-tint text-destructive rounded-md border-2 p-3 text-sm font-semibold"
    >
      {children}
    </p>
  );
}

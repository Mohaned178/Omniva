/**
 * One question of the FAQ: a native disclosure, so it opens by click, Enter or Space with no
 * script, and every answer stays in the page for find-in-page and screen readers.
 */
export function FaqItem({
  question,
  answer,
  defaultOpen,
}: {
  readonly question: string;
  readonly answer: string;
  readonly defaultOpen: boolean;
}) {
  return (
    <details
      open={defaultOpen}
      className="group bg-paper-raised open:bg-card border-outline shadow-row rounded-[18px] border-2 p-5.5"
    >
      <summary className="text-card-title -my-2.5 flex cursor-pointer list-none items-center justify-between gap-4 py-2.5 [&::-webkit-details-marker]:hidden">
        <span>{question}</span>
        <span aria-hidden="true" className="text-primary-text">
          <span className="group-open:hidden">+</span>
          <span className="hidden group-open:inline">{'−'}</span>
        </span>
      </summary>
      <p className="text-body text-muted-foreground mt-2.5">{answer}</p>
    </details>
  );
}

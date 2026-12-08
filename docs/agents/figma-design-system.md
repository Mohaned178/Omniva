# Figma → code rules for Omniva's web app

How to turn a Figma design (via the Figma MCP server) into code in `apps/web`. Read
`CODING_STANDARDS.md` §10 first; these rules add to it, never override it.

## 0. Which design system is current

The riso redesign is under way: parent issue #73, one sub-issue per PR (D00–D31), plan in
`docs/design/frontend-plan.md`. The design is the Figma file "Omniva — App pages"
(`HIFFQ5TbvWK6ZVQDgYDIym`); each sub-issue links its frames. ADR 0022 and its 6 December update
record the look: riso palette, Bricolage Grotesque and Plus Jakarta Sans, 2px ink outlines, white
section cards with solid ink offset shadows, paper grain, ink line icons before card titles, and the
mascot only on welcome, success and empty states.

Build only what the PR's sub-issue asks for. A Figma element the spec does not cover waits for D09.

## 1. Tokens

- **Where:** `apps/web/src/app/globals.css`, the only token file. There is no Style Dictionary, no
  JSON tokens and no `tailwind.config.*` (Tailwind v4, configured in CSS).
- **Format:** semantic CSS custom properties on `:root`, exposed to Tailwind by `@theme inline`
  as `--color-*`, `--radius-*`, `--font-*` and `--shadow-*`. Components use the Tailwind utilities
  (`bg-card`, `text-muted-foreground`, `border-outline`), **never raw hex or oklch values**, so a
  later dark theme can replace the `:root` block on its own.
- **Contrast:** every text/background pair meets WCAG 2.2 AA. On the riso branch, bright inks are
  only for fills, and text uses the ink's `-deep` shade.

```css
/* globals.css (riso branch): add a variable, then map it */
:root {
  --primary: #00838a;
  --primary-text: #006a70;
}
@theme inline {
  --color-primary: var(--primary);
  --color-primary-text: var(--primary-text);
}
```

**Mapping Figma variables:** `get_variable_defs` gives you the Figma names. Map each one to the
existing semantic token with the nearest meaning, not the nearest hex. If no token fits, add a
semantic variable and its `@theme` mapping in `globals.css` and check its contrast. Never write a
one-off arbitrary value such as `bg-[#ffb511]`.

Riso token groups (branch): paper (`background`, `paper-raised`, `card`, `muted`, `border`,
`outline`), foreground (`foreground`, `muted-foreground`, `faint-foreground`), primary teal
(`primary`, `-foreground`, `-text`, `-deep`, `-tint`; teal means "you can press this"), status
(`success`/`warning`/`destructive` plus `-tint`), and an ink per area:
`--area-<module>{,-tint,-deep}`, where module is one of `APP_MODULES` in `src/lib/modules.ts`.

## 2. Components

- **Primitives:** `apps/web/src/components/ui/`, written in the shadcn/ui style (`components.json`:
  style `new-york`, RSC, aliases `@/components/ui`, `@/lib/utils`). They are hand-written small
  files: `button`, `button-link`, `button-styles`, `card`, `badge`, `input`, `label`, `select`,
  `textarea`, `form-field`, `form-alert`, `focused-heading`.
- **Feature components:** `apps/web/src/components/<feature>/` (for example `capture/`, `costs/`,
  `key-dates/`, `site/`). Each folder keeps its views (`*-page.tsx`, `record-*.tsx`), its TanStack
  Query hooks (`*-queries.ts`) and its `use-*.ts` hooks together.
- **Routes:** `apps/web/src/app/` (App Router). Route groups are `(public)`, `(auth)` and `app/`.
  Pages stay thin and render a feature component.
- **Storybook:** none. Components are checked by Seam 3 Playwright journeys with axe
  (`apps/web/e2e/*.spec.ts`).

Patterns to follow:

```tsx
// One place defines a look; variants are a typed map or cva.
export function buttonClassName(variant: ButtonVariant, className?: string): string {
  return cn('inline-flex min-h-11 items-center rounded-md px-5 py-2', VARIANTS[variant], className);
}

// Primitives take the native element's props, merge className with cn(), and set data-slot.
export function Card({ className, ...props }: ComponentProps<'section'>) {
  return <section data-slot="card" className={cn('bg-card rounded-xl border', className)} {...props} />;
}
```

Rules:

- Reuse a `ui/` primitive before you write markup. If Figma shows a new primitive, add it to `ui/`
  in the shadcn style, using `cva` for variants (see `badge.tsx`) or a `*-styles.ts` helper when a
  look is shared across elements (see `button-styles.ts` and `field-styles.ts` on the branch).
- Inputs go through `FormField`, which ties the label, hint and error to the input with
  `aria-describedby`. Forms use React Hook Form with the shared Zod schemas from
  `@omniva/schemas`.
- Data comes from the generated client (`src/lib/api.ts`) through TanStack Query. The Next.js
  server never renders personal data (ADR 0019), so app screens are client components.

## 3. Frameworks and build

Next.js 16 (App Router; read `apps/web/AGENTS.md`, because its APIs differ from older versions),
React 19, TypeScript 6, Tailwind CSS 4 via `@tailwindcss/postcss`, `class-variance-authority`,
`clsx` + `tailwind-merge` (`cn` in `src/lib/utils.ts`), next-intl 4, React Hook Form + Zod 4,
TanStack Query 5. The repo is a pnpm monorepo; `next build` is the bundler. ESLint uses
`eslint-config-next` and Prettier, and lint runs with `--max-warnings 0`.

## 4. Assets

- Static files go in `apps/web/public/`. Today that is only the PWA icons in `public/icons/`,
  which `src/app/manifest.ts` and `layout.tsx` reference.
- No CDN, no image pipeline config, and no `next/image` in use yet. User files are previewed from
  API blobs (`components/files/file-preview.tsx`).
- Fonts load through `next/font/google`, which serves them from Omniva's own origin. Never link a
  font CDN, because no request may reach a third party. They are exposed as `--font-heading` and
  `--font-body`.
- Assets from Figma (`download_assets`) go in `public/` under a descriptive kebab-case folder.
  Strip any personal data out of example images before committing them.

## 5. Icons

- `components.json` names `lucide`, but **`lucide-react` is not installed**. Don't add an icon
  package without asking the owner.
- The riso branch draws icons inline as 24×24 stroke SVGs in a typed map
  (`components/app/nav-icons.tsx`): `stroke="currentColor"`, `strokeWidth="2"`, `fill="none"`,
  and kebab or camel names in a string-union type (`NavIconName`). Follow that pattern for new
  icons and add them to a typed map, not as loose files.
- Decorative icons get `aria-hidden`. A status is never shown by colour alone; it always has words
  and an icon (ADR 0022).

## 6. Styling

- Tailwind utility classes in JSX, merged with `cn()`. No CSS Modules and no CSS-in-JS.
- Global styles live only in `globals.css`: the `@layer base` resets, body paper texture, heading
  font, and the `:focus-visible` outline. The custom `@utility` classes (`halftone`, `lift` with a
  reduced-motion fallback) are on the riso branch.
- Responsive design is mobile-first with Tailwind breakpoints (`sm:`, `md:`, `lg:`), working from
  phone width up. On the riso branch, a left sidebar becomes a bottom bar on phones.
- Use **direction-neutral utilities only** (`ms-`/`me-`, `ps-`/`pe-`, `start-`/`end-`,
  `text-start`), never `ml-`/`pl-`/`left-`, so an Arabic (RTL) version can follow.
- Touch targets are at least 44px (`min-h-11`). Focus stays visible. Motion respects
  `prefers-reduced-motion`.

## 7. Copy and wording

- No hard-coded user-facing string. Text from a Figma frame goes in `apps/web/messages/en.json`
  under the feature's namespace and is read with `useTranslations('<namespace>')`.
- Use the product vocabulary (CODING_STANDARDS §10, `GLOSSARY.md`): "Recurring", "Costs",
  "Important dates", "Plan", "Inbox", "People", "At a glance". If a design uses another word for one
  of these, use the glossary word. A new domain term goes through `/domain-modeling` first.
- Don't implement mockup features the spec doesn't cover (for example the Money ahead chart or the
  in-app digest card). Raise them with the owner first.

## 8. Workflow for a Figma frame

1. `create_session` with the file key, then load `/figma-design-to-code`, then
   `get_design_context` and `get_screenshot`.
2. Treat the generated code as a reference only. Rebuild it from `ui/` primitives, semantic tokens
   and translation keys.
3. Map variables to tokens (§1) and icons to the inline-SVG map (§5).
4. Write or extend a Seam 3 journey in `apps/web/e2e/`, and run axe on phone and desktop widths.
5. Run `pnpm lint`, `pnpm typecheck`, `pnpm test:seam3`, then `graphify update .`.

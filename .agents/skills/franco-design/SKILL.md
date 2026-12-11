---
name: franco-design
description: "Design Franco screens from the shared component library. Use whenever asked to design, redesign, mock up, prototype or extend a Franco page, flow or public page (Claude Design canvas boards included), and when turning a design into tickets or code. Reads docs/design-system.md first, composes only catalog components and v2 tokens, and marks anything new as a proposed component instead of inventing one-off visuals."
---

# Franco design (component-library first)

## Purpose

Every Franco design and every build of a design uses one component library.
A board that invents one-off visuals turns into caller `className` and page
CSS in code. That is the debt the redesign migration
(Linear project "Franco redesign migration (Claude Design)") pays down. This
skill keeps new designs from re-creating it.

## Sources of truth

1. `docs/design-system.md`: tokens and the component catalog, with each
   component's status (live, deprecated, planned, build-only).
2. `src/components/ui/README.md`: props and the code contract.
3. The Claude Design canvas "Franco redesign": its **Component library** page
   renders the catalog under the same names (tokens with dark values, shared
   components, feature components, and a keep / build / delete board). Its
   app and public pages show the components in use, including phone and dark
   versions. Add new boards to this one canvas, never a separate project.

## Workflow

1. **Read the catalog** before drawing anything. Note the components and tokens
   the request needs.
2. **Ground the content** in the real app. Use real copy, data the API serves
   (see the gap analysis in Linear) and real curriculum content. Don't invent
   features the backend can't support without saying so.
3. **Compose.** Build each region of a board from a catalog component and tag
   it `data-component="Name"`. Use only v2 tokens: the colours, the
   Bricolage Grotesque and Inter fonts, the 12–34 px type scale, the 10, 12
   and 14 px radii and the pill radius, and the xs–xl gaps.
4. **Close gaps in this order:**
   1. Use an existing component as it is.
   2. Add a variant or prop to an existing component.
   3. Propose a new component: add a `planned` row to
      `docs/design-system.md` with its purpose and the ticket that builds it.
   4. Never create a one-off.
5. **Keep public pages static.** Use answer-first copy, real Q&A only, no
   client-only content, and keep the SEO rules in AGENTS.md and the M4
   tickets. App screens stay under `/app` (noindex).
6. **Hand off.** For each board, list the components it uses with their
   props, any new or changed components, components it makes obsolete (to
   delete), and API or data needs.

## Output contract

- Every board region maps to a catalog component.
- New components appear as `planned` rows before the design is called done.
- The hand-off says what to build, reuse and delete. Tickets follow the
  migration project's format: goal, today, change, API/data, acceptance, and
  agent notes.

## Operating rules

- The catalog beats taste. To change a look, change the component or the
  token, never one board.
- Dark theme is paint only (FRA-23). Layout is identical in both themes.
- Semantic components take no `className` or `style` (FRA-16). Only `Box`,
  `Text` and `TextInput` carry legacy hooks.
- When code changes the library, the same PR updates the catalog.
  `npm run lint:ui` fails otherwise.
- Output follows `lightweight`.

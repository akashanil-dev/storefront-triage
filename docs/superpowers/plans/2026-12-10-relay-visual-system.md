# Relay visual system implementation plan

Apply the approved [design board](../../design/relay-visual-language.svg) to the React workspace. The API and PostgreSQL remain the source for reports and counts.

- [x] Replace Radix menus and library icons with local React components. Use one select-only combobox for the storefront and three filters. Test keyboard selection, typeahead, dismissal, focus and viewport fit.
- [x] Use shared CSS color roles, self-hosted Outfit and a header theme control. Follow the system preference on first visit and remember an explicit choice. Exercise both themes on desktop and mobile.
- [x] Replace the summary cards with compact counts. Show a selected report beside the desktop queue and a dedicated detail view on phones. Preserve per-storefront drafts, visible validation and AI triage states. After submission, return to the queue with the new record selected.
- [x] Run the browser regression suite and production build. Rebuild the local frontend and check it against the existing database-backed service.

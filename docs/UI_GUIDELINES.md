# Saathi UI guidelines

These rules apply to phone, web, and Windows. Keep the existing Grok Bot-style layout, menus, and structure. UI work is a polish pass, not a redesign.

## Layout and hierarchy

- Each screen has one clear primary action. Make it stand out with size, weight, and contrast.
- Use enough whitespace that cards and lists never feel cramped.
- Use a strict 4/8 px spacing grid. Spacing, radius, elevation, and color live in design tokens.
- Align related items by proximity.
- Use progressive disclosure. Put advanced options behind Advanced or More sections, or on sub-pages.

## Color and type

- Every screen must work in grayscale first.
- Use a 60-30-10 balance: neutral surfaces, a secondary tone, and a small accent only for primary actions and selected states. Apply this in all 6 themes: dark, light, amoled, midnight, sunset, and forest.
- Use a tight type scale of about 5 sizes and 2–3 weights. Do not add one-off sizes.
- Add subtle lighting cues: soft shadows and gentle top/bottom tone shifts to separate buttons, cards, and inputs.

## Interaction and states

- Every button, toggle, input, row, and chip has default, hover, pressed, disabled, focus-visible, loading, and error states.
- Write short, action-oriented labels. Error messages must say how to fix the problem.
- Use familiar icons and placements.
- After deleting or archiving a chat, routine, memory, note, or skill, show an Undo snackbar. Destructive actions need a confirm step.
- Give instant feedback on every tap, with haptics on Android.
- Show skeleton loaders instead of blank screens.

## Responsive and accessibility

- Work mobile-first, and check widths 360, 390, 412, 768, 1024, and 1440.
- Touch targets must be at least 44×44 on phone, and never smaller than 24×24.
- Keep WCAG AA contrast in every theme.
- Support the keyboard on desktop.
- Respect reduced motion, which also tones down the character animation.

## Tokens

Use the tokens in `src/index.css`:

- Spacing: `--space-1` 4px through `--space-6` 32px
- Radius: `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-xl`
- Type: `--text-xs`, `--text-sm`, `--text-md`, `--text-lg`, `--text-xl`
- Weight: `--weight-regular`, `--weight-medium`, `--weight-bold`
- Color: `--bg`, `--panel`, `--panel-2`, `--card`, `--line`, `--text`, `--muted`, `--accent`, `--accent-ink`, `--danger`
- Elevation: `--shadow-1`, `--shadow-2`

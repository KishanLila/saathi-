# Saathi UI guidelines

These rules apply to phone, web, and Windows. Keep the existing Grok Bot-style layout, menus, and structure. UI work is a polish pass, not a redesign.

## Layout and hierarchy

- Each screen has one clear primary action. Make it stand out with size, weight, and contrast.
- Use enough whitespace that cards and lists never feel cramped.
- Use a strict 4/8 px spacing grid. Spacing, radius, elevation, and color live in design tokens.
- Pastel is the default theme. The other themes stay available.
- Align related items by proximity.
- Use progressive disclosure. Put advanced options behind Advanced or More sections, or on sub-pages.

## Color and type

- Every screen must work in grayscale first.
- Use a 60-30-10 balance: neutral surfaces, a secondary tone, and a small accent only for primary actions and selected states. Apply this in every theme, including Pastel.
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

## Non-negotiable rules

These five rules apply to the whole app on phone, web, and Windows.

1. Visual hierarchy: one clear focal point per screen. On home that is the mascot plus the greeting, then the primary action, then secondary items.
2. 8-point grid: every spacing, padding, gap, and size is a multiple of 8. Use 4 only for tiny icon and text offsets.
3. Exactly 4 font sizes: 32 for display and greeting, 20 for titles, 16 for body, and 13 for captions and labels, with at most 2–3 weights. A test fails if a `font-size` falls outside this scale.
4. Layered glass: 2–3 depth layers of frosted glass, using a backdrop-filter blur, a translucent fill, a 1px light inner border, and a soft shadow per layer. The background is the gradient, then cards, then the floating composer and sheets. Use a solid fallback when blur is unsupported or reduced transparency is on.
5. Ambient light: soft blurred color glows in blue, lilac, pink, and teal behind key elements. Use a subtle top highlight on glass and gentle gradient lighting so surfaces look lit. Keep the glows cheap enough for Android.

## Tokens

Use the tokens in `src/index.css`:

- Spacing: `--space-1` 4px through `--space-6` 32px
- Radius: `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-xl`
- Type: 13px captions, 16px body, 20px titles, 32px display
- Weight: `--weight-regular`, `--weight-medium`, `--weight-bold`
- Color: `--bg`, `--panel`, `--panel-2`, `--card`, `--line`, `--text`, `--muted`, `--accent`, `--accent-ink`, `--danger`
- Elevation: `--shadow-1`, `--shadow-2`

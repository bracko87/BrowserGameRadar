# Design guidelines

Use BrowserGameRadar as the official commercial name and Browser Game Radar in the visible wordmark. The original radar logo uses concentric rings, a sweep line and a small marker. The favicon uses the same mark on navy. The hero uses a decorative inline SVG, and listing illustrations are local SVG assets.

| CSS token | Value | Use |
| --- | --- | --- |
| `--nav` | #101E2B | Header and footer |
| `--hero` | #122936 | Hero and artwork fallback |
| `--accent` | #199C50 | Radar artwork accents |
| `--action` | #13743E | Readable green links and primary controls |
| `--action-hover` | #0E5E33 | Hover state for primary controls |
| `--page` | #F5F6F7 | Page canvas |
| `--surface` | #FFFFFF | Cards, fields and ranking surface |
| `--text` | #172633 | Main copy |
| `--muted` | #465866 | Secondary copy and empty states |
| `--border` | #DCE3E6 | Separators and card borders |
| `--radius` | 6px | Cards, buttons and inputs |

Use the system UI font stack with a 16px base. Keep sections aligned to the same content width. Cards use a single, even neutral border and consistent artwork proportions. Do not use decorative horizontal or vertical accent lines, color strips on card edges, short rules under headings, or standalone divider bars. Use spacing, restrained surface colors, clear labels and typography instead. Functional table separators, normal card/control borders and visible keyboard focus indicators remain permitted. Use regular-weight body text and reserve semibold for meaningful headings, actions and important feedback; avoid redundant headings and decorative labels. Keep editorial labels, ownership disclosures and community rankings visually distinct. Use compact tables, descriptive links and text for unavailable states.

Keep the desktop hero near 270px, with a 40?44px heading where space permits. Put search in the header and keep Discover, Vote and Play shortcuts in the hero. The radar turns clockwise every seven seconds, supports a manual pause and is static when reduced motion is requested. Its grid, map and dots are illustrative.

Use a manual editorial carousel. Show thumbnail examples in the ranking panel only as explicitly unranked entries without vote totals. Keep advertising previews and promotional disclosures distinct from rankings. Label recent directory additions separately from confirmed game releases.

The shared header switches from inline navigation to a native disclosure at smaller widths. It supports keyboard activation and Escape. Use visible focus, a skip link, semantic headings, table headers and labeled fields. Stack the two-column spotlight on phones and reflow category tiles. Core navigation and search work with server-rendered HTML.

The pilot uses original artwork as a placeholder for game media. Verify rights before publishing third-party art. Test contrast, long translated text, empty states and keyboard access when adding new templates.

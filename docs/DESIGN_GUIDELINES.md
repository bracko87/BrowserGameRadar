# Design guidelines

Use BrowserGameRadar as the official commercial name and Browser Game Radar in the visible wordmark. The original radar logo uses concentric rings, a sweep line and a small marker. The favicon uses the same mark on navy. The decorative hero artwork and listing illustrations are local SVGs.

| CSS token | Value | Use |
| --- | --- | --- |
| `--nav` | #101E2B | Header and footer |
| `--hero` | #122936 | Hero and artwork fallback |
| `--accent` | #199C50 | Radar accents and hero rule |
| `--action` | #13743E | Readable green links and primary controls |
| `--action-hover` | #0E5E33 | Hover state for primary controls |
| `--page` | #F5F6F7 | Page canvas |
| `--surface` | #FFFFFF | Cards, fields and ranking surface |
| `--text` | #172633 | Main copy |
| `--muted` | #465866 | Secondary copy and empty states |
| `--border` | #DCE3E6 | Separators and card borders |
| `--radius` | 6px | Cards, buttons and inputs |

Use the system UI font stack with a 16px base. Keep sections aligned to the same content width. Cards use a single border and consistent artwork proportions. Keep editorial labels, ownership disclosures and community rankings visually distinct. Use compact tables, descriptive links and text for unavailable states.

The shared header switches from inline navigation to a native disclosure at smaller widths. It supports keyboard activation and Escape. Use visible focus, a skip link, semantic headings, table headers and labeled fields. Stack the two-column spotlight on phones and reflow category tiles. Core navigation and search work with server-rendered HTML.

The pilot uses original artwork as a placeholder for game media. Verify rights before publishing third-party art. Test contrast, long translated text, empty states and keyboard access when adding new templates.

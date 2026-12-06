export const radar = `
<div class="radar">
  <svg class="hero-radar" viewBox="0 0 360 260" width="360" height="260" aria-hidden="true" focusable="false">
    <defs>
      <pattern id="radar-grid" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M18 0H0V18" fill="none" stroke="#77a49c" stroke-opacity=".16"/></pattern>
      <radialGradient id="grid-fade" cx=".5" cy=".5" r=".59"><stop offset=".45" stop-color="white"/><stop offset="1" stop-color="black"/></radialGradient>
      <mask id="radar-grid-mask"><rect width="360" height="260" fill="url(#grid-fade)"/></mask>
      <linearGradient id="radar-trail" x1="0" x2="1" y1="0" y2="0"><stop stop-color="#55cc87" stop-opacity="0"/><stop offset="1" stop-color="#55cc87" stop-opacity=".36"/></linearGradient>
    </defs>
    <g mask="url(#radar-grid-mask)">
      <rect width="360" height="260" fill="url(#radar-grid)"/>
      <path fill="#79a89d" opacity=".21" d="M25 92l17-18 20 2 11-11 20-2 7 11 22 5 4 12-13 12-23 4-9 12-16 0 4 12 16 15-6 7-14-6-12-17-12-3-7-15-13-5zM99 142l17 4 11 11 17 2 6 13-7 19-9 8-7 18-11 8-9-9-1-18-8-9 2-17-12-15zM123 62l21-11 18 2 2 10-13 15-16 11-11-7zM153 103l12-12 16-1 12-10 10 5 11-9 20 4 16-5 24 4 16-3 15 11 23 4 9 10-17 8-13-2-10 12-14 3-10 16-15-10-10 6-7 14-13-8-17 0-5-15-13-1-8-14-15 0-9 8-15-4zM163 121l20-4 18 10 8 15-10 19-8 22-11 6-11-14-4-19-12-12 4-14zM257 146l19 2 11 10 20 2 12 9-16 4-17-5-13-2zM272 187l16-10 20 3 13 14-7 11-17 1-13 6-15-10z"/>
    </g>
    <g fill="none" stroke="#77b39c" stroke-opacity=".65">
      <circle cx="180" cy="130" r="104"/><circle cx="180" cy="130" r="78"/>
      <circle cx="180" cy="130" r="52"/><circle cx="180" cy="130" r="26"/>
      <circle cx="180" cy="130" r="113" stroke-dasharray="1 7"/>
      <path d="M66 130h228M180 16v228" stroke-opacity=".44"/>
    </g>
    <g class="radar-sweep">
      <path d="M180 130 111 52a104 104 0 0 1 69-26z" fill="url(#radar-trail)"/>
      <path d="M180 130V26" stroke="#95f2af" stroke-width="1.7" stroke-linecap="round"/>
    </g>
    <g fill="#a2f6b6">
      <circle cx="180" cy="130" r="2.7"/>
      <g><circle class="radar-pulse" cx="222" cy="77" r="8"/><circle cx="222" cy="77" r="3.1"/></g>
      <g><circle class="radar-pulse pulse-middle" cx="245" cy="157" r="8"/><circle cx="245" cy="157" r="3.1"/></g>
      <g><circle class="radar-pulse pulse-late" cx="131" cy="153" r="8"/><circle cx="131" cy="153" r="3.1"/></g>
    </g>
  </svg>
  <button class="radar-toggle" type="button" aria-pressed="false" hidden>Pause radar</button>
</div>`;

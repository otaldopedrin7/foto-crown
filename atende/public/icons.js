const shapes = {
  monitor: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  team: '<circle cx="9" cy="8" r="3.6"/><path d="M2 20c0-3.8 3-5.7 7-5.7s7 1.9 7 5.7M15 5a3.5 3.5 0 0 1 0 7M17.5 15q4.5.5 4.5 5"/>',
  build: '<path d="m7 6-5 6 5 6m10-12 5 6-5 6M14 3l-4 18"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  inbox: '<path d="m3 12 3-7h12l3 7v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 12h5l2 3h4l2-3h5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21c0-4.2 3.4-6 7.5-6s7.5 1.8 7.5 6"/>',
  free: '<circle cx="9" cy="8" r="3.8"/><path d="M2 20c0-3.3 2.5-5.4 7-5.4 3.2 0 5.3 1 6.4 3M17 9h5"/>',
  solved: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.75 2.8L16 9.5"/>',
  open: '<path d="M7 4.5A9 9 0 0 1 17 4.5M20 8A9 9 0 0 1 20 16M17 19.5A9 9 0 0 1 7 19.5M4 16A9 9 0 0 1 4 8"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/>',
  working: '<path d="M4 14v-3a8 8 0 0 1 16 0v6a4 4 0 0 1-4 4h-3"/><rect x="3" y="11" width="4.5" height="7" rx="2"/><rect x="16.5" y="11" width="4.5" height="7" rx="2"/>',
  waiting: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>',
  filter: '<path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  sort: '<path d="M8 20V4m-4 4 4-4 4 4m4-4v16m-4-4 4 4 4-4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4.5 2.7c-.9.5-1.5 1-1.5 2.1M12 17v.1"/>',
  bell: '<path d="M5 10a7 7 0 1 1 14 0c0 4 2 5 2 7H3c0-2 2-3 2-7M10 20a2.3 2.3 0 0 0 4 0"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  switch: '<path d="m8 9 4-4 4 4m-8 6 4 4 4-4"/>',
  close: '<path d="M6 6l12 12M6 18 18 6"/>',
  undo: '<path d="M3.5 11a8.5 8.5 0 1 1 1.9 6.4M3.5 5v6h6"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  urgent: '<rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor" stroke="none"/><path d="M12 7v6m0 3v.3" stroke="white" stroke-width="2.2"/>',
  activity: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  layer: '<path d="m3 7 9-4 9 4-9 4ZM3 12l9 4 9-4M3 17l9 4 9-4"/>',
  chevron: '<path d="m7 10 5 5 5-5"/>'
}
export function icon(name, size = 18) {
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${shapes[name] || ''}</svg>`
}

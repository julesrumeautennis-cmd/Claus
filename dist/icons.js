const paths = {
  mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5.5 10.5v1a6.5 6.5 0 0 0 13 0v-1M12 18v4m-3 0h6"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor" stroke="none"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  users:
    '<circle cx="9" cy="8" r="3"/><path d="M2.5 20v-2a6.5 6.5 0 0 1 13 0v2m.5-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3.5 5"/>',
  chat: '<path d="M20.5 11a8.5 8.5 0 0 1-8.5 8.5 10 10 0 0 1-3.5-.7L3 20.5l1.5-5a9 9 0 1 1 16-4.5Z"/><path d="M8 9h8m-8 4h5"/>',
  spark:
    '<path d="m11 3 1.9 6.1L19 11l-6.1 1.9L11 19l-1.9-6.1L3 11l6.1-1.9L11 3Zm8 12 .9 2.6 2.6.9-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9L19 15Z"/>',
  book: '<path d="M12 6c-3-2.4-6-2.6-10-1.5V19c4-1.1 7-.9 10 1.5 3-2.4 6-2.6 10-1.5V4.5C18 3.4 15 3.6 12 6Zm0 0v14"/>',
  report: '<path d="M5 3h10l4 4v14H5zM14 3v5h5M8 12h8m-8 4h6"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v5m10-5v5M3 11h18"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 1 1 4 2.3c-1.3.8-1.6 1.2-1.6 2.7m0 2.5h.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  note: '<path d="M17 3H5v18h14V9m-9 6 1-4 7-7 3 3-7 7-4 1Z"/>',
  file: '<path d="M5 3h10l4 4v14H5zM14 3v5h5"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  branch:
    '<circle cx="6" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><path d="M6 8v8m12-8c0 5-12 1-12 7"/>',
  save: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  gear: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
  gift: '<rect x="3" y="9" width="18" height="4" rx="1"/><path d="M5 13v8h14v-8M12 9v12m0-12s-7 1-7-3 6-4 7 3Zm0 0s7 1 7-3-6-4-7 3Z"/>',
  music:
    '<path d="M9 18V5l11-2v13M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>',
  food: '<path d="M5 3v7a3 3 0 0 0 6 0V3M8 3v18m10-18c-3 2-3 6-3 10h4m0-10v18"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="m12 8 4 3-1.5 4h-5L8 11z"/>',
  travel: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3m-8 4v6m8-6v6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/>',
  pencil: '<path d="m3 20 5-1L21 6l-3-3L5 16l-2 4Zm12-14 3 3"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 9v8m4-8v8"/>',
  snow: '<path d="M12 2v20M3.4 7l17.2 10M3.4 17 20.6 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4m13 9-4 1 1 4M4 14l4 1-1 4m13-9-4-1 1-4"/>',
};
export const icon = (name, size = 19) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
  (paths[name] || paths.spark) +
  '</svg>';

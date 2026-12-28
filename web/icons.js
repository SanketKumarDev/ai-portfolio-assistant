const icons = {
  award: '<circle cx="12" cy="9" r="7"/><path d="m9 9 2 2 4-4M7.5 14.5 6 22l6-3 6 3-1.5-7.5"/>',
  mail: '<rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="m3 6 9 7 9-7"/>',
  phone: '<path d="M6 3h3l2 5-3 2q1.5 4.5 6 6l2-3 5 2v3q0 3-3 3A17 17 0 0 1 3 6q0-3 3-3Z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M8 15h2m4 0h2"/>',
  code: '<path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M10 4v16"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h12"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  bubble: '<path d="M5 18a8 8 0 0 1-2.5-6.3c0-5 3.8-8.5 9.5-8.5s9.5 3.5 9.5 8.5-3.8 8.5-9.5 8.5a12 12 0 0 1-4.3-.7L3 21Z"/>',
  help: '<circle cx="12" cy="12" r="9.25"/><path d="M9 9a3 3 0 1 1 4.4 2.65c-1 .53-1.4 1.1-1.4 2.1M12 17h.01"/>',
  settings: '<path d="m9.6 3 .4-1h4l.8 2.45 1.9 1.05 2.55-.5 2 3.5L19.6 10.5v3l1.65 2-2 3.5-2.55-.5-1.9 1.05L14 22h-4l-.8-2.45-1.9-1.05-2.55.5-2-3.5 1.65-2v-3l-1.65-2 2-3.5 2.55.5 1.9-1.05Z"/><circle cx="12" cy="12" r="3.4"/>',
  moon: '<path d="M20.7 13.3A9 9 0 0 1 10.8 3.2 9 9 0 1 0 20.7 13.3Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
  person: '<circle cx="12" cy="7.5" r="4"/><path d="M4.75 20.5v-1.75a4.25 4.25 0 0 1 4.25-4.25h6a4.25 4.25 0 0 1 4.25 4.25v1.75"/>',
  folder: '<path d="M3 10V6a2 2 0 0 1 2-2h4l3 3h7a2 2 0 0 1 2 2v1M3 10h18.3a.7.7 0 0 1 .68.86l-2 8.14a1.7 1.7 0 0 1-1.7 1.25H5.6A2.6 2.6 0 0 1 3 17.6ZM3 18l2-8"/>',
  spark: '<path d="M9.7 4.8c1.45 6.55 2.5 7.6 8.8 9-6.3 1.4-7.35 2.45-8.8 8.2-1.3-5.75-2.4-6.8-8.2-8.2 5.8-1.4 6.9-2.45 8.2-9ZM18 2v7m-3.5-3.5h7M20 18v4m-2-2h4"/>',
  target: '<circle cx="11" cy="13" r="9"/><circle cx="11" cy="13" r="5"/><path d="m11 13 7-7m-1 1V4l3-2v3h3l-3 2Z"/>',
  arrow: '<path d="M12 19V5m-6 6 6-6 6 6"/>',
  corner: '<path d="M6 18 18 6M7 6h11v11"/>',
  briefcase: '<rect x="2.5" y="6.5" width="19" height="14" rx="2.5"/><path d="M8.5 6.5V5A2 2 0 0 1 10.5 3h3a2 2 0 0 1 2 2v1.5M3 11a21 21 0 0 0 18 0M12 12v3"/>',
  file: '<path d="M13.5 2.5H6.8a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h10.4a2 2 0 0 0 2-2V8.2ZM13 3v5.5h5.5M8.5 12.5h7m-7 4H14"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M15.5 5V4A1.5 1.5 0 0 0 14 2.5H5A2.5 2.5 0 0 0 2.5 5v9A1.5 1.5 0 0 0 4 15.5h1"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5.5 6l.9 13a2 2 0 0 0 2 2h7.2a2 2 0 0 0 2-2l.9-13M10 10v7m4-7v7"/>',
  upload: '<path d="M12 16V3M7 8l5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.2"/>',
}

function icon(name, size = 20) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', size)
  svg.setAttribute('height', size)
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', 'icon')
  svg.innerHTML = icons[name] // Only the predefined paths above.
  return svg
}

document.querySelectorAll('[data-icon]').forEach(el => {
  el.prepend(icon(el.dataset.icon, el.dataset.size || 20))
})

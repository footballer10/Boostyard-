// Original icons, drawn on a 24 grid. Solid shapes with a few cut-outs so they stay crisp at small sizes.
const P: Record<string, string> = {
  play: '<path d="M6 3.5v17l14-8.5z"/>',
  pause: '<path d="M5 4h5v16H5zM14 4h5v16h-5z"/>',
  trophy: '<path d="M7 3h10v2h4v3c0 3-2 4.8-4.6 5A6 6 0 0 1 13.3 15.800V18H17v3H7v-3h3.700v-2.200A6 6 0 0 1 7.6 13C5 12.8 3 11 3 8V5h4zM5 7v1c0 1.5.700 2.5 2 2.900V7zm14 0h-2v3.900c1.3-.4 2-1.4 2-2.900z"/>',
  cup: '<path d="M5 3h14l-1.5 9.500L14 15v3h3v3H7v-3h3v-3l-3.5-2.500z"/>',
  loop: '<path d="M7 7a5 5 0 0 0 0 10c2.2 0 3.7-1.3 5-3 1.3 1.7 2.8 3 5 3a5 5 0 0 0 0-10c-2.2 0-3.7 1.3-5 3-1.3-1.7-2.8-3-5-3zm0 3c1.1 0 2 .800 3.2 2C9 13.2 8.1 14 7 14a2 2 0 0 1 0-4zm10 0a2 2 0 0 1 0 4c-1.1 0-2-.800-3.2-2 1.2-1.2 2.1-2 3.2-2z"/>',
  calendar: '<path d="M7 2h3v2h4V2h3v2h4v17H3V4h4zM6 10v8h12v-8zm2 2h3v3H8z"/>',
  car: '<path d="M6.5 6h9l3.2 4.500L22 12v5h-2.200a3 3 0 0 1-5.6 0H9.800a3 3 0 0 1-5.6 0H2v-6l2.5-1zm1.6 2-1 2.500H11V8zM13 8v2.500h3.300L14.6 8z"/>',
  cart: '<path d="M2 3h3.500l.8 3H21l-2 9H7.500L5 6zM8 17a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm9 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z" />',
  medal: '<path d="M6 2h4l2 4 2-4h4l-3.5 6.600a6.5 6.5 0 1 1-5 0zm6 8.5-1.3 2.6-2.9.400 2.1 2-.500 2.9 2.6-1.4 2.6 1.4-.500-2.9 2.1-2-2.9-.400z"/>',
  target: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/>',
  people: '<path d="M8.5 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM17 6a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM2 20c0-4.5 2.5-7.5 6.5-7.500S15 15.5 15 20zm15 0c0-2.3-.500-4.2-1.5-5.7.5-.2 1-.300 1.5-.3 3 0 5 2.3 5 6z"/>',
  film: '<path d="M2 4h20v16H2zm3 2v2h2V6zm0 5v2h2v-2zm0 5v2h2v-2zM17 6v2h2V6zm0 5v2h2v-2zm0 5v2h2v-2zM10 8.500v7l5.5-3.500z"/>',
  gear: '<path d="m10 2-.5 2.8-1.7.700L5.5 4 3 6.500l1.5 2.3-.7 1.700L1 11v3l2.8.500.7 1.700L3 18.5 5.5 21l2.3-1.5 1.7.700L10 23h4l.5-2.8 1.7-.700 2.3 1.5 2.5-2.5-1.5-2.3.7-1.700L23 14v-3l-2.8-.500-.7-1.700L21 6.5 18.5 4l-2.3 1.5-1.7-.7L14 2zm2 6.500a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"/>',
  keyboard: '<path d="M1 5h22v14H1zm3 3v2h2V8zm4 0v2h2V8zm4 0v2h2V8zm4 0v2h2V8zM4 12v3h3v-3zm5 0v3h7v-3zm9 0v3h2v-3z"/>',
  left: '<path d="M16 3v18L5 12z"/>', right: '<path d="M8 3v18l11-9z"/>', up: '<path d="M3 16h18L12 5z"/>', down: '<path d="M3 8h18l-9 11z"/>',
  check: '<path d="m3 12.5 3-3 4 4L18.5 5l3 3L10 19.500z"/>', cross: '<path d="m5.5 2.5 6.5 6.5 6.5-6.5 3 3L15 12l6.5 6.5-3 3L12 15l-6.5 6.5-3-3L9 12 2.5 5.500z"/>',
  lock: '<path d="M7 10V7a5 5 0 0 1 10 0v3h2v11H5V10zm3 0h4V7a2 2 0 0 0-4 0zm1 4v4h2v-4z"/>',
  coin: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2.500a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15zM9 8v8h3.700c1.7 0 2.8-.900 2.8-2.3 0-.900-.5-1.6-1.2-1.9.500-.300.8-.900.8-1.600C15.1 8.8 14 8 12.5 8zm2 1.600h1.300c.500 0 .8.2.8.700s-.3.7-.8.700H11zm0 2.900h1.500c.600 0 .9.3.9.800s-.3.8-.9.800H11z"/>',
  bolt: '<path d="M14 1 4 14h6l-1.5 9L20 9.500h-7z"/>',
  ball: '<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 5.5 4.3 3.1-1.6 5H9.300l-1.6-5zM11 4.300v1.600L7.6 8.300l-1.5-.500A8 8 0 0 1 11 4.300zm2 0a8 8 0 0 1 4.9 3.500l-1.5.5L13 5.900zM4.3 14l1.2-1 1.9 5.1-.7.600A8 8 0 0 1 4.3 14zm15.4 0a8 8 0 0 1-2.4 4.700l-.7-.6 1.9-5.100zM10 19.800l-.2-2.200h4.400l-.2 2.200a8 8 0 0 1-4 0z"/>',
  star: '<path d="m12 1.5 3.2 6.8 7.3 1-5.3 5.2 1.3 7.400L12 18.300l-6.5 3.6 1.3-7.400L1.5 9.300l7.3-1z"/>',
  camera: '<path d="M2 6h13v4l7-4v12l-7-4v4H2zm3 3v2h4V9z"/>', sound: '<path d="M2 8.500h5L13 3v18l-6-5.500H2zM15.5 7.500c2 1.2 3 2.7 3 4.500s-1 3.3-3 4.500zM16.5 3c4 1.8 6 4.8 6 9s-2 7.2-6 9v-2.700c2.3-1.4 3.5-3.5 3.5-6.300s-1.2-4.9-3.5-6.300z"/>',
  screen: '<path d="M2 3h20v14h-7l1 2.500h1V21H7v-1.500h1L9 17H2zm3 3v8h14V6z"/>',
  heart: '<path d="M12 21.5 3 12.300C-.5 8.5 2 3 6.5 3 9 3 11 4.3 12 6.2 13 4.3 15 3 17.5 3 22 3 24.5 8.5 21 12.300z"/>',
  pencil: '<path d="m16 2 6 6-13 13H3v-6zm0 4.200L6 16.200V18h1.800l10-10z"/>', copy: '<path d="M8 2h13v14h-4v6H3V8h5zm3 3v3h6v5h1V5z"/>',
  link: '<path d="M10 7H7a5 5 0 0 0 0 10h3v-3H7a2 2 0 0 1 0-4h3zm4 0h3a5 5 0 0 1 0 10h-3v-3h3a2 2 0 0 0 0-4h-3zM8 10.700h8v2.600H8z"/>',
  chat: '<path d="M2 3h20v14H11l-6 5v-5H2zm4 5v2h12V8zm0 4v2h8v-2z"/>', shield: '<path d="M12 1.5 21 5v7c0 5-3.5 8.7-9 10.500C6.5 20.7 3 17 3 12V5z"/>',
  burst: '<path d="m12 1 2.5 5.500L20 4l-2 5.5 5.5 2.5-5.5 2.5 2 5.5-5.5-2.500L12 23l-2.5-5.500L4 20l2-5.500L.5 12 6 9.5 4 4l5.5 2.500z"/>',
  clock: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.5 4h3v5.300l3.8 3.8-2 2-4.8-4.800z"/>',
  dice: '<path d="M4 3h16l1 1v16l-1 1H4l-1-1V4zm3.5 3a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.400zM12 10.300a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.400zm4.5 4.300a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.400z"/>',
  news: '<path d="M2 4h16v4h4v9.500a2.5 2.5 0 0 1-2.5 2.500h-15A2.5 2.5 0 0 1 2 17.500zm3 3v4h5V7zm7 0v1.500h3.500V7zm0 2.700v1.500h3.500V9.700zM5 13v1.500h10.500V13zm0 2.700v1.500h10.500v-1.500zM18.5 10.500v7a.8.8 0 0 0 1.5 0v-7z"/>',
  download: '<path d="M10 2h4v8h5l-7 7-7-7h5zM3 19h18v3H3z"/>', upload: '<path d="M12 2l7 7h-5v8h-4V9H5zM3 19h18v3H3z"/>', trash: '<path d="M9 2h6l1 2h5v3H3V4h5zM5 9h14l-1 13H6zm4 2.500v8h1.500v-8zm4.5 0v8H15v-8z"/>',
  crown: '<path d="m2 6 5.5 4.500L12 3l4.5 7.500L22 6l-2 11H4zM4 19h16v2.500H4z"/>', flag: '<path d="M4 2h3v1.500c3-1.5 5-1 7.5 0 2 .8 3.7.8 6.5-.5v11c-2.8 1.3-4.5 1.3-6.5.5-2.5-1-4.5-1.5-7.5 0V22H4z"/>',
  info: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.5 4h3v3h-3zm0 5h3v7h-3z"/>', warn: '<path d="M12 2 23.5 21.500H.5zm-1.5 7v6h3V9zm0 7.500v2.500h3v-2.500z"/>',
  chart: '<path d="M3 13h4.500v8H3zM9.750 3h4.500v18h-4.500zM16.5 8H21v13h-4.500z"/>', map: '<path d="M8.5 3 2 5.500V21l6.5-2.5 7 2.5 6.5-2.500V3l-6.5 2.500zm1 3.2 5 1.800v9.800l-5-1.800z"/>',
  whistle: '<path d="M2 7h12l8-1.500V9l-6.2 1.600A6.5 6.5 0 1 1 3.5 11H2zm7.5 4.500a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.600zM8 2h3v3H8zM3.5 3l2-1.300L7 4 5 5.200z"/>',
  flip: '<path d="M12 3a9 9 0 0 1 8.5 6H24l-5 6-5-6h3.200A6 6 0 0 0 6.5 9.700L3.7 8.500A9 9 0 0 1 12 3zM3.5 15H0l5-6 5 6H6.800a6 6 0 0 0 10.7-.700l2.8 1.200A9 9 0 0 1 3.5 15z"/>',
  wheel: '<path fill-rule="evenodd" d="M12 1.500a10.5 10.5 0 1 0 0 21 10.5 10.5 0 0 0 0-21zm0 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zm-1.2 1.200v3.800l-3.3-1.900a5 5 0 0 1 3.3-1.900zm2.4 0a5 5 0 0 1 3.3 1.900l-3.3 1.900zM6.7 10.7 10 12.600v0L6.7 13.500a5 5 0 0 1 0-2.800zm10.6 0a5 5 0 0 1 0 2.800L14 12.600zm-9.8 4.7 3.3-1.900v3.800a5 5 0 0 1-3.3-1.900zm9 0a5 5 0 0 1-3.3 1.900v-3.800z"/>',
  decal: '<path fill-rule="evenodd" d="M3 3h18v11l-7 7H3zm3 3v3.500l3.500-3.500zm0 7.500L13.500 6h4L6 17.500zM9 18l9-9v3.800L12.800 18z"/>', plate: '<path fill-rule="evenodd" d="M1 6h22v12H1zm2.500 2.500v7h17v-7zM5.500 10h2v4h-2zm3.500 0h2v4H9zm4 0h2v4h-2zm3.500 0h2v4h-2z"/>', topper: '<path d="M10 2h4l3.500 13h-11zM3 17h18v4H3z"/>',
  paint: '<path d="M3 3h15v3h3v7h-8v2h1v7H9v-7h1.500v-4.500h8V8H18v2H3z"/>', trail: '<path d="M22 12a4.5 4.5 0 0 1-9 1.500L2 14l8-1.500L4 11l9-.8A4.5 4.5 0 0 1 22 12zM11 6 3 7.5 13 8zm0 12-6-1.5 8-.500z"/>',
  door: '<path d="M4 2h11v5h-3V5H7v14h5v-2h3v5H4zm12 6 5.5 4-5.5 4v-2.500h-6v-3h6z"/>', refresh: '<path d="M12 3a9 9 0 0 1 7 3.300L21.5 4v7.500H14L16.8 8.500a6 6 0 1 0 .8 6.500l2.7 1.300A9 9 0 1 1 12 3z"/>',
  dumbbell: '<path d="M4 6h4v4.500h8V6h4v3h2.500v6H20v3h-4v-4.500H8V18H4v-3H1.500V9H4z"/>', bag: '<path d="M8 6V3h8v3h6v5l-8 2v-1.500h-4V13l-8-2V6zm2.5 0h3V5h-3zM2 13.200l8 2V17h4v-1.800l8-2V21H2z"/>',
  search: '<path d="M10 2a8 8 0 1 1-4.3 14.700L3 22 1 20l3.5-3.500A8 8 0 0 1 10 2zm0 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10z"/>', moon: '<path d="M14 2a10 10 0 1 0 8 14A9 9 0 0 1 14 2z"/>',
  wifi: '<path d="M12 4c4.3 0 8 1.7 11 4.700l-2.5 2.500A12 12 0 0 0 12 7.500c-3.3 0-6.2 1.3-8.5 3.700L1 8.700C4 5.7 7.7 4 12 4zm0 6.500c2.5 0 4.7 1 6.5 2.700L16 15.700a5.7 5.7 0 0 0-8 0l-2.5-2.500A9.2 9.2 0 0 1 12 10.500zm0 6 3 3-3 3-3-3z"/>',
};
export type IconName = string;
export function icon(name: IconName, cls = ''): SVGSVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', `i ${cls}`.trim()); s.setAttribute('aria-hidden', 'true'); s.setAttribute('fill', 'currentColor'); s.setAttribute('fill-rule', 'evenodd');
  s.innerHTML = P[name] || P.info; return s;
}
export function svg(vb: string, html: string, cls = ''): SVGSVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', vb); if (cls) s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); s.innerHTML = html; return s;
}
// The Boostyard mark: a ball leaving the curve where the pitch meets the wall.
export const mark = (cls = 'mark') => svg('0 0 64 64', '<path fill="var(--sun)" d="M0 0v64h64V50H40C24 50 14 40 14 24V0z"/><circle cx="42" cy="22" r="15" fill="var(--chalk)"/><path fill="var(--ink-9)" d="m42 14 7.6 5.5-2.9 9h-9.400l-2.9-9z"/>', cls);

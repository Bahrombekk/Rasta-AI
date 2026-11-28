// Landing ikonlari: umumiy to'plamda (controllers/common.js) yo'qlari shu yerda, qolgani o'sha yerdan olinadi.
const paths = {
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.6 16a5 5 0 0 1 6.8 0M12 19.5h.01"/>',
  "wifi-off": '<path d="M3 3l18 18M8.6 16a5 5 0 0 1 6.8 0M5.5 12.5a9.4 9.4 0 0 1 3.6-2.2M2.5 9a14 14 0 0 1 4-2.6M10.5 5.1A14 14 0 0 1 21.5 9M14 10a9.4 9.4 0 0 1 4.5 2.5M12 19.5h.01"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  route: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H14a3.5 3.5 0 0 0 0-7h-4a3.5 3.5 0 0 1 0-7h5.5"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z"/>',
  "check-circle": '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.7 2.7L16 9.5"/>',
  send: '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  drag: '<path d="M9 7 4 12l5 5M15 7l5 5-5 5"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  home: '<path d="M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  leaf: '<path d="M4 20c0-9 6-15 16-16 0 10-6 16-16 16zM4 20l8-8"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  sunrise: '<path d="M4 18h16M7 18a5 5 0 0 1 10 0M12 4v4M4.5 10.5l2 2M19.5 10.5l-2 2M2 22h20"/>',
  cup: '<path d="M5 8h12v6a6 6 0 0 1-12 0zM17 10h2a2 2 0 0 1 0 4h-2M4 21h14"/>',
  flower: '<circle cx="12" cy="12" r="2.5"/><path d="M12 9.5V4M12 20v-5.5M9.5 12H4M20 12h-5.5M10.2 10.2 6.5 6.5M17.5 17.5l-3.7-3.7M13.8 10.2l3.7-3.7M6.5 17.5l3.7-3.7"/>',
};

export default function LIcon({ name, size }) {
  const body = paths[name] || window.rastaIconPath(name);
  return <svg className="l-i" viewBox="0 0 24 24" aria-hidden="true" width={size} height={size}
    dangerouslySetInnerHTML={{ __html: body }} />;
}

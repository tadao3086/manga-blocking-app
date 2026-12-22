// 線だけのシンプルなアイコン（外部素材を使わない）
const paths: Record<string, string> = {
  back: 'M15 5l-7 7 7 7',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  copy: 'M8 8h11v12H8zM5 16V4h11',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12l5 5 9-10',
  layout: 'M4 4h16v16H4zM4 11h16M12 11v9',
  ratio: 'M7 3h10v18H7z',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  upload: 'M12 20V9M7 14l5-5 5 5M5 4h14',
  panel: 'M4 6h16v12H4z',
  edit: 'M4 20h4L19 9l-4-4L4 16v4z',
  pages: 'M7 3h10v14H7zM4 7v14h10',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM5 21c0-4 3-6 7-6s7 2 7 6',
  bubble: 'M12 4c4.8 0 8 2.9 8 6.5S16.8 17 12 17c-.9 0-1.8-.1-2.6-.3L5 19l1.3-3.3C4.8 14.5 4 12.6 4 10.5 4 6.9 7.2 4 12 4z',
  dialogue: 'M12 4c4.8 0 8 2.9 8 6.5S16.8 17 12 17c-.9 0-1.8-.1-2.6-.3L5 19l1.3-3.3C4.8 14.5 4 12.6 4 10.5 4 6.9 7.2 4 12 4zM8.5 9h7M8.5 12h4.5',
  paste: 'M9 4h6v3H9zM7 5.5H5.5v15h13v-15H17M8.5 11h7M8.5 14.5h7M8.5 18h4',
  pin: 'M12 21s-6-5.6-6-11a6 6 0 0112 0c0 5.4-6 11-6 11zM12 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  split: 'M4 5h16v14H4zM12 5v14',
  pose: 'M12 3.5a2 2 0 110 4 2 2 0 010-4zM12 8v7M7 9l5 2 5-4M12 15l-3 6M12 15l4 6',
  turn: 'M4 12a8 8 0 0114-5.3M20 12a8 8 0 01-14 5.3M18 3v4h-4M6 21v-4h4',
  crop: 'M6 2v14a2 2 0 002 2h14M2 6h14a2 2 0 012 2v14',
  flip: 'M12 3v18M8 7L3 12l5 5V7zM16 7l5 5-5 5V7z',
  hand: 'M8 13V5.5a1.5 1.5 0 013 0V11M11 10V4a1.5 1.5 0 013 0v6M14 10V5.5a1.5 1.5 0 013 0V13c0 4-2.5 8-7 8-3 0-4.5-1.5-6-4l-1.5-3a1.5 1.5 0 012.5-1.5L8 14',
  swap: 'M4 8h14l-4-4M20 16H6l4 4',
  photo: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5h.01',
  shrink: 'M4 9h5V4M20 15h-5v5M15 4v5h5M9 20v-5H4',
  resize: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7',
  zoom: 'M11 4a7 7 0 110 14 7 7 0 010-14zM21 21l-5-5M11 8v6M8 11h6',
  shape: 'M4 18L8 5l12 3-3 12z',
  bleed: 'M3 3h18v18H3zM7 7h10v10H7zM3 3l4 4M21 3l-4 4M3 21l4-4M21 21l-4-4',
  link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 018 0v4',
  cut: 'M6 6m-3 0a3 3 0 106 0 3 3 0 10-6 0M6 18m-3 0a3 3 0 106 0 3 3 0 10-6 0M8.6 7.5L20 18M8.6 16.5L20 6',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 110 7 3.5 3.5 0 010-7z',
  bg: 'M4 4h16v16H4zM9 9L4 4M15 9l5-5M9 15l-5 5M15 15l5 5M10 12H6M18 12h-4M12 10V6M12 18v-4',
  sfx: 'M4 6h7M7.5 6v12M13 6h7l-4 6 4 6h-7',
  info: 'M12 8h.01M11 12h1v5h1M12 3a9 9 0 110 18 9 9 0 010-18z',
};

export function Icon({ name, size = 22 }: { name: keyof typeof paths | string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'more' ? 3.2 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name] ?? ''} />
    </svg>
  );
}

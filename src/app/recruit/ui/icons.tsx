/** Advisor Recruit's drawings: one 24-grid, one stroke, the colour of the words beside them, and decoration only. */
const PATHS = {
  menu: "M4 6h16M4 12h16M4 18h16",
  back: "M14.5 5.5 8 12l6.5 6.5",
  next: "M9.5 5.5 16 12l-6.5 6.5",
  close: "M6 6l12 12M18 6 6 18",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  check: "M5 12.5l4.5 4.5L19 7.5",
  alert: "M12 4 21 19.5H3zM12 10v4M12 17h.01",
  home: "M4 11.5 12 5l8 6.5M6 10v9h12v-9",
  board: "M3.5 5h17M5 5v10h14V5M12 15v2M8.5 20.5 12 17l3.5 3.5",
  users: "M3.5 19.5v-1a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v1M12.7 8a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0M16.5 14.7a4 4 0 0 1 4 3.8v1M15.4 5.3a3.2 3.2 0 0 1 0 5.4",
  calc: "M6 3.5h12v17H6zM9 7h6v3H9zM9 13.5h.01M12 13.5h.01M15 13.5h.01M9 17h.01M12 17h.01M15 17h.01",
  trend: "M3.5 17 9.5 11l4 4 7-7.5M15.5 7.5h5v5",
  doc: "M7 3.5h7l4 4v13H7zM14 3.5v4h4M10 12h5M10 16h5",
  briefcase: "M4 8h16v11H4zM9 8V5h6v3M4 13h16",
  store: "M5 10.5v9h14v-9M4 10l1.5-5.5h13L20 10a2.7 2.7 0 0 1-5.3 0 2.7 2.7 0 0 1-5.4 0A2.7 2.7 0 0 1 4 10zM10 19.5v-5h4v5",
  calendar: "M5 6.5h14v13H5zM5 10.5h14M9 4v4M15 4v4M9 14h.01M12 14h.01M15 14h.01",
  trophy: "M8 4h8v6a4 4 0 0 1-8 0zM8 6H4.5v1.5A3.5 3.5 0 0 0 8 11M16 6h3.5v1.5A3.5 3.5 0 0 1 16 11M12 14v3M8.5 20h7M10 17h4v3h-4z",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  eye: "M2.5 12S6 5.5 12 5.5 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 9.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5z",
  hidden: "M4 4l16 16M9.500 6A9.500 9.500 0 0 1 12 5.500c6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-3 3.700M6.500 7.700A17 17 0 0 0 2.500 12S6 18.500 12 18.500a9.300 9.300 0 0 0 4-.9M10 10.200a2.500 2.500 0 0 0 3.600 3.500",
  up: "M12 19V5M6 11l6-6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
  pen: "M15.500 4.500l4 4L9 19H5v-4zM13 7l4 4",
  trash: "M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5",
  play: "M8 5l11 7-11 7z",
  full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  look: "M12 3.500a8.500 8.500 0 1 0 0 17c1.500 0 2-1 1.500-2.200-.5-1.300.3-2.300 1.700-2.300H17a3.500 3.500 0 0 0 3.500-3.500c0-5-3.800-9-8.500-9zM7.500 12h.01M9.500 8h.01M14.500 8h.01",
  folder: "M3.500 6h6l2 2.500h9v10.500h-17z",
  out: "M14 5h5v5M19 5l-8 8M17 14v5H5V7h5",
  phone: "M6 4h3.500l1.500 4.500-2 1.500a11 11 0 0 0 5 5l1.500-2 4.500 1.500V18a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2z",
  chat: "M4 5h16v11h-8l-4.500 4v-4H4z",
  ear: "M7 9.500a5 5 0 0 1 10 0c0 3.500-3.500 4-3.500 7a3 3 0 0 1-5.500 1.500M9.800 9.500a2.200 2.200 0 0 1 4.400 0c0 1.500-1.700 1.700-1.700 3",
  shield: "M12 3.500 19 6v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6zM9 12l2.200 2.200L15.200 10",
  heart: "M12 19.500S4 15 4 9.500A4 4 0 0 1 12 8a4 4 0 0 1 8 1.500c0 5.500-8 10-8 10z",
  book: "M12 6.500C10 5 7 4.500 4 5v13.500c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500zM12 6.500V20",
  badge: "M12 3.500a5.500 5.500 0 1 1 0 11 5.500 5.500 0 0 1 0-11zM9 13.500 7.500 20.500l4.500-2.500 4.500 2.500L15 13.500",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 24 }: { name: IconName; size?: number | string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="rc-icon">
      <path d={PATHS[name]} />
    </svg>
  );
}

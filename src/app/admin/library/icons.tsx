/** the lines of Advisor Recruit's icons (src/app/recruit/ui/icons.tsx) คลังข้อมูล and อัตรา Advisor Recruit draw, and a few of their own */
const PATHS = {
  badge: "M12 3.500a5.500 5.500 0 1 1 0 11 5.500 5.500 0 0 1 0-11zM9 13.500 7.500 20.500l4.500-2.500 4.500 2.500L15 13.500",
  users: "M3.500 19.500v-1a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v1M12.700 8a3.200 3.200 0 1 1-6.400 0 3.200 3.200 0 0 1 6.400 0M16.500 14.700a4 4 0 0 1 4 3.800v1M15.400 5.300a3.200 3.200 0 0 1 0 5.400",
  doc: "M7 3.500h7l4 4v13H7zM14 3.500v4h4M10 12h5M10 16h5",
  next: "M9.500 5.500 16 12l-6.500 6.500",
  check: "M5 12.500l4.500 4.500L19 7.500",
  alert: "M12 4 21 19.500H3zM12 10v4M12 17h.01",
  pen: "M15.500 4.500l4 4L9 19H5v-4zM13 7l4 4",
  trash: "M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5",
  link: "M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1",
  add: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  again: "M19.500 12a7.500 7.500 0 1 1-2.200-5.300L19.500 9M19.500 4.500V9H15",
};
export type LibraryIcon = keyof typeof PATHS;

export function Icon({ name, size = 24 }: { name: LibraryIcon; size?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>
  );
}

import type { SVGProps } from "react";

/** The icons of the landing design that the panels' set (components/panel/icon) lacks. */
const PATHS = {
  download: (
    <>
      <path d="M12 4v11" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 20h14" />
    </>
  ),
  chat: (
    <>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
      <path d="M8.5 10.5h7M8.5 13.5h4" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  offer: (
    <>
      <path d="M3 12V4h8l10 10-8 8z" />
      <circle cx={7.5} cy={7.5} r={1.5} />
      <path d="m10 15 4-4" />
    </>
  ),
  order: (
    <>
      <rect x={6} y={2} width={12} height={20} rx={3} />
      <path d="M11 18h2" />
      <path d="m9.5 10 2 2 3.5-4" />
    </>
  ),
};

/** Sized with a class, because most of them change size between mobile and desktop. */
export function LandingIcon({
  name,
  ...props
}: { name: keyof typeof PATHS } & Omit<SVGProps<SVGSVGElement>, "name">) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {PATHS[name]}
    </svg>
  );
}

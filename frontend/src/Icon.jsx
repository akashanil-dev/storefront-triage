// Relay's 24 px line icons share a stroke and inherit the control's color.
const paths = {
  plus: "M12 5v14M5 12h14",
  down: "m6 9 6 6 6-6",
  check: "m4 12 5 5L20 6",
  back: "m10 5-7 7 7 7M4 12h16",
  forward: "m14 5 7 7-7 7M20 12H4",
  refresh: "M20 9a8 8 0 1 0 0 6M20 4v5h-5",
  spinner: "M12 4a8 8 0 1 1-8 8",
  moon: "M20 14.5A8.3 8.3 0 0 1 9.5 4a8.4 8.4 0 1 0 10.5 10.5Z",
  sun: "M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19",
  alert: "m12 3 10 17H2ZM12 9v4m0 3v.3",
  inbox: "m3 14 3-9h12l3 9v5H3ZM3 14h5l2 2h4l2-2h5",
  search: "M10 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12Zm5 11 5 5",
  external: "M13 4h7v7m0-7L10 14m0-9H5v14h14v-5",
  send: "m3 4 18 8-18 8 3-8Zm3 8h15",
  clock: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm0 4v5l3 2",
  flag: "M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0",
  spark: "m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4Z",
};
export default function Icon({ name, className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={paths[name]} />
    </svg>
  );
}

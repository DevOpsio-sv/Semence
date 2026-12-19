const paths = {
  search: "M20 20l-4.1-4.1M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "m6 6 12 12M18 6 6 18",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  sprout: "M12 21v-9m0 3C6 15 3 12 3 7c5 0 9 2 9 8Zm0-3c0-6 4-9 9-9 0 5-3 9-9 9Z",
  book: "M12 21c-3-3-6-4-10-3V5c4-1 7 0 10 3 3-3 6-4 10-3v13c-4-1-7 0-10 3Zm0 0V8",
  plan: "M4 6h16v13H4zM8 3v6m8-6v6M4 11h16m-12 4h3m3 0h2",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none"
      stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

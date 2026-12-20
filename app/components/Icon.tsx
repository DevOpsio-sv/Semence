const paths = {
  search: "M20 20l-4.1-4.1M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "m6 6 12 12M18 6 6 18",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  sprout: "M12 21v-9m0 3C6 15 3 12 3 7c5 0 9 2 9 8Zm0-3c0-6 4-9 9-9 0 5-3 9-9 9Z",
  book: "M12 21c-3-3-6-4-10-3V5c4-1 7 0 10 3 3-3 6-4 10-3v13c-4-1-7 0-10 3Zm0 0V8",
  plan: "M4 6h16v13H4zM8 3v6m8-6v6M4 11h16m-12 4h3m3 0h2",
  cart: "M6 7h15l-1.4 8.2a2 2 0 0 1-2 1.8H9.2a2 2 0 0 1-2-1.7L6 7Zm0 0L5 4H2m7 16.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm9 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z",
  home: "M4 11.5 12 4l8 7.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-8.5Z",
  shop: "M4 9h16l-1.2 10.2A2 2 0 0 1 16.8 21H7.2a2 2 0 0 1-2-1.8L4 9Zm3-4h10l1 4H6l1-4Z",
  heart: "M12 20s-7-4.4-7-9.2C5 8 6.8 6.5 9 6.5c1.3 0 2.4.6 3 1.6.6-1 1.7-1.6 3-1.6 2.2 0 4 1.5 4 4.3C19 15.6 12 20 12 20Z",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none"
      stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

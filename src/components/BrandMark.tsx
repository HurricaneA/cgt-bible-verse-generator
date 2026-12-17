/**
 * Lampstand's mark: an open Bible with a lamp burning over it, from Psalm
 * 119:105, "Your word is a lamp to my feet" (உம்முடைய வசனம் என் கால்களுக்குத்
 * தீபமும்). A lamp in the dark: soot tile, white pages, an orange flame with a
 * gold core; the flame's orange is where the app's ember comes from. Drawn
 * rather than set in a font, so it looks the same everywhere and holds up at
 * 16px; the favicon in index.html is the same drawing in the same colours.
 */
export default function BrandMark() {
  return (
    <svg className="brand__mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect className="brand__tile" width="32" height="32" rx="6" />
      <path
        className="brand__pages"
        d="M4.5 14.4C8.2 12.9 11.9 13.1 15.2 15V27.2C11.9 25.4 8.2 25.2 4.5 26.7Z M27.5 14.4C23.8 12.9 20.1 13.1 16.8 15V27.2C20.1 25.4 23.8 25.2 27.5 26.7Z"
      />
      <path
        className="brand__flame"
        d="M16 12.6C13.8 12.6 12.3 11.1 12.3 9.1C12.3 6.9 14.2 5.7 15.3 4C15.7 3.4 15.9 2.8 15.9 2.2C17.9 3.6 19.7 6.1 19.7 9.1C19.7 11.1 18.2 12.6 16 12.6Z"
      />
      <path
        className="brand__core"
        d="M16 11.4C15 11.4 14.4 10.7 14.4 9.8C14.4 8.8 15.4 8.1 16 6.9C16.7 8.1 17.6 8.8 17.6 9.8C17.6 10.7 17 11.4 16 11.4Z"
      />
    </svg>
  )
}

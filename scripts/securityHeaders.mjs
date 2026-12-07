// The site's HTTP security headers, in one place. `npm run headers` writes them
// into vercel.json (Vercel) and public/_headers (Cloudflare Pages / Netlify);
// `vite preview` sends the same ones, so a production build can be checked
// locally; test/securityHeaders.test.js fails if the three drift apart.
//
// The Content-Security-Policy lists every origin the browser itself talks to.
// Adding a third-party script, iframe or API call means adding its origin here.

const SUPABASE = 'https://bnxqxraqmyemxfdunhar.supabase.co'

export const CSP = [
  "default-src 'self'",
  // No inline or third-party scripts: the app is one bundle from this origin.
  "script-src 'self'",
  // React and MapLibre set inline styles.
  "style-src 'self' 'unsafe-inline'",
  // Place, city and post photos come from many hosts (Wikimedia, Google, TikTok, YouTube, Supabase storage).
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  [
    "connect-src 'self'",
    SUPABASE, SUPABASE.replace('https://', 'wss://'),
    'https://maps.track-asia.com', 'https://tiles.track-asia.com',
    'https://api.open-meteo.com', 'https://api.openstreetcam.org',
  ].join(' '),
  // Video and Street View players.
  'frame-src https://www.youtube.com https://www.youtube-nocookie.com https://www.tiktok.com https://www.facebook.com https://www.instagram.com https://www.google.com',
  // MapLibre's map worker.
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  // Nobody may frame FoodTrip (clickjacking).
  "frame-ancestors 'none'",
  'upgrade-insecure-requests',
].join('; ')

/** Every page and file gets these. */
export const SECURITY_HEADERS = {
  'Content-Security-Policy': CSP,
  // Always HTTPS once seen, for a year, subdomains too.
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // Location only for FoodTrip itself ("Ăn gì gần đây"); no camera, microphone or payment APIs.
  'Permissions-Policy': 'geolocation=(self), camera=(), microphone=(), payment=(), usb=(), magnetometer=(), gyroscope=()',
  // Keeps other windows from reaching into this one, while OAuth popups still work.
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
}

/** The block for public/_headers. */
export function headersFileBlock() {
  return ['/*', ...Object.entries(SECURITY_HEADERS).map(([k, v]) => `  ${k}: ${v}`)].join('\n')
}

# Security headers

`public/_headers` is copied into `dist` and served by Cloudflare Workers static assets on both `orin` and `orin-staff`.

## Enforced now
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy`: camera, microphone and geolocation off; payment allowed for this site only
- `Strict-Transport-Security` for one year (no `includeSubDomains`, no preload)
- `Cross-Origin-Opener-Policy: same-origin-allow-popups` (keeps Google sign-in popups working)

## Report-only for now
`Content-Security-Policy-Report-Only` logs violations in the browser console and blocks nothing.

To enforce it:
1. Open the live site with DevTools, Console open.
2. Walk through: sign in with email code, sign in with Google, open an event, register for a paid event and press Pay (Razorpay test mode), upload an image.
3. If the console shows no `Content Security Policy` messages, rename the header in `public/_headers` to `Content-Security-Policy`.
4. If it does, add the blocked host to the matching directive first.

## When the theme script changes
`index.html` has one inline script that sets the theme before first paint. The policy allows it by hash. If that script is edited, recompute the hash and update `_headers`:

```
node -e "const c=require('crypto'),h=require('fs').readFileSync('dist/index.html','utf8');console.log('sha256-'+c.createHash('sha256').update(h.match(/<script>([\s\S]*?)<\/script>/)[1]).digest('base64'))"
```

## Check
After deploy, scan the live address at securityheaders.com or run `curl -sI <address>`.

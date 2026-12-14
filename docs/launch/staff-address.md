# A separate address for staff

By default the admin and college pages live on the same address as everything else, behind a sign-in at `/staff`.
To give staff their own address, so the public address does not serve those pages at all:

1. Pick the staff hostname (for example `staff.yourdomain.com`, or a second Worker's `*.workers.dev` address).
2. Point it at the same Worker: in Cloudflare, Workers & Pages, the `orin` Worker, Settings, Domains & Routes, add a custom domain. (A second `workers.dev` address needs a second Worker connected to this repository.)
3. In the build settings add the variable `VITE_STAFF_HOST` with that hostname (no `https://`, no path), then redeploy.
4. In Supabase, Authentication, URL Configuration, add `https://<staff hostname>/**` to the redirect URLs so Google sign-in can return there.

Result: on the staff hostname only `/staff`, `/admin` and `/college` answer; any other path goes to the staff sign-in.
On the public hostname those three paths show a notice with a link to the staff address. Staff sign in again on the staff hostname, because browsers keep sessions per address.
The database still checks the role on every request, whichever address is used.
Leave `VITE_STAFF_HOST` unset to keep one address.

## Two addresses on workers.dev (no domain needed)

Address format is `<worker name>.<account name>.workers.dev`. Today: `orin.orinapp.workers.dev`. Add a second Worker named `orin-staff`:

1. Cloudflare, Workers & Pages, Create, Import a repository: pick this repository. Name it `orin-staff`.
2. Build command `npm run build`. Deploy command `npx wrangler deploy --config wrangler.staff.jsonc`. Production branch `main`.
3. On BOTH Workers (`orin` and `orin-staff`) add the build variable `VITE_STAFF_HOST` = `orin-staff.orinapp.workers.dev`, plus the same `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (publishable key) that `orin` already has. Rebuild both.
4. Supabase, Authentication, URL Configuration: add `https://orin-staff.orinapp.workers.dev/**` to the redirect URLs.
5. Do step 3 last: once `VITE_STAFF_HOST` is set, `/admin` and `/college` stop answering on the public address.

To rename the account part (`orinapp`), use Workers & Pages, "Your subdomain", Change. That moves both Workers, so repeat steps 3 and 4 with the new name and update the Razorpay webhook only if it points at a workers.dev address (it points at Supabase, so it does not).

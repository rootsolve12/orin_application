# Security testing

Black-box checks as a signed-out visitor, written to `reports/Security_Report.xlsx`:
response headers, files that must not be served, row-level security on sensitive tables,
signed-out writes, protected functions, storage, payment webhook signature, and sign-in.
Nothing here can change data: writes are sent empty and must be refused.

    npm install
    BASE_URL=https://orin.orinapp.workers.dev SUPABASE_URL=<url> SUPABASE_KEY=<publishable key> npm test

Use only the public publishable key. Never put a service-role key here.

# Load testing

Hits the public pages with concurrent requests and writes `reports/Load_Report.xlsx`
(requests, errors, requests per second, p50, p95, p99, pass or fail).

    npm install
    BASE_URL=https://orin.orinapp.workers.dev REQUESTS=100 CONCURRENCY=5,20 npm test

A test passes with 0 errors and p95 at or below `MAX_P95_MS` (default 1500). It only calls the static site, not the database.

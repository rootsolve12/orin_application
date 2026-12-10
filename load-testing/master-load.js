import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 10,
  duration: '15s',
  thresholds: {
    checks: ['rate==1'],
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate==0'],
  },
};

export default function () {
  const response = http.get(`${__ENV.ORIN_API_URL || 'http://127.0.0.1:5000'}/health`);
  check(response, {
    'health is successful': result => result.status === 200,
    'health reports readiness for requests': result => result.json('status') === 'ok',
  });
  sleep(1);
}

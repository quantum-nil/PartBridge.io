import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8000';

export const options = {
  stages: [
    { duration: '15s', target: 10 },
    { duration: '30s', target: 25 },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<300'],
    http_req_failed: ['rate<0.01'],
  },
};

export default function () {
  const endpoints = [
    '/api/search/universal?q=skf+6205-2RS&limit=5',
    '/api/suppliers/intelligence',
    '/api/procurement/dashboard',
    '/api/inventory/abc-xyz',
    '/api/spend/intelligence',
    '/api/maintenance/analytics',
  ];
  const url = `${BASE_URL}${endpoints[Math.floor(Math.random() * endpoints.length)]}`;
  const res = http.get(url);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'latency < 300ms': (r) => r.timings.duration < 300,
  });
  sleep(0.2);
}

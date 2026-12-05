
'use strict';

const run = document.getElementById('run');
const results = document.getElementById('results');

const expectedOrigin =
  'https://urdu-ai-writer-content.khuram042.workers.dev';

const MAX_REQUESTS = 6;
const DELAY_MS = 2000;

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

if (location.origin !== expectedOrigin) {

  results.textContent =
    'Open this test on the deployed Urdu AI Writer website.';

} else {

  results.textContent =
    'Ready. Improved test: maximum 6 requests with 2-second delays.';

  run.disabled = false;

  run.addEventListener('click', async () => {

    run.disabled = true;
    results.textContent = 'Starting safe test...\n\n';

    let rateLimited = false;

    try {

      for (let i = 1; i <= MAX_REQUESTS; i++) {

        const r = await fetch('/api/generate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            text: '',
            format: 'article'
          }),
          redirect: 'error',
          cache: 'no-store'
        });

        const body = await r.text();

        results.textContent +=
          `Request ${i}: HTTP ${r.status}\n`;

        results.textContent +=
          `${body.slice(0, 500)}\n\n`;

        if (r.status === 429) {

          rateLimited = true;

          results.textContent +=
            'HTTP 429 DETECTED.\n';

          results.textContent +=
            'Retry-After: ' +
            (r.headers.get('Retry-After') || 'Not provided') +
            '\n';

          results.textContent +=
            'Check the Urdu message to confirm the local rate limiter.\n';

          break;

        }

        if (r.status !== 400) {

          results.textContent +=
            'Unexpected response. Test stopped.\n';

          break;

        }

        if (i < MAX_REQUESTS) {

          results.textContent +=
            'Waiting 2 seconds...\n\n';

          await sleep(DELAY_MS);

        }

      }

      if (!rateLimited) {

        results.textContent +=
          'HTTP 429 not observed. Further verification required.\n';

      }

    } catch (e) {

      results.textContent +=
        'Test error: ' + e.message + '\n';

    }

    results.textContent +=
      '\nTest finished. Do not repeatedly reload and run.';

  });

}

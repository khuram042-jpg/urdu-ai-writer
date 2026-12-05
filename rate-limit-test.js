
'use strict';

const run = document.getElementById('run');
const results = document.getElementById('results');

const expectedOrigin =
  'https://urdu-ai-writer-content.khuram042.workers.dev';

if (location.origin !== expectedOrigin) {

  results.textContent =
    'Open this test on the deployed Urdu AI Writer website, not as a local file.';

} else {

  results.textContent =
    'Ready. Click once after 60 seconds without generation requests.';

  run.disabled = false;

  run.addEventListener('click', async () => {

    run.disabled = true;
    results.textContent = '';

    const statuses = [];

    try {

      for (let i = 1; i <= 4; i++) {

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

        statuses.push(r.status);

        const body = await r.text();

        results.textContent +=
          `Request ${i}: HTTP ${r.status}\n${body.slice(0, 500)}\n\n`;

        if (![400, 429].includes(r.status)) break;

      }

      results.textContent += statuses.includes(429)
        ? 'HTTP 429 observed. Check the Urdu message to confirm the local rate limiter.'
        : 'No HTTP 429 observed. Protection not yet verified.';

    } catch (e) {

      results.textContent +=
        '\nTest stopped: ' + e.message;

    }

    results.textContent +=
      '\nTest finished. Do not repeatedly reload and run.';

  });

}

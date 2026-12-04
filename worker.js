
// Urdu AI Writer - Reliable Gemini API
// Automatic Retry, Exponential Backoff and Timeout

const P = {
  youtube: 'Write in Urdu (natural Pakistani Urdu). From the notes below create: 5 YouTube title ideas, a 15-second opening hook, a scene-by-scene script, a description, chapter timestamps, and 10 tags.',

  article: 'Write in Urdu. From the notes below create a blog article with a title, a meta description under 160 characters, H2/H3 headings, and an FAQ. Do not invent statistics or facts.',

  social: 'Write in Urdu. From the notes below create three posts: Facebook, Instagram caption, and LinkedIn. Keep each suited to its platform.'
};

const MAX_ATTEMPTS = 3;
const TIMEOUT_MS = 30000;
const BASE_DELAY_MS = 2000;

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

const json = (o, status = 200) =>
  new Response(JSON.stringify(o), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store'
    }
  });

async function generate(request, env) {

  let b;

  try {
    b = await request.json();
  } catch {
    return json({
      error: 'درخواست درست نہیں ہے۔'
    }, 400);
  }

  if (
    !b ||
    typeof b.text !== 'string' ||
    !b.text.trim() ||
    b.text.length > 8000 ||
    !Object.prototype.hasOwnProperty.call(P, b.format)
  ) {
    return json({
      error: 'درست متن لکھیں۔ زیادہ سے زیادہ 8000 حروف استعمال کریں۔'
    }, 400);
  }

  if (!env.GEMINI_API_KEY) {
    return json({
      error: 'سرور کی ترتیب مکمل نہیں ہے۔'
    }, 500);
  }

  const model =
    env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const payload = JSON.stringify({
    contents: [{
      parts: [{
        text: P[b.format] + '\n\nNotes:\n' + b.text
      }]
    }]
  });

  for (
    let attempt = 1;
    attempt <= MAX_ATTEMPTS;
    attempt++
  ) {

    const controller = new AbortController();

    const timeout = setTimeout(
      () => controller.abort(),
      TIMEOUT_MS
    );

    try {

      const r = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': env.GEMINI_API_KEY
        },
        body: payload,
        signal: controller.signal
      });

      const d = await r.json().catch(() => null);

      if (r.ok) {

        const text = d?.candidates?.[0]?.content?.parts
          ?.map(x => x.text || '')
          .join('') || '';

        if (text.trim()) {
          return json({ text });
        }

        return json({
          error: 'تحریر تیار نہیں ہو سکی۔ اپنا متن تبدیل کرکے دوبارہ کوشش کریں۔'
        }, 502);
      }

      // Do not retry quota errors
      if (r.status === 429) {
        return json({
          error: 'اے آئی سروس کی استعمال کی حد تک پہنچ گئے ہیں۔ کچھ دیر بعد دوبارہ کوشش کریں۔'
        }, 429);
      }

      // Retry temporary server errors only
      const retryable = [
        408, 500, 502, 503, 504
      ].includes(r.status);

      if (!retryable) {

        console.error(
          'Gemini API rejected request',
          r.status
        );

        return json({
          error: 'اے آئی سروس میں خرابی ہے۔ براہ کرم کچھ دیر بعد کوشش کریں۔'
        }, 502);
      }

      console.warn(
        `Gemini temporary error: ${r.status}, attempt ${attempt}`
      );

    } catch (error) {

      console.warn(
        `Gemini request failed, attempt ${attempt}`,
        error.name
      );

    } finally {

      clearTimeout(timeout);

    }

    if (attempt < MAX_ATTEMPTS) {

      const delay =
        BASE_DELAY_MS * Math.pow(2, attempt - 1);

      await sleep(delay);

    }
  }

  return json({
    error: 'اس وقت اے آئی سروس پر زیادہ رش ہے۔ براہ کرم کچھ دیر بعد دوبارہ کوشش کریں۔'
  }, 503);
}

export default {

  async fetch(request, env) {

    const { pathname } = new URL(request.url);

    if (pathname === '/api/generate') {

      return request.method === 'POST'
        ? generate(request, env)
        : json({ error: 'Use POST' }, 405);

    }

    return env.ASSETS.fetch(request);
  }
};

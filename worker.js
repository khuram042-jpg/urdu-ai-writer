
// Urdu AI Writer - Reliable and Protected Gemini API
// Rate Limiting, Automatic Retry, Backoff and Timeout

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

const json = (o, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(o), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extraHeaders
    }
  });

// API Rate Limiting Protection
async function checkRateLimit(request, env) {

  if (!env.API_RATE_LIMITER) {
    console.error('Rate limiter binding missing');

    return json({
      error: 'سرور کی ترتیب مکمل نہیں ہے۔'
    }, 503);
  }

  const ip =
    request.headers.get('CF-Connecting-IP');

  if (!ip) {
    return json({
      error: 'درخواست کی تصدیق نہیں ہو سکی۔'
    }, 403);
  }

  try {

    const { success } =
      await env.API_RATE_LIMITER.limit({
        key: `generate:${ip}`
      });

    if (!success) {

      console.warn('API_RATE_LIMIT_EXCEEDED');

      return json({
        error: 'آپ نے ایک منٹ میں درخواستوں کی مقررہ حد پوری کر لی ہے۔ براہ کرم 60 سیکنڈ انتظار کریں اور دوبارہ کوشش کریں۔'
      }, 429, {
        'Retry-After': '60'
      });

    }

    return null;

  } catch {

    console.error('Rate limiter unavailable');

    return json({
      error: 'سروس عارضی طور پر دستیاب نہیں ہے۔ کچھ دیر بعد دوبارہ کوشش کریں۔'
    }, 503);

  }
}

// Gemini Content Generation
async function generate(request, env) {

  // Apply rate limit before contacting Gemini
  const blocked = await checkRateLimit(request, env);

  if (blocked) {
    return blocked;
  }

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
    typeof b.format !== 'string' ||
    !Object.prototype.hasOwnProperty.call(P, b.format)
  ) {
    return json({
      error: 'درست متن لکھیں۔ زیادہ سے زیادہ 8000 حروف استعمال کریں۔'
    }, 400);
  }

  if (!env.GEMINI_API_KEY) {
    console.error('Gemini API secret missing');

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

  // Automatic Retry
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

          console.log(
            `GEMINI_GENERATION_SUCCESS attempt=${attempt}`
          );

          return json({ text });

        }

        return json({
          error: 'تحریر تیار نہیں ہو سکی۔ اپنا متن تبدیل کرکے دوبارہ کوشش کریں۔'
        }, 502);
      }

      // Do not retry Gemini quota errors
      if (r.status === 429) {

        console.warn('GEMINI_QUOTA_LIMIT');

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

    // Exponential Backoff: 2 and 4 seconds
    if (attempt < MAX_ATTEMPTS) {

      const delay =
        BASE_DELAY_MS * Math.pow(2, attempt - 1);

      console.log(
        `GEMINI_RETRY_DELAY ${delay}ms`
      );

      await sleep(delay);

    }
  }

  console.warn('GEMINI_MAX_ATTEMPTS_REACHED');

  return json({
    error: 'اس وقت اے آئی سروس پر زیادہ رش ہے۔ براہ کرم کچھ دیر بعد دوبارہ کوشش کریں۔'
  }, 503);
}

// Cloudflare Worker Routing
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

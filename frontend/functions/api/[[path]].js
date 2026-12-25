// Cloudflare Pages Function: proxy semua request /api/* ke backend ASP.NET Core.
//
// Tujuan: frontend di https://<project>.pages.dev tetap memanggil /api (satu origin),
// sehingga tidak perlu CORS, tidak perlu mengubah BASE di frontend, dan URL media
// (/api/media/...) ikut diteruskan. Atur environment variable API_ORIGIN di
// Cloudflare Pages, mis. https://amanira-api.onrender.com (tanpa garis miring akhir).

const STRIP_REQUEST_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-length',
  'accept-encoding',
]);

const STRIP_RESPONSE_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-encoding',
  'content-length',
]);

function jsonError(status, message) {
  return new Response(JSON.stringify({ message }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

export async function onRequest(context) {
  const { request, env } = context;
  const origin = String(env.API_ORIGIN || '').trim().replace(/\/+$/, '');

  if (!origin) {
    return jsonError(500, 'API_ORIGIN belum dikonfigurasi di Cloudflare Pages.');
  }

  const incoming = new URL(request.url);
  let target;
  try {
    target = new URL(origin + incoming.pathname + incoming.search);
  } catch {
    return jsonError(500, 'API_ORIGIN tidak valid.');
  }

  const headers = new Headers();
  for (const [key, value] of request.headers) {
    const lower = key.toLowerCase();
    if (STRIP_REQUEST_HEADERS.has(lower)) continue;
    if (lower.startsWith('cf-')) continue;
    if (lower.startsWith('x-forwarded-') || lower === 'x-real-ip') continue;
    headers.set(key, value);
  }

  // Teruskan metadata klien dari Cloudflare ke backend. Tanpa ini backend hanya melihat
  // IP egress Cloudflare, sehingga rate limit per-IP (login, demo, donasi) berlaku
  // bersama untuk semua pengunjung. Nilai dari header klien sudah dibuang di atas.
  const clientIp = request.headers.get('cf-connecting-ip');
  if (clientIp) headers.set('x-forwarded-for', clientIp);
  headers.set('x-forwarded-proto', incoming.protocol.replace(':', ''));
  headers.set('x-forwarded-host', incoming.host);

  const init = {
    method: request.method,
    headers,
    redirect: 'manual',
  };

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    // Buffer body (termasuk multipart upload gambar, maks. 5 MB) agar kompatibel
    // dengan fetch di Cloudflare Workers/Pages Functions.
    init.body = await request.arrayBuffer();
  }

  let upstream;
  try {
    upstream = await fetch(target.toString(), init);
  } catch {
    return jsonError(502, 'Tidak dapat terhubung ke server API. Coba lagi sebentar lagi.');
  }

  const responseHeaders = new Headers();
  for (const [key, value] of upstream.headers) {
    const lower = key.toLowerCase();
    if (STRIP_RESPONSE_HEADERS.has(lower)) continue;
    responseHeaders.append(key, value);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

/**
 * BrandMap 用 Yahoo!ショッピング商品検索API V3 CORS中継プロキシ (Cloudflare Workers)
 *
 * 無料プラン: 1日10万リクエストまで無料（クレジットカード不要）
 *
 * 【デプロイ手順（約3分）】
 * 1. https://dash.cloudflare.com/ で無料アカウントを作成
 * 2. Workers & Pages → Create → Create Worker をクリック
 * 3. このファイルの中身をそのまま貼り付けて「Deploy」
 * 4. 表示された URL（例: https://yahoo-proxy.xxxx.workers.dev）を
 *    BrandMap の設定 →「Yahoo! 中継プロキシURL」に貼り付ける
 *
 * 【任意】Client ID をブラウザに保存したくない場合:
 * Cloudflare Workers の Settings → Variables and Secrets で
 * `YAHOO_CLIENT_ID` を登録しておけば、アプリ側の Client ID 欄は空でも動作します。
 */

const ALLOWED_ORIGINS = new Set([
  'https://hokanco.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

function getCorsHeaders(origin) {
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://hokanco.github.io';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const corsHeaders = getCorsHeaders(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== 'GET') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    const url = new URL(request.url);
    const query = (url.searchParams.get('query') || '').trim();
    const appid = (url.searchParams.get('appid') || env.YAHOO_CLIENT_ID || '').trim();
    const results = Math.min(Math.max(Number(url.searchParams.get('results') || 15), 1), 30);
    const sort = url.searchParams.get('sort') || '+price';

    if (!query) {
      return new Response(JSON.stringify({ error: 'query パラメータが必要です' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    if (!appid) {
      return new Response(JSON.stringify({ error: 'appid または Worker Secret YAHOO_CLIENT_ID が必要です' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    const yahooUrl = new URL('https://shopping.yahooapis.jp/ShoppingWebService/V3/itemSearch');
    yahooUrl.searchParams.set('appid', appid);
    yahooUrl.searchParams.set('query', query);
    yahooUrl.searchParams.set('results', String(results));
    yahooUrl.searchParams.set('sort', sort);

    const upstream = await fetch(yahooUrl.toString(), {
      headers: { Accept: 'application/json' },
    });
    const body = await upstream.text();

    return new Response(body, {
      status: upstream.status,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=120',
      },
    });
  },
};

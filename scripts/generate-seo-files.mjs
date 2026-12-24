// Post-build SEO files for the Dan Ghana SPA.
//
// Runs after `vite build` (see package.json "build"). It:
//   1. Writes dist/robots.txt (admin disallowed) and dist/sitemap.xml.
//   2. Injects absolute canonical / og:url / og:image into dist/index.html.
//   3. Writes static shells for /collection and each /product/:slug with
//      page-specific title, meta, canonical and crawlable fallback content,
//      so crawlers and WhatsApp/Facebook scrapers see real per-page data
//      without running JavaScript. The React app still boots from the shell.
//   4. Writes dist/404.html (noindex) so unknown URLs are real 404s.
//
// Site URL resolution, first match wins:
//   VITE_SITE_URL / SITE_URL env, then Vercel's production URL env vars.
// If none is set (plain local build), absolute URLs are skipped and only
// robots.txt + relative shells are written; nothing is invented.
//
// Product URLs come from Supabase when VITE_SUPABASE_URL +
// VITE_SUPABASE_ANON_KEY are set at build time. Otherwise the sample
// catalogue is used, matching what the site itself shows without Supabase.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dist = path.join(root, 'dist');

const SITE_NAME = 'Dan Ghana Textile and Apparel';
const DEFAULT_TITLE = 'Dan Ghana Textile & Apparel Kaduna | Shadda, Kaftan, Babban Riga';
const DEFAULT_DESCRIPTION =
  'Dan Ghana Textile and Apparel in Unguwar Rimi, Kaduna. Shop shadda, yadi, kaftan, babban riga and jallabiya, then order on WhatsApp. Open daily 10am-10pm.';

function siteUrl() {
  const raw =
    process.env.VITE_SITE_URL ||
    process.env.SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '') ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '');
  return raw.replace(/\/+$/, '');
}

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

async function fetchProducts() {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (url && key) {
    try {
      const res = await fetch(
        `${url.replace(/\/+$/, '')}/rest/v1/products?select=slug,name,category,price,description,image,in_stock&order=created_at.desc`,
        { headers: { apikey: key, Authorization: `Bearer ${key}` } },
      );
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows)) {
          return rows.map((r) => ({
            slug: r.slug,
            name: r.name,
            category: r.category,
            price: r.price,
            description: r.description ?? '',
            image: r.image ?? '',
            inStock: r.in_stock !== false,
          }));
        }
      }
      console.warn(`[seo] Supabase product fetch failed (${res.status}); using sample catalogue.`);
    } catch (err) {
      console.warn(`[seo] Supabase product fetch error (${err.message}); using sample catalogue.`);
    }
  }
  // Parse slugs/names from the sample catalogue the site falls back to.
  const src = await readFile(path.join(root, 'src/data/sampleProducts.ts'), 'utf8');
  const products = [];
  for (const m of src.matchAll(/slug:\s*'([^']+)',\s*\n\s*name:\s*'([^']+)',\s*\n\s*category:\s*'([^']+)',\s*\n\s*price:\s*(\d+),[\s\S]*?description:\s*'([^']*)',\s*\n\s*image:\s*'([^']*)',\s*\n\s*inStock:\s*(true|false)/g)) {
    products.push({
      slug: m[1],
      name: m[2],
      category: m[3],
      price: Number(m[4]),
      description: m[5].replace(/\s*\(Replace with real details\.\)\s*/g, ''),
      image: m[6],
      inStock: m[7] === 'true',
    });
  }
  return products;
}

function setTag(html, regex, replacement) {
  return regex.test(html) ? html.replace(regex, replacement) : html.replace('</head>', `    ${replacement}\n  </head>`);
}

/** Clone the built shell with page-specific head data + fallback body. */
function pageShell(shell, { title, description, canonicalPath, image, type = 'website', noindex = false, fallback, jsonLd, base }) {
  let html = shell;
  const canonical = base ? `${base}${canonicalPath}` : canonicalPath;
  const absImage = image
    ? image.startsWith('http')
      ? image
      : base
        ? `${base}${image}`
        : image
    : base
      ? `${base}/brand/logo-mark.png`
      : '/brand/logo-mark.png';

  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`);
  html = setTag(html, /<meta\s+name="description"[^>]*>/, `<meta name="description" content="${esc(description)}" />`);
  html = setTag(
    html,
    /<meta\s+name="robots"[^>]*>/,
    `<meta name="robots" content="${noindex ? 'noindex, nofollow' : 'index, follow'}" />`,
  );
  html = setTag(html, /<link\s+rel="canonical"[^>]*>/, `<link rel="canonical" href="${esc(canonical)}" />`);
  html = setTag(html, /<meta\s+property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(title)}" />`);
  html = setTag(html, /<meta\s+property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(description)}" />`);
  html = setTag(html, /<meta\s+property="og:type"[^>]*>/, `<meta property="og:type" content="${type}" />`);
  html = setTag(html, /<meta\s+property="og:url"[^>]*>/, `<meta property="og:url" content="${esc(canonical)}" />`);
  html = setTag(html, /<meta\s+property="og:image"[^>]*>/, `<meta property="og:image" content="${esc(absImage)}" />`);
  html = setTag(html, /<meta\s+name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${esc(title)}" />`);
  html = setTag(html, /<meta\s+name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${esc(description)}" />`);
  html = setTag(html, /<meta\s+name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${esc(absImage)}" />`);
  if (jsonLd) {
    html = html.replace(
      '</head>',
      `    <script type="application/ld+json" id="page-json-ld">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>\n  </head>`,
    );
  }
  if (fallback) {
    html = html.replace(/<div id="root">[\s\S]*?<\/div>\s*<script type="module"/, `<div id="root">${fallback}</div>\n    <script type="module"`);
  }
  return html;
}

const base = siteUrl();
const shell = await readFile(path.join(dist, 'index.html'), 'utf8');
const products = await fetchProducts();
const today = new Date().toISOString().slice(0, 10);

// Home shell with absolute canonical/OG when the site URL is known.
if (base) {
  await writeFile(
    path.join(dist, 'index.html'),
    pageShell(shell, { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, canonicalPath: '/', base }),
  );
}

// Collection shell (canonical always /collection, query variants consolidate here).
await mkdir(path.join(dist, 'collection'), { recursive: true });
await writeFile(
  path.join(dist, 'collection', 'index.html'),
  pageShell(shell, {
    title: 'Shop Shadda, Kaftan & Babban Riga in Kaduna | Dan Ghana Collection',
    description:
      'Browse fabrics and apparel at Dan Ghana, Unguwar Rimi, Kaduna: shadda, yadi, kaftan, babban riga and jallabiya. Order on WhatsApp, open daily 10am-10pm.',
    canonicalPath: '/collection',
    base,
    fallback: `<main><h1>Our collection</h1><p>Fabrics and apparel from Dan Ghana Textile and Apparel, Kaduna. Order on WhatsApp: +233 554 353 939.</p><ul>${products
      .map((p) => `<li><a href="/product/${esc(p.slug)}">${esc(p.name)}</a></li>`)
      .join('')}</ul></main>`,
  }),
);

// Product shells with Product structured data.
for (const p of products) {
  if (!p.slug || !p.name) continue;
  const priceText = `₦${Number(p.price || 0).toLocaleString('en-NG')}`;
  const description =
    p.description ||
    `${p.name} at Dan Ghana Textile and Apparel, Kaduna. ${priceText}. Order on WhatsApp, open daily 10am-10pm.`;
  const dir = path.join(dist, 'product', p.slug);
  await mkdir(dir, { recursive: true });
  await writeFile(
    path.join(dir, 'index.html'),
    pageShell(shell, {
      title: `${p.name} in Kaduna | ${SITE_NAME}`,
      description,
      canonicalPath: `/product/${p.slug}`,
      image: p.image || undefined,
      type: 'product',
      base,
      fallback: `<main><h1>${esc(p.name)}</h1><p>${esc(description)}</p><p>${esc(priceText)}${p.inStock ? '' : ' - currently unavailable'}</p><p><a href="/collection">Back to collection</a> - order on WhatsApp: +233 554 353 939</p></main>`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: p.name,
        description,
        category: p.category,
        image: p.image ? (p.image.startsWith('http') ? p.image : base ? `${base}${p.image}` : p.image) : undefined,
        brand: { '@type': 'Brand', name: SITE_NAME },
        offers: {
          '@type': 'Offer',
          priceCurrency: 'NGN',
          price: Number(p.price || 0),
          availability: p.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          url: base ? `${base}/product/${p.slug}` : undefined,
          seller: { '@type': 'ClothingStore', name: SITE_NAME },
        },
      },
    }),
  );
}

// Real 404 page (noindex). vercel.json no longer rewrites unknown paths.
await writeFile(
  path.join(dist, '404.html'),
  pageShell(shell, {
    title: `Page not found | ${SITE_NAME}`,
    description: DEFAULT_DESCRIPTION,
    canonicalPath: '/404',
    noindex: true,
    base,
    fallback: `<main><h1>Page not found</h1><p><a href="/">Back to home</a></p></main>`,
  }),
);

// robots.txt
const robots = [
  'User-agent: *',
  'Allow: /',
  'Disallow: /admin',
  ...(base ? ['', `Sitemap: ${base}/sitemap.xml`] : []),
  '',
].join('\n');
await writeFile(path.join(dist, 'robots.txt'), robots);

// sitemap.xml (absolute URLs only; skipped with a warning if URL unknown)
if (base) {
  const urls = [
    { loc: `${base}/`, priority: '1.0' },
    { loc: `${base}/collection`, priority: '0.9' },
    ...products
      .filter((p) => p.slug)
      .map((p) => ({ loc: `${base}/product/${p.slug}`, priority: '0.8' })),
  ];
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map(
      (u) =>
        `  <url><loc>${esc(u.loc)}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>${u.priority}</priority></url>`,
    ),
    '</urlset>',
    '',
  ].join('\n');
  await writeFile(path.join(dist, 'sitemap.xml'), xml);
  console.log(`[seo] robots.txt + sitemap.xml (${urls.length} URLs) for ${base}; ${products.length} product shells.`);
} else {
  console.warn(
    '[seo] No site URL known (set VITE_SITE_URL, or deploy on Vercel) - wrote robots.txt and page shells, skipped sitemap.xml and absolute canonical/OG URLs.',
  );
}

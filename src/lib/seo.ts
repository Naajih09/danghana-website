import { useEffect } from 'react';
import { STORE } from '../config';

export const SITE_NAME = 'Dan Ghana Textile and Apparel';
export const DEFAULT_TITLE = 'Dan Ghana Textile & Apparel Kaduna | Shadda, Kaftan, Babban Riga';
export const DEFAULT_DESCRIPTION =
  'Dan Ghana Textile and Apparel in Unguwar Rimi, Kaduna. Shop shadda, yadi, kaftan, babban riga and jallabiya, then order on WhatsApp. Open daily 10am-10pm.';

type SeoOptions = {
  title?: string;
  description?: string;
  /** Canonical path, without query string. Defaults to the current pathname. */
  path?: string;
  image?: string;
  type?: 'website' | 'product';
  noindex?: boolean;
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
};

function setMeta(selector: string, attrs: Record<string, string>) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    document.head.appendChild(el);
  }
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
}

function absolute(url: string): string {
  return url.startsWith('http') ? url : `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`;
}

/** Store structured data shared by the home page (also in index.html for non-JS crawlers). */
export function storeJsonLd(): Record<string, unknown> {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return {
    '@context': 'https://schema.org',
    '@type': 'ClothingStore',
    name: SITE_NAME,
    slogan: STORE.motto,
    description: DEFAULT_DESCRIPTION,
    url: origin ? `${origin}/` : undefined,
    logo: origin ? `${origin}/brand/logo-mark.png` : undefined,
    image: origin ? `${origin}/brand/logo-mark.png` : undefined,
    email: STORE.email,
    telephone: STORE.phones[0],
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Bus Stop Unguwar Rimi, Shehu Laminu Road',
      addressLocality: 'Kaduna',
      addressCountry: 'NG',
    },
    openingHoursSpecification: {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      opens: '10:00',
      closes: '22:00',
    },
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'sales',
      telephone: `+${STORE.whatsappNumber}`,
      availableLanguage: ['English', 'Hausa'],
    },
  };
}

/**
 * Per-page SEO for the SPA: title, description, canonical, Open Graph /
 * Twitter cards, robots and optional JSON-LD. Canonical/OG URLs are built
 * from the live origin, so no domain is hard-coded.
 */
export function useSeo(options: SeoOptions = {}) {
  const { title, description, path, image, type, noindex, jsonLd } = options;
  const jsonLdKey = jsonLd ? JSON.stringify(jsonLd) : '';

  useEffect(() => {
    const pageTitle = title ?? DEFAULT_TITLE;
    const pageDescription = description ?? DEFAULT_DESCRIPTION;
    const canonicalPath = path ?? window.location.pathname;
    const canonical = absolute(canonicalPath);
    const pageImage = absolute(image || '/brand/logo-mark.png');

    document.title = pageTitle;
    setMeta('meta[name="description"]', { name: 'description', content: pageDescription });
    setMeta('meta[name="robots"]', {
      name: 'robots',
      content: noindex ? 'noindex, nofollow' : 'index, follow',
    });

    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = canonical;

    setMeta('meta[property="og:title"]', { property: 'og:title', content: pageTitle });
    setMeta('meta[property="og:description"]', { property: 'og:description', content: pageDescription });
    setMeta('meta[property="og:type"]', { property: 'og:type', content: type ?? 'website' });
    setMeta('meta[property="og:url"]', { property: 'og:url', content: canonical });
    setMeta('meta[property="og:image"]', { property: 'og:image', content: pageImage });
    setMeta('meta[property="og:site_name"]', { property: 'og:site_name', content: SITE_NAME });
    setMeta('meta[property="og:locale"]', { property: 'og:locale', content: 'en_NG' });
    setMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' });
    setMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: pageTitle });
    setMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: pageDescription });
    setMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: pageImage });

    const existing = document.getElementById('page-json-ld');
    if (jsonLdKey) {
      const script = existing ?? document.createElement('script');
      script.id = 'page-json-ld';
      script.setAttribute('type', 'application/ld+json');
      script.textContent = jsonLdKey;
      if (!existing) document.head.appendChild(script);
    } else if (existing) {
      existing.remove();
    }
  }, [title, description, path, image, type, noindex, jsonLdKey]);
}

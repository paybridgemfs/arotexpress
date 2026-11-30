import React from 'react';
import type { Metadata } from 'next';
import CategoryDetailClientView from '@/src/components/CategoryDetailClientView';
import { getDB } from '@/app/lib/db';
import { toBengaliNumber } from '@/src/utils/bengali';

export const dynamic = 'force-dynamic';

function resolveAbsoluteUrl(url: string, baseUrl: string): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  const cleanBase = (baseUrl || '').replace(/\/+$/, '');
  const cleanPath = url.startsWith('/') ? url : `/${url}`;
  return cleanBase ? `${cleanBase}${cleanPath}` : cleanPath;
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const resolvedParams = await params;
  const catId = parseInt(resolvedParams.id, 10);
  const siteUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || '').trim();

  try {
    const DBManager = await getDB();
    const categories = DBManager.getCategories() || [];
    const settings: any = DBManager.getSettings() || {};
    const cat = categories.find((c: any) => c.id === catId || String(c.id) === String(resolvedParams.id));

    if (cat) {
      const siteName = (settings.site_name || '').trim();
      const title = siteName ? `${cat.bn} (${cat.en}) — ${siteName}` : `${cat.bn} (${cat.en})`;
      const brandNames = (cat.brands || []).map((b: any) => b.name).join(', ');
      const description = brandNames ? `${cat.bn}: ${brandNames}` : '';

      const isUrl = (v: unknown): v is string => typeof v === 'string' && (v.startsWith('http://') || v.startsWith('https://') || v.startsWith('/'));
      const rawImage = [cat.icon, (cat as any).image].find(isUrl) || '';
      const absoluteImageUrl = rawImage ? resolveAbsoluteUrl(rawImage, siteUrl) : '';

      const ogImages = absoluteImageUrl
        ? [
            {
              url: absoluteImageUrl,
              secureUrl: absoluteImageUrl,
              width: 800,
              height: 800,
              alt: `${cat.bn} (${cat.en})`,
              type: 'image/jpeg'
            }
          ]
        : [];

      return {
        title,
        description,
        openGraph: {
          title,
          description,
          url: siteUrl ? `${siteUrl.replace(/\/+$/, '')}/category/${cat.id}` : undefined,
          siteName: siteName || undefined,
          locale: 'bn_BD',
          type: 'website',
          images: ogImages
        },
        twitter: {
          card: absoluteImageUrl ? 'summary_large_image' : 'summary',
          title,
          description,
          images: absoluteImageUrl ? [absoluteImageUrl] : []
        }
      };
    }
  } catch {}

  return {
    title: '',
    description: ''
  };
}

export default async function CategoryDetailPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = await params;
  const categoryIdParam = resolvedParams.id;
  const numId = parseInt(categoryIdParam, 10);

  const siteUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || '').trim();
  const cleanSiteUrl = siteUrl.replace(/\/+$/, '');
  let category: any = null;
  let settings: any = {};
  try {
    const DBManager = await getDB();
    const categories = DBManager.getCategories() || [];
    settings = DBManager.getSettings() || {};
    category = categories.find((c: any) => c.id === numId || String(c.id) === String(categoryIdParam));
  } catch (err) {
    console.error('SSR Category fetch error:', err);
  }
  const siteName = (settings.site_name || '').trim();

  const jsonLd = category && cleanSiteUrl ? {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        'itemListElement': [
          {
            '@type': 'ListItem',
            'position': 1,
            'name': siteName || 'Home',
            'item': cleanSiteUrl
          },
          {
            '@type': 'ListItem',
            'position': 2,
            'name': category.bn,
            'item': `${cleanSiteUrl}/category/${category.id}`
          }
        ]
      },
      {
        '@type': 'ItemList',
        'name': category.bn,
        'itemListElement': (category.brands || []).map((b: any, index: number) => ({
          '@type': 'ListItem',
          'position': index + 1,
          'item': {
            '@type': 'Product',
            'name': b.name,
            'image': b.image ? resolveAbsoluteUrl(b.image, siteUrl) : undefined,
            'description': `${b.name}${b.unit ? ` (${b.unit})` : ''} - ৳${b.price}`,
            ...(siteName ? { 'brand': { '@type': 'Brand', 'name': siteName } } : {}),
            'offers': {
              '@type': 'Offer',
              'priceCurrency': 'BDT',
              'price': b.price,
              'availability': (b.stock !== undefined && b.stock > 0 && !b.force_stock_out) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'
            }
          }
        }))
      }
    ]
  } : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      {/* 
        Server-Pre-rendered SEO semantic information:
        Instant crawlability for Gemini, Google, and bots
      */}
      {category && (
        <section 
          className="seo-crawler-content" 
          aria-label={`${category.bn} পণ্য তালিকা`}
          style={{
            position: 'absolute',
            left: '-9999px',
            top: 'auto',
            width: '1px',
            height: '1px',
            overflow: 'hidden'
          }}
        >
          <h1>{category.bn} - {category.en}</h1>
          {category.brands && category.brands.length > 0 && (
            <ul>
              {category.brands.map((b: any, idx: number) => (
                <li key={`cat-brand-${idx}`}>
                  <strong>{b.name}</strong> - ৳{toBengaliNumber(b.price)} প্রতি {b.unit}
                  {b.stock !== undefined && ` (স্টক: ${toBengaliNumber(b.stock)})`}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Interactive client component */}
      <CategoryDetailClientView categoryIdParam={categoryIdParam} />
    </>
  );
}

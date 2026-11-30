import React from 'react';
import type { Metadata } from 'next';
import ProductDetailViewClient from '@/src/components/ProductDetailViewClient';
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
  params: Promise<{ id: string; productId: string }>;
}): Promise<Metadata> {
  const resolvedParams = await params;
  const catId = parseInt(resolvedParams.id, 10);
  const prodId = resolvedParams.productId;
  const siteUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || '').trim();

  try {
    const DBManager = await getDB();
    const categories = DBManager.getCategories() || [];
    const settings: any = DBManager.getSettings() || {};
    const cat = categories.find((c: any) => c.id === catId || String(c.id) === String(resolvedParams.id));

    if (cat && cat.brands) {
      let decodedProdId = prodId;
      try { decodedProdId = decodeURIComponent(prodId); } catch {}
      const prod = cat.brands.find((b: any) => String(b.id) === String(prodId) || String(b.name) === decodedProdId);
      if (prod) {
        const siteName = (settings.site_name || '').trim();
        const title = siteName ? `${prod.name}${prod.unit ? ` (${prod.unit})` : ''} — ${cat.bn} | ${siteName}` : `${prod.name}${prod.unit ? ` (${prod.unit})` : ''} — ${cat.bn}`;
        const description = `${prod.name}${prod.unit ? ` (${prod.unit})` : ''} — ৳${prod.price}`;

        const isUrl = (v: unknown): v is string => typeof v === 'string' && (v.startsWith('http://') || v.startsWith('https://') || v.startsWith('/'));
        const rawImage = isUrl(prod.image) ? prod.image : '';
        const absoluteImageUrl = rawImage ? resolveAbsoluteUrl(rawImage, siteUrl) : '';

        const ogImages = absoluteImageUrl
          ? [
              {
                url: absoluteImageUrl,
                secureUrl: absoluteImageUrl,
                width: 800,
                height: 800,
                alt: prod.name,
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
            url: siteUrl ? `${siteUrl.replace(/\/+$/, '')}/category/${cat.id}/product/${prod.id || prod.name}` : undefined,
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
    }
  } catch {}

  return {
    title: '',
    description: ''
  };
}

export default async function ProductDetailPage({
  params
}: {
  params: Promise<{ id: string; productId: string }>;
}) {
  const resolvedParams = await params;
  const categoryId = resolvedParams.id;
  const productId = resolvedParams.productId;
  const numCatId = parseInt(categoryId, 10);
  const siteUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || '').trim();
  const cleanSiteUrl = siteUrl.replace(/\/+$/, '');

  let category: any = null;
  let product: any = null;
  let settings: any = {};

  try {
    const DBManager = await getDB();
    const categories = DBManager.getCategories() || [];
    settings = DBManager.getSettings() || {};
    category = categories.find((c: any) => c.id === numCatId || String(c.id) === String(categoryId)) || null;

    if (category && category.brands) {
      product = category.brands.find((b: any) => String(b.id) === String(productId) || String(b.name) === decodeURIComponent(productId)) || null;
    }
  } catch {}

  const siteName = (settings.site_name || '').trim();
  const isUrl = (v: unknown): v is string => typeof v === 'string' && (v.startsWith('http://') || v.startsWith('https://') || v.startsWith('/'));
  const rawImage = isUrl(product?.image) ? product.image : '';
  const absoluteImageUrl = rawImage ? resolveAbsoluteUrl(rawImage, siteUrl) : '';

  const jsonLd = product && cleanSiteUrl ? {
    '@context': 'https://schema.org/',
    '@graph': [
      {
        '@type': 'Product',
        name: product.unit ? `${product.name} (${product.unit})` : product.name,
        image: absoluteImageUrl ? [absoluteImageUrl] : [],
        description: `${product.name}${product.unit ? ` (${product.unit})` : ''} — ৳${product.price}`,
        sku: product.id ? String(product.id) : undefined,
        ...(siteName ? { brand: { '@type': 'Brand', name: siteName } } : {}),
        offers: {
          '@type': 'Offer',
          url: `${cleanSiteUrl}/category/${category?.id || categoryId}/product/${product.id || product.name}`,
          priceCurrency: 'BDT',
          price: product.price,
          priceValidUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          itemCondition: 'https://schema.org/NewCondition',
          availability: product.force_stock_out || !product.stock || product.stock <= 0 ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
          ...(siteName ? { seller: { '@type': 'Organization', name: siteName } } : {})
        }
      },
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
            'name': category?.bn || '',
            'item': `${cleanSiteUrl}/category/${category?.id || categoryId}`
          },
          {
            '@type': 'ListItem',
            'position': 3,
            'name': product.name,
            'item': `${cleanSiteUrl}/category/${category?.id || categoryId}/product/${product.id || product.name}`
          }
        ]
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
      <ProductDetailViewClient
        categoryId={categoryId}
        productId={productId}
        initialCategory={
          category
            ? {
                ...category,
                image_delete_url: undefined,
                brands: Array.isArray(category.brands)
                  ? category.brands.map(({ cost_price, image_delete_url, ...pub }: any) => pub)
                  : []
              }
            : null
        }
        initialProduct={
          product
            ? (({ cost_price, image_delete_url, ...pub }: any) => pub)(product)
            : null
        }
      />
    </>
  );
}

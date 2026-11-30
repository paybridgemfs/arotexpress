import type { Metadata } from 'next';
import '../src/index.css';
import Providers from './providers';
import { getDB } from './lib/db';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function resolveAbsoluteUrl(url: string, baseUrl: string): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  const cleanBase = (baseUrl || '').replace(/\/+$/, '');
  const cleanPath = url.startsWith('/') ? url : `/${url}`;
  return cleanBase ? `${cleanBase}${cleanPath}` : cleanPath;
}

function extractDriveIdFromUrl(url: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const clean = url.trim();
  const proxyMatch = clean.match(/\/api\/gdrive\/image\/([a-zA-Z0-9_-]+)/);
  if (proxyMatch?.[1]) return proxyMatch[1];
  const lh3Match = clean.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
  if (lh3Match?.[1]) return lh3Match[1];
  const idMatch = clean.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch?.[1]) return idMatch[1];
  const fileMatch = clean.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch?.[1]) return fileMatch[1];
  return null;
}

function getFaviconCacheTag(url: string): string {
  if (!url) return '';
  const driveId = extractDriveIdFromUrl(url);
  if (driveId) return driveId.slice(0, 16);
  let hash = 0;
  for (let i = 0; i < url.length; i++) {
    hash = ((hash << 5) - hash + url.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}

function resolveLoaderLogoHref(url: string): string {
  if (!url) return '';
  const driveId = extractDriveIdFromUrl(url);
  if (driveId) return `/api/gdrive/image/${driveId}`;
  return url;
}

function sanitizePublicCategories(cats: any[]) {
  return (cats || []).map((c: any) => {
    const { image_delete_url, ...safeCat } = c || {};
    return {
      ...safeCat,
      brands: Array.isArray(safeCat.brands)
        ? safeCat.brands.map((b: any) => {
            const { cost_price, image_delete_url: _bDel, ...safeBrand } = b || {};
            return safeBrand;
          })
        : []
    };
  });
}

function sanitizePublicGroups(groups: any[]) {
  return (groups || []).map((g: any) => {
    const { image_delete_url, ...safeGroup } = g || {};
    return safeGroup;
  });
}

function sanitizePublicPackageProducts(items: any[]) {
  return (items || []).map((p: any) => {
    const { cost_price, image_delete_url, ...safePkg } = p || {};
    return safePkg;
  });
}

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || '').trim();
  const metadataBase = siteUrl ? new URL(siteUrl) : undefined;
  try {
    const DBManager = await getDB();
    const settings: any = DBManager.getSettings() || {};

    const siteName = (settings.site_name || '').trim();
    const siteTagline = (settings.site_tagline || '').trim();
    const headerTitle = (settings.header_title || '').trim();
    const description = (settings.header_subtitle || settings.site_tagline || '').trim();

    const bannerUrl = (settings.banner_url || '').trim();
    const absoluteBannerUrl = bannerUrl ? resolveAbsoluteUrl(bannerUrl, siteUrl) : '';

    const title = siteName && (siteTagline || headerTitle)
      ? `${siteName} — ${siteTagline || headerTitle}`
      : (siteName || siteTagline || headerTitle);

    const openGraphImages = absoluteBannerUrl
      ? [
          {
            url: absoluteBannerUrl,
            secureUrl: absoluteBannerUrl,
            width: 1200,
            height: 630,
            alt: siteName,
            type: 'image/jpeg',
          },
        ]
      : [];

    const customFavicon = (settings.favicon_image_url || '').trim();
    const faviconVersion = getFaviconCacheTag(customFavicon);
    const sameOriginFaviconUrl = customFavicon
      ? `/api/favicon?v=${encodeURIComponent(faviconVersion)}`
      : '';

    return {
      metadataBase,
      title: siteName
        ? {
            default: title,
            template: `%s | ${siteName}`,
          }
        : title,
      description,
      applicationName: siteName || undefined,
      authors: siteName ? [{ name: siteName }] : undefined,
      icons: sameOriginFaviconUrl
        ? {
            icon: [{ url: sameOriginFaviconUrl }],
            shortcut: [sameOriginFaviconUrl],
            apple: [sameOriginFaviconUrl],
          }
        : undefined,
      openGraph: {
        title,
        description,
        url: siteUrl || undefined,
        siteName: siteName || undefined,
        locale: 'bn_BD',
        type: 'website',
        images: openGraphImages,
      },
      twitter: {
        card: absoluteBannerUrl ? 'summary_large_image' : 'summary',
        title,
        description,
        images: absoluteBannerUrl ? [absoluteBannerUrl] : [],
      },
      robots: {
        index: true,
        follow: true,
        googleBot: {
          index: true,
          follow: true,
          'max-image-preview': 'large',
          'max-snippet': -1,
        },
      },
    };
  } catch {
    return {
      metadataBase,
      title: '',
      description: '',
    };
  }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const siteUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || '').trim();
  const cleanSiteUrl = siteUrl.replace(/\/+$/, '');
  let faviconUrl = '';
  let loaderLogoHref = '';
  let initialData: any = null;
  let ogImageUrl = '';

  try {
    const DBManager = await getDB();
    const rawSettings: any = DBManager.getSettings() || {};
    const settings: any = { ...rawSettings };
    delete settings.payment_verify_api_key;
    delete settings.payment_verify_api_url;

    if (settings.banner_url?.trim()) {
      ogImageUrl = resolveAbsoluteUrl(settings.banner_url.trim(), siteUrl);
    }

    const customFavicon = (settings.favicon_image_url || '').trim();
    if (customFavicon) {
      faviconUrl = `/api/favicon?v=${encodeURIComponent(getFaviconCacheTag(customFavicon))}`;
    }

    if (settings.logo_image_url?.trim()) {
      loaderLogoHref = resolveLoaderLogoHref(settings.logo_image_url.trim());
    }

    const rawGroups = sanitizePublicGroups(DBManager.getGroups() || []);
    const rawCategories = sanitizePublicCategories(DBManager.getCategories() || []);
    const rawPaymentMethods = DBManager.getPaymentMethods() || [];
    const rawDeliveryAreas = DBManager.getDeliveryAreas() || [];
    const rawPackageProducts = sanitizePublicPackageProducts(DBManager.getPackageProducts() || []);
    const rawFooterSettings = DBManager.getFooterSettings() || {};

    initialData = {
      groups: JSON.parse(JSON.stringify(rawGroups)),
      categories: JSON.parse(JSON.stringify(rawCategories)),
      settings: JSON.parse(JSON.stringify(settings)),
      footerSettings: JSON.parse(JSON.stringify(rawFooterSettings)),
      paymentMethods: JSON.parse(JSON.stringify(rawPaymentMethods)),
      deliveryAreas: JSON.parse(JSON.stringify(rawDeliveryAreas)),
      packageProducts: JSON.parse(JSON.stringify(rawPackageProducts)),
      defaultDeliveryFee: typeof settings.default_delivery_fee === 'number' ? settings.default_delivery_fee : 0
    };
  } catch {
    initialData = {
      groups: [],
      categories: [],
      settings: {},
      footerSettings: {},
      paymentMethods: [],
      deliveryAreas: [],
      packageProducts: [],
      defaultDeliveryFee: 0
    };
  }

  const dbSiteName = (initialData?.settings?.site_name || '').trim();
  const dbDescription = (initialData?.settings?.header_subtitle || initialData?.settings?.site_tagline || '').trim();
  const dbHelpline = (initialData?.settings?.site_helpline || '').trim();
  const dbAddress = (initialData?.settings?.site_address || '').trim();

  const jsonLd = cleanSiteUrl && dbSiteName ? {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${cleanSiteUrl}/#website`,
        url: cleanSiteUrl,
        name: dbSiteName,
        description: dbDescription,
        inLanguage: 'bn-BD',
        potentialAction: {
          '@type': 'SearchAction',
          target: `${cleanSiteUrl}/?search={search_term_string}`,
          'query-input': 'required name=search_term_string'
        }
      },
      {
        '@type': 'Organization',
        '@id': `${cleanSiteUrl}/#organization`,
        name: dbSiteName,
        url: cleanSiteUrl,
        ...(ogImageUrl || faviconUrl
          ? {
              logo: {
                '@type': 'ImageObject',
                url: ogImageUrl || faviconUrl,
                width: 512,
                height: 512
              }
            }
          : {}),
        ...(dbHelpline
          ? {
              contactPoint: {
                '@type': 'ContactPoint',
                telephone: dbHelpline,
                contactType: 'customer service',
                availableLanguage: ['Bengali', 'English']
              }
            }
          : {}),
        ...(dbAddress
          ? {
              address: {
                '@type': 'PostalAddress',
                streetAddress: dbAddress
              }
            }
          : {})
      },
      {
        '@type': 'OnlineStore',
        '@id': `${cleanSiteUrl}/#store`,
        name: dbSiteName,
        description: dbDescription,
        url: cleanSiteUrl,
        ...(ogImageUrl || faviconUrl ? { logo: ogImageUrl || faviconUrl } : {}),
        ...(ogImageUrl ? { image: ogImageUrl } : {}),
        currenciesAccepted: 'BDT',
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: dbSiteName,
          itemListElement: (initialData?.categories || []).slice(0, 10).map((cat: any) => ({
            '@type': 'OfferCatalog',
            name: cat.en ? `${cat.bn} (${cat.en})` : cat.bn,
            url: `${cleanSiteUrl}/category/${cat.id}`,
            itemListOrder: 'https://schema.org/ItemListOrderAscending',
            numberOfItems: (cat.brands || []).length,
            itemListElement: (cat.brands || []).slice(0, 5).map((b: any) => ({
              '@type': 'Offer',
              itemOffered: {
                '@type': 'Product',
                name: b.name,
                category: cat.bn,
                offers: {
                  '@type': 'Offer',
                  price: b.price,
                  priceCurrency: 'BDT',
                  availability: (b.stock !== undefined && b.stock > 0 && !b.force_stock_out) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
                  unitText: b.unit
                }
              }
            }))
          }))
        }
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${cleanSiteUrl}/#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            item: {
              '@id': cleanSiteUrl,
              name: dbSiteName
            }
          }
        ]
      },
      {
        '@type': 'ItemList',
        '@id': `${cleanSiteUrl}/#sitelinks-navigation`,
        name: dbSiteName,
        itemListElement: (initialData?.categories || []).map((cat: any, index: number) => ({
          '@type': 'SiteNavigationElement',
          position: index + 1,
          name: cat.en ? `${cat.bn} (${cat.en})` : cat.bn,
          url: `${cleanSiteUrl}/category/${cat.id}`
        }))
      }
    ]
  } : null;

  return (
    <html lang="bn" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <meta name="google" content="notranslate" />
        <meta name="googlebot" content="notranslate" />
        {loaderLogoHref && (
          <link rel="preload" as="image" href={loaderLogoHref} />
        )}
        <link rel="preconnect" href="https://i.ibb.co" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://i.ibb.co" />
        <link rel="preconnect" href="https://res.cloudinary.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
        {jsonLd && (
          <script
            id="schema-org-jsonld"
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
          />
        )}
      </head>
      <body suppressHydrationWarning>
        <div id="google_translate_element" style={{ display: 'none' }} aria-hidden="true" />
        <div id="root">
          <Providers initialData={initialData}>
            {children}
          </Providers>
        </div>
      </body>
    </html>
  );
}

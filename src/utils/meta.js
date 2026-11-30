// Utility to dynamically synchronize browser title safely with route and settings
export function updateAppMeta(settings, customTitle = null) {
  if (typeof document === 'undefined') return;

  try {
    if (customTitle && typeof customTitle === 'string') {
      if (document.title !== customTitle) {
        document.title = customTitle;
      }
      return;
    }

    if (!settings) return;

    const siteName = (settings.site_name || '').trim();
    const siteTagline = (settings.site_tagline || '').trim();
    
    const documentTitle = siteName && siteTagline ? `${siteName} — ${siteTagline}` : (siteName || siteTagline);
    if (document.title !== documentTitle) {
      document.title = documentTitle;
    }

    const favSource = (settings.favicon_image_url || '').trim();
    const existingIcon = document.querySelector("link[rel='icon']") || document.querySelector("link[rel='shortcut icon']");
    if (favSource) {
      let hash = 0;
      for (let i = 0; i < favSource.length; i++) {
        hash = ((hash << 5) - hash + favSource.charCodeAt(i)) | 0;
      }
      const nextHref = `/api/favicon?v=${Math.abs(hash).toString(36)}`;
      if (existingIcon) {
        if (existingIcon.getAttribute('href') !== nextHref) {
          existingIcon.setAttribute('href', nextHref);
        }
      } else {
        const link = document.createElement('link');
        link.rel = 'icon';
        link.href = nextHref;
        document.head.appendChild(link);
      }
    } else if (existingIcon) {
      existingIcon.remove();
    }
  } catch (e) {
    // Ignore DOM errors
  }
}

export function setPageTitle(title) {
  if (typeof document === 'undefined' || !title) return;
  try {
    if (document.title !== title) {
      document.title = title;
    }
  } catch (e) {
    // Graceful silent fallback
  }
}

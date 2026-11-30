"use client";
import React, { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';

const DEDUPE_INTERVAL_MS = 5000; // 5 seconds deduplication window

function hasDataChanged(prev: any, next: any): boolean {
  if (prev === next) return false;
  if (!prev && next) return true;
  if (prev && !next) return true;
  try {
    return JSON.stringify(prev) !== JSON.stringify(next);
  } catch {
    return true;
  }
}

interface StoreDataContextType {
  groups: any[];
  categories: any[];
  settings: any;
  footerSettings: any;
  setFooterSettings: React.Dispatch<React.SetStateAction<any>>;
  paymentMethods: any[];
  deliveryAreas: any[];
  packageProducts: any[];
  setPackageProducts: React.Dispatch<React.SetStateAction<any[]>>;
  defaultDeliveryFee: number;
  loading: boolean;
  isRevalidating: boolean;
  activeGroupTab: string;
  setActiveGroupTab: React.Dispatch<React.SetStateAction<string>>;
  searchQuery: string;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  lastOrder: any;
  setLastOrder: React.Dispatch<React.SetStateAction<any>>;
  activeGroups: any[];
  activeCategories: any[];
  fetchData: (force?: boolean) => Promise<void>;
  handleScrollToGroup: (groupKey: string) => void;
}

const StoreDataContext = createContext<StoreDataContextType | null>(null);

export function StoreDataProvider({
  children,
  initialData
}: {
  children: React.ReactNode;
  initialData?: {
    groups?: any[];
    categories?: any[];
    settings?: any;
    footerSettings?: any;
    paymentMethods?: any[];
    deliveryAreas?: any[];
    packageProducts?: any[];
    defaultDeliveryFee?: number;
  };
}) {
  // Initialize from SSR initialData (identical on server and initial client render)
  const [groups, setGroups] = useState<any[]>(() => initialData?.groups || []);
  const [categories, setCategories] = useState<any[]>(() => initialData?.categories || []);
  const [settings, setSettings] = useState<any>(() => initialData?.settings || null);
  const [footerSettings, setFooterSettings] = useState<any>(() => initialData?.footerSettings || null);
  const [paymentMethods, setPaymentMethods] = useState<any[]>(() => initialData?.paymentMethods || []);
  const [deliveryAreas, setDeliveryAreas] = useState<any[]>(() => initialData?.deliveryAreas || []);
  const [packageProducts, setPackageProducts] = useState<any[]>(() => initialData?.packageProducts || []);
  const [defaultDeliveryFee, setDefaultDeliveryFee] = useState<number>(() => initialData?.defaultDeliveryFee ?? 0);

  // Sync settings immediately if SSR initialData has maintenance mode or new settings
  useEffect(() => {
    if (initialData?.settings) {
      setSettings(initialData.settings);
    }
  }, [initialData?.settings]);

  // If SSR data is present, loading is false so SSR matches initial client render seamlessly
  const hasSSRData = Boolean(initialData);
  const [loading, setLoading] = useState<boolean>(() => !hasSSRData);
  const [isRevalidating, setIsRevalidating] = useState<boolean>(false);
  const [activeGroupTab, setActiveGroupTab] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [lastOrder, setLastOrder] = useState<any>(null);

  const isFetchingRef = useRef<boolean>(false);
  // If SSR already provided fresh data, seed lastFetchTimeRef so mount doesn't fire 6 redundant requests immediately
  const lastFetchTimeRef = useRef<number>(hasSSRData ? Date.now() : 0);

  const groupsRef = useRef(groups);
  groupsRef.current = groups;
  const categoriesRef = useRef(categories);
  categoriesRef.current = categories;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const footerSettingsRef = useRef(footerSettings);
  footerSettingsRef.current = footerSettings;
  const paymentMethodsRef = useRef(paymentMethods);
  paymentMethodsRef.current = paymentMethods;
  const deliveryAreasRef = useRef(deliveryAreas);
  deliveryAreasRef.current = deliveryAreas;
  const packageProductsRef = useRef(packageProducts);
  packageProductsRef.current = packageProducts;
  const defaultDeliveryFeeRef = useRef(defaultDeliveryFee);
  defaultDeliveryFeeRef.current = defaultDeliveryFee;

  const fetchData = useCallback(async (force: boolean = false) => {
    const now = Date.now();

    // Prevent overlapping parallel fetches
    if (isFetchingRef.current) {
      return;
    }

    // Deduplicate rapid consecutive revalidations unless forced (e.g. after admin update)
    if (!force && (now - lastFetchTimeRef.current < DEDUPE_INTERVAL_MS)) {
      return;
    }

    isFetchingRef.current = true;
    const hasExistingData = categoriesRef.current.length > 0 || groupsRef.current.length > 0 || settingsRef.current !== null;

    if (!hasExistingData) {
      setLoading(true);
    } else {
      setIsRevalidating(true);
    }

    try {
      const [catRes, setRes, footRes, payRes, areaRes, pkgRes] = await Promise.all([
        fetch('/api/categories'),
        fetch('/api/settings'),
        fetch('/api/footer-settings'),
        fetch('/api/payment-methods'),
        fetch('/api/delivery-areas'),
        fetch('/api/package-products')
      ]);

      if (pkgRes && pkgRes.ok) {
        const pkgData = await pkgRes.json();
        const fetchedPkg = Array.isArray(pkgData.products) ? pkgData.products : [];
        if (hasDataChanged(packageProductsRef.current, fetchedPkg)) {
          setPackageProducts(fetchedPkg);
        }
      }

      if (catRes.ok) {
        const data = await catRes.json();
        const fetchedGroups = Array.isArray(data.groups) ? data.groups : [];
        const rawCats = Array.isArray(data.categories) ? data.categories : [];
        const fetchedCats = rawCats.map((c: any) => ({
          ...c,
          icon: typeof c.icon === 'string' && c.icon.includes('pngimg.com') ? '' : c.icon,
          brands: Array.isArray(c.brands)
            ? c.brands.map((b: any) => ({
                ...b,
                image: typeof b.image === 'string' && b.image.includes('pngimg.com') ? '' : b.image
              }))
            : []
        }));

        if (hasDataChanged(groupsRef.current, fetchedGroups)) {
          setGroups(fetchedGroups);
        }
        if (hasDataChanged(categoriesRef.current, fetchedCats)) {
          setCategories(fetchedCats);
        }
      }

      if (setRes.ok) {
        const setData = await setRes.json();
        if (setData && typeof setData === 'object') {
          if (hasDataChanged(settingsRef.current, setData)) {
            setSettings(setData);
          }
          if (typeof setData.default_delivery_fee === 'number' && defaultDeliveryFeeRef.current !== setData.default_delivery_fee) {
            setDefaultDeliveryFee(setData.default_delivery_fee);
          }
        }
      }

      if (footRes.ok) {
        const footData = await footRes.json();
        if (footData && typeof footData === 'object') {
          if (hasDataChanged(footerSettingsRef.current, footData)) {
            setFooterSettings(footData);
          }
        }
      }

      if (payRes.ok) {
        const payData = await payRes.json();
        if (Array.isArray(payData)) {
          if (hasDataChanged(paymentMethodsRef.current, payData)) {
            setPaymentMethods(payData);
          }
        }
      }

      if (areaRes.ok) {
        const areaData = await areaRes.json();
        if (areaData) {
          const areas = Array.isArray(areaData.areas) ? areaData.areas : [];
          if (hasDataChanged(deliveryAreasRef.current, areas)) {
            setDeliveryAreas(areas);
          }
          if (typeof areaData.default_delivery_fee === 'number' && defaultDeliveryFeeRef.current !== areaData.default_delivery_fee) {
            setDefaultDeliveryFee(areaData.default_delivery_fee);
          }
        }
      }

      lastFetchTimeRef.current = Date.now();
    } catch (err) {
      console.error('StoreDataContext fetch error:', err);
    } finally {
      isFetchingRef.current = false;
      setLoading(false);
      setIsRevalidating(false);
    }
  }, []);

  // Initial background revalidation on mount
  useEffect(() => {
    fetchData(false);
  }, [fetchData]);

  // Window visibility / focus revalidation: refresh in the background when returning to tab
  useEffect(() => {
    const handleRevalidate = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchData(false);
      }
    };

    window.addEventListener('visibilitychange', handleRevalidate);
    window.addEventListener('focus', handleRevalidate);
    return () => {
      window.removeEventListener('visibilitychange', handleRevalidate);
      window.removeEventListener('focus', handleRevalidate);
    };
  }, [fetchData]);

  const activeGroups = useMemo(() => {
    return groups.filter((g) => g.is_active !== false);
  }, [groups]);

  const activeCategories = useMemo(() => {
    const activeGroupKeys = new Set(activeGroups.map((g) => g.key));
    return categories.filter((c) => activeGroupKeys.has(c.group));
  }, [activeGroups, categories]);

  const handleScrollToGroup = useCallback((groupKey: string) => {
    setActiveGroupTab(groupKey);
    const doScroll = () => {
      const el = document.getElementById(`group-${groupKey}`);
      if (el) {
        const header = document.querySelector('header');
        const headerOffset = header ? header.offsetHeight : 110;
        const bodyRect = document.body.getBoundingClientRect().top;
        const elementRect = el.getBoundingClientRect().top;
        const elementPosition = elementRect - bodyRect;
        const offsetPosition = elementPosition - (headerOffset + 14);

        window.scrollTo({
          top: Math.max(0, offsetPosition),
          behavior: 'smooth'
        });
      }
    };

    if (window.location.pathname !== '/') {
      window.location.href = `/#group-${groupKey}`;
    } else {
      doScroll();
    }
  }, []);

  return (
    <StoreDataContext.Provider
      value={{
        groups,
        categories,
        settings,
        footerSettings,
        setFooterSettings,
        paymentMethods,
        deliveryAreas,
        packageProducts,
        setPackageProducts,
        defaultDeliveryFee,
        loading,
        isRevalidating,
        activeGroupTab,
        setActiveGroupTab,
        searchQuery,
        setSearchQuery,
        lastOrder,
        setLastOrder,
        activeGroups,
        activeCategories,
        fetchData,
        handleScrollToGroup
      }}
    >
      {children}
    </StoreDataContext.Provider>
  );
}

export function useStoreData() {
  const context = useContext(StoreDataContext);
  if (!context) {
    throw new Error('useStoreData must be used within StoreDataProvider');
  }
  return context;
}

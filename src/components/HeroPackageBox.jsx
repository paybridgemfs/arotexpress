"use client";
import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  Package,
  Plus,
  Minus,
  ArrowRight,
  Info
} from 'lucide-react';
import { toBengaliNumber } from '../utils/bengali.js';
import { useStoreData } from '../context/StoreDataContext';
import { useCart } from '../context/CartContext.jsx';
import { usePackageBox } from '../context/PackageBoxContext.jsx';

export default function HeroPackageBox() {
  const router = useRouter();
  const { packageProducts = [], categories = [], settings = {} } = useStoreData();
  const { showToast } = useCart();
  const {
    packageQuantities,
    isHydrated,
    getQty,
    increment,
    decrement
  } = usePackageBox();

  // Map linked catalog products by ID and name for live stock / force_stock_out validation
  const catalogStockMap = useMemo(() => {
    const byId = new Map();
    const byName = new Map();
    (Array.isArray(categories) ? categories : []).forEach((cat) => {
      (Array.isArray(cat.brands) ? cat.brands : []).forEach((b) => {
        if (b.id != null) byId.set(String(b.id), b);
        if (b.name) byName.set(String(b.name).trim().toLowerCase(), b);
      });
    });
    return { byId, byName };
  }, [categories]);

  const getProductStockMeta = (prod) => {
    const linked =
      (prod.product_id != null && catalogStockMap.byId.get(String(prod.product_id))) ||
      (prod.product_name && catalogStockMap.byName.get(String(prod.product_name).trim().toLowerCase())) ||
      null;
    if (!linked) {
      return { isOutOfStock: false, maxStock: null };
    }
    const numStock = linked.stock !== undefined && linked.stock !== null ? Number(linked.stock) : null;
    const isOutOfStock = Boolean(linked.force_stock_out) || (numStock !== null && numStock <= 0);
    return { isOutOfStock, maxStock: numStock };
  };

  const handleSafeIncrement = (prod) => {
    const { isOutOfStock, maxStock } = getProductStockMeta(prod);
    if (isOutOfStock) {
      showToast(`${prod.product_name} বর্তমানে স্টক শেষ`);
      return;
    }
    const currentQty = getQty(prod.id);
    if (maxStock !== null && currentQty >= maxStock) {
      showToast(`${prod.product_name} সর্বোচ্চ ${toBengaliNumber(maxStock)}টি স্টকে রয়েছে`);
      return;
    }
    increment(prod.id);
  };

  // Minimum distinct package products required as configured by admin
  const minItems = Math.max(1, parseInt(settings?.package_min_items || 1, 10));

  // Active package products sorted by slot_number (1 to 10)
  const activeProducts = useMemo(() => {
    const list = Array.isArray(packageProducts) ? packageProducts : [];
    return list
      .filter((p) => p.is_active !== false)
      .sort((a, b) => (a.slot_number || 0) - (b.slot_number || 0));
  }, [packageProducts]);

  // Divide into 2 parts: Part 1 (first 5 items) and Part 2 (next 5 items)
  const sideAProducts = useMemo(() => {
    return activeProducts.slice(0, 5);
  }, [activeProducts]);

  const sideBProducts = useMemo(() => {
    return activeProducts.slice(5, 10);
  }, [activeProducts]);

  // Calculations for selected package (using persisted packageQuantities)
  const selectedItems = useMemo(() => {
    const items = [];
    activeProducts.forEach((p) => {
      const qty = packageQuantities[p.id] || 0;
      if (qty > 0) {
        const regPrice = Number(p.regular_price) || 0;
        const fnlPrice = Number(p.final_price) || Math.max(0, regPrice - (Number(p.discount_amount) || 0));
        const discountEach = Math.max(0, regPrice - fnlPrice);

        items.push({
          productId: p.product_id || p.id,
          packageProductId: p.id,
          slot_number: p.slot_number,
          product_name: p.product_name,
          brand: p.product_name,
          unit: p.unit,
          qty,
          regular_price: regPrice,
          final_price: fnlPrice,
          price: fnlPrice,
          discount_amount: discountEach,
          total: fnlPrice * qty,
          savings: discountEach * qty
        });
      }
    });
    return items;
  }, [activeProducts, packageQuantities]);

  // Distinct products count: how many distinct package products are selected (regardless of quantity)
  const distinctProductsCount = selectedItems.length;
  // Total quantity of all units across selected products
  const totalQuantity = selectedItems.reduce((sum, it) => sum + it.qty, 0);

  const subtotal = selectedItems.reduce((sum, it) => sum + (it.regular_price * it.qty), 0);
  const totalSavings = selectedItems.reduce((sum, it) => sum + it.savings, 0);
  const packageTotal = selectedItems.reduce((sum, it) => sum + it.total, 0);

  // Must select at least minItems DIFFERENT products to proceed
  const canOrder = distinctProductsCount >= minItems;

  // Handle Proceed to Order Checkout
  const handleOrderNow = () => {
    if (distinctProductsCount < minItems) {
      showToast(`প্যাকেজ অর্ডার করতে কমপক্ষে ${toBengaliNumber(minItems)}টি ভিন্ন পণ্য নির্বাচন করুন (বর্তমানে ${toBengaliNumber(distinctProductsCount)}টি নেওয়া হয়েছে)`);
      return;
    }

    for (const item of selectedItems) {
      const prod = activeProducts.find((p) => p.id === item.packageProductId);
      if (!prod) continue;
      const { isOutOfStock, maxStock } = getProductStockMeta(prod);
      if (isOutOfStock) {
        showToast(`${prod.product_name} বর্তমানে স্টক শেষ — অনুগ্রহ করে এটি বাদ দিন`);
        return;
      }
      if (maxStock !== null && item.qty > maxStock) {
        showToast(`${prod.product_name} স্টকে মাত্র ${toBengaliNumber(maxStock)}টি আছে`);
        return;
      }
    }

    try {
      const packageOrderPayload = {
        items: selectedItems,
        subtotal: subtotal,
        discount_total: totalSavings,
        package_subtotal: packageTotal,
        total_amount: packageTotal
      };

      if (typeof window !== 'undefined') {
        sessionStorage.setItem('package_order_data', JSON.stringify(packageOrderPayload));
        localStorage.setItem('arot_active_package_order', JSON.stringify(packageOrderPayload));
      }

      router.push('/checkout?mode=package');
    } catch (e) {
      console.error('Package order navigation error:', e);
      router.push('/checkout?mode=package');
    }
  };

  if (activeProducts.length === 0) {
    return null;
  }

  return (
    <motion.div
      id="hero-package-box"
      className="hero-package-box"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      style={{
        background: '#FFFFFF',
        borderRadius: '14px',
        border: '1px solid var(--rule)',
        boxShadow: 'var(--shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        width: '100%',
        maxWidth: '540px',
        fontSize: '14px'
      }}
    >
      {/* Crisp Supermarket Box Header */}
      <div
        style={{
          padding: '10px 14px',
          borderBottom: '1px solid var(--rule)',
          background: '#F4F7F5',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <Package size={15} style={{ color: 'var(--green)', flexShrink: 0 }} />
          <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--ink)' }}>
          আড়ৎ মূল্য পেতে প্রি-অর্ডার করুন
          </span>
          <span
            style={{
              fontSize: '10.5px',
              fontWeight: '600',
              color: minItems > 1 ? 'var(--green)' : 'var(--muted)',
              background: minItems > 1 ? 'var(--green-mist)' : '#E5E9E7',
              padding: '2px 7px',
              borderRadius: '5px'
            }}
          >
            কমপক্ষে {toBengaliNumber(minItems)}টি ভিন্ন পণ্য
          </span>
        </div>

        {(
          <span
            style={{
              fontSize: '11px',
              fontWeight: '700',
              fontVariantNumeric: 'tabular-nums',
              color: 'var(--green-dark)',
              background: 'var(--green-mist)',
              border: '1px solid rgba(11, 110, 79, 0.16)',
              padding: '2px 8px',
              borderRadius: '6px'
            }}
          >
            সাশ্রয়: ৳{toBengaliNumber(totalSavings)}
          </span>
        )}
      </div>

      {/* 2-Part (2 Columns) Compact Grid: Side 1 (5 items) & Side 2 (5 items) */}
      <div
        className="package-columns-container"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          padding: '8px 10px',
          alignItems: 'start'
        }}
      >
        {/* Side 1: Products 1 to 5 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
          {sideAProducts.map((prod) => {
            const { isOutOfStock, maxStock } = getProductStockMeta(prod);
            return (
              <PackageProductRow
                key={`pkg-sideA-${prod.slot_number || prod.id}`}
                product={prod}
                qty={getQty(prod.id)}
                isOutOfStock={isOutOfStock}
                maxStock={maxStock}
                onInc={() => handleSafeIncrement(prod)}
                onDec={() => decrement(prod.id)}
              />
            );
          })}
        </div>

        {/* Side 2: Products 6 to 10 */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            minWidth: 0,
            borderLeft: '1px solid var(--rule)',
            paddingLeft: '8px'
          }}
        >
          {sideBProducts.map((prod) => {
            const { isOutOfStock, maxStock } = getProductStockMeta(prod);
            return (
              <PackageProductRow
                key={`pkg-sideB-${prod.slot_number || prod.id}`}
                product={prod}
                qty={getQty(prod.id)}
                isOutOfStock={isOutOfStock}
                maxStock={maxStock}
                onInc={() => handleSafeIncrement(prod)}
                onDec={() => decrement(prod.id)}
              />
            );
          })}
        </div>
      </div>

      {/* Crisp Box Footer */}
      <div
        style={{
          borderTop: '1px solid var(--rule)',
          background: '#F8FAF9',
          padding: '10px 14px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px'
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '5px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '11.5px', color: 'var(--muted)', fontWeight: 600 }}>মোট:</span>
            <span style={{ fontSize: '16px', fontWeight: '800', color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
              ৳{toBengaliNumber(packageTotal)}
            </span>
            {distinctProductsCount > 0 && (
              <span
                style={{
                  fontSize: '11.5px',
                  color: canOrder ? 'var(--green)' : '#DC2626',
                  fontWeight: '600'
                }}
              >
                ({toBengaliNumber(distinctProductsCount)}/{toBengaliNumber(minItems)}টি ভিন্ন পণ্য{totalQuantity > distinctProductsCount ? ` • মোট ${toBengaliNumber(totalQuantity)}টি` : ''})
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleOrderNow}
          disabled={!canOrder}
          title={!canOrder ? `কমপক্ষে ${toBengaliNumber(minItems)}টি ভিন্ন পণ্য নির্বাচন করুন` : 'প্যাকেজ অর্ডার সম্পন্ন করতে চেকআউট করুন'}
          style={{
            padding: '8px 14px',
            background: canOrder ? 'var(--green)' : '#E5E9E7',
            color: canOrder ? '#FFFFFF' : '#6B7280',
            border: 'none',
            borderRadius: '8px',
            fontSize: '12.5px',
            fontWeight: '700',
            cursor: canOrder ? 'pointer' : 'not-allowed',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            transition: 'background 0.15s ease'
          }}
        >
          <span>
            {canOrder
              ? `অর্ডার করুন (${toBengaliNumber(distinctProductsCount)}টি পণ্য)`
              : distinctProductsCount === 0
              ? 'পণ্য সিলেক্ট করুন'
              : `কমপক্ষে ${toBengaliNumber(minItems)}টি ভিন্ন পণ্য নিন`}
          </span>
          <ArrowRight size={14} color={canOrder ? '#FFFFFF' : '#6B7280'} />
        </button>
      </div>
    </motion.div>
  );
}

// Compact, Minimal Product Row with Guaranteed High-Contrast Stepper
function PackageProductRow({ product, qty, isOutOfStock = false, maxStock = null, onInc, onDec }) {
  const regPrice = Number(product.regular_price) || 0;
  const fnlPrice = Number(product.final_price) || Math.max(0, regPrice - (Number(product.discount_amount) || 0));
  const isSelected = qty > 0;
  const atStockLimit = isOutOfStock || (maxStock !== null && qty >= maxStock);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '4px 6px',
        borderRadius: '7px',
        background: isSelected ? 'var(--green-mist)' : 'transparent',
        border: `1px solid ${isSelected ? 'rgba(11, 110, 79, 0.25)' : 'transparent'}`,
        opacity: isOutOfStock ? 0.65 : 1,
        transition: 'background 0.14s ease, border-color 0.14s ease',
        minWidth: 0,
        gap: '6px'
      }}
    >
      {/* Product Name & Pricing */}
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
        <span
          style={{
            fontSize: '12.5px',
            fontWeight: isSelected ? '700' : '600',
            color: 'var(--ink)',
            lineHeight: '1.25',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}
          title={`${product.product_name} (${product.unit})`}
        >
          {product.product_name}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontVariantNumeric: 'tabular-nums' }}>
          {regPrice > fnlPrice && (
            <span style={{ fontSize: '10.5px', textDecoration: 'line-through', color: 'var(--muted)' }}>
              ৳{toBengaliNumber(regPrice)}
            </span>
          )}
          <span
            style={{
              fontSize: '12.5px',
              fontWeight: '700',
              color: isSelected ? 'var(--green)' : 'var(--ink)'
            }}
          >
            ৳{toBengaliNumber(fnlPrice)}
          </span>
          <span style={{ fontSize: '10px', fontWeight: '600', color: 'var(--muted)' }}>
            /{product.unit}
          </span>
        </div>
      </div>

      {/* Stepper Controls (- / +) or Out-of-Stock Badge */}
      {isOutOfStock && qty === 0 ? (
        <span
          style={{
            fontSize: '10px',
            fontWeight: '700',
            color: '#DC2626',
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            padding: '2px 6px',
            borderRadius: '5px',
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}
        >
          স্টক শেষ
        </span>
      ) : (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '2px',
            background: '#F4F7F5',
            borderRadius: '6px',
            padding: '2px',
            border: '1px solid var(--rule)',
            flexShrink: 0
          }}
        >
          <button
            type="button"
            onClick={onDec}
            disabled={qty === 0}
            title="পরিমাণ কমান"
            style={{
              width: '23px',
              height: '23px',
              borderRadius: '4px',
              border: qty > 0 ? '1px solid var(--rule)' : 'none',
              background: qty > 0 ? '#FFFFFF' : 'transparent',
              cursor: qty > 0 ? 'pointer' : 'default',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 0
            }}
          >
            <Minus size={11} color={qty > 0 ? '#111827' : '#9CA3AF'} strokeWidth={2.3} />
          </button>

          <span
            style={{
              minWidth: '18px',
              textAlign: 'center',
              fontSize: '11.5px',
              fontWeight: '700',
              fontVariantNumeric: 'tabular-nums',
              color: isSelected ? 'var(--green)' : 'var(--muted)'
            }}
          >
            {toBengaliNumber(qty)}
          </span>

          <button
            type="button"
            onClick={onInc}
            disabled={atStockLimit}
            title={isOutOfStock ? 'স্টক শেষ' : (atStockLimit ? 'সর্বোচ্চ স্টক সীমা' : 'পরিমাণ বাড়ান')}
            style={{
              width: '23px',
              height: '23px',
              borderRadius: '4px',
              border: 'none',
              background: atStockLimit ? '#E5E9E7' : (isSelected ? 'var(--green)' : 'var(--green-mist)'),
              cursor: atStockLimit ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 0,
              transition: 'background 0.15s ease'
            }}
          >
            <Plus size={11} color={atStockLimit ? '#9CA3AF' : (isSelected ? '#FFFFFF' : '#0B6E4F')} strokeWidth={2.5} />
          </button>
        </div>
      )}
    </div>
  );
}

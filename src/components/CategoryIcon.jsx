"use client";
import React, { useState, useEffect } from 'react';
import Image from 'next/image';

export default function CategoryIcon({
  icon,
  category,
  size = 24,
  className = '',
  style = {},
  fill = false
}) {
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  useEffect(() => {
    setImageError(false);
    setImageLoaded(false);
  }, [icon]);

  // Check if icon is a valid image/logo URL
  const isImageUrl =
    typeof icon === 'string' &&
    !icon.includes('pngimg.com') &&
    (icon.startsWith('http://') ||
      icon.startsWith('https://') ||
      icon.startsWith('/') ||
      icon.startsWith('blob:') ||
      icon.startsWith('data:image'));

  if (isImageUrl && !imageError) {
    const isBlobOrData = icon.startsWith('blob:') || icon.startsWith('data:image');
    const numericSize = typeof size === 'number' ? size : parseInt(size, 10) || 48;

    if (fill) {
      return (
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...style
          }}
          className={className}
        >
          {!imageLoaded && (
            <div
              className="cat-icon-skeleton skeleton-shimmer"
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: '8px'
              }}
            />
          )}
          {isBlobOrData ? (
            <img
              src={icon}
              alt={category?.bn || 'Category Logo'}
              className="cat-logo-image"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                padding: '1px',
                opacity: imageLoaded ? 1 : 0,
                transition: 'opacity 0.2s ease'
              }}
              onLoad={() => setImageLoaded(true)}
              onError={() => setImageError(true)}
            />
          ) : (
            <Image
              src={icon}
              alt={category?.bn || 'Category Logo'}
              fill
              sizes="(max-width: 640px) 33vw, (max-width: 1024px) 20vw, 160px"
              className="cat-logo-image"
              referrerPolicy="no-referrer"
              priority
              style={{
                objectFit: 'contain',
                padding: '8px',
                opacity: imageLoaded ? 1 : 0,
                transition: 'opacity 0.2s ease'
              }}
              onLoad={() => setImageLoaded(true)}
              onError={() => setImageError(true)}
            />
          )}
        </div>
      );
    }

    if (isBlobOrData) {
      return (
        <div
          style={{
            position: 'relative',
            width: `${numericSize}px`,
            height: `${numericSize}px`,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...style
          }}
          className={className}
        >
          {!imageLoaded && (
            <div
              className="cat-icon-skeleton skeleton-shimmer"
              style={{
                width: `${numericSize}px`,
                height: `${numericSize}px`,
                borderRadius: '8px'
              }}
            />
          )}
          <img
            src={icon}
            alt={category?.bn || 'Category Logo'}
            className="cat-logo-image"
            style={{
              width: `${numericSize}px`,
              height: `${numericSize}px`,
              objectFit: 'contain',
              borderRadius: '4px',
              opacity: imageLoaded ? 1 : 0,
              transition: 'opacity 0.2s ease'
            }}
            onLoad={() => setImageLoaded(true)}
            onError={() => setImageError(true)}
          />
        </div>
      );
    }

    return (
      <div
        style={{
          position: 'relative',
          width: `${numericSize}px`,
          height: `${numericSize}px`,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          ...style
        }}
        className={className}
      >
        {!imageLoaded && (
          <div
            className="cat-icon-skeleton skeleton-shimmer"
            style={{
              width: `${numericSize}px`,
              height: `${numericSize}px`,
              borderRadius: '8px'
            }}
          />
        )}
        <Image
          src={icon}
          alt={category?.bn || 'Category Logo'}
          width={numericSize}
          height={numericSize}
          className="cat-logo-image"
          referrerPolicy="no-referrer"
          priority
          style={{
            width: `${numericSize}px`,
            height: `${numericSize}px`,
            objectFit: 'contain',
            borderRadius: '4px',
            opacity: imageLoaded ? 1 : 0,
            transition: 'opacity 0.2s ease'
          }}
          onLoad={() => setImageLoaded(true)}
          onError={() => setImageError(true)}
        />
      </div>
    );
  }

  // If icon is an emoji string from DB
  if (typeof icon === 'string' && icon.trim().length > 0 && icon.trim().length <= 4 && !icon.includes('/') && !icon.includes('.')) {
    return (
      <span
        className="cat-emoji"
        style={{
          fontSize: fill ? '48px' : (typeof size === 'number' ? `${Math.min(size, 48)}px` : '36px'),
          lineHeight: 1,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          ...style
        }}
      >
        {icon}
      </span>
    );
  }

  return null;
}

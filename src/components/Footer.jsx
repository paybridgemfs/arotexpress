"use client";
import React, { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  Truck,
  ShieldCheck,
  Wallet,
  RotateCcw,
  Headphones,
  Clock,
  Award,
  Sparkles,
  Package,
  Phone,
  Mail,
  MapPin,
  ChevronRight,
  Send,
  CheckCircle2,
  Lock,
  ExternalLink,
  Layers,
  HeartHandshake
} from 'lucide-react';
import { useStoreData } from '../context/StoreDataContext';
import { useCart } from '../context/CartContext';
import FooterPolicyModal from './FooterPolicyModal.jsx';
import SocialButtons from './SocialButtons.jsx';

// Clean Lucide Icon mapper for dynamic trust strip icons
const getTrustIcon = (iconName, size = 18) => {
  switch (iconName) {
    case 'Truck': return <Truck size={size} />;
    case 'ShieldCheck': return <ShieldCheck size={size} />;
    case 'Wallet': return <Wallet size={size} />;
    case 'RotateCcw': return <RotateCcw size={size} />;
    case 'Headphones': return <Headphones size={size} />;
    case 'Clock': return <Clock size={size} />;
    case 'Award': return <Award size={size} />;
    case 'Package': return <Package size={size} />;
    case 'HeartHandshake': return <HeartHandshake size={size} />;
    case 'Lock': return <Lock size={size} />;
    default: return <Sparkles size={size} />;
  }
};

export default function Footer() {
  const router = useRouter();
  const { settings = {}, footerSettings = {}, activeGroups = [], handleScrollToGroup } = useStoreData();
  const { showToast } = useCart();

  // Modals state
  const [policyModal, setPolicyModal] = useState({ isOpen: false, tab: 'return' });

  // Newsletter state
  const [subscriberEmail, setSubscriberEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);
  const [subscribedSuccess, setSubscribedSuccess] = useState(false);

  const topTrust = footerSettings?.top_trust_strip || {};
  const brandSection = footerSettings?.brand_section || {};
  const quickLinksSection = footerSettings?.quick_links || {};
  const categoryLinksSection = footerSettings?.category_links || {};
  const newsletterSection = footerSettings?.newsletter_section || {};
  const paymentBadges = footerSettings?.payment_badges || {};
  const copyrightBar = footerSettings?.copyright_bar || {};

  // Handle Quick Link Click
  const handleQuickLinkClick = (link) => {
    if (!link) return;
    if (link.action === 'track_order') {
      router.push('/track');
    } else if (link.action?.startsWith('policy_')) {
      const tabName = link.action.replace('policy_', '');
      setPolicyModal({ isOpen: true, tab: tabName });
    } else if (link.url) {
      if (link.url.startsWith('http://') || link.url.startsWith('https://')) {
        window.open(link.url, '_blank', 'noopener,noreferrer');
      } else if (link.url.startsWith('#group-')) {
        const groupKey = link.url.replace('#group-', '');
        handleScrollToGroup(groupKey);
      } else {
        router.push(link.url);
      }
    }
  };

  // Handle Category Click
  const handleCategoryClick = (target) => {
    if (!target) return;
    if (target === 'package_box') {
      const el = document.getElementById('hero-package-box');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      } else {
        router.push('/#hero-package-box');
      }
      return;
    }

    // Scroll to group
    handleScrollToGroup(target);
  };

  // Handle Newsletter Submit
  const handleNewsletterSubmit = async (e) => {
    e.preventDefault();
    const cleanEmail = subscriberEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      if (showToast) showToast('সঠিক ইমেইল অ্যাড্রেস লিখুন (যেমন: name@example.com)', 'error');
      return;
    }

    setSubscribing(true);
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contact: cleanEmail })
      });
      const data = await res.json();
      if (res.ok) {
        setSubscribedSuccess(true);
        setSubscriberEmail('');
        if (showToast) showToast(data.message || 'ধন্যবাদ! অফার আপডেটে যুক্ত হয়েছেন', 'success');
      } else {
        if (showToast) showToast(data.error || 'যুক্ত হতে সমস্যা হয়েছে, পরে চেষ্টা করুন', 'error');
      }
    } catch (err) {
      if (showToast) showToast('সার্ভার রেসপন্স করছে না, পরে চেষ্টা করুন', 'error');
    } finally {
      setSubscribing(false);
    }
  };

  const helpline = brandSection.helpline || settings?.site_helpline || '';
  const helplineClean = String(helpline)
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
    .replace(/[^0-9+]/g, '');
  const supportEmail = brandSection.email || '';
  const siteAddress = brandSection.address || settings?.site_address || settings?.footer_address || '';
  const siteBrandTitle = brandSection.title || settings?.site_name || '';
  const siteBrandSubtitle = brandSection.subtitle || settings?.site_tagline || '';
  const copyrightText = copyrightBar.copyright_text || settings?.footer_text || '';

  return (
    <>
      <footer className="arot-master-footer">
        
        {/* 1. TOP TRUST FEATURES STRIP */}
        {topTrust.enabled === true && Array.isArray(topTrust.items) && topTrust.items.length > 0 && (
          <div className="footer-trust-strip-wrap">
            <div className="footer-trust-strip-inner">
              <div className="footer-trust-grid">
                {topTrust.items
                  .filter((item) => item.enabled !== false)
                  .map((item, idx) => (
                    <div key={item.id || idx} className="footer-trust-card">
                      <div className="footer-trust-icon-box">
                        {getTrustIcon(item.icon, 18)}
                      </div>
                      <div className="footer-trust-text-box">
                        <h4 className="footer-trust-title">{item.title}</h4>
                        <p className="footer-trust-subtitle">{item.subtitle}</p>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {/* 2. MAIN 4-COLUMN FOOTER CONTAINER */}
        <div className="footer-main-container">
          <div className="footer-columns-grid">

            {/* COLUMN 1: BRAND & CONTACT */}
            {brandSection.enabled === true && (
              <div className="footer-col footer-col-brand">
                <div className="footer-brand-header">
                  {settings?.logo_image_url ? (
                    <div style={{ position: 'relative', width: '160px', height: '42px', marginBottom: '8px' }}>
                      <Image
                        src={settings.logo_image_url}
                        alt={siteBrandTitle}
                        fill
                        sizes="160px"
                        style={{ objectFit: 'contain', objectPosition: 'left center' }}
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  ) : siteBrandTitle ? (
                    <h3 className="footer-brand-title">{siteBrandTitle}</h3>
                  ) : null}
                  {siteBrandSubtitle && <span className="footer-brand-tagline">{siteBrandSubtitle}</span>}
                </div>
                
                {brandSection.description && (
                  <p className="footer-brand-desc">
                    {brandSection.description}
                  </p>
                )}

                <div className="footer-contact-list">
                  {helpline && (
                    <a href={`tel:${helplineClean}`} className="footer-contact-item footer-contact-phone">
                      <div className="footer-contact-icon">
                        <Phone size={13} />
                      </div>
                      <div>
                        {brandSection.helpline_label && <span className="footer-contact-label">{brandSection.helpline_label}</span>}
                        <strong className="footer-contact-value">{helpline}</strong>
                      </div>
                    </a>
                  )}

                  {supportEmail && (
                    <a href={`mailto:${supportEmail}`} className="footer-contact-item">
                      <div className="footer-contact-icon">
                        <Mail size={13} />
                      </div>
                      <div>
                        <span className="footer-contact-label">ইমেইল সাপোর্ট</span>
                        <span className="footer-contact-value">{supportEmail}</span>
                      </div>
                    </a>
                  )}

                  {siteAddress && (
                    <div className="footer-contact-item">
                      <div className="footer-contact-icon">
                        <MapPin size={13} />
                      </div>
                      <div>
                        <span className="footer-contact-label">ঠিকানা</span>
                        <span className="footer-contact-value">{siteAddress}</span>
                      </div>
                    </div>
                  )}

                  {brandSection.working_hours && (
                    <div className="footer-contact-item">
                      <div className="footer-contact-icon">
                        <Clock size={13} />
                      </div>
                      <div>
                        <span className="footer-contact-label">কাজের সময়সূচী</span>
                        <span className="footer-contact-value">{brandSection.working_hours}</span>
                      </div>
                    </div>
                  )}
                </div>

                {brandSection.show_socials !== false && Array.isArray(settings?.social_links) && settings.social_links.length > 0 && (
                  <div className="footer-social-wrapper" style={{ marginTop: '12px' }}>
                    <span style={{ fontSize: '11.5px', fontWeight: '600', color: 'var(--ink, #333)', display: 'block', marginBottom: '6px' }}>
                      আমাদের সাথে যুক্ত থাকুন:
                    </span>
                    <SocialButtons variant="inline" />
                  </div>
                )}
              </div>
            )}

            {/* COLUMN 2: QUICK LINKS & CUSTOMER CARE */}
            {quickLinksSection.enabled === true && Array.isArray(quickLinksSection.links) && quickLinksSection.links.length > 0 && (
              <div className="footer-col footer-col-links">
                {quickLinksSection.title && (
                  <h4 className="footer-col-title">
                    {quickLinksSection.title}
                  </h4>
                )}
                <ul className="footer-links-list">
                  {quickLinksSection.links
                    .filter((l) => l.enabled !== false)
                    .map((link, idx) => (
                      <li key={link.id || idx}>
                        <button
                          type="button"
                          className="footer-link-btn"
                          onClick={() => handleQuickLinkClick(link)}
                        >
                          <ChevronRight size={12} className="footer-link-arrow" />
                          <span>{link.label}</span>
                        </button>
                      </li>
                    ))}
                </ul>
              </div>
            )}

            {/* COLUMN 3: POPULAR CATEGORIES */}
            {categoryLinksSection.enabled === true && (
              <div className="footer-col footer-col-categories">
                {categoryLinksSection.title && (
                  <h4 className="footer-col-title">
                    {categoryLinksSection.title}
                  </h4>
                )}
                <ul className="footer-links-list">
                  {categoryLinksSection.auto_categories !== false ? (
                    <>
                      {activeGroups.slice(0, 6).map((group) => (
                        <li key={group.key || group.id}>
                          <button
                            type="button"
                            className="footer-link-btn"
                            onClick={() => handleCategoryClick(group.key)}
                          >
                            <ChevronRight size={12} className="footer-link-arrow" />
                            <span>{group.bn || group.en}</span>
                          </button>
                        </li>
                      ))}
                    </>
                  ) : (
                    Array.isArray(categoryLinksSection.custom_links) &&
                    categoryLinksSection.custom_links
                      .filter((l) => l.enabled !== false)
                      .map((link, idx) => (
                        <li key={link.id || idx}>
                          <button
                            type="button"
                            className="footer-link-btn"
                            onClick={() => handleCategoryClick(link.target)}
                          >
                            <ChevronRight size={12} className="footer-link-arrow" />
                            <span>{link.label}</span>
                          </button>
                        </li>
                      ))
                  )}
                </ul>
              </div>
            )}

            {/* COLUMN 4: NEWSLETTER & SPECIAL OFFERS */}
            {newsletterSection.enabled === true && (
              <div className="footer-col footer-col-newsletter">
                {newsletterSection.title && (
                  <h4 className="footer-col-title">
                    {newsletterSection.title}
                  </h4>
                )}
                {newsletterSection.subtitle && (
                  <p className="footer-newsletter-sub">
                    {newsletterSection.subtitle}
                  </p>
                )}

                <form onSubmit={handleNewsletterSubmit} className="footer-newsletter-form">
                  <div className="footer-input-group">
                    <input
                      type="email"
                      required
                      value={subscriberEmail}
                      onChange={(e) => setSubscriberEmail(e.target.value)}
                      placeholder={newsletterSection.placeholder || ''}
                      className="footer-input-field"
                      disabled={subscribing}
                    />
                    <button
                      type="submit"
                      disabled={subscribing}
                      className="footer-subscribe-btn"
                      title={newsletterSection.button_text || ''}
                    >
                      {subscribing ? (
                        <div className="footer-spinner" />
                      ) : (
                        <>
                          <Send size={13} />
                          <span>{newsletterSection.button_text || ''}</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {subscribedSuccess && newsletterSection.success_msg && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="footer-newsletter-success"
                  >
                    <CheckCircle2 size={13} />
                    <span>{newsletterSection.success_msg}</span>
                  </motion.div>
                )}

                <div className="footer-security-note">
                  <Lock size={11} />
                  <span>আপনার ব্যক্তিগত তথ্যের গোপনীয়তা শতভাগ সুরক্ষিত।</span>
                </div>
              </div>
            )}

          </div>

          {/* 3. PAYMENT BADGES & PARTNERS STRIP */}
          {paymentBadges.enabled === true && Array.isArray(paymentBadges.items) && paymentBadges.items.length > 0 && (
            <div className="footer-payment-strip">
              {paymentBadges.title && (
                <div className="footer-payment-header">
                  <span className="footer-payment-title">
                    {paymentBadges.title}
                  </span>
                </div>
              )}
              <div className="footer-payment-badges-row">
                {paymentBadges.items
                  .filter((b) => b.enabled !== false)
                  .map((badge, idx) => (
                    <div
                      key={badge.id || idx}
                      className="footer-pay-badge"
                      style={{
                        borderColor: badge.color ? `${badge.color}33` : 'var(--rule, #e5e0d8)',
                        background: badge.bg || '#ffffff'
                      }}
                    >
                      <span
                        className="footer-pay-dot"
                        style={{ backgroundColor: badge.color || 'var(--green, #006C4C)' }}
                      />
                      <span className="footer-pay-name" style={{ color: badge.color || 'var(--ink, #333)' }}>
                        {badge.name || badge.label}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>

        {/* 4. BOTTOM COPYRIGHT & COMPLIANCE BAR */}
        {copyrightBar.enabled === true && (copyrightText || copyrightBar.sub_text) && (
          <div className="footer-bottom-bar">
            <div className="footer-bottom-inner">
              {copyrightText && (
                <div className="footer-copyright-text">
                  {copyrightText}
                </div>
              )}
              {copyrightBar.sub_text && (
                <div className="footer-security-stamp">
                  {copyrightBar.show_secure_badge !== false && <ShieldCheck size={13} color="var(--green, #006C4C)" />}
                  <span>{copyrightBar.sub_text}</span>
                </div>
              )}
            </div>
          </div>
        )}

      </footer>

      {/* Interactive Policy & Customer Care Modal */}
      {policyModal.isOpen && (
        <FooterPolicyModal
          isOpen={true}
          activeTab={policyModal.tab}
          settings={settings}
          footerSettings={footerSettings}
          onClose={() => setPolicyModal({ isOpen: false, tab: 'return' })}
        />
      )}
    </>
  );
}

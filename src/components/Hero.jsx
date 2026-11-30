"use client";
import React from 'react';
import { motion } from 'motion/react';
import { ArrowDown } from 'lucide-react';
import HeroPackageBox from './HeroPackageBox.jsx';
import SocialButtons from './SocialButtons.jsx';

export default function Hero({ settings, categories = [], onExploreClick }) {
  return (
    <motion.section
      className="hero"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
    >
      <motion.div
        initial={{ opacity: 0, x: -15 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.45, delay: 0.1 }}
      >
        {settings?.header_title && (
          <h1>
            <span>
              {settings.header_title.split(' ')[0]}{' '}
              <span className="accent">
                {settings.header_title.split(' ').slice(1, 4).join(' ')}
              </span>
              <br />
              {settings.header_title.split(' ').slice(4).join(' ')}
            </span>
          </h1>
        )}
        {settings?.header_subtitle && (
          <p className="lede">
            {settings.header_subtitle}
          </p>
        )}
        <motion.button
          className="cta"
          onClick={onExploreClick}
          whileTap={{ scale: 0.97 }}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
        >
          <span>লিস্ট দেখুন</span> <ArrowDown size={15} />
        </motion.button>
      </motion.div>

      {/* Right Column: Hero Package Box + Inline Social Buttons */}
      <div className="hero-right-cluster">
        <HeroPackageBox />
        <SocialButtons variant="inline" />
      </div>
    </motion.section>
  );
}



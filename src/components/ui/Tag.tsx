import React from 'react';
import type { LucideIcon } from 'lucide-react';

// outline: surface pill with a border, for status pills on the page
// background (Today's streak and minutes). lg is the 40 px header pill.
export type TagTone = 'neutral' | 'primary' | 'lime' | 'coral' | 'navy' | 'ember' | 'outline';
export type TagSize = 'sm' | 'md' | 'lg';

export type TagProps = {
  tone?: TagTone;
  size?: TagSize;
  icon?: LucideIcon | null;
  children: React.ReactNode;
  key?: React.Key;
};

// v2 pill for levels (B1), statuses (Done), exams (TCF Canada) and "New".
// Replaces the deleted Badge and Chip.
export function Tag({ tone = 'neutral', size = 'md', icon: Icon = null, children }: TagProps) {
  return (
    <span className={`v2-tag v2-tag--${tone} v2-tag--${size}`}>
      {Icon ? <Icon size={size === 'sm' ? 12 : size === 'lg' ? 16 : 14} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

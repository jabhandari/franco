import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { AppLink, type NavigateHandler } from './AppLink';

// App buttons. variant maps 1:1 to the existing button classes:
// primary -> .primary-button, text -> .text-button, retry -> .retry-button,
// reset -> .reset-button, nav -> .nav-button, report -> .report-button.
// wide stretches full width; centered shrinks to content and centers
// (the old .module-action treatment).
// No className/style escape hatches.
//
// v2 variants (FRA-243): solid (the v2 primary), secondary, ghost, link, in
// sizes sm and md. Legacy `primary` keeps its old look until its screens
// migrate; M5 makes it an alias of `solid`.
export type LegacyButtonVariant = 'primary' | 'text' | 'retry' | 'reset' | 'nav' | 'report';
export type V2ButtonVariant = 'solid' | 'secondary' | 'ghost' | 'link';
export type ButtonVariant = LegacyButtonVariant | V2ButtonVariant;
export type ButtonSize = 'sm' | 'md';

// Aria attribute values are caller-provided primitives by definition.
type AriaValue = string | number | boolean | undefined;

const VARIANT_CLASS: Record<LegacyButtonVariant, string> = {
  primary: 'primary-button',
  text: 'text-button',
  retry: 'retry-button',
  reset: 'reset-button',
  nav: 'nav-button',
  report: 'report-button',
};

const V2_VARIANTS: ReadonlySet<ButtonVariant> = new Set<ButtonVariant>(['solid', 'secondary', 'ghost', 'link']);

function isV2(variant: ButtonVariant): variant is V2ButtonVariant {
  return V2_VARIANTS.has(variant);
}

export type ButtonProps = {
  variant?: ButtonVariant;
  // v2 variants only.
  size?: ButtonSize;
  wide?: boolean;
  centered?: boolean;
  active?: boolean;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  loading?: boolean;
  icon?: LucideIcon | null;
  iconSize?: number;
  iconPosition?: 'before' | 'after';
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  // v2 only: render a link that looks like this button. With onNavigate,
  // plain clicks stay in the app; modified clicks open a new tab as usual.
  href?: string;
  onNavigate?: NavigateHandler;
  children?: React.ReactNode;
  // The <button>, for callers that move focus to it (the lesson player's
  // Continue after an answer is checked).
  ref?: React.Ref<HTMLButtonElement>;
  key?: React.Key;
  // Extra props spread onto the <button> (e.g. aria-label), but only
  // aria-* attributes are part of the contract.
  [ariaProp: `aria-${string}`]: AriaValue;
};

export function Button({
  variant = 'primary',
  size = 'md',
  wide = false,
  centered = false,
  active = false,
  type = 'button',
  disabled = false,
  loading = false,
  icon: Icon = null,
  iconSize = 18,
  iconPosition = 'before',
  href,
  onNavigate,
  onClick,
  children,
  ref,
  ...rest
}: ButtonProps) {
  const classes = (isV2(variant)
    ? ['v2-button', `v2-button--${variant}`, `v2-button--${size}`, wide ? 'v2-button--wide' : '', active ? 'v2-button--active' : '']
    : [VARIANT_CLASS[variant] || VARIANT_CLASS.primary, wide ? 'wide' : '', centered ? 'button-centered' : '', active ? 'active' : ''])
    .filter(Boolean)
    .join(' ');
  const iconNode = Icon ? <Icon size={iconSize} aria-hidden="true" /> : null;
  if (href && isV2(variant)) {
    return (
      <AppLink className={classes} href={href} onNavigate={onNavigate} {...rest}>
        {iconPosition === 'before' && iconNode}
        {children}
        {iconPosition === 'after' && iconNode}
      </AppLink>
    );
  }
  return (
    <button ref={ref} type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} onClick={onClick} {...rest}>
      {iconPosition === 'before' && iconNode}
      {children}
      {iconPosition === 'after' && iconNode}
    </button>
  );
}

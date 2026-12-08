/**
 * AMIHUMAN.NET Design System Tokens
 * 
 * Centralized design tokens for consistent UI across the application.
 * Brand: Purple/violet palette with warm stone accents.
 */

export const colors = {
  // Primary brand colors
  brand: {
    violet: {
      50: '#faf5ff',
      100: '#f3e8ff',
      200: '#e9d5ff',
      300: '#d8b4fe',
      400: '#c084fc',
      500: '#a855f7',
      600: '#9333ea',
      700: '#7c3aed', // Primary
      800: '#6b21a8',
      900: '#581c87',
    },
    fuchsia: {
      50: '#fdf4ff',
      100: '#fae8ff',
      200: '#f5d0fe',
      500: '#d946ef',
      600: '#c026d3', // Accent
      700: '#a21caf',
    },
  },
  
  // Semantic colors
  semantic: {
    success: {
      light: '#ecfdf5',
      main: '#16a34a',
      dark: '#065f46',
    },
    warning: {
      light: '#fff7ed',
      main: '#f59e0b',
      dark: '#92400e',
    },
    error: {
      light: '#fef2f2',
      main: '#dc2626',
      dark: '#991b1b',
    },
    info: {
      light: '#eff6ff',
      main: '#3b82f6',
      dark: '#1e40af',
    },
  },
  
  // Neutral palette (stone-based for warmth)
  neutral: {
    50: '#fafaf9',
    100: '#f5f5f4',
    200: '#e7e5e4',
    300: '#d6d3d1',
    400: '#a8a29e',
    500: '#78716c',
    600: '#57534e',
    700: '#44403c',
    800: '#292524',
    900: '#1c1917',
  },
  
  // Surface colors
  surface: {
    page: '#f8f7f4',
    card: '#ffffff',
    elevated: '#ffffff',
    muted: '#fafaf9',
  },
  
  // Text colors
  text: {
    primary: '#1c1917',
    secondary: '#57534e',
    tertiary: '#78716c',
    muted: '#a8a29e',
    inverse: '#ffffff',
  },
  
  // Border colors
  border: {
    default: '#e7e5e4',
    muted: '#f5f5f4',
    focus: '#7c3aed',
  },
} as const;

export const gradients = {
  brand: 'linear-gradient(135deg, #7c3aed, #c026d3)',
  brandSubtle: 'linear-gradient(135deg, #faf5ff, #fdf4ff)',
  hero: 'linear-gradient(135deg, #7c3aed, #c026d3, #e11d48)',
  card: 'linear-gradient(135deg, rgba(124,58,237,0.08), rgba(192,38,211,0.04))',
  sidebar: 'linear-gradient(180deg, #1c1917 0%, #292524 100%)',
} as const;

export const typography = {
  fontFamily: {
    sans: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    mono: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
  },
  
  fontSize: {
    xs: '12px',
    sm: '14px',
    base: '15px',
    lg: '17px',
    xl: '20px',
    '2xl': '24px',
    '3xl': '30px',
    '4xl': '36px',
    '5xl': '48px',
    '6xl': '60px',
  },
  
  fontWeight: {
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
    extrabold: 800,
    black: 900,
  },
  
  lineHeight: {
    tight: 1.1,
    snug: 1.25,
    normal: 1.5,
    relaxed: 1.65,
  },
  
  letterSpacing: {
    tighter: '-0.03em',
    tight: '-0.01em',
    normal: '0',
    wide: '0.02em',
    wider: '0.04em',
    widest: '0.1em',
  },
} as const;

export const spacing = {
  0: '0',
  1: '4px',
  2: '8px',
  3: '12px',
  4: '16px',
  5: '20px',
  6: '24px',
  8: '32px',
  10: '40px',
  12: '48px',
  16: '64px',
  20: '80px',
  24: '96px',
} as const;

export const radii = {
  none: '0',
  sm: '6px',
  md: '10px',
  lg: '14px',
  xl: '18px',
  '2xl': '22px',
  full: '9999px',
} as const;

export const shadows = {
  sm: '0 1px 2px rgba(0,0,0,0.05)',
  md: '0 4px 12px rgba(0,0,0,0.08)',
  lg: '0 8px 24px rgba(0,0,0,0.1)',
  xl: '0 16px 40px rgba(0,0,0,0.12)',
  brand: '0 8px 24px rgba(124,58,237,0.25)',
  brandStrong: '0 16px 48px rgba(124,58,237,0.35)',
  card: '0 1px 4px rgba(0,0,0,0.05)',
  elevated: '0 12px 32px rgba(0,0,0,0.1)',
} as const;

export const transitions = {
  fast: '0.12s ease',
  normal: '0.2s ease',
  slow: '0.3s ease',
  bounce: '0.3s cubic-bezier(0.4, 0, 0.2, 1)',
} as const;

export const breakpoints = {
  sm: '640px',
  md: '768px',
  lg: '1024px',
  xl: '1280px',
} as const;

// Component-specific tokens
export const components = {
  button: {
    height: {
      sm: '36px',
      md: '44px',
      lg: '52px',
    },
    padding: {
      sm: '0 12px',
      md: '0 20px',
      lg: '0 28px',
    },
  },
  
  input: {
    height: '46px',
    padding: '0 14px',
    borderWidth: '1.5px',
  },
  
  card: {
    padding: {
      sm: '12px 16px',
      md: '20px 24px',
      lg: '28px 32px',
    },
    borderRadius: radii.xl,
  },
  
  modal: {
    maxWidth: '460px',
    padding: '32px 40px',
    borderRadius: radii['2xl'],
  },
  
  sidebar: {
    width: '260px',
    itemPadding: '11px 16px',
    itemRadius: radii.lg,
  },
} as const;

// CSS-in-JS helper styles
export const styles = {
  card: {
    background: colors.surface.card,
    borderRadius: radii.xl,
    border: `1px solid ${colors.border.default}`,
    boxShadow: shadows.card,
  } as const,
  
  cardElevated: {
    background: colors.surface.card,
    borderRadius: radii['2xl'],
    boxShadow: shadows.elevated,
  } as const,
  
  input: {
    height: components.input.height,
    border: `${components.input.borderWidth} solid ${colors.border.default}`,
    borderRadius: radii.md,
    padding: components.input.padding,
    fontSize: typography.fontSize.base,
    outline: 'none',
    transition: `border-color ${transitions.fast}, box-shadow ${transitions.fast}`,
    width: '100%',
    boxSizing: 'border-box' as const,
  },
  
  inputFocus: {
    borderColor: colors.brand.violet[700],
    boxShadow: `0 0 0 3px ${colors.brand.violet[100]}`,
  },
  
  buttonPrimary: {
    height: components.button.height.md,
    padding: components.button.padding.md,
    background: gradients.brand,
    color: colors.text.inverse,
    fontWeight: typography.fontWeight.bold,
    borderRadius: radii.lg,
    border: 'none',
    cursor: 'pointer',
    boxShadow: shadows.brand,
    transition: `transform ${transitions.fast}, box-shadow ${transitions.fast}`,
  },
  
  buttonSecondary: {
    height: components.button.height.md,
    padding: components.button.padding.md,
    background: colors.surface.card,
    color: colors.text.primary,
    fontWeight: typography.fontWeight.semibold,
    borderRadius: radii.lg,
    border: `1px solid ${colors.border.default}`,
    cursor: 'pointer',
    transition: `background ${transitions.fast}`,
  },
  
  link: {
    color: colors.brand.violet[700],
    fontWeight: typography.fontWeight.semibold,
    textDecoration: 'none',
    transition: `color ${transitions.fast}`,
  },
  
  badge: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '4px 10px',
    borderRadius: radii.full,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
} as const;

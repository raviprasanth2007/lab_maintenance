/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        storm: {
          DEFAULT: '#363B43',
          dark: '#292D34',
          hover: '#454B54',
          muted: '#777D85',
        },
        stone: {
          canvas: '#D8D5D0',
          border: '#C8C4BE',
        },
        linen: {
          DEFAULT: '#F1EBE4',
          elevated: '#F8F4EF',
        },
        apricot: {
          DEFAULT: '#E6A375',
          hover: '#D38B5D',
          pressed: '#C77B4D',
          tint: '#F4DCCB',
          soft: '#F0C6A8',
        },
        ink: {
          DEFAULT: '#363B43',
          secondary: '#62666D',
          muted: '#777D85',
        },
        clay: '#C5A38D',
        success: {
          DEFAULT: '#3F7652',
          bg: '#DDE9DF',
        },
        warning: {
          DEFAULT: '#93601D',
          bg: '#F4E4CB',
        },
        danger: {
          DEFAULT: '#A74444',
          bg: '#F3DADA',
        },
        info: {
          DEFAULT: '#526777',
          bg: '#DFE6EB',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(41, 45, 52, 0.05), 0 1px 4px rgba(41, 45, 52, 0.04)',
        'card-hover': '0 6px 18px rgba(41, 45, 52, 0.09), 0 2px 4px rgba(41, 45, 52, 0.04)',
        elevated: '0 16px 40px rgba(41, 45, 52, 0.16), 0 4px 12px rgba(41, 45, 52, 0.06)',
        apricot: '0 1px 2px rgba(199, 123, 77, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.22)',
      },
      borderRadius: {
        card: '12px',
        feature: '14px',
        dialog: '16px',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        fadeInUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.97) translateY(4px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        slideInLeft: {
          '0%': { opacity: '0', transform: 'translateX(-12px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        'fade-in': 'fadeIn 0.2s cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in-up': 'fadeInUp 0.22s cubic-bezier(0.22, 1, 0.36, 1) both',
        'scale-in': 'scaleIn 0.2s cubic-bezier(0.16, 1, 0.3, 1) both',
        'slide-in-left': 'slideInLeft 0.22s cubic-bezier(0.22, 1, 0.36, 1) both',
        shimmer: 'shimmer 1.8s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

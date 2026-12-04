/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        accent: '#D4F33D',
        'on-accent': '#0E2A1E',
        'chip-beranda': '#D4F33D',
        'chip-tracker': '#BAE6FD',
        'chip-kanban': '#FED7AA',
        'chip-dokumen': '#E9D5FF',
        'chip-aktivitas': '#FDE68A',
        'chip-admin': '#BBF7D0',
        light: {
          primary: '#0E2A1E',
          'on-primary': '#FFFFFF',
          background: '#F4F7F3',
          'on-background': '#0E2A1E',
          surface: '#FFFFFF',
          'on-surface': '#0E2A1E',
          'surface-variant': '#E9EFE8',
          'on-surface-variant': '#2D4238',
          helper: '#4A6156',
          outline: '#0E2A1E',
          focus: '#0E2A1E',
          'accent-soft': '#F2FCD0',
          'on-accent-soft': '#0E2A1E',
          'success-soft': '#D1FAE5',
          'on-success-soft': '#064E3B',
          'warning-soft': '#FEF3C7',
          'on-warning-soft': '#78350F',
          'danger-soft': '#FFE4E6',
          'on-danger-soft': '#881337',
          'info-soft': '#E0F2FE',
          'on-info-soft': '#075985'
        },
        dark: {
          primary: '#D4F33D',
          'on-primary': '#0E2A1E',
          background: '#1C2A24',
          'on-background': '#F4F7F3',
          surface: '#24352E',
          'on-surface': '#F4F7F3',
          'surface-variant': '#2E433A',
          'on-surface-variant': '#D6E2DC',
          forest: '#16221D',
          helper: '#A3B8AE',
          outline: '#425E51',
          focus: '#D4F33D',
          'accent-soft': '#2B3F24',
          'on-accent-soft': '#D4F33D',
          'success-soft': '#164639',
          'on-success-soft': '#A7F3D0',
          'warning-soft': '#4A2B11',
          'on-warning-soft': '#FDE68A',
          'danger-soft': '#52182A',
          'on-danger-soft': '#FECDD3',
          'info-soft': '#143B52',
          'on-info-soft': '#BAE6FD'
        }
      },
      fontFamily: {
        display: ['Space Grotesk', 'Plus Jakarta Sans', 'sans-serif'],
        sans: ['Plus Jakarta Sans', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      borderRadius: {
        card: '16px',
        'card-lg': '18px',
        control: '12px'
      }
    }
  },
  plugins: []
};

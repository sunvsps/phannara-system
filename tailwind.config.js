// สี ตัวอักษร และระยะ ชุดเดียวกับดีไซน์ใน branch winner
import forms from '@tailwindcss/forms';
const px = (s, l, w, ls = '0px') => [`${s}px`, { lineHeight: `${l}px`, letterSpacing: ls, fontWeight: String(w) }];
export default {
  content: ['./web/index.html', './web/src/**/*.{ts,tsx}'],
  plugins: [forms],
  theme: {
    extend: {
      colors: {
        'shining-gold': '#C89D4C', primary: '#3D2426', 'on-primary': '#FFFBFF', 'primary-container': '#F4DFCF', 'on-primary-container': '#2C1517',
        secondary: '#7B5809', 'on-secondary': '#FFFFFF', 'secondary-container': '#FFEED8', 'on-secondary-container': '#412D00',
        tertiary: '#384B3E', 'on-tertiary': '#FFFFFF', 'tertiary-container': '#D1E8D6', 'on-tertiary-container': '#0C1F14',
        surface: '#FAF5EB', 'surface-container-low': '#F6EFE2', 'surface-container': '#EFE5D4', 'surface-container-high': '#E6D9C4',
        'on-surface': '#241910', 'on-surface-variant': '#524439', outline: '#857467', 'outline-variant': '#D7C3B4', error: '#BA1A1A', success: '#213528',
      },
      borderRadius: { sm: '4px', DEFAULT: '8px', md: '12px', lg: '16px', xl: '24px' },
      fontFamily: { headline: ['Playfair', '"Noto Sans Thai"', 'serif'], body: ['Poppins', '"Noto Sans Thai"', 'sans-serif'], mono: ['"Source Code Pro"', '"Noto Sans Thai"', 'monospace'] },
      fontSize: {
        'headline-lg': px(34, 42, 600, '-0.25px'), 'headline-sm': px(26, 34, 600), 'headline-md': px(24, 32, 600), 'title-lg': px(18, 26, 600), 'title-md': px(16, 24, 600),
        'body-lg': px(16, 26, 400), 'body-md': px(14, 22, 400), 'label-lg': px(14, 20, 600, '.25px'), 'label-sm': px(13, 18, 500, '.15px'), 'mono-md': px(14, 20, 500),
      },
    },
  },
};

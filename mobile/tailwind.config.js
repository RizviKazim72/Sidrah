/**
 * @file tailwind.config.js
 * @description Tailwind CSS + NativeWind configuration for SIDRA (سِدْرَة).
 * Defines the ultra-dark obsidian palette, deep crimson-red accents, and custom font families.
 */

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        obsidian: '#0C1020',
        void: '#101626',
        card: '#192235',
        elevated: '#242D43',
        crimson: {
          DEFAULT: '#7562C6',
          bright: '#C2B5FF',
          deep: '#493C88',
          glow: 'rgba(155, 132, 255, 0.25)',
        },
        ivory: '#F4F1FF',
        mist: '#A9B3CA',
        ash: '#69748D',
      },
      fontFamily: {
        display: ['Cinzel_700Bold'],
        sans: ['PlusJakartaSans_400Regular'],
        'sans-medium': ['PlusJakartaSans_500Medium'],
        'sans-semibold': ['PlusJakartaSans_600SemiBold'],
        'sans-bold': ['PlusJakartaSans_700Bold'],
        arabic: ['Amiri_400Regular'],
        'arabic-bold': ['Amiri_700Bold'],
        kufi: ['ReemKufiArabic'],
      },
    },
  },
  plugins: [],
};

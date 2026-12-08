import type { Config } from 'tailwindcss';
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: { extend: {
    // 'fine:' = a device with a mouse or trackpad that can hover; touch devices (iPad, phones) get the kebab drawer instead.
    screens: { fine: { raw:'(hover: hover) and (pointer: fine)' } },
    colors: { ink:'#1f2a37', paper:'#f7f8fa', line:'#dfe3e8', accent:'#2f5d7c', good:'#4f7f6b', bad:'#a0524a', muted:'#6b7785' },
    fontFamily: { serif:['var(--font-serif)','Georgia','serif'], sans:['var(--font-sans)','system-ui','sans-serif'] } } },
  plugins: [],
} satisfies Config;

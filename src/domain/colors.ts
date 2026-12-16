// Wildcard category colours, from legacy WC_COLORS / WC_COLORS_LIGHT.
import type { WcCategory } from './types';

const DARK = [
  { bg: 'rgba(201,168,76,.2)', border: '#8a6e28' },
  { bg: 'rgba(74,159,224,.2)', border: '#245880' },
  { bg: 'rgba(155,89,182,.2)', border: '#5a2070' },
  { bg: 'rgba(224,85,85,.2)', border: '#802020' },
  { bg: 'rgba(47,160,90,.2)', border: '#1a5030' },
  { bg: 'rgba(224,144,32,.2)', border: '#805010' },
];
const LIGHT = [
  { bg: 'rgba(140,100,24,.14)', border: '#8a6418' },
  { bg: 'rgba(36,88,128,.12)', border: '#245880' },
  { bg: 'rgba(90,32,112,.10)', border: '#5a2070' },
  { bg: 'rgba(128,32,32,.10)', border: '#802020' },
  { bg: 'rgba(26,80,48,.12)', border: '#1a5030' },
  { bg: 'rgba(128,80,16,.10)', border: '#805010' },
];

export function wcColor(cats: WcCategory[], i: number) {
  const ci = cats[i]?.colorIdx ?? i;
  const light = document.documentElement.dataset.theme === 'light';
  return (light ? LIGHT : DARK)[ci % DARK.length];
}

import type { BrandCategory } from '../types';

export const CATEGORY_LIST: BrandCategory[] = [
  'アパレル',
  'シューズ・バッグ',
  'ジュエリー・雑貨',
  'コスメ',
  'キッズ',
];

export const CATEGORY_META: Record<
  BrandCategory,
  { color: string; bgLight: string; textColor: string; shortLabel: string }
> = {
  アパレル: {
    color: '#18181b',
    bgLight: '#f4f4f5',
    textColor: '#18181b',
    shortLabel: 'アパレル',
  },
  'シューズ・バッグ': {
    color: '#9a5b32',
    bgLight: '#fdf3ec',
    textColor: '#844b26',
    shortLabel: 'シューズ',
  },
  'ジュエリー・雑貨': {
    color: '#8c6d1f',
    bgLight: '#faf5e6',
    textColor: '#735916',
    shortLabel: 'ジュエリー',
  },
  コスメ: {
    color: '#b04b68',
    bgLight: '#fcf0f3',
    textColor: '#963b56',
    shortLabel: 'コスメ',
  },
  キッズ: {
    color: '#2d6a6a',
    bgLight: '#ecf6f6',
    textColor: '#235555',
    shortLabel: 'キッズ',
  },
};

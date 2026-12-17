import type { OptionKey } from '@/types/quiz';

export interface OptionMeta {
  key: OptionKey;
  field: 'option_a' | 'option_b' | 'option_c' | 'option_d';
  bgHex: string;
  bgClass: string;
  hoverClass: string;
  borderClass: string;
  badgeClass: string;
}

export const OPTIONS_META: OptionMeta[] = [
  {
    key: 'A',
    field: 'option_a',
    bgHex: '#1E129B',
    bgClass: 'bg-[#1E129B]',
    hoverClass: 'hover:bg-[#170D7D]',
    borderClass: 'border-[#1E129B]',
    badgeClass: 'bg-[#1E129B] text-white',
  },
  {
    key: 'B',
    field: 'option_b',
    bgHex: '#1D5FCC',
    bgClass: 'bg-[#1D5FCC]',
    hoverClass: 'hover:bg-[#174DA8]',
    borderClass: 'border-[#1D5FCC]',
    badgeClass: 'bg-[#1D5FCC] text-white',
  },
  {
    key: 'C',
    field: 'option_c',
    bgHex: '#1E129B',
    bgClass: 'bg-[#1E129B]',
    hoverClass: 'hover:bg-[#170D7D]',
    borderClass: 'border-[#1E129B]',
    badgeClass: 'bg-[#1E129B] text-white',
  },
  {
    key: 'D',
    field: 'option_d',
    bgHex: '#1D5FCC',
    bgClass: 'bg-[#1D5FCC]',
    hoverClass: 'hover:bg-[#174DA8]',
    borderClass: 'border-[#1D5FCC]',
    badgeClass: 'bg-[#1D5FCC] text-white',
  },
];

export const TIME_LIMIT_PRESETS = [10, 15, 20, 30, 45, 60, 90, 120] as const;

export function getOptionText(
  q: {
    option_a: string;
    option_b: string;
    option_c: string;
    option_d: string;
  },
  key: OptionKey
): string {
  switch (key) {
    case 'A':
      return q.option_a;
    case 'B':
      return q.option_b;
    case 'C':
      return q.option_c;
    case 'D':
      return q.option_d;
  }
}

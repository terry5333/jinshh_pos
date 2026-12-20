import React from 'react';

/** Decorative fallback for stores that have not uploaded a food photo. */
export function FoodIllustration({ className = '', variant = 0 }: { className?: string; variant?: number }) {
  const colors = [
    ['#E8B88D', '#BD5A36', '#688256'],
    ['#E8C99D', '#C77B39', '#53775F'],
    ['#E6B5A3', '#B94D36', '#73915E'],
  ][variant % 3];
  return (
    <svg className={className} viewBox="0 0 240 180" fill="none" aria-hidden="true">
      <ellipse cx="122" cy="148" rx="77" ry="12" fill="#674936" opacity=".12" />
      <ellipse cx="120" cy="91" rx="78" ry="55" fill="#FFFAF2" />
      <ellipse cx="120" cy="91" rx="68" ry="46" fill="#E8D9C6" />
      <ellipse cx="120" cy="91" rx="61" ry="40" fill="#F7EADB" />
      <path d="M70 94c7-18 19-27 39-29 16-2 27 6 31 17 5 15-3 27-20 34-20 7-41-1-50-22Z" fill={colors[0]} />
      <path d="M80 89c10-13 25-17 44-12M77 98c13-14 30-18 50-13M85 106c13-11 27-15 44-12M97 112c10-7 20-10 31-10" stroke="#FAE3B9" strokeWidth="4" strokeLinecap="round" />
      <path d="M132 71c9-10 25-11 34-2 8 8 8 20-1 29-9 8-24 8-32-1-7-8-8-18-1-26Z" fill={colors[1]} />
      <path d="m137 76 23 17m-15-24 23 16m-34 0 15 12" stroke="#F0A76D" strokeWidth="3" strokeLinecap="round" />
      <path d="M142 110c-5-9-2-17 7-22 1 9-1 16-7 22Zm4 1c5-13 15-18 27-16-7 10-16 16-27 16Zm-4 2c-8-8-17-10-27-5 8 7 17 9 27 5Z" fill={colors[2]} />
      <circle cx="155" cy="62" r="5" fill="#D95037" />
      <circle cx="170" cy="103" r="5" fill="#D95037" />
      <circle cx="134" cy="60" r="3" fill="#D95037" />
    </svg>
  );
}

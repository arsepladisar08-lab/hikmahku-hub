import React from 'react';

interface BrandLogoProps {
  className?: string;
  color?: string;
  title?: string;
}

/**
 * Custom Hikmahku Hub geometric "H" brand logo (from Stitch v1.4 h_logo_54b31f.svg).
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  className = 'h-6 w-6',
  color = 'currentColor',
  title = 'Hikmahku Hub'
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 370.734 590.291"
    className={className}
    role="img"
    aria-label={title}
  >
    <g>
      <polygon
        points="133.41,173.962 133.41,582.791 213.052,540.315 213.052,375.722 298.383,327.178 299.521,490.634 363.234,454.605 363.234,45.018 297.245,80.667 294.97,252.846 213.052,299.872 213.052,127.694"
        fill={color}
        stroke={color}
        strokeWidth="15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points="291.936,37.433 91.693,155 91.693,553.21"
        fill="none"
        stroke={color}
        strokeWidth="15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M67.421 472.809 L7.5 494.047 L7.5 95.079 L263.871 10.886 C319.208 0.633 350.145 14.137 363.234 45.018 L297.245 80.667"
        fill="none"
        stroke={color}
        strokeWidth="15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  </svg>
);

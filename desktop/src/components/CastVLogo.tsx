import React from 'react';

interface Props {
  size?: number;
}

export const CastVLogo: React.FC<Props> = ({ size = 28 }) => {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="8" fill="#181818" stroke="#2E2E2E" strokeWidth="1.5" />
        <path
          d="M7 10.5C7 9.67157 7.67157 9 8.5 9H23.5C24.3284 9 25 9.67157 25 10.5V21.5C25 22.3284 24.3284 23 23.5 23H8.5C7.67157 23 7 22.3284 7 21.5V10.5Z"
          stroke="#FFFFFF"
          strokeWidth="1.75"
        />
        <path d="M12.5 13L16 20L19.5 13" stroke="#E11D2E" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span style={{ fontSize: Math.round(size * 0.72), fontWeight: 700, letterSpacing: '-0.02em' }}>
        <span style={{ color: '#FFFFFF' }}>Cast</span>
        <span style={{ color: '#E11D2E' }}>V</span>
      </span>
    </div>
  );
};

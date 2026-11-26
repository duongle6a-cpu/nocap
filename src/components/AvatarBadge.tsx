import React from 'react';

interface AvatarBadgeProps {
  avatarId: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  isBot?: boolean;
}

export const AvatarBadge: React.FC<AvatarBadgeProps> = ({
  avatarId,
  color,
  size = 'md',
  isBot = false,
}) => {
  const dim =
    size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-12 h-12' : 'w-9 h-9';

  const renderGlyph = () => {
    if (isBot) {
      return (
        <svg viewBox="0 0 24 24" className="w-3/5 h-3/5 text-white" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="7" width="16" height="12" rx="3" />
          <path d="M12 3v4" />
          <circle cx="9" cy="13" r="1.2" fill="currentColor" />
          <circle cx="15" cy="13" r="1.2" fill="currentColor" />
          <path d="M9 16.5h6" />
        </svg>
      );
    }

    switch (avatarId) {
      case 'fox':
        return (
          <svg viewBox="0 0 24 24" className="w-3/5 h-3/5 text-white" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
            <path d="M4 5l4 4h8l4-4-2 9-6 6-6-6-2-9z" />
            <circle cx="9.5" cy="12.5" r="0.9" fill="currentColor" />
            <circle cx="14.5" cy="12.5" r="0.9" fill="currentColor" />
          </svg>
        );
      case 'owl':
        return (
          <svg viewBox="0 0 24 24" className="w-3/5 h-3/5 text-white" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 5l3 3h6l3-3v8a6 6 0 0 1-12 0V5z" />
            <circle cx="9.5" cy="11.5" r="1.5" />
            <circle cx="14.5" cy="11.5" r="1.5" />
            <path d="M12 13l-1 1.5h2L12 13z" fill="currentColor" />
          </svg>
        );
      case 'tiger':
        return (
          <svg viewBox="0 0 24 24" className="w-3/5 h-3/5 text-white" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
            <circle cx="12" cy="13" r="7" />
            <path d="M6 8l-1-3 3 1M18 8l1-3-3 1" />
            <path d="M12 6v3M9 11l1.5 1M15 11l-1.5 1" />
          </svg>
        );
      case 'crane':
        return (
          <svg viewBox="0 0 24 24" className="w-3/5 h-3/5 text-white" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 17l7-7 2-5 5 2-4 3 5 4-9 3H4z" />
          </svg>
        );
      case 'koi':
        return (
          <svg viewBox="0 0 24 24" className="w-3/5 h-3/5 text-white" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12c-3-4-7-5-11-3-1.5.7-2.5 2-3 3 .5 1 1.5 2.3 3 3 4 2 8 1 11-3z" />
            <path d="M5 12L2 9v6l3-3z" />
            <circle cx="15.5" cy="11.5" r="0.8" fill="currentColor" />
          </svg>
        );
      case 'turtle':
        return (
          <svg viewBox="0 0 24 24" className="w-3/5 h-3/5 text-white" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 15a6 6 0 0 1 12 0H6z" />
            <path d="M18 14h3a1.5 1.5 0 0 1 0 3h-3M8 15v3M16 15v3" />
          </svg>
        );
      case 'phoenix':
        return (
          <svg viewBox="0 0 24 24" className="w-3/5 h-3/5 text-white" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3l2.5 5.5L20 9l-4 4.5 1 6.5-5-3-5 3 1-6.5L4 9l5.5-.5L12 3z" />
          </svg>
        );
      default:
        return (
          <svg viewBox="0 0 24 24" className="w-3/5 h-3/5 text-white" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 6l4 3h6l4-3v7l-7 7-7-7V6z" />
            <path d="M9.5 12.5h.01M14.5 12.5h.01" />
          </svg>
        );
    }
  };

  return (
    <div
      className={`${dim} rounded-xl flex items-center justify-center shrink-0 shadow-xs`}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      {renderGlyph()}
    </div>
  );
};

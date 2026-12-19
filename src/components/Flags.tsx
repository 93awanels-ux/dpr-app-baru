// Bendera SVG kecil untuk pilihan bahasa (emoji bendera tidak tampil di Windows).
export const FlagEN = () => (
    <svg className="flag" viewBox="0 0 60 40" width="24" height="16" aria-hidden="true">
      <clipPath id="fl-en"><rect width="60" height="40" rx="3" /></clipPath>
      <g clipPath="url(#fl-en)">
        <rect width="60" height="40" fill="#012169" />
        <path d="M0 0l60 40M60 0L0 40" stroke="#fff" strokeWidth="8" />
        <path d="M0 0l60 40M60 0L0 40" stroke="#C8102E" strokeWidth="3" />
        <path d="M30 0v40M0 20h60" stroke="#fff" strokeWidth="13" />
        <path d="M30 0v40M0 20h60" stroke="#C8102E" strokeWidth="8" />
      </g>
    </svg>
  );
  
  export const FlagID = () => (
    <svg className="flag" viewBox="0 0 60 40" width="24" height="16" aria-hidden="true">
      <clipPath id="fl-id"><rect width="60" height="40" rx="3" /></clipPath>
      <g clipPath="url(#fl-id)">
        <rect width="60" height="20" fill="#E70011" />
        <rect y="20" width="60" height="20" fill="#fff" />
      </g>
      <rect x=".5" y=".5" width="59" height="39" rx="2.5" fill="none" stroke="currentColor" strokeOpacity=".25" />
    </svg>
  );
  
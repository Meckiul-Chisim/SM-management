function MultiPublishLogo({ className = '' }) {
  return (
    <svg
      className={`haven-logo ${className}`}
      viewBox="0 0 40 40"
      role="img"
      aria-label="MultiPublish"
    >
      <path
        className="haven-logo-frame"
        d="M5 33V7h8.5L20 14l6.5-7H35v26h-8V19l-7 7-7-7v14H5Z"
      />
      <path
        className="haven-logo-window"
        d="M10 12v16h1V16l9 9 9-9v12h1V12h-1.5L20 21l-8.5-9H10Z"
      />
      <path className="haven-logo-line" d="M15 33h10" />
    </svg>
  )
}

export default MultiPublishLogo
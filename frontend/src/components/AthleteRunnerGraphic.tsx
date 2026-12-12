export function AthleteRunnerGraphic({
  badgeTop = "PERFORMANCE",
  badgeMain = "Evidence first",
  compact = false,
}: {
  badgeTop?: string;
  badgeMain?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-[#CBD5E1] bg-[#0B1322] p-4 dark:border-[#2C4057] dark:bg-black ${
        compact ? "h-56" : "h-72 sm:h-80"
      }`}
    >
      {/* Track Grid */}
      <svg
        viewBox="0 0 420 280"
        className="h-full w-full"
        role="img"
        aria-label="Stylized athlete sprint motion vector diagram"
      >
        <defs>
          <radialGradient id="runnerGlow" cx="55%" cy="48%" r="48%">
            <stop offset="0%" stopColor="#6F9076" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect
          width="420"
          height="280"
          rx="14"
          className="fill-[#0B1322] dark:fill-black"
        />
        <rect width="420" height="280" rx="14" fill="url(#runnerGlow)" />

        {/* Subtle geometric lanes */}
        <path
          d="M 24 224 Q 190 218 396 202"
          stroke="#2C4057"
          strokeWidth="1.5"
          fill="none"
        />
        <path
          d="M 24 244 Q 195 236 396 220"
          stroke="#2C4057"
          strokeWidth="1.2"
          strokeDasharray="6 6"
          fill="none"
        />

        {/* Dynamic silhouette + skeletal highlight */}
        <circle cx="242" cy="72" r="16" fill="#6F9076" opacity="0.92" />
        {/* Torso */}
        <path
          d="M 234 88 L 208 145 L 224 148 L 248 96 Z"
          fill="#EAF1FA"
          opacity="0.92"
        />
        {/* Trailing arm */}
        <path
          d="M 235 98 L 194 114 L 166 102"
          stroke="#6F9076"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* Lead arm */}
        <path
          d="M 244 98 L 274 122 L 298 102"
          stroke="#6F9076"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* Lead leg */}
        <path
          d="M 220 144 L 266 164 L 276 210"
          stroke="#EAF1FA"
          strokeWidth="11"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* Drive leg */}
        <path
          d="M 212 146 L 172 184 L 138 206"
          stroke="#6F9076"
          strokeWidth="11"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {/* Pose joint nodes */}
        <circle
          cx="235"
          cy="98"
          r="4.5"
          className="fill-[#0B1322] dark:fill-black"
          stroke="#6F9076"
          strokeWidth="2.5"
        />
        <circle
          cx="216"
          cy="145"
          r="5"
          className="fill-[#0B1322] dark:fill-black"
          stroke="#6F9076"
          strokeWidth="2.5"
        />
        <circle
          cx="266"
          cy="164"
          r="4.5"
          className="fill-[#0B1322] dark:fill-black"
          stroke="#6F9076"
          strokeWidth="2.5"
        />
        <circle
          cx="172"
          cy="184"
          r="4.5"
          className="fill-[#0B1322] dark:fill-black"
          stroke="#EAF1FA"
          strokeWidth="2.5"
        />
      </svg>

      {/* Top-right floating indicator matching Blueprint Screens 01 & 02 */}
      <div className="absolute right-4 top-4 rounded-xl border border-[#2C4057] bg-[#142235]/95 px-3.5 py-2 shadow-sm backdrop-blur-sm dark:bg-black/95">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6F9076]">
          {badgeTop}
        </p>
        <p className="text-xs font-semibold text-[#EAF1FA]">{badgeMain}</p>
      </div>
    </div>
  );
}

"use client";

interface HealthScoreRingProps {
  score: number;
  label: string;
  maxScore?: number;
}

export default function HealthScoreRing({ score, label, maxScore = 100 }: HealthScoreRingProps) {
  const pct = Math.min(score / maxScore, 1);
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - pct);

  let color = "#EF4444";
  if (pct >= 0.75) color = "#10B981";
  else if (pct >= 0.5) color = "#F59E0B";
  else if (pct >= 0.25) color = "#F97316";

  return (
    <div className="flex flex-col items-center">
      <svg width="100" height="100" className="-rotate-90">
        <circle
          cx="50" cy="50" r={radius}
          fill="none" stroke="#E5E7EB" strokeWidth="8"
        />
        <circle
          cx="50" cy="50" r={radius}
          fill="none" stroke={color} strokeWidth="8"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute mt-8">
        <span className="text-2xl font-bold" style={{ color }}>{score}</span>
      </div>
      <span className="text-xs text-gray-500 mt-1">{label}</span>
    </div>
  );
}

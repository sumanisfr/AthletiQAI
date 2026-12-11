import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  CircleDot,
  Info,
  Search,
  ShieldCheck,
  Trophy,
  Zap,
} from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function PageTransition({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  if (reduced) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm dark:border-[#2C4057] dark:bg-[#142235]",
        className
      )}
    >
      {children}
    </div>
  );
}

export function Button({
  children,
  variant = "primary",
  size = "md",
  className = "",
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "outline" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
}) {
  const base =
    "inline-flex min-h-[40px] sm:min-h-0 items-center justify-center gap-2 rounded-lg font-medium transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#44E6B3] disabled:cursor-not-allowed disabled:opacity-50";
  const variants = {
    primary:
      "bg-[#087E59] text-white hover:bg-[#06694a] dark:bg-[#44E6B3] dark:text-[#0B1322] dark:font-semibold dark:hover:bg-[#32d4a1]",
    secondary: "bg-[#3B82F6] text-white hover:bg-blue-600",
    outline:
      "border border-[#CBD5E1] bg-white text-[#15283B] hover:bg-slate-50 dark:border-[#2C4057] dark:bg-[#0B1322] dark:text-[#EAF1FA] dark:hover:bg-[#142235]",
    danger: "bg-[#EF4444] text-white hover:bg-red-600",
    ghost:
      "text-[#15283B] hover:bg-slate-200/70 dark:text-[#A4B7CE] dark:hover:bg-[#1e314a] dark:hover:text-[#EAF1FA]",
  };
  const sizes = {
    sm: "px-3 py-1.5 text-xs",
    md: "px-4 py-2 text-sm",
    lg: "px-5 py-2.5 text-sm sm:text-base",
  };
  return (
    <button
      className={cn(base, variants[variant], sizes[size], className)}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
}

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "emerald" | "blue" | "amber" | "red";
  className?: string;
}) {
  const tones = {
    neutral:
      "bg-slate-100 text-[#15283B] border border-slate-200 dark:bg-[#0B1322] dark:text-[#A4B7CE] dark:border-[#2C4057]",
    emerald:
      "bg-emerald-50 text-[#087E59] border border-emerald-200 dark:bg-[#44E6B3]/15 dark:text-[#44E6B3] dark:border-[#44E6B3]/30",
    blue: "bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
    amber:
      "bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    red: "bg-red-50 text-red-700 border border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function VerificationBadge({
  category,
  status,
}: {
  category?: string;
  status?: string;
}) {
  if (status === "approved" && category && category !== "self_reported") {
    return (
      <Badge tone="emerald">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
        {category.replace("_", " ")}
      </Badge>
    );
  }
  if (status === "rejected" || status === "revoked") {
    return <Badge tone="red">{status}</Badge>;
  }
  if (status === "pending_review" && category && category !== "self_reported") {
    return <Badge tone="amber">Pending review</Badge>;
  }
  return <Badge tone="neutral">{(category ?? "self_reported").replace("_", " ")}</Badge>;
}

export function ProgressBar({
  value,
  max = 100,
  tone = "emerald",
  className = "",
}: {
  value: number | null | undefined;
  max?: number;
  tone?: "emerald" | "blue" | "amber";
  className?: string;
}) {
  const pct =
    typeof value === "number" && Number.isFinite(value)
      ? Math.max(0, Math.min(100, (value / max) * 100))
      : 0;
  const barColors = {
    emerald: "bg-[#087E59] dark:bg-[#44E6B3]",
    blue: "bg-[#3B82F6]",
    amber: "bg-[#F59E0B]",
  };
  return (
    <div
      className={cn(
        "h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#0B1322]",
        className
      )}
    >
      <div
        className={cn("h-full rounded-full transition-all duration-300", barColors[tone])}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function MetricTile({
  label,
  value,
  subtitle,
  progress,
  tone = "emerald",
}: {
  label: string;
  value: string | number;
  subtitle?: string;
  progress?: number | null;
  tone?: "emerald" | "blue" | "amber";
}) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-[#64748B] dark:text-[#A4B7CE]">
        {label}
      </p>
      <p className="mt-1.5 font-display text-2xl font-bold text-[#15283B] dark:text-[#EAF1FA]">
        {value}
      </p>
      {progress !== undefined && (
        <div className="mt-2.5">
          <ProgressBar value={progress} tone={tone} />
        </div>
      )}
      {subtitle && (
        <p className="mt-1.5 text-xs text-[#64748B] dark:text-[#A4B7CE]">{subtitle}</p>
      )}
    </Card>
  );
}

export function SearchBar({
  value,
  onChange,
  placeholder = "Search...",
  className = "",
  ariaLabel = "Search",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div className={cn("relative flex items-center", className)}>
      <Search
        className="pointer-events-none absolute left-3 h-4 w-4 text-[#64748B] dark:text-[#A4B7CE]"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2 pl-9 pr-3 text-sm text-[#15283B] placeholder:text-[#64748B] focus:border-[#087E59] focus:outline-none dark:border-[#2C4057] dark:bg-[#0B1322] dark:text-[#EAF1FA] dark:placeholder:text-[#A4B7CE]/70 dark:focus:border-[#44E6B3]"
      />
    </div>
  );
}

export function SportIcon({
  sport,
  className = "h-5 w-5",
}: {
  sport: string;
  className?: string;
}) {
  const s = sport.toLowerCase();
  if (s === "cricket") return <Trophy className={className} aria-hidden="true" />;
  if (s === "football") return <CircleDot className={className} aria-hidden="true" />;
  if (s === "basketball") return <Activity className={className} aria-hidden="true" />;
  return <Zap className={className} aria-hidden="true" />;
}

export function Skeleton({ className = "h-6 w-full" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-lg bg-slate-200 dark:bg-[#1d3048]",
        className
      )}
    />
  );
}

export function AlertBanner({
  type,
  message,
}: {
  type: "error" | "success" | "info";
  message: string;
}) {
  const styles = {
    error:
      "border-red-300 bg-red-50 text-red-900 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-200",
    success:
      "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-[#44E6B3]/40 dark:bg-[#44E6B3]/10 dark:text-[#44E6B3]",
    info:
      "border-blue-300 bg-blue-50 text-blue-900 dark:border-blue-500/40 dark:bg-blue-950/40 dark:text-blue-200",
  };
  const Icon = type === "error" ? AlertCircle : type === "success" ? CheckCircle2 : Info;
  return (
    <div
      role={type === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-2.5 rounded-xl border p-3 text-sm", styles[type])}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#CBD5E1] p-8 text-center dark:border-[#2C4057]">
      <h3 className="text-base font-semibold text-[#15283B] dark:text-[#EAF1FA]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[#64748B] dark:text-[#A4B7CE]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1322]/75 p-4 backdrop-blur-sm"
    >
      <Card className="w-full max-w-md space-y-4">
        <h3
          id="confirm-dialog-title"
          className="font-display text-lg font-semibold text-[#15283B] dark:text-[#EAF1FA]"
        >
          {title}
        </h3>
        <p className="text-sm text-[#64748B] dark:text-[#A4B7CE]">{description}</p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </Card>
    </div>
  );
}

export const inputClassName =
  "mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#15283B] focus:border-[#087E59] focus:outline-none dark:border-[#2C4057] dark:bg-[#0B1322] dark:text-[#EAF1FA] dark:focus:border-[#44E6B3]";

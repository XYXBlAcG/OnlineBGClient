import type { ReactNode, SVGProps } from "react";

type IconProps = Omit<
  SVGProps<SVGSVGElement>,
  "children" | "viewBox" | "width" | "height" | "strokeWidth"
> & { size?: number };

type StrokeIconProps = IconProps & {
  children: ReactNode;
  viewBox?: string;
  strokeWidth?: string | number;
};

function StrokeIcon({
  size = 18,
  children,
  viewBox = "0 0 20 20",
  strokeWidth = 1.6,
  ...props
}: StrokeIconProps) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox={viewBox}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {children}
    </svg>
  );
}

export function ChatIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M6 3h8a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4H9l-5 3v-3.6A4 4 0 0 1 2 11V7a4 4 0 0 1 4-4Z" />
      <path d="M6 9h1m2.5 0h1M13 9h1" />
    </StrokeIcon>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M4 5.5h12M4 10h12M4 14.5h12" />
    </StrokeIcon>
  );
}

export function SendIcon(props: IconProps) {
  return (
    <StrokeIcon strokeWidth={1.9} {...props}>
      <path d="M10 15.5V4.8M5.2 9.6 10 4.8l4.8 4.8" />
    </StrokeIcon>
  );
}

export function QuickPhraseIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M11.5 2.5 5 11h4.2l-1 6.5L15 9h-4.4l.9-6.5Z" />
    </StrokeIcon>
  );
}

export function ImageIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <rect x="2.5" y="4" width="15" height="12.5" rx="3" />
      <circle cx="7" cy="8.2" r="1.2" fill="currentColor" stroke="none" />
      <path d="m4.2 14.2 3.6-3.6 2.8 2.8 2-2 3.3 3.3" />
    </StrokeIcon>
  );
}

export function SlashCommandIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <rect x="3" y="3.5" width="14" height="13" rx="3.2" />
      <path d="M11.4 6.2 8.6 13.8" strokeWidth="1.8" />
    </StrokeIcon>
  );
}

export function EyeIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M2.2 10c1.5-2.9 4.3-4.8 7.8-4.8s6.3 1.9 7.8 4.8c-1.5 2.9-4.3 4.8-7.8 4.8S3.7 12.9 2.2 10Z" />
      <circle cx="10" cy="10" r="2.4" />
    </StrokeIcon>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <rect x="7" y="7" width="10" height="10" rx="2.3" />
      <path d="M13 7V5.3A2.3 2.3 0 0 0 10.7 3H5.3A2.3 2.3 0 0 0 3 5.3v5.4A2.3 2.3 0 0 0 5.3 13H7" />
    </StrokeIcon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <StrokeIcon strokeWidth={1.9} {...props}>
      <path d="m4.2 10.4 3.8 3.8 7.8-8.8" />
    </StrokeIcon>
  );
}

export function BackIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M16 10H4M9 5l-5 5 5 5" />
    </StrokeIcon>
  );
}

export function RecordsIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 5.8V10l2.8 1.7" />
    </StrokeIcon>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <StrokeIcon viewBox="0 0 24 24" strokeWidth={1.5} {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </StrokeIcon>
  );
}

export function FullscreenIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4" />
    </StrokeIcon>
  );
}

export function InfoIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <circle cx="10" cy="10" r="7.3" />
      <path d="M10 9v4.6" />
      <circle cx="10" cy="6.4" r=".9" fill="currentColor" stroke="none" />
    </StrokeIcon>
  );
}

export function CollapseIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M16 4 11 9M11 5.5V9h3.5M4 16l5-5M5.5 11H9v3.5" />
    </StrokeIcon>
  );
}

export function MoreIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <circle cx="4.5" cy="10" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="10" cy="10" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="10" r="1.15" fill="currentColor" stroke="none" />
    </StrokeIcon>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M10 3.5v9M6 8.6l4 4 4-4M4 16.5h12" />
    </StrokeIcon>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M4 5.5h12M8 5.5V3.8h4v1.7M5.5 5.5l.8 11h7.4l.8-11M8.5 8.5v5M11.5 9.5v4" />
    </StrokeIcon>
  );
}

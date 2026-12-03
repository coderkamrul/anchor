"use client";

import React from "react";

/**
 * Exact crisp SVG icon primitives matching the studio chrome geometry
 * with zero Unicode symbol fallbacks or emojis.
 */

export function DashboardGridIcon({ className = "h-[14px] w-[14px]" }) {
  return (
    <svg viewBox="0 0 15 15" className={`shrink-0 ${className}`} aria-hidden="true">
      <path
        d="M5.5 8C6.328 8 7 8.672 7 9.5V12.5C7 13.328 6.328 14 5.5 14H2.5C1.672 14 1 13.328 1 12.5V9.5C1 8.672 1.672 8 2.5 8H5.5ZM2.5 9C2.224 9 2 9.224 2 9.5V12.5C2 12.776 2.224 13 2.5 13H5.5C5.776 13 6 12.776 6 12.5V9.5C6 9.224 5.776 9 5.5 9H2.5ZM12.5 8C13.328 8 14 8.672 14 9.5V12.5C14 13.328 13.328 14 12.5 14H9.5C8.672 14 8 13.328 8 12.5V9.5C8 8.672 8.672 8 9.5 8H12.5ZM9.5 9C9.224 9 9 9.224 9 9.5V12.5C9 12.776 9.224 13 9.5 13H12.5C12.776 13 13 12.776 13 12.5V9.5C13 9.224 12.776 9 12.5 9H9.5ZM5.5 1C6.328 1 7 1.672 7 2.5V5.5C7 6.328 6.328 7 5.5 7H2.5C1.672 7 1 6.328 1 5.5V2.5C1 1.672 1.672 1 2.5 1H5.5ZM2.5 2C2.224 2 2 2.224 2 2.5V5.5C2 5.776 2.224 6 2.5 6H5.5C5.776 6 6 5.776 6 5.5V2.5C6 2.224 5.776 2 5.5 2H2.5ZM12.5 1C13.328 1 14 1.672 14 2.5V5.5C14 6.328 13.328 7 12.5 7H9.5C8.672 7 8 6.328 8 5.5V2.5C8 1.672 8.672 1 9.5 1H12.5ZM9.5 2C9.224 2 9 2.224 9 2.5V5.5C9 5.776 9.224 6 9.5 6H12.5C12.776 6 13 5.776 13 5.5V2.5C13 2.224 12.776 2 12.5 2H9.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function TabPageIcon({ className = "h-[18px] w-[18px]" }) {
  return (
    <svg viewBox="13.875 13.461 20 20" className={`shrink-0 ${className}`} aria-hidden="true">
      <path
        d="M29.583 21.671L24.822 16.911M29.583 21.671L29.583 28.446C29.583 29.137 29.021 29.699 28.329 29.699L19.555 29.699C18.863 29.699 18.301 29.137 18.301 28.446L18.301 18.164C18.301 17.473 18.863 16.911 19.555 16.911L24.822 16.911M29.583 21.671L24.822 21.671L24.822 16.911"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function TabCloseIcon({ className = "h-[11px] w-[11px]" }) {
  return (
    <svg viewBox="24.502 24.744 12.001 12.001" className={`shrink-0 ${className}`} aria-hidden="true">
      <path
        d="M27.101 27.243L34.102 34.244M34.102 27.243L27.101 34.244"
        vectorEffect="non-scaling-stroke"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SidebarCollapseIcon({ className = "h-[11px] w-[14px]" }) {
  return (
    <svg viewBox="0 0 14 11" className={`shrink-0 ${className}`} aria-hidden="true">
      <path
        d="M13 0C13.552 0 14 0.448 14 1V10L13.995 10.102C13.947 10.573 13.573 10.947 13.102 10.995L13 11H1L0.897 10.995C0.427 10.947 0.053 10.573 0.005 10.102L0 10L0 1C0 0.448 0.448 0 1 0H13ZM1 10H4V1H1V10ZM13 10V1H5V10H13Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function TwistyChevronIcon({ collapsed = false }) {
  return (
    <svg
      width="8"
      height="8"
      viewBox="0 0 8 8"
      className={`shrink-0 transition-transform ${collapsed ? "-rotate-90" : ""}`}
      aria-hidden="true"
    >
      <path d="M1 2.5L4 5.5L7 2.5" fill="none" stroke="currentColor" />
    </svg>
  );
}

export function PlusGlyph({ size = 10 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" className="shrink-0" aria-hidden="true">
      <path
        d="M5 0V5M5 5V10M5 5H10M5 5H0"
        vectorEffect="non-scaling-stroke"
        fill="none"
        stroke="currentColor"
      />
    </svg>
  );
}

export function MinusGlyph() {
  return (
    <svg width="10" height="2" viewBox="0 0 10 2" className="shrink-0" aria-hidden="true">
      <path d="M10 1H5H0" vectorEffect="non-scaling-stroke" fill="none" stroke="currentColor" />
    </svg>
  );
}

export function CheckGlyph({ size = 10 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" className="shrink-0" aria-hidden="true">
      <path
        d="M1.75 5.75L4.516 8.25L8.75 1.75"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DownCaretIcon() {
  return (
    <svg width="8" height="6" viewBox="0 0 8 6" className="shrink-0" aria-hidden="true">
      <path d="M0.75 1.5L4 4.75L7.25 1.5" fill="none" stroke="currentColor" />
    </svg>
  );
}

export function PageDocLayerIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" className="shrink-0" aria-hidden="true">
      <path
        d="M12.5 5.5L9.5 2.5H4.5C3.948 2.5 3.5 2.948 3.5 3.5V12.5C3.5 13.052 3.948 13.5 4.5 13.5H11.5C12.052 13.5 12.5 13.052 12.5 12.5V5.5Z"
        fill="currentColor"
        fillOpacity="0.1"
      />
      <path
        d="M12.5 5.5L9.5 2.5M12.5 5.5V12.5C12.5 13.052 12.052 13.5 11.5 13.5H4.5C3.948 13.5 3.5 13.052 3.5 12.5V3.5C3.5 2.948 3.948 2.5 4.5 2.5H9.5M12.5 5.5H9.5V2.5"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function LayerKindIcon({ kind }) {
  if (kind === "image") {
    return (
      <svg width="12" height="10" viewBox="0 0 12 10" className="shrink-0" aria-hidden="true">
        <path
          d="M7.5 2.25C6.81 2.25 6.25 2.81 6.25 3.5C6.25 4.19 6.81 4.75 7.5 4.75C8.19 4.75 8.75 4.19 8.75 3.5C8.75 2.81 8.19 2.25 7.5 2.25ZM1.5 0C0.672 0 0 0.672 0 1.5V8.5C0 9.328 0.672 10 1.5 10H10.5C11.328 10 12 9.328 12 8.5V1.5C12 0.672 11.328 0 10.5 0H1.5ZM11 7.707V8.5C11 8.776 10.776 9 10.5 9H6.707L9.5 6.207L11 7.707ZM6.293 8L5.293 9H1.5C1.224 9 1 8.776 1 8.5V7.707L3.5 5.207L6.293 8ZM10.5 1C10.776 1 11 1.224 11 1.5V6.293L9.854 5.146C9.683 4.976 9.419 4.954 9.225 5.082L9.146 5.146L7 7.293L3.854 4.146C3.683 3.976 3.419 3.954 3.225 4.082L3.146 4.146L1 6.293V1.5C1 1.224 1.224 1 1.5 1H10.5Z"
          fill="currentColor"
        />
      </svg>
    );
  }
  if (kind === "text") {
    return (
      <span className="inline-flex w-[14px] shrink-0 justify-center text-[10px] font-medium tracking-[-0.03em]">
        Aa
      </span>
    );
  }
  if (kind === "frame") {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" className="shrink-0" aria-hidden="true">
        <rect x="2" y="2.5" width="12" height="4.5" rx="1" fill="currentColor" fillOpacity="0.12" />
        <rect x="2.5" y="3" width="11" height="3.5" rx="0.5" fill="none" stroke="currentColor" />
        <rect x="2" y="8.5" width="12" height="4.5" rx="1" fill="currentColor" fillOpacity="0.12" />
        <rect x="2.5" y="9" width="11" height="3.5" rx="0.5" fill="none" stroke="currentColor" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" className="shrink-0" aria-hidden="true">
      <rect x="2" y="3" width="5" height="10.5" rx="1" fill="currentColor" fillOpacity="0.12" />
      <rect x="2.5" y="3.5" width="4" height="9.5" rx="0.5" fill="none" stroke="currentColor" />
      <rect x="8.5" y="3" width="5" height="10.5" rx="1" fill="currentColor" fillOpacity="0.12" />
      <rect x="9" y="3.5" width="4" height="9.5" rx="0.5" fill="none" stroke="currentColor" />
    </svg>
  );
}

/**
 * Exact 10 Tool Rail SVG icons (Pointer, Hand, Frame, Rect, Pen, Text, Comment, Image, Magic, Diamond).
 */
export const STUDIO_TOOL_GROUPS = [
  [
    {
      id: "pointer",
      label: "Select",
      render: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M6.5 20.263V3.741C6.5 3.652 6.608 3.608 6.671 3.671L18.329 15.329C18.392 15.392 18.348 15.5 18.259 15.5H11.829C11.698 15.5 11.573 15.551 11.479 15.642L6.67 20.334C6.606 20.396 6.5 20.351 6.5 20.263Z"
            fill="none"
            stroke="currentColor"
            strokeLinejoin="round"
          />
        </svg>
      ),
    },
    {
      id: "hand",
      label: "Hand",
      render: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 2C12.873 2 13.613 2.56 13.886 3.339C14.204 3.125 14.588 3 15 3C16.104 3 17 3.896 17 5V5.27C17.294 5.099 17.636 5 18 5C19.104 5 20 5.896 20 7V9.714C20 11.314 19.804 12.908 19.416 14.46L18.655 17.503C18.552 17.915 18.5 18.337 18.5 18.762C18.5 19.998 17.498 21 16.262 21H8.851C7.829 21 7 20.171 7 19.149C7 18.646 6.883 18.149 6.659 17.7L6.557 17.511L4.854 14.592C3.91 12.973 4.109 10.931 5.348 9.524L5.951 8.839L7 7.627V5C7 3.895 7.895 3 9 3C9.412 3 9.795 3.125 10.113 3.339C10.386 2.559 11.127 2 12 2ZM12 3C11.448 3 11 3.448 11 4V10.5L10.99 10.601C10.944 10.829 10.742 11 10.5 11L10.399 10.99C10.204 10.95 10.05 10.796 10.01 10.601L10 10.5V5C10 4.482 9.607 4.056 9.103 4.005L9 4C8.448 4 8 4.448 8 5V12C8 12.276 7.776 12.5 7.5 12.5C7.224 12.5 7 12.276 7 12V9.155L6.702 9.5L6.098 10.185L5.929 10.395C5.129 11.464 5.036 12.919 5.718 14.088L7.421 17.007C7.8 17.657 8 18.397 8 19.149C8 19.59 8.335 19.953 8.764 19.996L8.851 20H16.262C16.903 20 17.43 19.513 17.493 18.889L17.5 18.762C17.5 18.382 17.535 18.004 17.605 17.631L17.685 17.261L18.445 14.218C18.767 12.929 18.951 11.61 18.991 10.283L19 9.714V7C19 6.482 18.607 6.056 18.102 6.005L18 6C17.448 6 17 6.448 17 7V10.5L16.99 10.601C16.944 10.829 16.742 11 16.5 11L16.399 10.99C16.204 10.95 16.05 10.796 16.01 10.601L16 10.5V5C16 4.482 15.607 4.056 15.102 4.005L15 4C14.448 4 14 4.448 14 5V10.5L13.99 10.601C13.944 10.829 13.742 11 13.5 11L13.399 10.99C13.204 10.95 13.05 10.796 13.01 10.601L13 10.5V4C13 3.482 12.607 3.056 12.102 3.005L12 3Z"
            fill="currentColor"
          />
        </svg>
      ),
    },
  ],
  [
    {
      id: "frame",
      label: "Artboard",
      render: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M4 10V4H10V5H5V10H4ZM20 10V4H14V5H19V10H20ZM20 14H19V19H14V20H20V14ZM10 20V19H5V14H4V20H10Z"
            fill="currentColor"
          />
        </svg>
      ),
    },
    {
      id: "rect",
      label: "Rectangle",
      render: () => (
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
          <rect x="0.5" y="0.5" width="15" height="15" fill="none" stroke="currentColor" />
        </svg>
      ),
    },
    {
      id: "pen",
      label: "Pen",
      render: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M4.337 2.237C4.337 1.467 5.171 0.986 5.837 1.37L16.578 7.572C17.66 8.197 18.328 9.352 18.328 10.603V15.654L19.285 17.31L19.529 17.734C19.805 18.212 19.642 18.824 19.164 19.1L13.047 22.631C12.569 22.907 11.957 22.743 11.681 22.265L10.462 20.154L6.103 17.668C5.011 17.046 4.338 15.885 4.337 14.628V2.237ZM12.04 20.888L12.547 21.765L18.664 18.234L18.419 17.81L18.157 17.356L12.04 20.888ZM10.464 10.113C10.737 10.011 11.031 9.952 11.339 9.952C12.72 9.953 13.839 11.072 13.839 12.452C13.839 13.833 12.72 14.952 11.339 14.952C9.959 14.952 8.839 13.833 8.839 12.452C8.839 11.74 9.138 11.099 9.616 10.644L5.337 3.233V14.628C5.338 15.526 5.819 16.354 6.599 16.799L10.959 19.285C11.112 19.373 11.24 19.501 11.329 19.654L11.54 20.022L17.657 16.489L17.462 16.154C17.375 16.002 17.328 15.829 17.328 15.654V10.603C17.328 9.71 16.851 8.884 16.078 8.438L6.205 2.738L10.464 10.113ZM11.339 10.952C10.511 10.952 9.84 11.624 9.839 12.452L9.847 12.606C9.919 13.312 10.48 13.873 11.186 13.945L11.339 13.952C12.116 13.952 12.755 13.362 12.832 12.606L12.839 12.452C12.839 11.676 12.249 11.037 11.493 10.96L11.339 10.952Z"
            fill="currentColor"
          />
        </svg>
      ),
    },
    {
      id: "text",
      label: "Text",
      render: () => (
        <svg width="17" height="12" viewBox="0 0 20 14" aria-hidden="true">
          <path
            d="M1.363 13.107C1.012 13.107 0.783 12.905 0.783 12.571C0.783 12.43 0.81 12.29 0.862 12.14L4.642 1.611C4.817 1.145 5.055 0.917 5.494 0.917C5.925 0.917 6.171 1.145 6.347 1.611L10.117 12.14C10.17 12.29 10.205 12.43 10.205 12.571C10.205 12.896 9.968 13.107 9.616 13.107C9.282 13.107 9.089 12.949 8.948 12.536L7.815 9.214H3.165L2.031 12.536C1.899 12.949 1.697 13.107 1.363 13.107ZM3.517 8.203H7.463L5.521 2.516H5.468L3.517 8.203ZM17.241 11.699C16.731 12.613 15.711 13.158 14.507 13.158C12.714 13.158 11.51 12.024 11.51 10.354C11.51 8.693 12.706 7.674 14.701 7.674H17.258V6.663C17.258 5.389 16.494 4.721 15.079 4.721C14.217 4.721 13.611 5.046 13.075 5.758C12.89 5.995 12.723 6.065 12.486 6.065C12.196 6.065 12.002 5.872 12.002 5.564C12.002 5.081 12.389 4.554 13.066 4.149C13.593 3.833 14.27 3.657 15.149 3.657C17.285 3.657 18.471 4.712 18.471 6.628V12.402C18.471 12.824 18.251 13.079 17.882 13.079C17.513 13.079 17.293 12.824 17.293 12.402V11.699H17.241ZM12.767 10.328C12.767 11.383 13.576 12.095 14.797 12.095C16.195 12.095 17.258 11.128 17.258 9.862V8.729H14.727C13.47 8.729 12.767 9.3 12.767 10.328Z"
            fill="currentColor"
          />
        </svg>
      ),
    },
    {
      id: "comment",
      label: "Comment",
      render: () => (
        <svg width="15" height="15" viewBox="0 0 17 17" aria-hidden="true">
          <path
            d="M8.5 0.5C12.918 0.5 16.5 4.082 16.5 8.5C16.5 12.918 12.918 16.5 8.5 16.5C4.082 16.5 0.5 12.918 0.5 8.5V0.5H8.5Z"
            fill="none"
            stroke="currentColor"
          />
          <path d="M8.5 12V5M5 8.5H12" fill="none" stroke="currentColor" />
        </svg>
      ),
    },
  ],
  [
    {
      id: "ai-image",
      label: "Image",
      render: () => (
        <svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true">
          <path
            d="M11.5 3C11.776 3 12 3.224 12 3.5C12 3.776 11.776 4 11.5 4H3.5C3.224 4 3 4.224 3 4.5V12.793L6.646 9.146L6.725 9.082C6.919 8.954 7.183 8.976 7.354 9.146L11 12.793L13.646 10.146L13.725 10.082C13.919 9.954 14.183 9.976 14.354 10.146L17 12.793V9.917C17 9.641 17.224 9.417 17.5 9.417C17.776 9.417 18 9.641 18 9.917V15.5C18 16.328 17.328 17 16.5 17H3.5C2.672 17 2 16.328 2 15.5V4.5C2 3.672 2.672 3 3.5 3H11.5ZM3 14.207V15.5C3 15.776 3.224 16 3.5 16H7.793L10.293 13.5L7 10.207L3 14.207ZM9.207 16H16.5C16.776 16 17 15.776 17 15.5V14.207L14 11.207L9.207 16ZM16.5 1C16.776 1 17 1.224 17 1.5C17 2.881 18.119 4 19.5 4C19.776 4 20 4.224 20 4.5C20 4.776 19.776 5 19.5 5C18.119 5 17 6.119 17 7.5C17 7.776 16.776 8 16.5 8C16.224 8 16 7.776 16 7.5C16 6.119 14.881 5 13.5 5C13.224 5 13 4.776 13 4.5C13 4.224 13.224 4 13.5 4C14.881 4 16 2.881 16 1.5C16 1.224 16.224 1 16.5 1Z"
            fill="currentColor"
          />
        </svg>
      ),
    },
    {
      id: "ai-crop",
      label: "Transform",
      render: () => (
        <svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true">
          <path
            d="M4 2C4.552 2 5 2.448 5 3H11C11.276 3 11.5 3.224 11.5 3.5C11.5 3.776 11.276 4 11 4H5V15C5 15.552 4.552 16 4 16H15C15 15.448 15.448 15 16 15V9C16 8.724 16.224 8.5 16.5 8.5C16.776 8.5 17 8.724 17 9V15C17.552 15 18 15.448 18 16V17C18 17.552 17.552 18 17 18H3C2.448 18 2 17.552 2 17V3C2 2.448 2.448 2 3 2H4ZM16.5 0C16.776 0 17 0.224 17 0.5C17 1.881 18.119 3 19.5 3C19.776 3 20 3.224 20 3.5C20 3.776 19.776 4 19.5 4C18.119 4 17 5.119 17 6.5C17 6.776 16.776 7 16.5 7C16.224 7 16 6.776 16 6.5C16 5.119 14.881 4 13.5 4C13.224 4 13 3.776 13 3.5C13 3.224 13.224 3 13.5 3C14.881 3 16 1.881 16 0.5C16 0.224 16.224 0 16.5 0Z"
            fill="currentColor"
          />
        </svg>
      ),
    },
    {
      id: "component",
      label: "Component",
      render: () => (
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M16 16H0V0H16V16ZM1 15H15V1H1V15ZM12.75 8L8 12.75L3.25 8L8 3.25L12.75 8ZM4.664 8L8 11.336L11.336 8L8 4.664L4.664 8Z"
            fill="currentColor"
          />
        </svg>
      ),
    },
  ],
];

export function AgentAvatarBadge() {
  return (
    <div
      role="img"
      aria-label="Agent"
      className="-ml-1.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-[#4C8EEF] ring-2 ring-[#F5F5F2] dark:ring-[#17171A]"
    >
      <svg width="13" height="13" viewBox="0 -0.5 16 16" aria-hidden="true">
        <line x1="8" y1="2" x2="8" y2="4" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="8" cy="1.75" r="1" fill="#FFFFFF" />
        <rect x="2.5" y="4" width="11" height="9" rx="2.5" fill="#FFFFFF" />
        <circle cx="5.75" cy="8" r="1.2" fill="#4C8EEF" />
        <circle cx="10.25" cy="8" r="1.2" fill="#4C8EEF" />
        <rect x="5" y="10.5" width="6" height="1.2" rx="0.6" fill="#4C8EEF" />
      </svg>
    </div>
  );
}

export function InspectorAngleIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" className="shrink-0" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M6.534 8.274L4.497 11H7.995C8.122 9.874 7.532 8.787 6.534 8.274ZM7.139 7.464L9.864 3.816L9.063 3.218L3.099 11.201L2.502 12H3.5H13V11H9C9.119 9.557 8.382 8.176 7.139 7.464Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function InspectorExpandIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" className="shrink-0" aria-hidden="true">
      <path d="M5 4.363V2H6V6H2V5H4.363L1.481 2.118L2.118 1.481L5 4.363Z" fill="currentColor" />
      <path d="M5 11.637V14H6V10H2V11H4.363L1.481 13.882L2.118 14.519L5 11.637Z" fill="currentColor" />
      <path d="M11 4.363V2H10V6H14V5H11.637L14.519 2.118L13.882 1.481L11 4.363Z" fill="currentColor" />
      <path d="M11 11.637V14H10V10H14V11H11.637L14.519 13.882L13.882 14.519L11 11.637Z" fill="currentColor" />
    </svg>
  );
}

export function InspectorEyeIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" className="shrink-0" aria-hidden="true">
      <path
        d="M14 8C14 8 12.5 4.5 8 4.5C3.5 4.5 2 8 2 8C2 8 3.5 11.5 8 11.5C12.5 11.5 14 8 14 8Z"
        fill="none"
        stroke="currentColor"
      />
      <circle cx="8" cy="8" r="2" fill="currentColor" />
    </svg>
  );
}

export function InspectorCheckerIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" className="shrink-0" aria-hidden="true">
      <rect x="1" y="1" width="2" height="2" fill="currentColor" />
      <rect x="1" y="5" width="2" height="2" fill="currentColor" />
      <rect x="1" y="9" width="2" height="2" fill="currentColor" />
      <rect x="3" y="3" width="2" height="2" fill="currentColor" />
      <rect x="3" y="7" width="2" height="2" fill="currentColor" />
      <rect x="5" y="1" width="2" height="2" fill="currentColor" />
      <rect x="5" y="5" width="2" height="2" fill="currentColor" />
      <rect x="5" y="9" width="2" height="2" fill="currentColor" />
      <rect x="7" y="3" width="2" height="2" fill="currentColor" />
      <rect x="7" y="7" width="2" height="2" fill="currentColor" />
      <rect x="9" y="1" width="2" height="2" fill="currentColor" />
      <rect x="9" y="5" width="2" height="2" fill="currentColor" />
      <rect x="9" y="9" width="2" height="2" fill="currentColor" />
    </svg>
  );
}

export function InspectorDropIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" className="shrink-0" aria-hidden="true">
      <path
        d="M9.375 7.25C9.375 9.114 7.864 10.625 6 10.625C4.136 10.625 2.625 9.114 2.625 7.25C2.625 5.386 6 1.813 6 1.813C6 1.813 9.375 5.386 9.375 7.25Z"
        fill="none"
        stroke="currentColor"
      />
    </svg>
  );
}

export function TerminalPromptArrow() {
  return (
    <svg width="10" height="12" viewBox="0 0 10 12" className="mt-[2px] shrink-0 text-[#4CC38A]" aria-hidden="true">
      <path
        d="M2.5 2L6.5 6L2.5 10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TerminalStatusDot() {
  return (
    <svg width="8" height="14" viewBox="0 0 8 14" className="shrink-0 text-[#4C8EEF]" aria-hidden="true">
      <circle cx="4" cy="7" r="2.75" fill="currentColor" />
    </svg>
  );
}

export function InspectorCornerLockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" className="shrink-0" aria-hidden="true">
      <path d="M9.5 2.5L6 4.5V3H4.5C3.119 3 2 4.119 2 5.5V8H1V5.5C1 3.567 2.567 2 4.5 2H6V0.5L9.5 2.5Z" fill="currentColor" />
      <rect x="5.5" y="6.5" width="7" height="7" rx="1" fill="none" stroke="currentColor" strokeLinejoin="round" />
    </svg>
  );
}

export function InspectorFlipIcon({ vertical = false }) {
  return (
    <svg
      width="12"
      height="14"
      viewBox="0 0 14 16"
      className={`shrink-0 ${vertical ? "rotate-90" : ""}`}
      aria-hidden="true"
    >
      <path d="M1.5 12.5H5.5V3.5L1.5 12.5Z" fill="none" stroke="currentColor" strokeLinejoin="round" />
      <path d="M12.5 12.5H8.5V3.5L12.5 12.5Z" fill="none" stroke="currentColor" strokeLinejoin="round" />
    </svg>
  );
}

export function InspectorArrowIcon({ vertical = false }) {
  return (
    <svg
      width="9"
      height="9"
      viewBox="0 0 9 9"
      className={`shrink-0 ${vertical ? "rotate-90" : ""}`}
      aria-hidden="true"
    >
      <path
        d="M0.5 4.5H8.4M8.4 4.5L5.3 1.169M8.4 4.5L5.3 7.83"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function InspectorFlexGapIcon() {
  return (
    <svg width="12" height="11" viewBox="0 0 13 12" className="shrink-0 rotate-90" aria-hidden="true">
      <rect x="0.5" y="1.5" width="3" height="9" rx="0.5" fill="none" stroke="currentColor" />
      <rect x="9.5" y="1.5" width="3" height="9" rx="0.5" fill="none" stroke="currentColor" />
      <line x1="6.5" y1="0" x2="6.5" y2="12" stroke="currentColor" />
    </svg>
  );
}

export function InspectorSlidersIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" className="shrink-0" aria-hidden="true">
      <path d="M3 9.5H2V12H3V9.5Z" fill="currentColor" />
      <path d="M10 6.5H9V12H10V6.5Z" fill="currentColor" />
      <path d="M10 0H9V2.5H10V0Z" fill="currentColor" />
      <path d="M3 0H2V5.5H3V0Z" fill="currentColor" />
      <path d="M2.5 9.5C3.604 9.5 4.5 8.605 4.5 7.5C4.5 6.396 3.604 5.5 2.5 5.5C1.395 5.5 0.5 6.396 0.5 7.5C0.5 8.605 1.395 9.5 2.5 9.5Z" fill="none" stroke="currentColor" />
      <path d="M9.5 6.5C10.604 6.5 11.499 5.605 11.499 4.5C11.499 3.396 10.604 2.5 9.5 2.5C8.395 2.5 7.5 3.396 7.5 4.5C7.5 5.605 8.395 6.5 9.5 6.5Z" fill="none" stroke="currentColor" />
    </svg>
  );
}

export function InspectorPadIcon({ axis = "x" }) {
  if (axis === "all") {
    return (
      <svg width="11" height="11" viewBox="0 0 12 12" className="shrink-0" aria-hidden="true">
        <rect x="0.5" y="0.5" width="11" height="11" rx="1.5" fill="none" stroke="currentColor" />
        <rect x="3.5" y="3.5" width="5" height="5" fill="none" stroke="currentColor" />
      </svg>
    );
  }
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" className="shrink-0" aria-hidden="true">
      <rect x="0.5" y="0.5" width="11" height="11" rx="1.5" fill="none" stroke="currentColor" />
      {axis === "x" ? (
        <>
          <line x1="3.5" y1="3" x2="3.5" y2="9" stroke="currentColor" />
          <line x1="8.5" y1="3" x2="8.5" y2="9" stroke="currentColor" />
        </>
      ) : (
        <>
          <line x1="3" y1="3.5" x2="9" y2="3.5" stroke="currentColor" />
          <line x1="3" y1="8.5" x2="9" y2="8.5" stroke="currentColor" />
        </>
      )}
    </svg>
  );
}

export function InspectorUnlinkIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" className="shrink-0" aria-hidden="true">
      <path
        d="M3.145 6.026L1.757 7.414C0.976 8.195 0.976 9.461 1.757 10.242C2.538 11.023 3.804 11.023 4.585 10.242L5.973 8.854L6.68 9.561L5.293 10.949C4.122 12.12 2.222 12.12 1.05 10.949C-0.121 9.778 -0.121 7.878 1.05 6.707L2.438 5.319L3.145 6.026ZM6.707 1.05C7.878 -0.122 9.778 -0.122 10.95 1.05C12.121 2.222 12.121 4.122 10.95 5.293L9.561 6.681L8.854 5.974L10.243 4.586C11.024 3.805 11.024 2.538 10.243 1.757C9.462 0.976 8.195 0.976 7.414 1.757L6.025 3.145L5.318 2.438L6.707 1.05Z"
        fill="currentColor"
      />
      <path d="M1.5 1.5L10.5 10.5" fill="none" stroke="currentColor" />
    </svg>
  );
}

export function InspectorStrokeWeightIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" className="shrink-0" aria-hidden="true">
      <path d="M2 3V4H14V3H2ZM2 6V8H14V6H2ZM2 10V13H14V10H2Z" fill="currentColor" />
    </svg>
  );
}

export function InspectorFourDotsIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 11 11" className="shrink-0" aria-hidden="true">
      <circle cx="2.5" cy="2.5" r="2" fill="none" stroke="currentColor" />
      <circle cx="8.5" cy="2.5" r="2" fill="none" stroke="currentColor" />
      <circle cx="8.5" cy="8.5" r="2" fill="none" stroke="currentColor" />
      <circle cx="2.5" cy="8.5" r="2" fill="none" stroke="currentColor" />
    </svg>
  );
}

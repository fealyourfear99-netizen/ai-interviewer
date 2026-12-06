import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';

export interface BranchedMenuItem {
  value: string;
  label: string;
  icon?: IconSvgElement | ReactNode;
  badge?: string | number;
  disabled?: boolean;
}

export interface BranchedMenuGroup {
  label: string;
  icon?: IconSvgElement | ReactNode;
  value?: string;
  badge?: string | number;
  children?: BranchedMenuItem[];
}

export interface BranchedMenuProps {
  items: BranchedMenuGroup[];
  defaultOpen?: number[];
  defaultActive?: string;
  activeValue?: string;
  onSelect?: (value: string, item: BranchedMenuItem | BranchedMenuGroup) => void;
  color?: string;
  mutedColor?: string;
  accentColor?: string;
  activeBg?: string;
  lineColor?: string;
  width?: number | string;
  rowHeight?: number;
  indent?: number;
  trunk?: number;
  radius?: number;
  lineWidth?: number;
  fontSize?: number;
  drawDuration?: number;
  foldDuration?: number;
  className?: string;
  'aria-label'?: string;
}

function isHugeIconData(value: unknown): value is IconSvgElement {
  return Array.isArray(value);
}

function renderMenuIcon(
  icon: IconSvgElement | ReactNode | undefined,
  color: string,
  size: number,
) {
  if (!icon) return null;
  if (isHugeIconData(icon)) {
    return (
      <HugeiconsIcon
        icon={icon}
        size={size}
        strokeWidth={1.8}
        color={color}
        aria-hidden="true"
      />
    );
  }
  return <span className="inline-flex shrink-0 items-center justify-center">{icon as ReactNode}</span>;
}

export function BranchedMenu({
  items,
  defaultOpen = [0],
  defaultActive,
  activeValue,
  onSelect,
  color = 'var(--text)',
  mutedColor = 'var(--muted)',
  accentColor = 'var(--accent)',
  activeBg = 'var(--accent-tint)',
  lineColor = 'var(--border-strong)',
  width = 240,
  rowHeight = 36,
  indent = 40,
  trunk = 14,
  radius = 10,
  lineWidth = 1.5,
  fontSize = 14,
  drawDuration = 400,
  foldDuration = 300,
  className = '',
  'aria-label': ariaLabel = 'Branched navigation menu',
}: BranchedMenuProps) {
  const [internalOpen, setInternalOpen] = useState<number[]>(defaultOpen);
  const [internalActive, setInternalActive] = useState<string | undefined>(defaultActive);

  const currentActive = activeValue !== undefined ? activeValue : internalActive;

  // Auto-open the parent group containing the controlled active item
  useEffect(() => {
    if (activeValue === undefined) return;
    const ownerIdx = items.findIndex((grp) =>
      grp.children?.some((child) => child.value === activeValue),
    );
    if (ownerIdx >= 0) {
      setInternalOpen((prev) => (prev.includes(ownerIdx) ? prev : [...prev, ownerIdx]));
    }
  }, [activeValue, items]);

  const openSet = useMemo(() => new Set(internalOpen), [internalOpen]);

  const toggleGroup = (index: number) => {
    setInternalOpen((prev) =>
      prev.includes(index) ? prev.filter((item) => item !== index) : [...prev, index],
    );
  };

  const handleLeafSelect = (item: BranchedMenuItem | BranchedMenuGroup) => {
    if ('disabled' in item && item.disabled) return;
    if (!item.value) return;
    if (activeValue === undefined) {
      setInternalActive(item.value);
    }
    onSelect?.(item.value, item);
  };

  const endX = Math.max(trunk + 8, indent - 8);
  const effectiveRadius = Math.max(
    2,
    Math.min(radius, Math.floor((endX - trunk) * 0.9), Math.floor(rowHeight * 0.45)),
  );
  const iconSize = Math.max(14, Math.min(18, Math.round(fontSize * 1.15)));

  return (
    <nav
      aria-label={ariaLabel}
      className={`select-none ${className}`}
      style={{
        width: typeof width === 'number' ? `${width}px` : width,
        fontSize: `${fontSize}px`,
      }}
    >
      <style>{`
        @keyframes r1BranchDraw {
          from { stroke-dashoffset: 1; }
          to { stroke-dashoffset: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .r1-branch-trace {
            animation: none !important;
            stroke-dashoffset: 0 !important;
          }
        }
      `}</style>

      <div className="space-y-1.5">
        {items.map((group, groupIdx) => {
          const children = group.children || [];
          const hasChildren = children.length > 0;
          const isOpen = openSet.has(groupIdx);
          const activeChildIndex = children.findIndex((c) => c.value === currentActive);
          const isGroupDirectActive = Boolean(group.value && group.value === currentActive);
          const isGroupHighlighted = isGroupDirectActive || activeChildIndex >= 0;

          if (!hasChildren && group.value) {
            return (
              <button
                key={`${group.label}-${group.value}`}
                type="button"
                onClick={() => handleLeafSelect(group)}
                aria-current={isGroupDirectActive ? 'page' : undefined}
                className="flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 text-left transition-colors hover:bg-[var(--accent-tint)]/60"
                style={{
                  height: `${rowHeight}px`,
                  backgroundColor: isGroupDirectActive ? activeBg : 'transparent',
                  color: isGroupDirectActive ? accentColor : color,
                  fontWeight: isGroupDirectActive ? 600 : 500,
                }}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  {renderMenuIcon(
                    group.icon,
                    isGroupDirectActive ? accentColor : mutedColor,
                    iconSize,
                  )}
                  <span className="truncate">{group.label}</span>
                </span>
                {group.badge !== undefined && (
                  <span className="shrink-0 font-mono text-[11px] text-[var(--muted)]">
                    {group.badge}
                  </span>
                )}
              </button>
            );
          }

          const totalHeight = children.length * rowHeight;
          const trunkStopY = Math.max(0, (children.length - 0.5) * rowHeight - effectiveRadius);
          const activeCenterY =
            activeChildIndex >= 0 ? (activeChildIndex + 0.5) * rowHeight : 0;
          const activePathD =
            activeChildIndex >= 0
              ? `M ${trunk} 0 L ${trunk} ${Math.max(0, activeCenterY - effectiveRadius)} Q ${trunk} ${activeCenterY}, ${trunk + effectiveRadius} ${activeCenterY} L ${endX} ${activeCenterY}`
              : '';

          return (
            <div key={`${group.label}-${groupIdx}`}>
              <button
                type="button"
                onClick={() => toggleGroup(groupIdx)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 text-left transition-colors hover:bg-[var(--bg)]/80"
                style={{
                  height: `${rowHeight}px`,
                  color: isGroupHighlighted ? color : mutedColor,
                  fontWeight: isGroupHighlighted ? 600 : 500,
                }}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {group.icon &&
                    renderMenuIcon(
                      group.icon,
                      isGroupHighlighted ? accentColor : mutedColor,
                      iconSize,
                    )}
                  <span className="truncate">{group.label}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {group.badge !== undefined && (
                    <span className="font-mono text-[10px] text-[var(--muted)]">
                      {group.badge}
                    </span>
                  )}
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden="true"
                    style={{
                      transform: isOpen ? 'rotate(90deg)' : 'rotate(0deg)',
                      transition: `transform ${foldDuration}ms cubic-bezier(0.22, 1, 0.36, 1)`,
                      color: isGroupHighlighted ? accentColor : mutedColor,
                    }}
                  >
                    <path
                      d="M6 3.5L10.5 8L6 12.5"
                      stroke="currentColor"
                      strokeWidth={lineWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              </button>

              <div
                style={{
                  display: 'grid',
                  gridTemplateRows: isOpen ? '1fr' : '0fr',
                  opacity: isOpen ? 1 : 0,
                  transition: `grid-template-rows ${foldDuration}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${Math.round(foldDuration * 0.85)}ms ease`,
                }}
              >
                <div className="overflow-hidden">
                  <div className="relative" style={{ height: `${totalHeight}px` }}>
                    {/* Curved Branch Lines + Animated Active Accent Trace */}
                    <svg
                      width={indent}
                      height={totalHeight}
                      viewBox={`0 0 ${indent} ${totalHeight}`}
                      fill="none"
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 left-0 z-10"
                    >
                      {children.length > 0 && (
                        <path
                          d={`M ${trunk} 0 L ${trunk} ${trunkStopY}`}
                          stroke={lineColor}
                          strokeWidth={lineWidth}
                          strokeLinecap="round"
                        />
                      )}

                      {children.map((child, childIdx) => {
                        const cy = (childIdx + 0.5) * rowHeight;
                        const branchD = `M ${trunk} ${Math.max(0, cy - effectiveRadius)} Q ${trunk} ${cy}, ${trunk + effectiveRadius} ${cy} L ${endX} ${cy}`;
                        return (
                          <path
                            key={`${child.value}-${childIdx}`}
                            d={branchD}
                            stroke={lineColor}
                            strokeWidth={lineWidth}
                            strokeLinecap="round"
                          />
                        );
                      })}

                      {isOpen && activeChildIndex >= 0 && activePathD && (
                        <>
                          <path
                            key={`trace-${currentActive}-${groupIdx}-${isOpen ? 'open' : 'closed'}`}
                            d={activePathD}
                            pathLength={1}
                            stroke={accentColor}
                            strokeWidth={lineWidth + 0.35}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="r1-branch-trace"
                            style={{
                              strokeDasharray: '1 1',
                              strokeDashoffset: 0,
                              animation: `r1BranchDraw ${drawDuration}ms cubic-bezier(0.22, 1, 0.36, 1) forwards`,
                            }}
                          />
                          <circle cx={endX} cy={activeCenterY} r={2.3} fill={accentColor} />
                        </>
                      )}
                    </svg>

                    {/* Child Rows */}
                    <div>
                      {children.map((child, childIdx) => {
                        const isSelected = child.value === currentActive;
                        return (
                          <button
                            key={`${child.value}-${childIdx}`}
                            type="button"
                            disabled={child.disabled}
                            onClick={() => handleLeafSelect(child)}
                            aria-current={isSelected ? 'page' : undefined}
                            className="flex items-center justify-between gap-2 rounded-[8px] px-2.5 text-left transition-colors hover:bg-[var(--accent-tint)]/55 disabled:opacity-45"
                            style={{
                              height: `${rowHeight}px`,
                              marginLeft: `${Math.max(0, indent - 4)}px`,
                              width: `calc(100% - ${Math.max(0, indent - 4)}px)`,
                              backgroundColor: isSelected ? activeBg : 'transparent',
                              color: isSelected ? accentColor : color,
                              fontWeight: isSelected ? 600 : 400,
                            }}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              {child.icon &&
                                renderMenuIcon(
                                  child.icon,
                                  isSelected ? accentColor : mutedColor,
                                  iconSize - 1,
                                )}
                              <span className="truncate">{child.label}</span>
                            </span>
                            {child.badge !== undefined && (
                              <span
                                className="shrink-0 font-mono text-[10px]"
                                style={{ color: isSelected ? accentColor : mutedColor }}
                              >
                                {child.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </nav>
  );
}

export default BranchedMenu;

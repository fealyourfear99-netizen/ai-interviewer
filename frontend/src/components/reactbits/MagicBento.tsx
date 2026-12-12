import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  FigmaIcon,
  FingerPrintIcon,
  GitBranchIcon,
  GithubIcon,
  Key01Icon,
  NotionIcon,
  SlackIcon,
  SparklesIcon,
  Tick02Icon,
} from '@hugeicons/core-free-icons';
import { useTheme } from '@/hooks/useTheme';

import './MagicBento.css';

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const THEMES = {
  dark: {
    '--mb-surface': 'linear-gradient(180deg, #181c24 0%, #11141a 100%)',
    '--mb-edge': 'rgba(242, 239, 233, 0.11)',
    '--mb-highlight': 'rgba(242, 239, 233, 0.08)',
    '--mb-shadow': '0 24px 48px -28px rgba(0, 0, 0, 0.85), 0 8px 18px -12px rgba(0, 0, 0, 0.6)',
    '--mb-tile': 'linear-gradient(180deg, #252b36 0%, #1a1f28 100%)',
    '--mb-tile-edge': 'rgba(242, 239, 233, 0.1)',
    '--mb-tile-highlight': 'rgba(242, 239, 233, 0.12)',
    '--mb-tile-shadow': '0 4px 10px -4px rgba(0, 0, 0, 0.7)',
    '--mb-well': 'rgba(242, 239, 233, 0.035)',
    '--mb-well-edge': 'rgba(242, 239, 233, 0.08)',
    '--mb-ink': '#F2EFE9',
    '--mb-muted': 'rgba(242, 239, 233, 0.64)',
    '--mb-faint': 'rgba(242, 239, 233, 0.3)',
    '--mb-line': 'rgba(242, 239, 233, 0.12)',
    '--mb-secondary': '#9CA5B4',
    '--mb-secondary-ink': '#111419',
    '--mb-cursor-stroke': 'rgba(17, 20, 25, 0.9)',
    '--mb-ring': 'rgba(17, 20, 25, 0.85)',
    '--mb-focus': 'rgba(168, 177, 245, 0.55)',
    '--mb-glow-alpha': 0.85,
    '--mb-spot-alpha': 0.085,
  },
  light: {
    '--mb-surface': 'linear-gradient(180deg, #FFFDF9 0%, #F7F4ED 100%)',
    '--mb-edge': 'rgba(20, 24, 31, 0.12)',
    '--mb-highlight': 'rgba(255, 255, 255, 0.95)',
    '--mb-shadow': '0 18px 40px -28px rgba(20, 24, 31, 0.24), 0 6px 14px -10px rgba(20, 24, 31, 0.1)',
    '--mb-tile': 'linear-gradient(180deg, #FFFDF9 0%, #EFEAE0 100%)',
    '--mb-tile-edge': 'rgba(20, 24, 31, 0.1)',
    '--mb-tile-highlight': 'rgba(255, 255, 255, 1)',
    '--mb-tile-shadow': '0 4px 10px -5px rgba(20, 24, 31, 0.18)',
    '--mb-well': 'rgba(20, 24, 31, 0.03)',
    '--mb-well-edge': 'rgba(20, 24, 31, 0.08)',
    '--mb-ink': '#14181F',
    '--mb-muted': '#525B69',
    '--mb-faint': 'rgba(20, 24, 31, 0.28)',
    '--mb-line': 'rgba(20, 24, 31, 0.1)',
    '--mb-secondary': '#636D7D',
    '--mb-secondary-ink': '#FFFDF9',
    '--mb-cursor-stroke': '#FFFDF9',
    '--mb-ring': '#FFFDF9',
    '--mb-focus': 'rgba(82, 77, 147, 0.45)',
    '--mb-glow-alpha': 0.65,
    '--mb-spot-alpha': 0.055,
  },
} as const;

const INK: Record<'dark' | 'light', [number, number, number]> = {
  dark: [168, 177, 245],
  light: [82, 77, 147],
};

const MIN_CELL = 150;
const STAGGER = 80;
const TILT = 6;
const MAGNET = 6;

export type MagicBentoVisualKey =
  | 'analytics'
  | 'dashboard'
  | 'collaboration'
  | 'automation'
  | 'integration'
  | 'security';

export interface MagicBentoVisualOptions {
  chartValues?: number[];
  chartUnit?: string;
  chartBadge?: string;
  chartNotePrefix?: string;
  barValue?: string;
  barNote?: string;
  docTitle?: string;
  cursors?: [string, string];
  triggerTitle?: string;
  triggerMeta?: string;
  triggerIcon?: ReactNode;
  steps?: Array<{ label: string; time: string }>;
  hubCenterIcon?: ReactNode;
  securityItems?: Array<{ label: string; icon?: ReactNode }>;
}

export interface MagicBentoItem {
  id?: string | number;
  title?: string;
  description?: string;
  label?: string;
  icon?: ReactNode;
  visual?: MagicBentoVisualKey | ReactNode;
  visualOptions?: MagicBentoVisualOptions;
  textFirst?: boolean;
  colSpan?: number;
  rowSpan?: number;
  image?: string;
  href?: string;
  target?: string;
  rel?: string;
  content?: ReactNode;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
}

export interface MagicBentoProps {
  items?: MagicBentoItem[];
  columns?: number;
  minCellWidth?: number;
  rowHeight?: number;
  autoHeight?: boolean;
  interactive?: boolean;
  gap?: number;
  radius?: number;
  theme?: 'auto' | 'dark' | 'light';
  glowColor?: string;
  textAutoHide?: boolean;
  enableBorderGlow?: boolean;
  enableSpotlight?: boolean;
  spotlightRadius?: number;
  enableStars?: boolean;
  particleCount?: number;
  enableTilt?: boolean;
  enableMagnetism?: boolean;
  clickEffect?: boolean;
  intro?: boolean;
  disableAnimations?: boolean;
  onItemClick?: (item: MagicBentoItem, index: number) => void;
  className?: string;
  style?: CSSProperties;
}

interface StarParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  rate: number;
}

interface CardAnimState {
  hot: number;
  rx: number;
  ry: number;
  tx: number;
  ty: number;
  vrx: number;
  vry: number;
  vtx: number;
  vty: number;
  press: number;
  vpress: number;
  stars: number;
  particles: StarParticle[] | null;
  active: boolean;
  drawn?: boolean;
  written: Record<string, string>;
}

const DEFAULT_ITEMS: MagicBentoItem[] = [
  { title: 'Analytics', description: 'Track user behavior', visual: 'analytics' },
  { title: 'Dashboard', description: 'Centralized data view', visual: 'dashboard' },
  {
    title: 'Collaboration',
    description: 'Work together seamlessly',
    visual: 'collaboration',
    colSpan: 2,
    rowSpan: 2,
  },
  {
    title: 'Automation',
    description: 'Streamline workflows',
    visual: 'automation',
    colSpan: 2,
    rowSpan: 2,
  },
  { title: 'Integration', description: 'Connect favorite tools', visual: 'integration' },
  { title: 'Security', description: 'Enterprise-grade protection', visual: 'security' },
];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const vars = (values: Record<string, string | number>): CSSProperties =>
  values as unknown as CSSProperties;

const parseRgb = (value?: string): [number, number, number] | null => {
  if (!value) return null;
  const text = String(value).trim();
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const full = hex[1].length === 3 ? hex[1].replace(/./g, (digit) => digit + digit) : hex[1];
    return [0, 2, 4].map((index) => parseInt(full.slice(index, index + 2), 16)) as [
      number,
      number,
      number,
    ];
  }
  const numbers = text.match(/[\d.]+/g);
  if (numbers && numbers.length >= 3 && /^(rgba?\(|[\d.\s,]+$)/i.test(text)) {
    return numbers
      .slice(0, 3)
      .map((channel) => clamp(Math.round(parseFloat(channel)), 0, 255)) as [
      number,
      number,
      number,
    ];
  }
  return null;
};

const inkFor = (rgb: [number, number, number]): string => {
  const [r, g, b] = rgb.map((channel) => channel / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? '#121016' : '#ffffff';
};

const DEFAULT_CHART = [3.1, 3.8, 3.5, 4.9, 4.4, 5.8, 5.3, 6.9, 6.5, 8.2, 9.4, 12.4];

const curve = (values: number[], width: number, height: number) => {
  const top = 6;
  const bottom = 2;
  const low = Math.min(...values) * 0.7;
  const high = Math.max(...values);
  const points: Array<[number, number]> = values.map((value, index) => [
    (index / (values.length - 1)) * width,
    top + (1 - (value - low) / (high - low)) * (height - top - bottom),
  ]);
  const count = points.length;
  const slopes: number[] = [];
  for (let i = 0; i < count - 1; i++) {
    slopes.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]));
  }
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === count - 1) return slopes[count - 2];
    return slopes[i - 1] * slopes[i] > 0 ? (slopes[i - 1] + slopes[i]) / 2 : 0;
  });
  for (let i = 0; i < count - 1; i++) {
    if (slopes[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      continue;
    }
    const a = tangents[i] / slopes[i];
    const b = tangents[i + 1] / slopes[i];
    const length = a * a + b * b;
    if (length > 9) {
      const scale = 3 / Math.sqrt(length);
      tangents[i] = scale * a * slopes[i];
      tangents[i + 1] = scale * b * slopes[i];
    }
  }
  let line = `M${points[0][0].toFixed(2)},${points[0][1].toFixed(2)}`;
  const samples: Array<[number, number]> = [];
  for (let i = 0; i < count - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const third = (x1 - x0) / 3;
    const c1: [number, number] = [x0 + third, y0 + tangents[i] * third];
    const c2: [number, number] = [x1 - third, y1 - tangents[i + 1] * third];
    line += ` C${c1[0].toFixed(2)},${c1[1].toFixed(2)} ${c2[0].toFixed(2)},${c2[1].toFixed(2)} ${x1.toFixed(2)},${y1.toFixed(2)}`;
    for (let step = 0; step < 12; step++) {
      const t = step / 12;
      const u = 1 - t;
      samples.push([
        u * u * u * x0 + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * x1,
        u * u * u * y0 + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * y1,
      ]);
    }
  }
  samples.push(points[count - 1]);
  const area = `${line} L${width.toFixed(2)},${height.toFixed(2)} L0,${height.toFixed(2)} Z`;
  return { line, area, samples };
};

const sampleAt = (samples: Array<[number, number]>, x: number): number => {
  let index = 1;
  while (index < samples.length - 1 && samples[index][0] < x) index++;
  const [x0, y0] = samples[index - 1];
  const [x1, y1] = samples[index];
  const t = x1 === x0 ? 0 : clamp((x - x0) / (x1 - x0), 0, 1);
  return y0 + (y1 - y0) * t;
};

const AnalyticsVisual = ({ options }: { options?: MagicBentoVisualOptions }) => {
  const values = options?.chartValues ?? DEFAULT_CHART;
  const unit = options?.chartUnit ?? 'k';
  const restBadge = options?.chartBadge ?? '+18%';
  const prefix = options?.chartNotePrefix ?? 'Day';
  const chartRef = useRef<HTMLDivElement | null>(null);
  const plotRef = useRef<HTMLDivElement | null>(null);
  const scrubRef = useRef<HTMLSpanElement | null>(null);
  const dotRef = useRef<HTMLSpanElement | null>(null);
  const valueRef = useRef<HTMLSpanElement | null>(null);
  const noteRef = useRef<HTMLSpanElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useIsomorphicLayoutEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;
    const update = () => {
      const next = { width: plot.clientWidth, height: plot.clientHeight };
      setSize((previous) =>
        previous && previous.width === next.width && previous.height === next.height
          ? previous
          : next,
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(plot);
    return () => observer.disconnect();
  }, []);

  const shape = useMemo(
    () => (size && size.width > 4 && size.height > 4 ? curve(values, size.width, size.height) : null),
    [size, values],
  );

  const scrub = (event: PointerEvent<HTMLDivElement>) => {
    const plot = plotRef.current;
    const chart = chartRef.current;
    const line = scrubRef.current;
    const dot = dotRef.current;
    const label = valueRef.current;
    const note = noteRef.current;
    if (!shape || !plot || !chart || !line || !dot || !label || !note) return;
    const rect = plot.getBoundingClientRect();
    const x = clamp(event.clientX - rect.left, 0, rect.width);
    const y = sampleAt(shape.samples, x);
    const position = (x / Math.max(1, rect.width)) * (values.length - 1);
    const index = Math.floor(position);
    const next = Math.min(values.length - 1, index + 1);
    const value = values[index] + (values[next] - values[index]) * (position - index);
    chart.dataset.scrub = '';
    line.style.transform = `translateX(${x.toFixed(1)}px)`;
    dot.style.transform = `translateY(${y.toFixed(1)}px)`;
    label.textContent = `${unit === '' ? Math.round(value) : value.toFixed(1)}${unit}`;
    note.textContent = `${prefix} ${Math.round(position) + 1}`;
  };

  const rest = () => {
    const latest = values[values.length - 1];
    if (chartRef.current) delete chartRef.current.dataset.scrub;
    if (valueRef.current) {
      valueRef.current.textContent = `${unit === '' ? Math.round(latest) : latest.toFixed(1)}${unit}`;
    }
    if (noteRef.current) noteRef.current.textContent = restBadge;
  };

  const latest = values[values.length - 1];

  return (
    <div
      ref={chartRef}
      className="magic-bento__chart"
      onPointerMove={scrub}
      onPointerDown={scrub}
      onPointerLeave={rest}
    >
      <div className="magic-bento__figure">
        <span ref={valueRef} className="magic-bento__figure-value">
          {unit === '' ? Math.round(latest) : latest.toFixed(1)}
          {unit}
        </span>
        <span ref={noteRef} className="magic-bento__figure-note">
          {restBadge}
        </span>
      </div>
      <div ref={plotRef} className="magic-bento__plot">
        {shape && size && (
          <svg viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
            <path className="magic-bento__chart-area" d={shape.area} />
            <path className="magic-bento__chart-line" d={shape.line} pathLength={1} />
          </svg>
        )}
        <span ref={scrubRef} className="magic-bento__scrub">
          <span ref={dotRef} className="magic-bento__scrub-dot" />
        </span>
      </div>
    </div>
  );
};

const BARS = [42, 58, 49, 71, 63, 88, 76];

const DashboardVisual = ({ options }: { options?: MagicBentoVisualOptions }) => (
  <div className="magic-bento__bars">
    <div className="magic-bento__figure">
      <span className="magic-bento__figure-value">{options?.barValue ?? '$48.2k'}</span>
      <span className="magic-bento__figure-note">{options?.barNote ?? 'Weekly'}</span>
    </div>
    <div className="magic-bento__bars-plot">
      {BARS.map((height, index) => (
        <span
          key={index}
          className="magic-bento__bar"
          data-peak={height === Math.max(...BARS) ? '' : undefined}
          style={vars({ '--h': height / 100, '--i': index })}
        />
      ))}
    </div>
  </div>
);

const ARROW = (
  <svg width="16" height="18" viewBox="0 0 16 18" aria-hidden="true">
    <path
      d="M2.2 1.6 13.4 9.9c.5.4.3 1.2-.4 1.3l-4.6.6-2.2 4.2c-.3.6-1.2.5-1.4-.1L1.2 2.4c-.2-.6.5-1.1 1-.8Z"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  </svg>
);

const CollaborationVisual = ({ options }: { options?: MagicBentoVisualOptions }) => {
  const [cursorA, cursorB] = options?.cursors ?? ['Maya', 'Leo'];
  return (
    <div className="magic-bento__collab magic-bento__well">
      <span className="magic-bento__doc-title">{options?.docTitle ?? 'Launch plan'}</span>
      <div className="magic-bento__lines">
        <span className="magic-bento__line" style={vars({ '--w': '92%' })} />
        <span className="magic-bento__line" style={vars({ '--w': '78%' })} />
        <span className="magic-bento__line" style={vars({ '--w': '86%' })} />
        <span className="magic-bento__line" style={vars({ '--w': '44%' })} />
        <span className="magic-bento__line magic-bento__line--gap" style={vars({ '--w': '88%' })} />
        <span className="magic-bento__line" style={vars({ '--w': '70%' })}>
          <span className="magic-bento__selection" style={vars({ '--from': '18%', '--span': '58%' })}>
            <span className="magic-bento__caret" />
          </span>
        </span>
        <span className="magic-bento__line" style={vars({ '--w': '82%' })} />
      </div>
      <span
        className="magic-bento__cursor magic-bento__cursor--primary"
        style={vars({ '--x': '58%', '--y': '52%', '--i': 0, '--path': 'magic-bento-path-a' })}
      >
        {ARROW}
        <span className="magic-bento__cursor-name">{cursorA}</span>
      </span>
      <span
        className="magic-bento__cursor magic-bento__cursor--secondary"
        style={vars({ '--x': '30%', '--y': '24%', '--i': 1, '--path': 'magic-bento-path-b' })}
      >
        {ARROW}
        <span className="magic-bento__cursor-name">{cursorB}</span>
      </span>
    </div>
  );
};

const DEFAULT_STEPS = [
  { label: 'Install', time: '8s' },
  { label: 'Build', time: '12s' },
  { label: 'Test', time: '48s' },
  { label: 'Deploy', time: '9s' },
];

const AutomationVisual = ({ options }: { options?: MagicBentoVisualOptions }) => {
  const steps = options?.steps ?? DEFAULT_STEPS;
  return (
    <div className="magic-bento__flow" style={vars({ '--n': steps.length })}>
      <div className="magic-bento__flow-trigger magic-bento__tile">
        <span className="magic-bento__flow-glyph">
          {options?.triggerIcon ?? <HugeiconsIcon icon={GitBranchIcon} size={15} strokeWidth={1.8} />}
        </span>
        <span className="magic-bento__flow-copy">
          <span className="magic-bento__flow-name">{options?.triggerTitle ?? 'Push to main'}</span>
          <span className="magic-bento__flow-meta magic-bento__flow-hash">
            {options?.triggerMeta ?? 'a1c9f3e'}
          </span>
        </span>
      </div>
      <ol className="magic-bento__steps magic-bento__well">
        <span className="magic-bento__rail" aria-hidden="true">
          <span className="magic-bento__rail-fill" />
        </span>
        {steps.map((step, index) => (
          <li key={step.label} className="magic-bento__step" style={vars({ '--i': index })}>
            <span className="magic-bento__status">
              <span className="magic-bento__pending" />
              <span className="magic-bento__spinner" />
              <span className="magic-bento__done">
                <HugeiconsIcon icon={Tick02Icon} size={11} strokeWidth={2.6} />
              </span>
            </span>
            {step.label}
            <span className="magic-bento__step-time">{step.time}</span>
          </li>
        ))}
      </ol>
    </div>
  );
};

const APPS = [
  { icon: SlackIcon, x: '17%', y: '24%' },
  { icon: GithubIcon, x: '83%', y: '24%' },
  { icon: FigmaIcon, x: '17%', y: '78%' },
  { icon: NotionIcon, x: '83%', y: '78%' },
];

const IntegrationVisual = ({ options }: { options?: MagicBentoVisualOptions }) => (
  <div className="magic-bento__hub">
    <svg className="magic-bento__hub-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {APPS.map((app) => (
        <line key={app.x + app.y} x1={parseFloat(app.x)} y1={parseFloat(app.y)} x2="50" y2="51" pathLength={1} />
      ))}
    </svg>
    {APPS.map((app, index) => (
      <span
        key={`packet-${index}`}
        className="magic-bento__packet"
        style={vars({ '--x': app.x, '--y': app.y, '--i': index })}
      />
    ))}
    {APPS.map((app, index) => (
      <span
        key={app.x + app.y}
        className="magic-bento__hub-node magic-bento__tile"
        style={vars({ '--x': app.x, '--y': app.y, '--s': '26px', '--i': index + 1 })}
      >
        <HugeiconsIcon icon={app.icon} size={14} strokeWidth={1.8} />
      </span>
    ))}
    <span
      className="magic-bento__hub-node magic-bento__tile"
      style={vars({ '--x': '50%', '--y': '51%', '--s': '34px', '--i': 0 })}
    >
      {options?.hubCenterIcon ?? <HugeiconsIcon icon={SparklesIcon} size={17} strokeWidth={1.8} />}
    </span>
  </div>
);

const DEFAULT_SETTINGS = [
  { icon: <HugeiconsIcon icon={Key01Icon} size={14} strokeWidth={1.8} />, label: 'SSO' },
  { icon: <HugeiconsIcon icon={FingerPrintIcon} size={14} strokeWidth={1.8} />, label: '2FA' },
];

const SecurityVisual = ({ options }: { options?: MagicBentoVisualOptions }) => {
  const settings = options?.securityItems ?? DEFAULT_SETTINGS;
  return (
    <div className="magic-bento__shield">
      {settings.map((setting, index) => (
        <div key={setting.label} className="magic-bento__setting magic-bento__tile">
          {setting.icon ?? <HugeiconsIcon icon={index === 0 ? Key01Icon : FingerPrintIcon} size={14} strokeWidth={1.8} />}
          <span className="magic-bento__setting-label">{setting.label}</span>
          <span className="magic-bento__switch" style={vars({ '--i': index })} />
        </div>
      ))}
    </div>
  );
};

const VISUALS: Record<
  MagicBentoVisualKey,
  (props: { options?: MagicBentoVisualOptions }) => ReactNode
> = {
  analytics: AnalyticsVisual,
  dashboard: DashboardVisual,
  collaboration: CollaborationVisual,
  automation: AutomationVisual,
  integration: IntegrationVisual,
  security: SecurityVisual,
};

const REPLAY = new Set([
  'magic-bento-draw',
  'magic-bento-fade',
  'magic-bento-grow',
  'magic-bento-pop',
  'magic-bento-select',
  'magic-bento-wait',
  'magic-bento-run',
  'magic-bento-check',
  'magic-bento-rail',
  'magic-bento-switch-track',
  'magic-bento-switch-knob',
]);

const FLOW = new Set([
  'magic-bento-wait',
  'magic-bento-run',
  'magic-bento-check',
  'magic-bento-rail',
  'magic-bento-fade',
]);

const finite = (animation: Animation): boolean => {
  const timing = animation.effect?.getTiming?.();
  return timing ? timing.iterations !== Infinity : false;
};

const nameOf = (animation: Animation): string =>
  (animation as unknown as { animationName?: string }).animationName || '';

export function MagicBento({
  items = DEFAULT_ITEMS,
  columns = 4,
  minCellWidth = MIN_CELL,
  rowHeight = 200,
  autoHeight = false,
  interactive = false,
  gap = 12,
  radius = 20,
  theme = 'auto',
  glowColor,
  textAutoHide = true,
  enableBorderGlow = true,
  enableSpotlight = true,
  spotlightRadius = 300,
  enableStars = false,
  particleCount = 24,
  enableTilt = true,
  enableMagnetism = false,
  clickEffect = true,
  intro = true,
  disableAnimations = false,
  onItemClick,
  className = '',
  style,
}: MagicBentoProps) {
  const { theme: appTheme } = useTheme();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const cellRefs = useRef<Array<HTMLDivElement | null>>([]);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const starRefs = useRef<Array<HTMLCanvasElement | null>>([]);
  const engineRef = useRef<{ sync: () => void } | null>(null);
  const [cols, setCols] = useState(Math.max(1, Math.round(columns)));

  const palette: 'dark' | 'light' = theme === 'auto' ? appTheme : theme === 'light' ? 'light' : 'dark';
  const glow = parseRgb(glowColor) ?? INK[palette];
  const settings = {
    items,
    columns: Math.max(1, Math.round(columns)),
    minCellWidth: Math.max(80, minCellWidth),
    gap: Math.max(0, gap),
    enableBorderGlow,
    enableSpotlight,
    spotlightRadius: Math.max(40, spotlightRadius),
    enableStars,
    particleCount: clamp(Math.round(particleCount), 0, 120),
    enableTilt,
    enableMagnetism,
    clickEffect,
    intro,
    disableAnimations,
    onItemClick,
    glow,
  };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const motion = !settingsRef.current.disableAnimations && !reduced;
    const playIntro = motion && settingsRef.current.intro;
    if (motion) root.dataset.motion = '';
    else delete root.dataset.motion;
    if (playIntro) root.dataset.intro = '';
    else delete root.dataset.intro;

    const pointer = { x: -1e5, y: -1e5, inside: false, down: -1 };
    const light = { x: -1e5, y: -1e5, near: 0, ready: false };
    const states: CardAnimState[] = [];
    const wave = { x: 0, y: 0, t: -1, duration: 1.1, reach: 800 };
    let rects: Array<DOMRect | null> = [];
    let bounds: DOMRect | null = null;
    let dirty = true;
    let raf = 0;
    let last = 0;
    let visible = true;
    let entered = !playIntro;
    let settleTimer = 0;
    let introTimer = 0;
    const lastFlow: number[] = [];

    const stateFor = (index: number): CardAnimState => {
      if (!states[index]) {
        states[index] = {
          hot: 0,
          rx: 0,
          ry: 0,
          tx: 0,
          ty: 0,
          vrx: 0,
          vry: 0,
          vtx: 0,
          vty: 0,
          press: 1,
          vpress: 0,
          stars: 0,
          particles: null,
          active: false,
          written: {},
        };
      }
      return states[index];
    };

    const write = (element: HTMLElement, state: CardAnimState, name: string, value: string) => {
      if (state.written[name] === value) return;
      state.written[name] = value;
      element.style.setProperty(name, value);
    };

    const measure = () => {
      dirty = false;
      bounds = root.getBoundingClientRect();
      rects = cellRefs.current.map((cell) => (cell ? cell.getBoundingClientRect() : null));
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      starRefs.current.forEach((canvas, index) => {
        const rect = rects[index];
        if (!canvas || !rect) return;
        const width = Math.max(1, Math.round(rect.width * ratio));
        const height = Math.max(1, Math.round(rect.height * ratio));
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
      });
    };

    const seed = (index: number, rect: DOMRect): StarParticle[] => {
      const count = settingsRef.current.particleCount;
      const state = stateFor(index);
      if (state.particles && state.particles.length === count) return state.particles;
      state.particles = Array.from({ length: count }, () => ({
        x: Math.random() * rect.width,
        y: Math.random() * rect.height,
        vx: (Math.random() - 0.5) * 6,
        vy: -4 - Math.random() * 10,
        size: 0.6 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
        rate: 1.2 + Math.random() * 2.4,
      }));
      return state.particles;
    };

    const drawStars = (
      index: number,
      rect: DOMRect,
      state: CardAnimState,
      lx: number,
      ly: number,
      dt: number,
      now: number,
    ) => {
      const canvas = starRefs.current[index];
      if (!canvas) return;
      const context = canvas.getContext('2d');
      if (!context) return;
      const ratio = canvas.width / Math.max(1, rect.width);
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      if (state.stars < 0.004) return;
      const s = settingsRef.current;
      const particles = seed(index, rect);
      const reach = s.spotlightRadius * 0.75;
      const [r, g, b] = s.glow;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      for (const particle of particles) {
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        if (particle.y < -4) {
          particle.y = rect.height + 4;
          particle.x = Math.random() * rect.width;
        }
        if (particle.x < -4) particle.x = rect.width + 4;
        if (particle.x > rect.width + 4) particle.x = -4;
        const distance = Math.hypot(particle.x - lx, particle.y - ly) / reach;
        if (distance >= 1) continue;
        const falloff = 1 - distance * distance * (3 - 2 * distance);
        const twinkle = 0.55 + 0.45 * Math.sin(now * 0.001 * particle.rate + particle.phase);
        const alpha = state.stars * falloff * twinkle;
        if (alpha < 0.01) continue;
        context.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        context.fill();
      }
    };

    const replay = (card: HTMLElement, filter: Set<string>) => {
      if (!motion || !card.getAnimations) return;
      for (const animation of card.getAnimations({ subtree: true })) {
        if (!filter.has(nameOf(animation)) || !finite(animation)) continue;
        const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
        if (target instanceof Element && target.classList.contains('magic-bento__cursor')) continue;
        animation.currentTime = 0;
        animation.play();
      }
    };

    const startWave = (x: number, y: number, duration: number) => {
      if (!motion || !bounds) return;
      wave.x = x;
      wave.y = y;
      wave.t = 0;
      wave.duration = duration;
      wave.reach =
        Math.max(
          Math.hypot(x - bounds.left, y - bounds.top),
          Math.hypot(x - bounds.right, y - bounds.top),
          Math.hypot(x - bounds.left, y - bounds.bottom),
          Math.hypot(x - bounds.right, y - bounds.bottom),
        ) + 140;
    };

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      if (dirty) measure();
      const s = settingsRef.current;
      const cards = cardRefs.current;
      let busy = false;

      const margin = s.spotlightRadius * 0.5;
      const near =
        pointer.inside &&
        bounds &&
        pointer.x > bounds.left - margin &&
        pointer.x < bounds.right + margin &&
        pointer.y > bounds.top - margin &&
        pointer.y < bounds.bottom + margin
          ? 1
          : 0;
      if (!light.ready && near) {
        light.x = pointer.x;
        light.y = pointer.y;
        light.ready = true;
      }
      const follow = 1 - Math.exp(-dt / 0.05);
      light.x += (pointer.x - light.x) * follow;
      light.y += (pointer.y - light.y) * follow;
      const fade = 1 - Math.exp(-dt / (near > light.near ? 0.12 : 0.4));
      light.near += (near - light.near) * fade;
      if (Math.abs(near - light.near) < 0.002) light.near = near;
      else busy = true;
      if (Math.abs(pointer.x - light.x) + Math.abs(pointer.y - light.y) > 0.3) busy = true;

      let waveRadius = 0;
      let waveAlpha = 0;
      if (wave.t >= 0) {
        wave.t += dt;
        const progress = Math.min(1, wave.t / wave.duration);
        waveRadius = wave.reach * (1 - Math.pow(1 - progress, 2.2));
        waveAlpha = Math.pow(1 - progress, 1.3);
        if (progress >= 1) {
          wave.t = -1;
          waveAlpha = 0;
        } else busy = true;
      }

      cards.forEach((card, index) => {
        const rect = rects[index];
        if (!card || !rect) return;
        const state = stateFor(index);
        const lx = light.x - rect.left;
        const ly = light.y - rect.top;
        const px = pointer.x - rect.left;
        const py = pointer.y - rect.top;
        const inside =
          pointer.inside &&
          entered &&
          px >= 0 &&
          py >= 0 &&
          px <= rect.width &&
          py <= rect.height;

        if (inside !== state.active) {
          state.active = inside;
          if (inside) {
            card.dataset.active = '';
            if (now - (lastFlow[index] || -1e9) > 3200 && card.querySelector('.magic-bento__steps')) {
              lastFlow[index] = now;
              replay(card, FLOW);
            }
          } else delete card.dataset.active;
        }

        const hotTarget = inside && s.enableSpotlight ? 1 : 0;
        state.hot += (hotTarget - state.hot) * (1 - Math.exp(-dt / (hotTarget > state.hot ? 0.14 : 0.32)));
        if (Math.abs(hotTarget - state.hot) < 0.002) state.hot = hotTarget;
        else busy = true;

        const u = clamp(px / Math.max(1, rect.width), 0, 1) - 0.5;
        const v = clamp(py / Math.max(1, rect.height), 0, 1) - 0.5;
        const tilt = inside && s.enableTilt && motion;
        const magnet = inside && s.enableMagnetism && motion;
        const targets = [
          tilt ? -v * 2 * TILT : 0,
          tilt ? u * 2 * TILT : 0,
          magnet ? u * 2 * MAGNET : 0,
          magnet ? v * 2 * MAGNET : 0,
        ];
        const keys: Array<[keyof Pick<CardAnimState, 'rx' | 'ry' | 'tx' | 'ty'>, keyof Pick<CardAnimState, 'vrx' | 'vry' | 'vtx' | 'vty'>]> = [
          ['rx', 'vrx'],
          ['ry', 'vry'],
          ['tx', 'vtx'],
          ['ty', 'vty'],
        ];
        const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
        const h = dt / steps;
        keys.forEach(([key, velocity], k) => {
          for (let step = 0; step < steps; step++) {
            state[velocity] += (170 * (targets[k] - state[key]) - 20 * state[velocity]) * h;
            state[key] += state[velocity] * h;
          }
          if (Math.abs(targets[k] - state[key]) < 0.002 && Math.abs(state[velocity]) < 0.01) {
            state[key] = targets[k];
            state[velocity] = 0;
          } else busy = true;
        });
        const pressTarget = pointer.down === index && s.clickEffect && motion ? 0.985 : 1;
        for (let step = 0; step < steps; step++) {
          state.vpress += (420 * (pressTarget - state.press) - 28 * state.vpress) * h;
          state.press += state.vpress * h;
        }
        if (Math.abs(pressTarget - state.press) < 0.0002 && Math.abs(state.vpress) < 0.001) {
          state.press = pressTarget;
          state.vpress = 0;
        } else busy = true;

        write(card, state, '--mb-x', `${lx.toFixed(1)}px`);
        write(card, state, '--mb-y', `${ly.toFixed(1)}px`);
        write(card, state, '--mb-near', (s.enableBorderGlow ? light.near : 0).toFixed(3));
        write(card, state, '--mb-hot', state.hot.toFixed(3));
        write(card, state, '--mb-rx', `${state.rx.toFixed(3)}deg`);
        write(card, state, '--mb-ry', `${state.ry.toFixed(3)}deg`);
        write(card, state, '--mb-tx', `${state.tx.toFixed(2)}px`);
        write(card, state, '--mb-ty', `${state.ty.toFixed(2)}px`);
        write(card, state, '--mb-press', state.press.toFixed(4));
        write(card, state, '--mb-wx', `${(wave.x - rect.left).toFixed(1)}px`);
        write(card, state, '--mb-wy', `${(wave.y - rect.top).toFixed(1)}px`);
        write(card, state, '--mb-wr', `${waveRadius.toFixed(1)}px`);
        write(card, state, '--mb-wa', waveAlpha.toFixed(3));

        if (s.enableStars && starRefs.current[index]) {
          const starTarget = inside && motion ? 1 : 0;
          state.stars += (starTarget - state.stars) * (1 - Math.exp(-dt / (starTarget ? 0.3 : 0.5)));
          if (state.stars < 0.004 && !starTarget) state.stars = 0;
          if (state.stars > 0 || starTarget) {
            drawStars(index, rect, state, lx, ly, dt, now);
            state.drawn = true;
            busy = true;
          } else if (state.drawn) {
            drawStars(index, rect, state, lx, ly, dt, now);
            state.drawn = false;
          }
        }
      });

      if (busy && visible) raf = requestAnimationFrame(frame);
    };

    const wake = () => {
      if (raf || !visible) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const cardIndex = (target: EventTarget | null): number => {
      if (!(target instanceof Element)) return -1;
      const card = target.closest('.magic-bento__card');
      return card instanceof HTMLElement ? cardRefs.current.indexOf(card) : -1;
    };

    const onPointerMove = (event: globalThis.PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.inside = true;
      wake();
    };

    const onPointerOut = (event: globalThis.PointerEvent) => {
      if (event.relatedTarget) return;
      pointer.inside = false;
      pointer.down = -1;
      wake();
    };

    const onPointerDown = (event: globalThis.PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.inside = true;
      const targetEl = event.target instanceof Element ? event.target : null;
      const nestedInteractive = targetEl?.closest('button, a, input, select, textarea, label');
      const idx = cardIndex(event.target);
      const card = cardRefs.current[idx];
      pointer.down = nestedInteractive && card && nestedInteractive !== card ? -1 : idx;
      wake();
    };

    const release = () => {
      if (pointer.down < 0) return;
      pointer.down = -1;
      wake();
    };

    const activate = (index: number, x: number, y: number) => {
      const s = settingsRef.current;
      const card = cardRefs.current[index];
      if (!card) return;
      if (s.clickEffect) {
        if (dirty) measure();
        startWave(x, y, 1.1);
        replay(card, REPLAY);
        lastFlow[index] = performance.now();
      }
      wake();
    };

    const onClick = (event: globalThis.MouseEvent) => {
      const index = cardIndex(event.target);
      const card = cardRefs.current[index];
      if (!card) return;
      if (event.detail === 0) {
        const rect = card.getBoundingClientRect();
        activate(index, rect.left + rect.width / 2, rect.top + rect.height / 2);
      } else activate(index, event.clientX, event.clientY);
    };

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const card = cardRefs.current[cardIndex(event.target)];
      if (!card || event.target !== card || card.tagName === 'A') return;
      event.preventDefault();
      card.click();
    };

    const onScroll = () => {
      dirty = true;
      wake();
    };

    const resizeObserver = new ResizeObserver(() => {
      const s = settingsRef.current;
      const width = root.clientWidth;
      const cell = (count: number) => (width - s.gap * (count - 1)) / count;
      let next = 1;
      for (let count = s.columns; count >= 2; count -= 1) {
        if (cell(count) >= s.minCellWidth) {
          next = count;
          break;
        }
      }
      setCols(next);
      dirty = true;
      wake();
    });
    resizeObserver.observe(root);

    const enter = () => {
      entered = true;
      let order = 0;
      cellRefs.current.forEach((cell) => {
        if (!cell) return;
        cell.style.setProperty('--mb-delay', `${order++ * STAGGER}ms`);
        cell.dataset.state = 'in';
      });
      if (dirty) measure();
      introTimer = window.setTimeout(() => {
        if (bounds) startWave(bounds.left, bounds.top, 1.7);
        wake();
      }, 260);
      settleTimer = window.setTimeout(
        () => {
          cellRefs.current.forEach((cell) => cell?.style.setProperty('--mb-delay', '0ms'));
        },
        order * STAGGER + 2600,
      );
      wake();
    };

    let gate: IntersectionObserver | null = null;
    if (playIntro && typeof IntersectionObserver !== 'undefined') {
      gate = new IntersectionObserver(
        (entries, observer) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          observer.disconnect();
          enter();
        },
        { threshold: 0.15 },
      );
      gate.observe(root);
    } else {
      cellRefs.current.forEach((cell) => {
        if (!cell) return;
        cell.style.setProperty('--mb-delay', '0ms');
        cell.dataset.state = 'in';
      });
      if (motion) {
        for (const animation of root.getAnimations ? root.getAnimations({ subtree: true }) : []) {
          if (REPLAY.has(nameOf(animation)) && finite(animation)) animation.finish();
        }
      }
    }

    const visibility = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible) {
        dirty = true;
        wake();
      }
    });
    visibility.observe(root);

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', release, { passive: true });
    window.addEventListener('pointercancel', release, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', onScroll, { passive: true });
    document.addEventListener('pointerout', onPointerOut);
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onKeyDown);

    engineRef.current = {
      sync: () => {
        cellRefs.current.forEach((cell) => {
          if (!cell || (!entered && playIntro)) return;
          if (cell.dataset.state !== 'in') {
            cell.style.setProperty('--mb-delay', '0ms');
            cell.dataset.state = 'in';
          }
        });
        dirty = true;
        wake();
      },
    };

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(settleTimer);
      window.clearTimeout(introTimer);
      gate?.disconnect();
      visibility.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onScroll);
      document.removeEventListener('pointerout', onPointerOut);
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKeyDown);
      engineRef.current = null;
    };
  }, []);

  useIsomorphicLayoutEffect(() => {
    engineRef.current?.sync();
  }, [items, cols, rowHeight, autoHeight, gap, radius, enableStars, enableSpotlight, enableBorderGlow, columns, minCellWidth]);

  const ink = INK[palette];
  const accent = parseRgb(glowColor) ?? ink;
  const corner = Math.max(0, radius);
  const span = Math.max(1, cols);

  cellRefs.current.length = items.length;
  cardRefs.current.length = items.length;
  starRefs.current.length = items.length;

  return (
    <div
      ref={rootRef}
      className={`magic-bento ${className}`.trim()}
      data-autohide={textAutoHide ? '' : undefined}
      data-interactive={interactive ? '' : undefined}
      data-motion={disableAnimations ? undefined : ''}
      data-intro={intro && !disableAnimations ? '' : undefined}
      style={{
        ...vars({
          ...THEMES[palette],
          '--mb-glow-rgb': glow.join(', '),
          '--mb-accent-rgb': accent.join(', '),
          '--mb-accent-ink': inkFor(accent),
          '--mb-radius': `${corner}px`,
          '--mb-inner-radius': `${Math.round(clamp(corner * 0.5, 6, 12))}px`,
          '--mb-pad': `${Math.round(clamp(corner * 0.85, 14, 20))}px`,
          '--mb-spot-size': `${Math.max(40, spotlightRadius)}px`,
          '--mb-border-size': `${Math.round(Math.max(40, spotlightRadius) * 0.75)}px`,
        }),
        gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))`,
        gridAutoRows: autoHeight || span === 1 ? `minmax(${rowHeight}px, auto)` : `${rowHeight}px`,
        gap: `${Math.max(0, gap)}px`,
        ...style,
      }}
    >
      {items.map((item, index) => {
        const entry = item ?? {};
        const Visual =
          typeof entry.visual === 'string' && entry.visual in VISUALS
            ? VISUALS[entry.visual as MagicBentoVisualKey]
            : null;
        const visual = Visual ? (
          <Visual options={entry.visualOptions} />
        ) : typeof entry.visual === 'string' ? null : (
          entry.visual
        );
        const clickable = Boolean(entry.href || entry.onClick || onItemClick);
        const handleClick = (event: MouseEvent<HTMLElement>) => {
          entry.onClick?.(event);
          onItemClick?.(entry, index);
        };
        const body = (
          <>
            {entry.image && (
              <img className="magic-bento__image" src={entry.image} alt="" draggable={false} />
            )}
            {entry.image && <span className="magic-bento__scrim" />}
            {enableSpotlight && <span className="magic-bento__light" />}
            {enableStars && (
              <canvas
                ref={(element) => {
                  starRefs.current[index] = element;
                }}
                className="magic-bento__stars"
                aria-hidden="true"
              />
            )}
            <div className="magic-bento__content" data-text-first={entry.textFirst || undefined}>
              {entry.content ?? (
                <>
                  {(entry.icon || entry.label) && (
                    <div className="magic-bento__header">
                      {entry.icon && <span className="magic-bento__icon">{entry.icon}</span>}
                      {entry.label && <span className="magic-bento__label">{entry.label}</span>}
                    </div>
                  )}
                  {visual && !entry.textFirst && (
                    <div className="magic-bento__visual" aria-hidden="true">
                      {visual}
                    </div>
                  )}
                  {(entry.title || entry.description) && (
                    <div className="magic-bento__text">
                      {entry.title && <h3 className="magic-bento__title">{entry.title}</h3>}
                      {entry.description && (
                        <p className="magic-bento__description">{entry.description}</p>
                      )}
                    </div>
                  )}
                  {entry.textFirst && visual}
                </>
              )}
            </div>
            <span className="magic-bento__rim" />
            <span className="magic-bento__border" />
          </>
        );

        return (
          <div
            key={entry.id ?? index}
            ref={(element) => {
              cellRefs.current[index] = element;
            }}
            className="magic-bento__cell"
            style={{
              gridColumn: `span ${Math.min(span, Math.max(1, Math.round(entry.colSpan ?? 1)))}`,
              gridRow: `span ${Math.max(1, Math.round(entry.rowSpan ?? 1))}`,
            }}
          >
            {entry.href ? (
              entry.href.startsWith('/') && !entry.target ? (
                <Link
                  ref={(element) => {
                    cardRefs.current[index] = element;
                  }}
                  className="magic-bento__card"
                  data-clickable={clickable ? '' : undefined}
                  data-image={entry.image ? '' : undefined}
                  onClick={clickable ? handleClick : undefined}
                  to={entry.href}
                >
                  {body}
                </Link>
              ) : (
                <a
                  ref={(element) => {
                    cardRefs.current[index] = element;
                  }}
                  className="magic-bento__card"
                  data-clickable={clickable ? '' : undefined}
                  data-image={entry.image ? '' : undefined}
                  onClick={clickable ? handleClick : undefined}
                  href={entry.href}
                  target={entry.target}
                  rel={entry.rel}
                >
                  {body}
                </a>
              )
            ) : (
              <div
                ref={(element) => {
                  cardRefs.current[index] = element;
                }}
                className="magic-bento__card"
                data-clickable={clickable ? '' : undefined}
                data-image={entry.image ? '' : undefined}
                onClick={clickable ? handleClick : undefined}
                role={clickable ? 'button' : undefined}
                tabIndex={clickable ? 0 : undefined}
                aria-label={clickable ? entry.title : undefined}
              >
                {body}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

interface BentoPanelRegistry {
  registerPanel: (el: HTMLElement | null) => () => void;
}

const BentoGroupContext = createContext<BentoPanelRegistry | null>(null);

function useBentoPanelTracker(
  rootRef: RefObject<HTMLElement | null>,
  getPanels: () => HTMLElement[],
  enabled: boolean,
  spotlightRadius: number,
  clickEffect: boolean,
  enableSpotlight: boolean,
  enableBorderGlow: boolean,
) {
  const settingsRef = useRef({
    enabled,
    spotlightRadius: Math.max(80, spotlightRadius),
    clickEffect,
    enableSpotlight,
    enableBorderGlow,
  });
  settingsRef.current = {
    enabled,
    spotlightRadius: Math.max(80, spotlightRadius),
    clickEffect,
    enableSpotlight,
    enableBorderGlow,
  };

  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !settingsRef.current.enabled) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const hover = window.matchMedia('(hover: hover) and (pointer: fine)');
    const pointer = { x: -1e5, y: -1e5, inside: false };
    const light = { x: -1e5, y: -1e5, ready: false };
    const panelStates = new WeakMap<HTMLElement, { hot: number; near: number; written: Record<string, string> }>();
    const wave = { x: 0, y: 0, t: -1, duration: 1.0, reach: 520 };
    let raf = 0;
    let last = 0;

    const stateOf = (el: HTMLElement) => {
      let st = panelStates.get(el);
      if (!st) {
        st = { hot: 0, near: 0, written: {} };
        panelStates.set(el, st);
      }
      return st;
    };

    const setVar = (el: HTMLElement, st: { written: Record<string, string> }, k: string, v: string) => {
      if (st.written[k] === v) return;
      st.written[k] = v;
      el.style.setProperty(k, v);
    };

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      const s = settingsRef.current;
      if (!s.enabled) return;

      const panels = getPanels();
      let busy = false;
      const margin = s.spotlightRadius * 0.65;
      const vh = window.innerHeight || 900;

      if (!light.ready && pointer.inside) {
        light.x = pointer.x;
        light.y = pointer.y;
        light.ready = true;
      }
      const follow = 1 - Math.exp(-dt / 0.05);
      light.x += (pointer.x - light.x) * follow;
      light.y += (pointer.y - light.y) * follow;
      if (pointer.inside && Math.abs(pointer.x - light.x) + Math.abs(pointer.y - light.y) > 0.35) {
        busy = true;
      }

      let waveRadius = 0;
      let waveAlpha = 0;
      if (wave.t >= 0) {
        wave.t += dt;
        const progress = Math.min(1, wave.t / wave.duration);
        waveRadius = wave.reach * (1 - Math.pow(1 - progress, 2.2));
        waveAlpha = Math.pow(1 - progress, 1.3);
        if (progress >= 1) {
          wave.t = -1;
          waveAlpha = 0;
        } else {
          busy = true;
        }
      }

      for (const el of panels) {
        if (!el || !el.isConnected) continue;
        const rect = el.getBoundingClientRect();
        const st = stateOf(el);
        const onScreen = rect.bottom >= -margin && rect.top <= vh + margin;
        if (!onScreen && st.hot <= 0.002 && st.near <= 0.002 && waveAlpha === 0) continue;

        const px = pointer.x - rect.left;
        const py = pointer.y - rect.top;
        const lx = light.x - rect.left;
        const ly = light.y - rect.top;
        const inside = pointer.inside && px >= 0 && py >= 0 && px <= rect.width && py <= rect.height;
        const nearTarget =
          pointer.inside &&
          s.enableBorderGlow &&
          px >= -margin &&
          py >= -margin &&
          px <= rect.width + margin &&
          py <= rect.height + margin
            ? 1
            : 0;
        const hotTarget = inside && s.enableSpotlight ? 1 : 0;

        st.hot += (hotTarget - st.hot) * (1 - Math.exp(-dt / (hotTarget > st.hot ? 0.12 : 0.3)));
        st.near += (nearTarget - st.near) * (1 - Math.exp(-dt / (nearTarget > st.near ? 0.1 : 0.34)));
        if (Math.abs(hotTarget - st.hot) < 0.002) st.hot = hotTarget;
        else busy = true;
        if (Math.abs(nearTarget - st.near) < 0.002) st.near = nearTarget;
        else busy = true;

        // Use shallow angles on panels so long forms and tables remain easy to operate.
        const tilt = inside && hover.matches && !el.contains(document.activeElement);
        const angle = tilt ? Math.min(TILT, 260 / Math.max(rect.width, rect.height, 1) * TILT) : 0;
        setVar(el, st, '--mb-rx', ((0.5 - py / Math.max(1, rect.height)) * angle).toFixed(3) + 'deg');
        setVar(el, st, '--mb-ry', ((px / Math.max(1, rect.width) - 0.5) * angle).toFixed(3) + 'deg');
        setVar(el, st, '--mb-x', `${lx.toFixed(1)}px`);
        setVar(el, st, '--mb-y', `${ly.toFixed(1)}px`);
        setVar(el, st, '--mb-hot', st.hot.toFixed(3));
        setVar(el, st, '--mb-near', st.near.toFixed(3));
        setVar(el, st, '--mb-wx', `${(wave.x - rect.left).toFixed(1)}px`);
        setVar(el, st, '--mb-wy', `${(wave.y - rect.top).toFixed(1)}px`);
        setVar(el, st, '--mb-wr', `${waveRadius.toFixed(1)}px`);
        setVar(el, st, '--mb-wa', waveAlpha.toFixed(3));
      }

      if (busy) raf = requestAnimationFrame(frame);
    };

    const wake = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const onPointerMove = (event: globalThis.PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.inside = true;
      wake();
    };

    const onPointerOut = (event: globalThis.PointerEvent) => {
      if (event.relatedTarget) return;
      pointer.inside = false;
      wake();
    };

    const onClick = (event: globalThis.MouseEvent) => {
      if (!settingsRef.current.clickEffect) return;
      const target = event.target instanceof Element ? event.target : null;
      const panel = target?.closest('.magic-bento__card--panel');
      if (!(panel instanceof HTMLElement) || !root.contains(panel)) return;
      const rect = panel.getBoundingClientRect();
      const x = event.detail === 0 ? rect.left + rect.width / 2 : event.clientX;
      const y = event.detail === 0 ? rect.top + rect.height / 2 : event.clientY;
      wave.x = x;
      wave.y = y;
      wave.t = 0;
      wave.duration = 0.95;
      wave.reach =
        Math.max(
          Math.hypot(x - rect.left, y - rect.top),
          Math.hypot(x - rect.right, y - rect.top),
          Math.hypot(x - rect.left, y - rect.bottom),
          Math.hypot(x - rect.right, y - rect.bottom),
        ) + 110;
      wake();
    };

    const onScroll = () => wake();

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerout', onPointerOut);
    root.addEventListener('click', onClick);
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerout', onPointerOut);
      root.removeEventListener('click', onClick);
      window.removeEventListener('scroll', onScroll, { capture: true });
    };
  }, []);
}

export interface MagicBentoGroupProps {
  children: ReactNode;
  className?: string;
  theme?: 'auto' | 'dark' | 'light';
  glowColor?: string;
  spotlightRadius?: number;
  clickEffect?: boolean;
  enableSpotlight?: boolean;
  enableBorderGlow?: boolean;
}

export function MagicBentoGroup({
  children,
  className = '',
  theme = 'auto',
  glowColor,
  spotlightRadius = 340,
  clickEffect = true,
  enableSpotlight = true,
  enableBorderGlow = true,
}: MagicBentoGroupProps) {
  const { theme: appTheme } = useTheme();
  const palette: 'dark' | 'light' =
    theme === 'auto' ? appTheme : theme === 'light' ? 'light' : 'dark';
  const glow = parseRgb(glowColor) ?? INK[palette];
  const rootRef = useRef<HTMLDivElement | null>(null);
  const panelsRef = useRef<Set<HTMLElement>>(new Set());

  const registerPanel = useCallback((el: HTMLElement | null) => {
    if (!el) return () => {};
    panelsRef.current.add(el);
    return () => {
      panelsRef.current.delete(el);
    };
  }, []);

  useBentoPanelTracker(
    rootRef,
    () => Array.from(panelsRef.current),
    true,
    spotlightRadius,
    clickEffect,
    enableSpotlight,
    enableBorderGlow,
  );

  const api = useMemo<BentoPanelRegistry>(() => ({ registerPanel }), [registerPanel]);

  return (
    <BentoGroupContext.Provider value={api}>
      <div
        ref={rootRef}
        className={`magic-bento__group ${className}`.trim()}
        style={vars({
          ...THEMES[palette],
          '--mb-glow-rgb': glow.join(', '),
          '--mb-accent-rgb': glow.join(', '),
          '--mb-accent-ink': inkFor(glow),
          '--mb-radius': '12px',
          '--mb-inner-radius': '8px',
          '--mb-spot-size': `${Math.max(80, spotlightRadius)}px`,
          '--mb-border-size': `${Math.round(Math.max(80, spotlightRadius) * 0.75)}px`,
        })}
      >
        {children}
      </div>
    </BentoGroupContext.Provider>
  );
}

export interface MagicBentoPanelProps {
  as?: 'div' | 'section' | 'article' | 'aside' | 'form';
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  style?: CSSProperties;
  tone?: 'auto' | 'dark' | 'light' | 'subtle';
  glowColor?: string;
  radius?: number;
  enableSpotlight?: boolean;
  enableBorderGlow?: boolean;
  accentLeftColor?: string;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  id?: string;
  'aria-labelledby'?: string;
  'aria-label'?: string;
}

export function MagicBentoPanel({
  as = 'div',
  children,
  className = '',
  bodyClassName = '',
  style,
  tone = 'auto',
  glowColor,
  radius,
  enableSpotlight = true,
  enableBorderGlow = true,
  accentLeftColor,
  onSubmit,
  onClick,
  id,
  'aria-labelledby': ariaLabelledBy,
  'aria-label': ariaLabel,
}: MagicBentoPanelProps) {
  const group = useContext(BentoGroupContext);
  const { theme: appTheme } = useTheme();
  const panelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!group || !panelRef.current) return;
    return group.registerPanel(panelRef.current);
  }, [group]);

  useBentoPanelTracker(
    panelRef,
    () => (panelRef.current ? [panelRef.current] : []),
    !group,
    340,
    true,
    enableSpotlight,
    enableBorderGlow,
  );

  const palette: 'dark' | 'light' =
    tone === 'dark' ? 'dark' : tone === 'light' ? 'light' : appTheme;
  const glow = parseRgb(glowColor) ?? (tone === 'dark' ? INK.dark : null);

  const customVars: CSSProperties = {
    ...(tone === 'dark'
      ? {
          ...THEMES.dark,
          '--mb-surface': 'var(--code-surface)',
          '--mb-edge': 'var(--border-strong)',
        }
      : tone === 'light'
        ? THEMES.light
        : tone === 'subtle'
          ? { '--mb-surface': 'var(--bg)' }
          : !group
            ? THEMES[palette]
            : {}),
    ...(!group || glow
      ? {
          '--mb-glow-rgb': (glow ?? INK[palette]).join(', '),
          '--mb-accent-rgb': (glow ?? INK[palette]).join(', '),
          '--mb-spot-size': '340px',
          '--mb-border-size': '255px',
        }
      : {}),
    ...(radius !== undefined ? { '--mb-radius': `${radius}px` } : {}),
    ...style,
  } as CSSProperties;

  const setRef: Ref<HTMLElement> = (el) => {
    panelRef.current = el;
  };

  const sharedProps = {
    ref: setRef as Ref<never>,
    id,
    'aria-labelledby': ariaLabelledBy,
    'aria-label': ariaLabel,
    onClick,
    className: `magic-bento__card magic-bento__card--panel ${className}`.trim(),
    style: customVars,
  };

  const inner = (
    <>
      {accentLeftColor && (
        <span
          className="magic-bento__accent-bar"
          style={{ backgroundColor: accentLeftColor }}
          aria-hidden="true"
        />
      )}
      {enableSpotlight && <span className="magic-bento__light" aria-hidden="true" />}
      <div className={`magic-bento__panel-body ${bodyClassName}`.trim()}>
        {children}
      </div>
      <span className="magic-bento__rim" aria-hidden="true" />
      {enableBorderGlow && <span className="magic-bento__border" aria-hidden="true" />}
    </>
  );

  if (as === 'form') {
    return (
      <form {...sharedProps} onSubmit={onSubmit}>
        {inner}
      </form>
    );
  }
  if (as === 'section') return <section {...sharedProps}>{inner}</section>;
  if (as === 'article') return <article {...sharedProps}>{inner}</article>;
  if (as === 'aside') return <aside {...sharedProps}>{inner}</aside>;
  return <div {...sharedProps}>{inner}</div>;
}

export default MagicBento;

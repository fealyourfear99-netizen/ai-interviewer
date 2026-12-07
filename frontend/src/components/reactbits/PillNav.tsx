import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '@/hooks/useTheme';
import './PillNav.css';

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export interface PillNavItem {
  label: string;
  value?: string;
  href?: string;
  to?: string;
  icon?: ReactNode;
  ariaLabel?: string;
}

export interface PillNavProps {
  logo?: ReactNode;
  logoAlt?: string;
  logoHref?: string;
  items?: PillNavItem[];
  activeHref?: string;
  activeValue?: string;
  activeIndex?: number;
  defaultActiveIndex?: number;
  onItemClick?: (item: PillNavItem, index: number, event: MouseEvent<HTMLElement>) => void;
  onValueChange?: (value: string, item: PillNavItem, index: number) => void;
  linkComponent?: 'a' | ComponentType<any>;
  theme?: 'auto' | 'dark' | 'light';
  layout?: 'split' | 'joined';
  size?: 'sm' | 'md' | 'lg';
  surface?: 'glass' | 'solid' | 'none';
  itemStyle?: 'text' | 'pill';
  hoverEffect?: 'fill' | 'glide' | 'none';
  indicator?: 'dot' | 'pill' | 'none';
  accent?: boolean;
  fullWidth?: boolean;
  tabs?: boolean;
  highlightColor?: string;
  highlightTextColor?: string;
  barColor?: string;
  textColor?: string;
  bounce?: number;
  stretch?: number;
  intro?: boolean;
  collapse?: 'auto' | 'always' | 'never';
  collapsedLabel?: string;
  onMenuToggle?: (open: boolean) => void;
  ariaLabel?: string;
  className?: string;
  style?: CSSProperties;
}

const THEMES = {
  dark: {
    '--pn-surface': 'rgba(24, 28, 36, 0.86)',
    '--pn-solid': '#181C24',
    '--pn-edge': 'rgba(242, 236, 225, 0.12)',
    '--pn-rim': 'rgba(255, 255, 255, 0.08)',
    '--pn-shadow': '0 10px 24px -14px rgba(0, 0, 0, 0.65), 0 2px 6px -3px rgba(0, 0, 0, 0.35)',
    '--pn-text': 'rgba(242, 236, 225, 0.68)',
    '--pn-strong': '#F2ECE1',
    '--pn-pill': 'linear-gradient(180deg, #F5EFE6 0%, #E7DFD1 100%)',
    '--pn-pill-ink': '#11141A',
    '--pn-pill-shadow': 'inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 4px 12px -6px rgba(0, 0, 0, 0.55)',
    '--pn-dot': '#A8B1F5',
    '--pn-ring': 'rgba(168, 177, 245, 0.55)',
    '--pn-row-hover': 'rgba(242, 236, 225, 0.06)',
    '--pn-tile': 'linear-gradient(180deg, #222834 0%, #181C24 100%)',
    '--pn-tile-rim':
      'inset 0 0 0 1px rgba(242, 236, 225, 0.09), inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 3px 8px -4px rgba(0, 0, 0, 0.6)',
  },
  light: {
    '--pn-surface': 'rgba(255, 253, 249, 0.9)',
    '--pn-solid': '#FFFDF9',
    '--pn-edge': 'rgba(20, 24, 31, 0.12)',
    '--pn-rim': 'rgba(255, 255, 255, 0.95)',
    '--pn-shadow': '0 8px 20px -12px rgba(20, 24, 31, 0.16), 0 2px 6px -4px rgba(20, 24, 31, 0.08)',
    '--pn-text': 'rgba(20, 24, 31, 0.66)',
    '--pn-strong': '#14181F',
    '--pn-pill': 'linear-gradient(180deg, #1E242E 0%, #14181F 100%)',
    '--pn-pill-ink': '#FFFDF9',
    '--pn-pill-shadow': 'inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 4px 10px -4px rgba(20, 24, 31, 0.35)',
    '--pn-dot': '#524D93',
    '--pn-ring': 'rgba(82, 77, 147, 0.45)',
    '--pn-row-hover': 'rgba(20, 24, 31, 0.05)',
    '--pn-tile': 'linear-gradient(180deg, #FFFFFF 0%, #F7F4ED 100%)',
    '--pn-tile-rim':
      'inset 0 0 0 1px rgba(20, 24, 31, 0.09), inset 0 1px 0 rgba(255, 255, 255, 1), 0 2px 6px -3px rgba(20, 24, 31, 0.15)',
  },
} as const;

const SIZES = {
  sm: {
    '--pn-h': '36px',
    '--pn-pad': '3px',
    '--pn-inner': '30px',
    '--pn-x': '14px',
    '--pn-font': '13px',
    '--pn-gap': '6px',
    '--pn-mark': '18px',
  },
  md: {
    '--pn-h': '44px',
    '--pn-pad': '4px',
    '--pn-inner': '36px',
    '--pn-x': '18px',
    '--pn-font': '14px',
    '--pn-gap': '8px',
    '--pn-mark': '22px',
  },
  lg: {
    '--pn-h': '52px',
    '--pn-pad': '5px',
    '--pn-inner': '42px',
    '--pn-x': '22px',
    '--pn-font': '15px',
    '--pn-gap': '10px',
    '--pn-mark': '26px',
  },
} as const;

const ROOT = 'pill-nav';
const SURFACE = 'pill-nav__surface';
const RIM = 'pill-nav__rim';
const ROOT_RIM = 'pill-nav__rim pill-nav__rim--root';
const LOGO = 'pill-nav__logo';
const LOGO_LINK = 'pill-nav__logo-link';
const MARK = 'pill-nav__mark';
const BAR = 'pill-nav__bar';
const TRACK = 'pill-nav__track';
const LIST = 'pill-nav__list';
const SLOT = 'pill-nav__slot';
const ITEM = 'pill-nav__item';
const FACE = 'pill-nav__face';
const FACE_ALT = 'pill-nav__face-alt';
const FILL = 'pill-nav__fill';
const GLIDE = 'pill-nav__glide';
const INK = 'pill-nav__ink';
const INK_ITEM = 'pill-nav__ink-item';
const DOT = 'pill-nav__dot';
const TOGGLE = 'pill-nav__toggle';
const TOGGLE_BARE = 'pill-nav__toggle--bare';
const BURGER = 'pill-nav__burger';
const LINE_TOP = 'pill-nav__line pill-nav__line--top';
const LINE_BOTTOM = 'pill-nav__line pill-nav__line--bottom';
const PANEL = 'pill-nav__panel';
const MENU = 'pill-nav__menu';
const ROW = 'pill-nav__row';
const MEASURE = 'pill-nav__measure';

const DEFAULT_ITEMS: PillNavItem[] = [
  { label: 'Home', href: '#' },
  { label: 'Work', href: '#work' },
  { label: 'About', href: '#about' },
  { label: 'Contact', href: '#contact' },
];

const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const contrastInk = (color?: string): string | null => {
  const raw = String(color || '').trim();
  const hex = raw.replace('#', '');
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return null;
  const full =
    hex.length === 3
      ? hex
          .split('')
          .map((c) => c + c)
          .join('')
      : hex;
  const channel = (index: number) => {
    const value = parseInt(full.slice(index, index + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
  return luminance > 0.36 ? '#11141A' : '#FFFFFF';
};

const readVar = (element: HTMLElement, name: string) =>
  parseFloat(getComputedStyle(element).getPropertyValue(name)) || 0;

interface EngineController {
  enter: (index: number, event?: PointerEvent<HTMLElement>) => void;
  leave: () => void;
  focus: (index: number, event?: FocusEvent<HTMLElement>) => void;
  blur: () => void;
  press: (event?: PointerEvent<HTMLElement>) => void;
  release: () => void;
  refresh: () => void;
}

const PillNav = ({
  logo,
  logoAlt = 'Logo',
  logoHref = '#',
  items = DEFAULT_ITEMS,
  activeHref,
  activeValue,
  activeIndex: activeIndexProp,
  defaultActiveIndex = 0,
  onItemClick,
  onValueChange,
  linkComponent,
  theme = 'auto',
  layout = 'split',
  size = 'md',
  surface = 'glass',
  itemStyle = 'pill',
  hoverEffect = 'fill',
  indicator = 'dot',
  accent = false,
  fullWidth = false,
  tabs = false,
  highlightColor,
  highlightTextColor,
  barColor,
  textColor,
  bounce = 0.3,
  stretch = 0.5,
  intro = true,
  collapse = 'auto',
  collapsedLabel,
  onMenuToggle,
  ariaLabel = 'Main',
  className = '',
  style,
}: PillNavProps) => {
  const { isDark } = useTheme();
  const resolvedTheme = theme === 'auto' ? (isDark ? 'dark' : 'light') : theme;
  const panelId = useId();
  const rootRef = useRef<HTMLElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const glideRef = useRef<HTMLSpanElement | null>(null);
  const inkRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLSpanElement | null>(null);
  const logoRef = useRef<HTMLSpanElement | null>(null);
  const markRef = useRef<HTMLSpanElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);
  const measureListRef = useRef<HTMLDivElement | null>(null);
  const slotRefs = useRef<Array<HTMLLIElement | null>>([]);
  const engineRef = useRef<EngineController | null>(null);
  const introRef = useRef(intro);
  const slideRef = useRef(false);
  const pendingRef = useRef<boolean | null>(null);
  const [selected, setSelected] = useState(defaultActiveIndex);
  const [collapsed, setCollapsed] = useState(collapse === 'always');
  const [open, setOpen] = useState(false);
  const [panelShown, setPanelShown] = useState(false);

  const controlled =
    activeIndexProp !== undefined || activeValue !== undefined || activeHref !== undefined;
  const activeIndex =
    activeIndexProp !== undefined
      ? activeIndexProp
      : activeValue !== undefined
        ? items.findIndex((item) => (item.value ?? item.href ?? item.to ?? item.label) === activeValue)
        : activeHref !== undefined
          ? items.findIndex((item) => (item.href ?? item.to) === activeHref)
          : selected;

  const activeItem = activeIndex >= 0 ? items[activeIndex] : undefined;
  const joined = layout === 'joined';
  const hasLogo = Boolean(logo);
  const fill = hoverEffect === 'fill';
  const glide = !fill && (hoverEffect === 'glide' || indicator === 'pill');

  const itemsKey = items
    .map((item) => `${item.value ?? ''}::${item.href ?? ''}::${item.to ?? ''}::${item.label}`)
    .join('|');

  const settings = {
    hoverEffect,
    indicator,
    activeIndex,
    bounce: clamp(bounce, 0, 1),
    stretch: clamp(stretch, 0, 1),
  };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const palette = THEMES[resolvedTheme] ?? THEMES.dark;
  const vars: Record<string, string | number> = {
    ...palette,
    ...(SIZES[size] ?? SIZES.md),
  };

  if (surface === 'glass') vars['--pn-blur'] = 'blur(20px) saturate(1.6)';
  if (surface === 'solid') {
    vars['--pn-surface'] = palette['--pn-solid'];
    vars['--pn-blur'] = 'none';
  }
  if (surface === 'none') {
    vars['--pn-surface'] = 'transparent';
    vars['--pn-shadow'] = 'none';
    vars['--pn-blur'] = 'none';
    vars['--pn-edge'] = 'transparent';
    vars['--pn-rim'] = 'transparent';
  }
  if (barColor) {
    vars['--pn-surface'] = barColor;
    vars['--pn-solid'] = barColor;
  }
  if (textColor) {
    vars['--pn-strong'] = textColor;
    vars['--pn-text'] = `color-mix(in srgb, ${textColor} 64%, transparent)`;
  }

  const resolvedAccentColor = accent ? (resolvedTheme === 'dark' ? '#A8B1F5' : '#524D93') : undefined;
  const activeHighlight = highlightColor || resolvedAccentColor;

  if (activeHighlight) {
    vars['--pn-pill'] = activeHighlight;
    vars['--pn-dot'] = activeHighlight;
    vars['--pn-pill-shadow'] =
      'inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 4px 14px -4px rgba(0, 0, 0, 0.35)';
    vars['--pn-pill-ink'] =
      highlightTextColor || contrastInk(activeHighlight) || palette['--pn-pill-ink'];
  } else if (highlightTextColor) {
    vars['--pn-pill-ink'] = highlightTextColor;
  }

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const state = {
      x0: 0,
      x1: 0,
      v0: 0,
      v1: 0,
      alpha: 0,
      pop: 1,
      press: 1,
      pressVelocity: 0,
      dotX: 0,
      dotVelocity: 0,
      dotAlpha: 0,
      hover: -1,
      focus: false,
      sliding: false,
      pressing: false,
      waiting: slideRef.current && !reduce,
    };
    slideRef.current = false;
    const rects: Array<{ left: number; width: number }> = [];
    let trackWidth = 0;
    let trackHeight = 0;
    let raf = 0;
    let last = 0;

    const measure = () => {
      const track = trackRef.current;
      if (!track) return;
      trackWidth = track.offsetWidth;
      trackHeight = track.offsetHeight;
      slotRefs.current.forEach((slot, index) => {
        if (!slot) return;
        rects[index] = { left: slot.offsetLeft, width: slot.offsetWidth };
        const reach =
          Math.ceil(2 * Math.sqrt((slot.offsetWidth / 2) ** 2 + slot.offsetHeight ** 2)) + 2;
        slot.style.setProperty('--pn-fill', `${reach}px`);
      });
    };

    const glideIndex = () => {
      const s = settingsRef.current;
      if (s.hoverEffect === 'fill') return -1;
      if (s.hoverEffect === 'glide' && state.hover >= 0) return state.hover;
      return s.indicator === 'pill' ? s.activeIndex : -1;
    };

    const sync = () => {
      const s = settingsRef.current;
      slotRefs.current.forEach((slot, index) => {
        if (!slot) return;
        const hovered = state.hover === index;
        slot.toggleAttribute('data-lit', hovered);
        slot.toggleAttribute('data-hover', hovered && s.hoverEffect === 'fill');
      });
      root.toggleAttribute('data-focus', state.focus && state.hover >= 0);
      root.toggleAttribute(
        'data-dot-lit',
        s.hoverEffect === 'fill' && state.hover >= 0 && state.hover === s.activeIndex,
      );
    };

    const render = () => {
      const glideEl = glideRef.current;
      const ink = inkRef.current;
      const dot = dotRef.current;
      const width = Math.max(0, state.x1 - state.x0);
      const scale = state.press * state.pop;
      const target = rects[glideIndex()];
      const squash = target
        ? 1 - clamp((width / Math.max(target.width, 1) - 1) * 0.3, 0, 0.14)
        : 1;
      if (glideEl) {
        glideEl.style.width = `${width}px`;
        glideEl.style.transform = `translate3d(${state.x0}px, 0, 0) scale(${scale}, ${scale * squash})`;
        glideEl.style.opacity = `${state.alpha}`;
      }
      if (ink) {
        const half = (width * scale) / 2;
        const center = (state.x0 + state.x1) / 2;
        const inset = (trackHeight * (1 - scale * squash)) / 2;
        ink.style.clipPath = `inset(${inset}px ${Math.max(0, trackWidth - center - half)}px ${inset}px ${Math.max(0, center - half)}px round ${trackHeight / 2}px)`;
        ink.style.opacity = `${state.alpha}`;
      }
      if (dot) {
        const pull = clamp(Math.abs(state.dotVelocity) / 700, 0, 2.2);
        dot.style.transform = `translate3d(${state.dotX}px, 0, 0) scaleX(${1 + pull})`;
        dot.style.opacity = `${state.dotAlpha}`;
      }
    };

    const tick = (now: number) => {
      raf = 0;
      const s = settingsRef.current;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      const index = glideIndex();
      const target = rects[index];
      const zeta = 1 - 0.55 * s.bounce;
      const base = 520;
      let busy = false;

      if (target && !state.waiting) {
        const t0 = target.left;
        const t1 = target.left + target.width;
        if (state.alpha < 0.02 && !state.sliding) {
          state.x0 = t0;
          state.x1 = t1;
          state.v0 = 0;
          state.v1 = 0;
          state.pop = 0.9;
        }
        if (reduce) {
          state.x0 = t0;
          state.x1 = t1;
          state.v0 = 0;
          state.v1 = 0;
        } else {
          const direction = Math.sign((t0 + t1) / 2 - (state.x0 + state.x1) / 2);
          const lead = base * (1 + 0.9 * s.stretch);
          const trail = base * (1 - 0.5 * s.stretch);
          const k0 = direction < 0 ? lead : direction > 0 ? trail : base;
          const k1 = direction > 0 ? lead : direction < 0 ? trail : base;
          const steps = Math.ceil(dt / (1 / 240));
          const h = dt / steps;
          for (let i = 0; i < steps; i++) {
            state.v0 += (-k0 * (state.x0 - t0) - 2 * zeta * Math.sqrt(k0) * state.v0) * h;
            state.x0 += state.v0 * h;
            state.v1 += (-k1 * (state.x1 - t1) - 2 * zeta * Math.sqrt(k1) * state.v1) * h;
            state.x1 += state.v1 * h;
          }
        }
        state.alpha += (1 - state.alpha) * (reduce ? 1 : 1 - Math.exp(-dt / 0.06));
        busy =
          Math.abs(state.x0 - t0) > 0.05 ||
          Math.abs(state.x1 - t1) > 0.05 ||
          Math.abs(state.v0) > 0.5 ||
          Math.abs(state.v1) > 0.5 ||
          state.alpha < 0.999;
        if (!busy) state.sliding = false;
      } else {
        state.alpha += (0 - state.alpha) * (reduce ? 1 : 1 - Math.exp(-dt / 0.07));
        if (state.alpha > 0.002) busy = true;
        else state.alpha = 0;
      }

      state.pop += (1 - state.pop) * (reduce ? 1 : 1 - Math.exp(-dt / 0.09));
      if (Math.abs(1 - state.pop) > 0.001) busy = true;

      const pressTarget = state.pressing ? 0.95 : 1;
      if (reduce) {
        state.press = pressTarget;
        state.pressVelocity = 0;
      } else {
        state.pressVelocity += (-700 * (state.press - pressTarget) - 30 * state.pressVelocity) * dt;
        state.press += state.pressVelocity * dt;
      }
      if (Math.abs(state.press - pressTarget) > 0.0005 || Math.abs(state.pressVelocity) > 0.01) {
        busy = true;
      }

      const dotTarget = s.indicator === 'dot' ? rects[s.activeIndex] : null;
      if (dotTarget && !state.waiting) {
        const center = dotTarget.left + dotTarget.width / 2;
        if (state.dotAlpha < 0.02) {
          state.dotX = center;
          state.dotVelocity = 0;
        }
        if (reduce) {
          state.dotX = center;
          state.dotVelocity = 0;
        } else {
          const k = 360;
          const steps = Math.ceil(dt / (1 / 240));
          const h = dt / steps;
          for (let i = 0; i < steps; i++) {
            state.dotVelocity +=
              (-k * (state.dotX - center) -
                2 * (1 - 0.5 * s.bounce) * Math.sqrt(k) * state.dotVelocity) *
              h;
            state.dotX += state.dotVelocity * h;
          }
        }
        state.dotAlpha += (1 - state.dotAlpha) * (reduce ? 1 : 1 - Math.exp(-dt / 0.1));
        if (
          Math.abs(state.dotX - center) > 0.05 ||
          Math.abs(state.dotVelocity) > 0.5 ||
          state.dotAlpha < 0.999
        ) {
          busy = true;
        }
      } else {
        state.dotAlpha += (0 - state.dotAlpha) * (reduce ? 1 : 1 - Math.exp(-dt / 0.1));
        if (state.dotAlpha > 0.002) busy = true;
        else state.dotAlpha = 0;
      }

      render();
      if (busy) raf = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    };

    const engine: EngineController = {
      enter: (index, event) => {
        if (event?.pointerType === 'touch') return;
        state.hover = index;
        state.focus = false;
        sync();
        wake();
      },
      leave: () => {
        if (state.focus) return;
        state.hover = -1;
        sync();
        wake();
      },
      focus: (index, event) => {
        const target = event?.target;
        const visible = target instanceof Element && target.matches(':focus-visible');
        state.focus = visible;
        state.hover = visible ? index : state.hover;
        sync();
        wake();
      },
      blur: () => {
        if (!state.focus) return;
        state.focus = false;
        state.hover = -1;
        sync();
        wake();
      },
      press: (event) => {
        if (event && event.button > 0) return;
        state.pressing = true;
        wake();
      },
      release: () => {
        if (!state.pressing) return;
        state.pressing = false;
        wake();
      },
      refresh: () => {
        measure();
        sync();
        wake();
      },
    };
    engineRef.current = engine;

    measure();
    sync();
    render();
    wake();

    let timer = 0;
    if (state.waiting) {
      state.x0 = 0;
      state.x1 = 0;
      timer = window.setTimeout(() => {
        state.waiting = false;
        if (glideIndex() >= 0) {
          state.alpha = 1;
          state.sliding = true;
        }
        wake();
      }, 420);
    }

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            measure();
            render();
            wake();
          })
        : null;
    if (resizeObserver && trackRef.current) resizeObserver.observe(trackRef.current);
    document.fonts?.ready?.then(() => engine.refresh()).catch(() => {});
    window.addEventListener('pointerup', engine.release);
    window.addEventListener('pointercancel', engine.release);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      resizeObserver?.disconnect();
      window.removeEventListener('pointerup', engine.release);
      window.removeEventListener('pointercancel', engine.release);
      engineRef.current = null;
    };
  }, [collapsed, items.length]);

  useEffect(() => {
    engineRef.current?.refresh();
  }, [itemsKey, activeIndex, size, itemStyle, hoverEffect, indicator, collapsed, fullWidth]);

  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    const measureEl = measureRef.current;
    if (!root || !measureEl) return undefined;
    const evaluate = () => {
      if (collapse === 'always' || collapse === 'never') {
        setCollapsed(collapse === 'always');
        return;
      }
      const parent = root.parentElement;
      if (!parent) return;
      const styles = getComputedStyle(parent);
      const available =
        parent.clientWidth -
        (parseFloat(styles.paddingLeft) || 0) -
        (parseFloat(styles.paddingRight) || 0);
      if (available <= 0) return;
      const listWidth = measureListRef.current?.offsetWidth ?? 0;
      const height = readVar(root, '--pn-h');
      const pad = readVar(root, '--pn-pad');
      const gap = readVar(root, '--pn-gap');
      const inner = readVar(root, '--pn-inner');
      const need = joined
        ? pad * 2 + (hasLogo ? inner + 2 : 0) + listWidth
        : (hasLogo ? height + gap : 0) + listWidth + pad * 2;
      const next = need > available + 0.5;
      if (introRef.current && next !== collapsed) pendingRef.current = next;
      setCollapsed(next);
    };
    evaluate();
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(evaluate) : null;
    if (observer) {
      if (root.parentElement) observer.observe(root.parentElement);
      observer.observe(measureEl);
    }
    return () => observer?.disconnect();
  }, [collapse, collapsed, joined, hasLogo, size, itemsKey]);

  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !introRef.current) return;
    if (pendingRef.current !== null && pendingRef.current !== collapsed) return;
    pendingRef.current = null;
    introRef.current = false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const pop = (element: HTMLElement | null, delay: number) =>
      element?.animate?.(
        [
          { opacity: 0, transform: 'scale(0.6)' },
          { opacity: 1, transform: 'scale(1)' },
        ],
        { duration: 700, delay, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)', fill: 'backwards' },
      );
    const reveal = (element: HTMLElement | null) => {
      if (!element?.animate) return;
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      element.animate(
        [
          { clipPath: `inset(0px ${Math.max(0, width - height)}px 0px 0px round ${height / 2}px)` },
          { clipPath: `inset(0px 0px 0px 0px round ${height / 2}px)` },
        ],
        { duration: 760, delay: 90, easing: EASE_OUT, fill: 'backwards' },
      );
    };
    pop(logoRef.current, 0);
    if (collapsed) {
      pop(toggleRef.current, 120);
      return;
    }
    slideRef.current = true;
    reveal(joined ? root : barRef.current);
    slotRefs.current.forEach((slot, index) => {
      slot?.animate?.(
        [
          { opacity: 0, transform: 'translateX(-10px)' },
          { opacity: 1, transform: 'translateX(0)' },
        ],
        { duration: 560, delay: 200 + index * 50, easing: EASE_OUT, fill: 'backwards' },
      );
    });
  }, [collapsed, joined]);

  useEffect(() => {
    if (!collapsed && open) setOpen(false);
  }, [collapsed, open]);

  useIsomorphicLayoutEffect(() => {
    const panel = panelRef.current;
    const root = rootRef.current;
    if (!panel || !root) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const headerH = toggleRef.current?.offsetHeight ?? (joined ? root.offsetHeight : 44);
    const headerW = toggleRef.current?.offsetWidth ?? headerH;
    const start = !hasLogo
      ? `inset(0px ${Math.max(0, width - headerW)}px ${Math.max(0, height - headerH)}px 0px round ${headerH / 2}px)`
      : joined
        ? `inset(0px 0px ${Math.max(0, height - headerH)}px 0px round ${headerH / 2}px)`
        : `inset(0px 0px ${Math.max(0, height - headerH)}px ${Math.max(0, width - headerW)}px round ${headerH / 2}px)`;
    const end = 'inset(0px 0px 0px 0px round 20px)';
    const rows = panel.querySelectorAll('li');
    const running: Animation[] = [];
    if (open) {
      if (reduce || !panel.animate) return undefined;
      running.push(
        panel.animate([{ clipPath: start }, { clipPath: end }], { duration: 520, easing: EASE_OUT }),
      );
      rows.forEach((row, index) => {
        if (!row.animate) return;
        running.push(
          row.animate(
            [
              { opacity: 0, transform: 'translateY(-8px)' },
              { opacity: 1, transform: 'translateY(0)' },
            ],
            { duration: 380, delay: 80 + index * 35, easing: EASE_OUT, fill: 'backwards' },
          ),
        );
      });
    } else {
      if (reduce || !panel.animate) {
        setPanelShown(false);
        return undefined;
      }
      const morph = panel.animate([{ clipPath: end }, { clipPath: start }], {
        duration: 340,
        easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
        fill: 'forwards',
      });
      morph.onfinish = () => setPanelShown(false);
      running.push(morph);
      rows.forEach((row) => {
        if (!row.animate) return;
        running.push(row.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' }));
      });
    }
    return () => {
      running.forEach((animation) => {
        animation.onfinish = null;
        animation.cancel();
      });
    };
  }, [open, panelShown, joined, hasLogo]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: globalThis.PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && rootRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const spin = (event: PointerEvent<HTMLElement>) => {
    const mark = markRef.current;
    if (!mark || event.pointerType === 'touch' || mark.getAnimations?.().length) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    mark.animate?.([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], {
      duration: 900,
      easing: 'cubic-bezier(0.65, 0, 0.25, 1)',
    });
  };

  const choose = (item: PillNavItem, index: number, event: MouseEvent<HTMLElement>) => {
    onItemClick?.(item, index, event);
    onValueChange?.(item.value ?? item.href ?? item.to ?? item.label, item, index);
    if (!controlled) setSelected(index);
  };

  const toggle = () => {
    const next = !open;
    if (next) setPanelShown(true);
    setOpen(next);
    onMenuToggle?.(next);
  };

  const renderControl = (
    item: PillNavItem,
    props: {
      className: string;
      role?: string;
      'aria-current'?: 'page' | undefined;
      'aria-selected'?: boolean | undefined;
      'aria-label'?: string;
      tabIndex?: number;
      onClick: (event: MouseEvent<HTMLElement>) => void;
    },
    children: ReactNode,
  ) => {
    const dest = item.to ?? item.href;
    if (!dest) {
      return (
        <button type="button" {...props}>
          {children}
        </button>
      );
    }
    if (linkComponent && linkComponent !== 'a') {
      const CustomLink = linkComponent;
      return (
        <CustomLink href={dest} to={dest} {...props}>
          {children}
        </CustomLink>
      );
    }
    const isInternal = item.to !== undefined || (dest.startsWith('/') && !dest.startsWith('//'));
    if (isInternal && linkComponent !== 'a') {
      return (
        <Link to={dest} {...props}>
          {children}
        </Link>
      );
    }
    return (
      <a href={dest} {...props}>
        {children}
      </a>
    );
  };

  const face = (item: PillNavItem) => (
    <>
      {item.icon}
      {item.label}
    </>
  );

  const logoDest = logoHref || '/';
  const isInternalLogo = logoDest.startsWith('/') && !logoDest.startsWith('//');

  return (
    <nav
      ref={rootRef}
      className={[ROOT, joined ? SURFACE : '', fullWidth ? 'pill-nav--full' : '', className]
        .filter(Boolean)
        .join(' ')}
      data-layout={layout}
      data-items={itemStyle}
      data-no-logo={!hasLogo ? '' : undefined}
      data-collapsed={collapsed ? '' : undefined}
      data-open={open ? '' : undefined}
      data-panel={panelShown ? '' : undefined}
      style={{ ...(vars as CSSProperties), ...style }}
      aria-label={ariaLabel}
    >
      {logo && (
        <span ref={logoRef} className={[LOGO, joined ? '' : SURFACE].filter(Boolean).join(' ')}>
          {isInternalLogo && (!linkComponent || linkComponent !== 'a') ? (
            <Link to={logoDest} className={LOGO_LINK} aria-label={logoAlt} onPointerEnter={spin}>
              <span ref={markRef} className={MARK}>
                {typeof logo === 'string' ? <img src={logo} alt="" draggable={false} /> : logo}
              </span>
            </Link>
          ) : (
            <a href={logoDest} className={LOGO_LINK} aria-label={logoAlt} onPointerEnter={spin}>
              <span ref={markRef} className={MARK}>
                {typeof logo === 'string' ? <img src={logo} alt="" draggable={false} /> : logo}
              </span>
            </a>
          )}
          {!joined && <span className={RIM} />}
        </span>
      )}

      {!collapsed && (
        <div ref={barRef} className={[BAR, joined ? '' : SURFACE].filter(Boolean).join(' ')}>
          <div ref={trackRef} className={TRACK} onPointerLeave={() => engineRef.current?.leave()}>
            <ul className={LIST} role={tabs ? 'tablist' : undefined}>
              {items.map((item, index) => {
                const isActive = index === activeIndex;
                return (
                  <li
                    key={`${item.value ?? item.label}-${index}`}
                    ref={(element) => {
                      slotRefs.current[index] = element;
                    }}
                    className={SLOT}
                    role={tabs ? 'presentation' : undefined}
                    data-on={fill && indicator === 'pill' && isActive ? '' : undefined}
                    onPointerEnter={(event) => engineRef.current?.enter(index, event)}
                    onPointerDown={(event) => engineRef.current?.press(event)}
                    onFocus={(event) => engineRef.current?.focus(index, event)}
                    onBlur={() => engineRef.current?.blur()}
                  >
                    {renderControl(
                      item,
                      {
                        className: ITEM,
                        role: tabs ? 'tab' : undefined,
                        'aria-current': !tabs && isActive ? 'page' : undefined,
                        'aria-selected': tabs ? isActive : undefined,
                        'aria-label': item.ariaLabel,
                        onClick: (event) => choose(item, index, event),
                      },
                      <>
                        {fill && <span className={FILL} aria-hidden="true" />}
                        <span className={FACE}>{face(item)}</span>
                        {fill && (
                          <span className={FACE_ALT} aria-hidden="true">
                            {face(item)}
                          </span>
                        )}
                      </>,
                    )}
                  </li>
                );
              })}
            </ul>
            {glide && <span ref={glideRef} className={GLIDE} aria-hidden="true" />}
            {glide && (
              <div ref={inkRef} className={INK} aria-hidden="true">
                {items.map((item, index) => (
                  <span key={`${item.value ?? item.label}-${index}`} className={INK_ITEM}>
                    {face(item)}
                  </span>
                ))}
              </div>
            )}
            {indicator === 'dot' && <span ref={dotRef} className={DOT} aria-hidden="true" />}
          </div>
          {!joined && <span className={RIM} />}
        </div>
      )}

      {collapsed && (
        <button
          ref={toggleRef}
          type="button"
          className={[
            TOGGLE,
            !hasLogo ? 'pill-nav__toggle--labeled' : '',
            joined ? TOGGLE_BARE : SURFACE,
          ]
            .filter(Boolean)
            .join(' ')}
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={toggle}
        >
          {!hasLogo && (
            <span className="pill-nav__toggle-label">
              {activeItem?.icon}
              <span>{collapsedLabel || activeItem?.label || ariaLabel}</span>
            </span>
          )}
          <span className={BURGER} aria-hidden="true">
            <span className={LINE_TOP} />
            <span className={LINE_BOTTOM} />
          </span>
          {!joined && <span className={RIM} />}
        </button>
      )}

      {collapsed && panelShown && (
        <div ref={panelRef} id={panelId} className={[PANEL, SURFACE].join(' ')}>
          <ul className={MENU} role={tabs ? 'tablist' : undefined}>
            {items.map((item, index) => {
              const isActive = index === activeIndex;
              return (
                <li key={`${item.value ?? item.label}-${index}`} role={tabs ? 'presentation' : undefined}>
                  {renderControl(
                    item,
                    {
                      className: ROW,
                      role: tabs ? 'tab' : undefined,
                      'aria-current': !tabs && isActive ? 'page' : undefined,
                      'aria-selected': tabs ? isActive : undefined,
                      tabIndex: open ? undefined : -1,
                      onClick: (event) => {
                        choose(item, index, event);
                        setOpen(false);
                        onMenuToggle?.(false);
                      },
                    },
                    face(item),
                  )}
                </li>
              );
            })}
          </ul>
          <span className={RIM} />
        </div>
      )}

      <div ref={measureRef} className={MEASURE} aria-hidden="true">
        <div ref={measureListRef} className={LIST}>
          {items.map((item, index) => (
            <span key={`${item.value ?? item.label}-${index}`} className={INK_ITEM}>
              {face(item)}
            </span>
          ))}
        </div>
      </div>

      {joined && <span className={ROOT_RIM} />}
    </nav>
  );
};

export default PillNav;

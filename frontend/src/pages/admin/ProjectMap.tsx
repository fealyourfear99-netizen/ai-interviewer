import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, GitBranch, ArrowDownRight } from 'lucide-react';
import type { Branch, Plan, Task } from './TreeView';

type MapProps = {
  groups: Branch[];
  folded: boolean;
  setFolded: (v: boolean) => void;
  current: Plan['current'];
  levels: Plan['levels'];
  mine: string;
  open: string[];
  toggle: (name: string) => void;
  focus: (id: string) => void;
  leaf: (task: Task, owner: string) => ReactNode;
};

// Measure the rendered cards so the forks follow wrapped labels and responsive columns.
function useConnections(key: string) {
  const canvas = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<{ d: string; mine: boolean }[]>([]);
  useLayoutEffect(() => {
    const el = canvas.current!;
    const root = el.querySelector<HTMLElement>('.tr-root')!;
    const destinations = Array.from(el.querySelectorAll<HTMLElement>('.tm-person'));
    function draw() {
      const parent = el.getBoundingClientRect();
      const r = root.getBoundingClientRect();
      const x = r.left + r.width / 2 - parent.left,
        y = r.bottom - parent.top;
      setEdges(
        destinations.map((card) => {
          const rect = card.getBoundingClientRect();
          const cx = rect.left + rect.width / 2 - parent.left,
            cy = rect.top - parent.top + 1;
          const midway = cy - y > 120 ? cy - 18 : y + (cy - y) / 2;
          return {
            d: `M ${x} ${y} C ${x} ${midway} ${cx} ${midway} ${cx} ${cy}`,
            mine: card.dataset.mine === 'true',
          };
        }),
      );
    }
    const observer = new ResizeObserver(draw);
    [el, root, ...destinations].forEach((item) => observer.observe(item));
    draw();
    return () => observer.disconnect();
  }, [key]);
  return { canvas, edges };
}
export function ProjectMap({
  folded,
  setFolded,
  groups,
  current,
  levels,
  mine,
  open,
  toggle,
  focus,
  leaf,
}: MapProps) {
  const people = Object.keys(current).filter((person) => groups.some((g) => g.owner === person));
  const { canvas, edges } = useConnections(JSON.stringify([people, mine, folded]));
  const tasks = groups.flatMap((g) => g.tasks);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = canvas.current!;
    const update = () => {
      const bounds = el.getBoundingClientRect();
      setMore(bounds.top < innerHeight - 80 && bounds.bottom > innerHeight + 16);
    };
    const resize = new ResizeObserver(update);
    resize.observe(el);
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
    return () => {
      resize.disconnect();
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [canvas]);
  return (
    <div className="tm-map" ref={canvas}>
      <svg className="tm-edges" aria-hidden="true">
        {edges.map((e, i) => (
          <path key={i} d={e.d} className={e.mine ? 'tm-hot' : ''} />
        ))}
      </svg>
      <button className="tr-root" aria-expanded={!folded} onClick={() => setFolded(!folded)}>
        <GitBranch size={20} /> FlexHire <small>{tasks.length} tasks</small>
        {folded ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
      </button>
      {!folded && (
        <div className="tm-lanes" style={{ '--lanes': people.length } as React.CSSProperties}>
          {people.map((person) => {
            const branches = groups.filter((g) => g.owner === person);
            const items = branches.flatMap((g) => g.tasks);
            const active = items.find((t) => t.id === current[person]);
            const passed = items.filter((t) => t.verified).length;
            const isMe = person === mine;
            return (
              <section key={person} className="tm-lane" aria-label={person + ' tasks'}>
                <button
                  className="tm-person"
                  data-mine={isMe}
                  disabled={!active}
                  onClick={() => active && focus(active.id)}
                >
                  <span className="tm-name">
                    <span className="tm-avatar">{person[0]}</span>
                    {person}
                    {isMe && <strong>You</strong>}
                  </span>
                  <span className="tm-level">{levels[person]} difficulty</span>
                  <small>
                    {passed} / {items.length} verified
                  </small>
                  <span className="tm-now">
                    {active ? (
                      <>
                        <b>{active.id}</b> {active.title}
                        <ArrowDownRight size={15} />
                      </>
                    ) : passed === items.length ? (
                      'Complete'
                    ) : items.every((t) => t.held || t.verified) ? (
                      'On hold'
                    ) : items.every((t) => t.verified || t.held || t.blockedBy.length) ? (
                      'Waiting on prerequisites'
                    ) : (
                      'Filtered tasks'
                    )}
                  </span>
                </button>
                <div className="tm-trunk">
                  <div className="tm-person-heading">
                    {person}
                    {isMe ? ' · You' : ''}
                  </div>
                  {branches.map((g) => {
                    const expanded = open.includes(g.name);
                    const lead = g.tasks.some((t) => t.id === active?.id);
                    return (
                      <div key={g.name} className={'tm-branch' + (lead ? ' tm-current' : '')}>
                        <button
                          className="tm-topic"
                          aria-expanded={expanded}
                          onClick={() => toggle(g.name)}
                        >
                          <span>
                            <small>{g.area}</small>
                            {g.name}
                          </span>
                          <small>
                            {g.tasks.filter((t) => t.verified).length}/{g.tasks.length}
                          </small>
                          {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </button>
                        {expanded && (
                          <div className="tm-leaves">
                            {g.tasks.map((t) => (
                              <div
                                key={t.id}
                                className={'tm-leaf' + (active?.id === t.id ? ' tm-current' : '')}
                              >
                                {leaf(t, g.owner)}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
      {more && <div className="tm-fog" aria-hidden="true" />}
    </div>
  );
}

export function TreeDialog({ children, close }: { children: ReactNode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      className="tm-dialog"
      ref={dialog}
      aria-label="Project details"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      {children}
    </dialog>
  );
}

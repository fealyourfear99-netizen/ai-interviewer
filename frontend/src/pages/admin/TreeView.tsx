import { canOffer, Handoffs, TaskOffer, type Board, type Controls } from './Handoffs';
import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  ListTree,
  Send,
  Network,
  User,
  Users,
  ChevronDown,
  ChevronRight,
  Check,
  GitBranch,
  History,
  Search,
  Focus,
  ChevronsDownUp,
  ChevronsUpDown,
  ArrowRight,
} from 'lucide-react';
import './project-tree.css';
import './project-map.css';
import { ProjectMap, TreeDialog } from './ProjectMap';
import type { AdminUser } from './types';
type Proof = {
  id: string;
  agent: string;
  at: string;
  action: string;
  evidence: string;
  commit: string;
};
export type Task = {
  id: string;
  title: string;
  how: string;
  check: string;
  stage: string;
  verified: boolean;
  held: boolean;
  stale: boolean;
  dependsOn: string[];
  blockedBy: string[];
  unlocks: string[];
  proof?: Proof;
};
export type Branch = {
  originalOwner?: string;
  area: string;
  name: string;
  owner: string;
  path: string;
  source: string;
  tasks: Task[];
  links: string[];
};
export type Plan = {
  handoffs?: Board;
  levels: Record<string, string>;
  groups: Branch[];
  next: string | null;
  total: number;
  verified: number;
  history: Proof[];
  current: Record<string, string | null>;
};
function Evidence({ proof }: { proof: Proof }) {
  return (
    <div className="tr-proof">
      <strong>
        {proof.action === 'pass' ? 'Passed' : 'Reopened'} · {proof.agent}
      </strong>
      <p>{proof.evidence}</p>
      <small>
        {proof.at.slice(0, 10)} · {proof.commit.slice(0, 9)}
      </small>
    </div>
  );
}
export function TreeView({
  data,
  user,
  controls,
}: {
  data: Plan;
  user: AdminUser | null;
  controls: Controls;
}) {
  const members = Object.keys(data.current);
  const fullName = (user?.full_name || user?.fullName || '').trim();
  const firstName = fullName.split(/\s+/)[0];
  const inferred =
    data.handoffs?.me || members.find((o) => o.toLowerCase() === firstName.toLowerCase()) || '';
  // Personalization only. The backend enforces access independently of profile names.
  const pref = 'fh-tree-member:' + user?.id;
  const [preference, setMine] = useState(() => {
    try {
      const value = localStorage.getItem(pref);
      return value && members.includes(value) ? value : '';
    } catch {
      return '';
    }
  });
  const mine = inferred || preference;
  const [personal, setPersonal] = useState(false);
  const [map, setMap] = useState(true);
  const [folded, setFolded] = useState(false);
  const groups = data.groups.filter((g) => !personal || g.owner === mine);
  const all = groups.flatMap((g) => g.tasks);
  const ids = new Set(all.map((t) => t.id));
  const history = data.history.filter((e) => ids.has(e.id));
  const next = personal ? data.current[mine] : data.next;
  const current = new Set(Object.values(data.current).filter(Boolean));
  const total = all.length,
    verified = all.filter((t) => t.verified).length;
  const initial = (name: string) =>
    data.groups
      .filter((g) => (!name || g.owner === name) && g.tasks.some((t) => current.has(t.id)))
      .map((g) => g.name);
  const [selected, setSelected] = useState(
    data.current[mine] || data.next || data.groups[0].tasks[0].id,
  );
  const [open, setOpen] = useState(() => initial(''));
  const [closed, setClosed] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [owner, setOwner] = useState('Everyone');
  const [details, setDetails] = useState(false);
  const [log, setLog] = useState(false);
  const task = all.find((t) => t.id === selected) || all.find((t) => t.id === next) || all[0];
  // An accepted offer can move the open task out of the personal view.
  useEffect(() => {
    if (task?.id === selected) return;
    if (!log) setDetails(false);
    if (task) setSelected(task.id);
  }, [task?.id, selected, log]);
  const branch = groups.find((g) => g.tasks.includes(task))!;
  const status = (t: Task) =>
    t.verified
      ? 'Verified'
      : t.id === next
        ? 'Next'
        : current.has(t.id)
          ? 'Current'
          : t.held
            ? 'On hold'
            : t.blockedBy.length
              ? 'Waiting'
              : 'Pending';
  const focusNode = (id: string) => {
    setSelected(id);
    setLog(false);
    setDetails(true);
    if (!map)
      requestAnimationFrame(() => {
        const panel = document.getElementById('tr-detail');
        if (!panel) return;
        panel.scrollTop = 0;
        if (window.matchMedia('(max-width: 800px)').matches) panel.focus();
      });
  };
  const reset = () => {
    setFolded(false);
    setQuery('');
    setFilter('All');
    setOwner('Everyone');
  };
  function jump(id: string) {
    reset();
    setClosed([]);
    setOpen([
      ...new Set([
        ...initial(personal ? mine : ''),
        groups.find((g) => g.tasks.some((t) => t.id === id))!.name,
      ]),
    ]);
    setLog(false);
    setSelected(id);
    setDetails(false);
    requestAnimationFrame(() => {
      const el = document.getElementById('tr-' + id);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({
        block: 'center',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    });
  }
  function scope(onlyMe: boolean, name = mine) {
    setPersonal(onlyMe);
    reset();
    setLog(false);
    setDetails(false);
    setClosed([]);
    setOpen(initial(onlyMe ? name : ''));
    setSelected(
      data.current[name] ||
        data.groups.find((g) => g.owner === name)?.tasks[0].id ||
        data.next ||
        data.groups[0].tasks[0].id,
    );
  }
  const searching = Boolean(query.trim() || filter !== 'All' || owner !== 'Everyone');
  const visible = groups
    .map((g) => ({
      ...g,
      tasks: g.tasks.filter(
        (t) =>
          (owner === 'Everyone' || g.owner === owner) &&
          (filter === 'All' || status(t) === filter) &&
          [g.name, g.area, g.owner, t.title, t.id, t.how, t.check, t.stage, g.path]
            .join(' ')
            .toLowerCase()
            .includes(query.toLowerCase().trim()),
      ),
    }))
    .filter((g) => g.tasks.length);
  const areas = Array.from(new Set(visible.map((g) => g.area)));
  const toggle = (arr: string[], s: string) =>
    arr.includes(s) ? arr.filter((i) => i !== s) : [...arr, s];
  const expandedGroups = searching
    ? visible.filter((g) => !closed.includes(g.name)).map((g) => g.name)
    : open;
  const leaf = (t: Task, taskOwner: string) => {
    const offerable = canOffer(data.handoffs, t, taskOwner);
    return (
      <button
        className="tr-task"
        id={'tr-' + t.id}
        title={offerable ? 'View task and choose a teammate for handoff' : undefined}
        aria-current={!log && selected === t.id}
        onClick={() => focusNode(t.id)}
      >
        <i className={'tr-dot ' + status(t)}>{t.verified && <Check size={10} />}</i>
        <small>{t.id}</small>
        <span>{t.title}</span>
        <em>
          {offerable && <Send aria-hidden="true" size={13} />}
          {status(t)}
          {t.blockedBy.length > 0 && !t.held ? ' · ' + t.blockedBy.length : ''}
        </em>
      </button>
    );
  };
  const close = () => {
    setDetails(false);
    setLog(false);
  };
  function follow(id: string) {
    const target = data.groups.find((g) => g.tasks.some((t) => t.id === id))!;
    if (personal && target.owner !== mine) setPersonal(false);
    reset();
    setClosed([]);
    setOpen((previous) => [...new Set([...previous, target.name])]);
    focusNode(id);
    requestAnimationFrame(() => {
      const panel = document.getElementById('tr-detail');
      if (panel) {
        panel.scrollTop = 0;
        panel.focus({ preventScroll: true });
      }
    });
  }
  const links = (title: string, linked: string[]) =>
    linked.length > 0 && (
      <section className="tr-links" aria-label={title}>
        <h3>{title}</h3>
        {linked.map((id) => {
          const group = data.groups.find((g) => g.tasks.some((t) => t.id === id))!;
          const other = group.tasks.find((t) => t.id === id)!;
          const external = personal && group.owner !== mine;
          return (
            <button key={id} onClick={() => follow(id)}>
              <i className={'tr-dot ' + status(other)} />
              <span>
                <b>
                  {id} · {other.title}
                </b>
                <small>
                  {group.owner} · {status(other)}
                  {external ? ' · Switch to All' : ''}
                </small>
              </span>
              <ArrowRight size={15} />
            </button>
          );
        })}
      </section>
    );
  const panel = task && (
    <aside
      id="tr-detail"
      tabIndex={-1}
      aria-label="Task details"
      className={details ? 'tr-panel tr-open' : 'tr-panel'}
    >
      <button
        className="tr-return"
        onClick={() => {
          setDetails(false);
          setLog(false);
          requestAnimationFrame(() => {
            // A fast user may already be typing in a filter after closing the dialog.
            if (document.activeElement?.closest('.tr-tools')) return;
            (
              document.getElementById('tr-' + selected) || document.getElementById('tr-canvas')
            )?.focus();
          });
        }}
      >
        Back to tree
      </button>
      {log ? (
        <>
          <h2>Verification history</h2>
          {!history.length && <p>No checks recorded.</p>}
          {history.map((e, i) => (
            <button className="tr-event" key={i} onClick={() => jump(e.id)}>
              <b>
                {e.id} · {all.find((t) => t.id === e.id)?.title}
              </b>
              <Evidence proof={e} />
            </button>
          ))}
        </>
      ) : (
        task && (
          <div key={task.id} className="tr-card">
            <small>
              {branch.area} / {branch.name}
            </small>
            <div className="tr-state">
              <i className={'tr-dot ' + status(task)} />
              {status(task)} · {task.id}{' '}
              <span>
                {branch.owner} · {data.levels[branch.originalOwner || branch.owner]}
              </span>
            </div>
            <h2>{task.title}</h2>
            <button className="tr-locate" onClick={() => jump(task.id)}>
              <Focus size={15} /> {map ? 'Show in tree' : 'Show in list'}
            </button>
            <p className="tr-origin">
              {branch.source}
              {!task.verified && task.stage !== 'Pending' && ' · Original stage · ' + task.stage}
            </p>
            {controls.message && (
              <p role="status" className="ho-message">
                {controls.message}
              </p>
            )}
            <TaskOffer data={data} task={task} branch={branch} controls={controls} />
            {links('Prerequisites', task.dependsOn)}
            <h3>How to do it</h3>
            <p>{task.how}</p>
            {task.how.includes('FastAPI') && (
              <p>
                FlexHire uses Express. Apply this contract there first. FastAPI is an optional
                handbook example.
              </p>
            )}
            <div className="tr-check">
              <h3>Pass condition</h3>
              <p>{task.check}</p>
            </div>
            {links('Unlocks', task.unlocks)}
            <h3>Where to start</h3>
            <code>{branch.path}</code>
            {branch.links.map((link) => (
              <a key={link} href={link} target="_blank" rel="noreferrer">
                {link.split('/').slice(-2).join('/')} <ArrowUpRight size={14} />
              </a>
            ))}
            <h3>Agent evidence</h3>
            {task.stale && <strong>Task or prerequisite changed. Retest required.</strong>}
            {task.proof ? (
              <Evidence proof={task.proof} />
            ) : (
              <p>
                {task.held
                  ? 'Wait for owner review before starting.'
                  : 'No verified result yet. Record a passing check in Git after testing.'}
              </p>
            )}
            <code>npm run tree -- status {task.id}</code>
            {next && next !== task.id && (
              <button className="tr-jump" onClick={() => jump(next)}>
                Next task · {next} <ArrowRight size={14} />
              </button>
            )}
          </div>
        )
      )}
    </aside>
  );
  return (
    <div className="fh-tree">
      <div className="tr-head">
        <div>
          <small>FLEXHIRE / {fullName || 'ENGINEERING'}</small>
          <h1>Project tree</h1>
          <small>Next tasks by person · Includes preview checks</small>
        </div>
        <div className="tm-switches">
          <div role="group" aria-label="Layout">
            <button
              aria-pressed={map}
              onClick={() => {
                setMap(true);
                close();
              }}
            >
              <Network size={16} />
              Tree
            </button>
            <button
              aria-pressed={!map}
              onClick={() => {
                setMap(false);
                close();
              }}
            >
              <ListTree size={16} />
              List
            </button>
          </div>
          <div role="group" aria-label="Task scope">
            <button aria-pressed={!personal} onClick={() => scope(false)}>
              <Users size={16} />
              All
            </button>
            <button aria-pressed={personal} onClick={() => scope(true)}>
              <User size={16} />
              Only me
            </button>
          </div>
        </div>
        {total > 0 && (
          <div className="tr-tally">
            <b>
              {verified} / {total}
            </b>{' '}
            verified <progress max={total} value={verified} />
          </div>
        )}
        {total > 0 && (
          <button className="tr-jump" disabled={!next} onClick={() => next && jump(next)}>
            <Focus size={17} />
            {next ? 'Go to next · ' + next : 'No ready tasks'}
          </button>
        )}
      </div>
      <div className="tr-tools">
        {!inferred && (
          <select
            aria-label="My project name"
            value={mine}
            onChange={(e) => {
              const name = e.target.value;
              setMine(name);
              scope(personal, name);
              try {
                localStorage.setItem(pref, name);
              } catch {
                /* This session only. */
              }
            }}
          >
            <option value="" disabled>
              Choose my name
            </option>
            {members.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        )}
        <label>
          <Search size={16} />
          <input
            aria-label="Search tasks"
            value={query}
            placeholder="Search tasks, IDs or files"
            onChange={(e) => {
              setQuery(e.target.value);
              setClosed([]);
              setFolded(false);
              setLog(false);
              setDetails(false);
            }}
          />
        </label>
        {!personal && (
          <select
            aria-label="Team member"
            value={owner}
            onChange={(e) => {
              setOwner(e.target.value);
              setClosed([]);
              setFolded(false);
              setLog(false);
              setDetails(false);
            }}
          >
            {['Everyone', ...new Set(groups.map((g) => g.owner))].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        )}
        <select
          aria-label="Task status"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setClosed([]);
            setDetails(false);
          }}
        >
          {[
            'All',
            'Next',
            ...(!personal ? ['Current'] : []),
            'Pending',
            'Waiting',
            'Verified',
            'On hold',
          ].map((o) => (
            <option key={o} value={o}>
              {o === 'All' ? 'All states' : o}
            </option>
          ))}
        </select>
        <button
          onClick={() => {
            reset();
            setOpen(groups.map((g) => g.name));
            setClosed([]);
          }}
        >
          <ChevronsUpDown size={16} />
          Expand all
        </button>
        <button
          onClick={() => {
            reset();
            setOpen([]);
            setClosed([]);
          }}
        >
          <ChevronsDownUp size={16} />
          Collapse all
        </button>
        <Handoffs data={data} controls={controls} review={follow} />
        <button
          aria-pressed={log}
          onClick={() => {
            setLog(!log);
            setDetails(true);
            if (!map && innerWidth <= 800)
              requestAnimationFrame(() => document.getElementById('tr-detail')?.focus());
          }}
        >
          <History size={16} />
          Updates
        </button>
      </div>
      {personal && mine && !total ? (
        <div className="tm-choose">No tasks assigned to {mine} yet.</div>
      ) : personal && !mine ? (
        <div className="tm-choose">
          <h2>Which branch is yours?</h2>
          <p>Choose your name above. This browser will remember it for your account.</p>
        </div>
      ) : (
        <div className={'tr-layout' + (map ? ' tm-layout' : '')}>
          <section aria-label="Project branches" className="tr-canvas" id="tr-canvas" tabIndex={-1}>
            <div className="tr-legend">
              {mine && (
                <button
                  className="tm-location"
                  disabled={!data.current[mine]}
                  onClick={() => data.current[mine] && jump(data.current[mine]!)}
                >
                  <Focus size={15} />
                  {mine} · You {data.current[mine] ? '→ ' + data.current[mine] : '· No ready tasks'}
                </button>
              )}
              <span>
                <i className="tr-dot Verified" />
                Verified
              </span>
              <span>
                <i className="tr-dot Next" />
                Next / current
              </span>
              <span>
                <i className="tr-dot" />
                Pending, waiting or held
              </span>
            </div>
            {!visible.length ? (
              <p>
                No matching tasks. <button onClick={reset}>Clear filters</button>
              </p>
            ) : map ? (
              <ProjectMap
                key={[personal, owner, query, filter].join('/')}
                folded={folded}
                setFolded={setFolded}
                current={data.current}
                levels={data.levels}
                groups={visible}
                mine={mine}
                open={expandedGroups}
                leaf={leaf}
                toggle={(name) =>
                  searching ? setClosed(toggle(closed, name)) : setOpen(toggle(open, name))
                }
                focus={(id) => focusNode(id)}
              />
            ) : (
              <>
                <button
                  className="tr-root"
                  aria-expanded={areas.some((a) => !closed.includes(a))}
                  onClick={() => setClosed(areas.every((a) => closed.includes(a)) ? [] : areas)}
                >
                  <GitBranch size={17} />
                  FlexHire <small>{visible.reduce((n, g) => n + g.tasks.length, 0)} tasks</small>
                </button>
                <ul>
                  {areas.map((area) => {
                    const subset = visible.filter((g) => g.area === area);
                    const items = subset.flatMap((g) => g.tasks);
                    const expanded = !closed.includes(area);
                    return (
                      <li key={area}>
                        <button
                          className="tr-area"
                          aria-expanded={expanded}
                          onClick={() => setClosed(toggle(closed, area))}
                        >
                          {expanded ? <ChevronDown /> : <ChevronRight />}
                          {area}
                          <small>
                            {items.filter((t) => t.verified).length}/{items.length}
                          </small>
                        </button>
                        {expanded && (
                          <ul>
                            {subset.map((g) => {
                              const show = searching
                                ? !closed.includes(g.name)
                                : open.includes(g.name);
                              return (
                                <li key={g.name}>
                                  <button
                                    className="tr-group"
                                    aria-expanded={show}
                                    onClick={() =>
                                      searching
                                        ? setClosed(toggle(closed, g.name))
                                        : setOpen(toggle(open, g.name))
                                    }
                                  >
                                    {show ? <ChevronDown /> : <ChevronRight />}
                                    {g.name}
                                    <small>
                                      {g.owner} · {data.levels[g.originalOwner || g.owner]} ·{' '}
                                      {g.tasks.filter((t) => t.verified).length}/{g.tasks.length}
                                    </small>
                                  </button>
                                  {show && (
                                    <ul>
                                      {g.tasks.map((t) => (
                                        <li key={t.id}>{leaf(t, g.owner)}</li>
                                      ))}
                                    </ul>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
          {map ? details && <TreeDialog close={close}>{panel}</TreeDialog> : panel}
        </div>
      )}
    </div>
  );
}

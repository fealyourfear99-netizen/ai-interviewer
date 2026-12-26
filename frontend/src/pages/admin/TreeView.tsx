import { useState } from 'react';
import {
  ArrowUpRight,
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
type Proof = {
  id: string;
  agent: string;
  at: string;
  action: string;
  evidence: string;
  commit: string;
};
type Task = {
  id: string;
  title: string;
  how: string;
  check: string;
  stage: string;
  verified: boolean;
  held: boolean;
  stale: boolean;
  proof?: Proof;
};
type Branch = {
  area: string;
  name: string;
  owner: string;
  path: string;
  source: string;
  tasks: Task[];
  links: string[];
};
export type Plan = {
  groups: Branch[];
  next: string | null;
  total: number;
  verified: number;
  history: Proof[];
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
export function TreeView({ data }: { data: Plan }) {
  const { groups, next, history, total, verified } = data;
  const all = groups.flatMap((g) => g.tasks);
  const [selected, setSelected] = useState(next || all[0].id);
  const [open, setOpen] = useState<string[]>(
    groups.filter((g) => g.tasks.some((t) => t.id === next)).map((g) => g.name),
  );
  const [closed, setClosed] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [owner, setOwner] = useState('Everyone');
  const [details, setDetails] = useState(false);
  const [log, setLog] = useState(false);
  const task = all.find((t) => t.id === selected)!;
  const branch = groups.find((g) => g.tasks.includes(task))!;
  const status = (t: Task) =>
    t.verified ? 'Verified' : t.id === next ? 'Next' : t.held ? 'On hold' : 'Pending';
  const focusNode = (id: string) => {
    setSelected(id);
    setLog(false);
    setDetails(true);
    if (window.matchMedia('(max-width: 800px)').matches)
      requestAnimationFrame(() => document.getElementById('tr-detail')?.focus());
  };
  const reset = () => {
    setQuery('');
    setFilter('All');
    setOwner('Everyone');
  };
  function jump(id: string) {
    reset();
    setClosed([]);
    setOpen([groups.find((g) => g.tasks.some((t) => t.id === id))!.name]);
    focusNode(id);
    requestAnimationFrame(() => {
      if (window.innerWidth > 800)
        document.getElementById('tr-' + id)?.scrollIntoView({ block: 'nearest' });
    });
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
  return (
    <div className="fh-tree">
      <div className="tr-head">
        <div>
          <small>FLEXHIRE / ENGINEERING</small>
          <h1>Project tree</h1>
          <small>Checks include preview work. See Updates for the tested revision.</small>
        </div>
        <div className="tr-tally">
          <b>
            {verified} / {total}
          </b>{' '}
          verified <progress max={total} value={verified} />
        </div>
        <button className="tr-jump" disabled={!next} onClick={() => next && jump(next)}>
          <Focus size={17} />
          {next ? 'Go to next · ' + next : 'Review holds'}
        </button>
      </div>
      <div className="tr-tools">
        <label>
          <Search size={16} />
          <input
            aria-label="Search tasks"
            value={query}
            placeholder="Search tasks, IDs or files"
            onChange={(e) => {
              setQuery(e.target.value);
              setClosed([]);
              setDetails(false);
            }}
          />
        </label>
        <select
          aria-label="Team member"
          value={owner}
          onChange={(e) => {
            setOwner(e.target.value);
            setClosed([]);
            setDetails(false);
          }}
        >
          {['Everyone', ...new Set(groups.map((g) => g.owner))].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <select
          aria-label="Task status"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setClosed([]);
            setDetails(false);
          }}
        >
          {['All', 'Next', 'Pending', 'Verified', 'On hold'].map((o) => (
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
        <button
          aria-pressed={log}
          onClick={() => {
            setLog(!log);
            setDetails(true);
            if (innerWidth <= 800)
              requestAnimationFrame(() => document.getElementById('tr-detail')?.focus());
          }}
        >
          <History size={16} />
          Updates
        </button>
      </div>
      <div className="tr-layout">
        <section aria-label="Project branches" className="tr-canvas" id="tr-canvas" tabIndex={-1}>
          <div className="tr-legend">
            <span>
              <i className="tr-dot Verified" />
              Verified
            </span>
            <span>
              <i className="tr-dot Next" />
              Next
            </span>
            <span>
              <i className="tr-dot" />
              Pending or held
            </span>
          </div>
          <button
            className="tr-root"
            aria-expanded={areas.some((a) => !closed.includes(a))}
            onClick={() => setClosed(areas.every((a) => closed.includes(a)) ? [] : areas)}
          >
            <GitBranch size={17} />
            FlexHire <small>{visible.reduce((n, g) => n + g.tasks.length, 0)} tasks</small>
          </button>
          {!visible.length && (
            <p>
              No matching tasks. <button onClick={reset}>Clear filters</button>
            </p>
          )}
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
                        const show = searching ? !closed.includes(g.name) : open.includes(g.name);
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
                                {g.owner} · {g.tasks.filter((t) => t.verified).length}/
                                {g.tasks.length}
                              </small>
                            </button>
                            {show && (
                              <ul>
                                {g.tasks.map((t) => (
                                  <li key={t.id}>
                                    <button
                                      className="tr-task"
                                      id={'tr-' + t.id}
                                      aria-current={!log && selected === t.id}
                                      onClick={() => focusNode(t.id)}
                                    >
                                      <i className={'tr-dot ' + status(t)}>
                                        {t.verified && <Check size={10} />}
                                      </i>
                                      <small>{t.id}</small>
                                      <span>{t.title}</span>
                                      <em>{status(t)}</em>
                                    </button>
                                  </li>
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
        </section>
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
              requestAnimationFrame(() =>
                (
                  document.getElementById('tr-' + selected) || document.getElementById('tr-canvas')
                )?.focus(),
              );
            }}
          >
            ↓ Back to tree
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
            <div key={selected} className="tr-card">
              <small>
                {branch.area} / {branch.name}
              </small>
              <div className="tr-state">
                <i className={'tr-dot ' + status(task)} />
                {status(task)} · {task.id} <span>{branch.owner}</span>
              </div>
              <h2>{task.title}</h2>
              <p className="tr-origin">
                {branch.source} · Baseline: {task.stage}
              </p>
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
              <h3>Where to start</h3>
              <code>{branch.path}</code>
              {branch.links.map((link) => (
                <a key={link} href={link} target="_blank" rel="noreferrer">
                  {link.split('/').slice(-2).join('/')} <ArrowUpRight size={14} />
                </a>
              ))}
              <h3>Agent evidence</h3>
              {task.stale && <strong>Definition changed. Retest required.</strong>}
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
          )}
        </aside>
      </div>
    </div>
  );
}

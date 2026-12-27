import { createPortal } from 'react-dom';
import { useState } from 'react';
import { ArrowRight, Send, Inbox, Users } from 'lucide-react';
import type { Plan, Task, Branch } from './TreeView';
import { TreeDialog } from './ProjectMap';
import './handoffs.css';

type Offer = {
  id: string;
  task: string;
  sender: string;
  from: string;
  to: string;
  note: string;
  at: string;
};
export type Board = {
  me: string | null;
  active: string[];
  skills: Record<string, string>;
  revision: number;
  offers: Offer[];
  recent: (Omit<Offer, 'note'> & { action: 'accept' | 'decline' | 'cancel' })[];
  accounts?: { id: string; full_name: string; email: string }[];
  links?: Record<string, string>;
};
type Request =
  | { action: 'send'; task: string; to: string; note: string }
  | { action: 'accept' | 'decline' | 'cancel'; offerId: string }
  | { action: 'link'; to: string; accountId: string };
export type Controls = {
  refresh: () => Promise<void>;
  busy: boolean;
  message: string;
  submit: (req: Request) => void;
};
const dates = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
function OfferCard({ board, offer, controls }: { board: Board; offer: Offer; controls: Controls }) {
  const respond = (action: 'accept' | 'decline' | 'cancel') =>
    controls.submit({ action, offerId: offer.id });
  return (
    <>
      <small>
        {offer.sender} offered this to {board.me === offer.to ? 'you' : offer.to} ·{' '}
        {dates.format(new Date(offer.at))}
      </small>
      {offer.note && <p>{offer.note}</p>}
      <div className="ho-actions">
        {board.me === offer.to && (
          <>
            <button
              disabled={controls.busy}
              className="ho-primary"
              onClick={() => respond('accept')}
            >
              Accept task
            </button>
            <button disabled={controls.busy} onClick={() => respond('decline')}>
              Decline
            </button>
          </>
        )}
        {(board.me === offer.sender || board.accounts) && (
          <button disabled={controls.busy} onClick={() => respond('cancel')}>
            Withdraw offer
          </button>
        )}
      </div>
    </>
  );
}
export function canOffer(board: Board | undefined, task: Task, owner: string) {
  return Boolean(
    board?.me &&
    (board.accounts || board.me === owner) &&
    !task.held &&
    !task.verified &&
    !board.offers.some((o) => o.task === task.id),
  );
}
export function TaskOffer({
  data,
  task,
  branch,
  controls,
}: {
  data: Plan;
  task: Task;
  branch: Branch;
  controls: Controls;
}) {
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const board = data.handoffs;
  if (!board || task.held || task.verified) return null;
  const offer = board.offers.find((o) => o.task === task.id);
  if (offer)
    return (
      <section className="ho-box">
        <b>Awaiting approval</b>
        <OfferCard board={board} offer={offer} controls={controls} />
      </section>
    );
  if (!canOffer(board, task, branch.owner)) return null;
  const choices = Object.keys(board.skills).filter((n) => n !== board.me && n !== branch.owner);
  const level = data.levels[branch.originalOwner || branch.owner];
  const available = choices.filter((n) => board.active.includes(n));
  return (
    <section className="ho-box">
      <fieldset>
        <legend>
          <Send size={15} aria-hidden="true" /> Hand off to
        </legend>
        {choices
          .sort(
            (a, b) =>
              Number(available.includes(b)) - Number(available.includes(a)) ||
              Number(data.levels[b] === level) - Number(data.levels[a] === level),
          )
          .map((name) => {
            const enabled = available.includes(name);
            return (
              <label key={name} className="ho-choice">
                <input
                  type="radio"
                  name="recipient"
                  disabled={!enabled}
                  checked={enabled && to === name}
                  onChange={() => setTo(name)}
                />
                <span>
                  <b>{name}</b> · {data.levels[name]}
                  {enabled ? '' : ' · Not linked'}
                  <small>{board.skills[name]}</small>
                </span>
              </label>
            );
          })}
      </fieldset>
      <p>
        {available.length
          ? branch.owner +
            ' keeps this task until ' +
            (available.includes(to) ? to : 'a teammate') +
            ' accepts.'
          : board.accounts
            ? 'Open Handoffs → Team accounts to link a teammate.'
            : 'Ask the owner to link another teammate.'}
      </p>
      {available.includes(to) && (
        <>
          <label>
            Note for your teammate (optional)
            <textarea
              placeholder="What do you need help with?"
              rows={2}
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <button
            className="ho-primary"
            disabled={controls.busy}
            onClick={() => controls.submit({ action: 'send', task: task.id, to, note })}
          >
            Send offer <ArrowRight size={15} />
          </button>
        </>
      )}
    </section>
  );
}

function AccountLink({
  board,
  name,
  controls,
}: {
  board: Board;
  name: string;
  controls: Controls;
}) {
  const original = board.links?.[name] || '';
  const [id, setId] = useState(original);
  return (
    <div className="ho-account">
      <label>
        {name}
        <select value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Not linked</option>
          {original && !board.accounts?.some((a) => a.id === original) && (
            <option disabled value={original}>
              Inactive account
            </option>
          )}
          {board.accounts?.map((a) => (
            <option
              key={a.id}
              disabled={original !== a.id && Object.values(board.links || {}).includes(a.id)}
              value={a.id}
            >
              {a.full_name} · {a.email}
            </option>
          ))}
        </select>
      </label>
      <button
        disabled={controls.busy || id === original}
        onClick={() => controls.submit({ action: 'link', to: name, accountId: id })}
      >
        {id || !original ? 'Save' : 'Unlink'}
      </button>
    </div>
  );
}

export function Handoffs({
  data,
  controls,
  review,
}: {
  data: Plan;
  controls: Controls;
  review: (id: string) => void;
}) {
  const [opened, setOpened] = useState(false);
  const [checking, setChecking] = useState(false);
  const [showAccounts, setShowAccounts] = useState((data.handoffs?.active.length ?? 0) < 2);
  async function openInbox() {
    setChecking(true);
    try {
      await controls.refresh();
      setOpened(true);
    } finally {
      setChecking(false);
    }
  }
  const board = data.handoffs;
  if (!board) return null;
  const incoming = board.offers.filter((o) => o.to === board.me);
  const other = board.offers.filter((o) => o.to !== board.me);
  const title = (id: string) => data.groups.flatMap((g) => g.tasks).find((t) => t.id === id)?.title;
  const section = (name: string, items: Offer[]) => (
    <section>
      <h3>
        {name} · {items.length}
      </h3>
      {!items.length && <p>No pending offers.</p>}
      {items.map((o) => (
        <article key={o.id} className="ho-box">
          <button
            className="ho-review"
            onClick={() => {
              setOpened(false);
              review(o.task);
            }}
          >
            {o.task} · {title(o.task)} <ArrowRight size={15} />
          </button>
          <OfferCard offer={o} board={board} controls={controls} />
        </article>
      ))}
    </section>
  );
  return (
    <>
      <button
        className="ho-inbox"
        disabled={checking || controls.busy}
        aria-busy={checking}
        onClick={openInbox}
      >
        <Inbox size={16} /> {checking ? 'Checking handoffs…' : 'Handoffs'}{' '}
        {incoming.length > 0 && <b>{incoming.length}</b>}
      </button>
      {opened &&
        createPortal(
          <div className="fh-tree ho-portal">
            <TreeDialog close={() => setOpened(false)}>
              <section className="tr-panel tr-open ho-panel">
                <button className="tr-return" onClick={() => setOpened(false)}>
                  Back to tree
                </button>
                <h2>Handoffs</h2>
                {controls.message && <p role="status">{controls.message}</p>}
                {!board.me && (
                  <p>
                    Ask the owner to link your verified account to a branch. Selecting a name only
                    changes your view.
                  </p>
                )}
                {board.accounts && (
                  <details
                    className="ho-box"
                    open={showAccounts}
                    onToggle={(event) => setShowAccounts(event.currentTarget.open)}
                  >
                    <summary>
                      <Users size={16} /> Team accounts · {board.active.length}/4
                    </summary>
                    <p>
                      Aditya uses the owner account. Link each teammate to their verified admin
                      account. Changing a link cancels pending offers involving that branch.
                    </p>
                    {!board.accounts.length && (
                      <p>Invite teammates in Team first. They’ll appear here once they join.</p>
                    )}
                    {Object.keys(board.skills)
                      .filter((n) => n !== 'Aditya')
                      .map((name) => (
                        <AccountLink
                          key={name + board.links?.[name]}
                          name={name}
                          board={board}
                          controls={controls}
                        />
                      ))}
                  </details>
                )}
                {section('For you', incoming)}
                {section(board.accounts ? 'Other offers' : 'Sent', other)}
                <h3>Recent decisions</h3>
                {board.recent.length === 0 ? (
                  <p>Open a task to send your first offer.</p>
                ) : (
                  board.recent.map((o) => (
                    <div className="ho-recent" key={o.id}>
                      <b>
                        {o.task} · {title(o.task)}
                      </b>
                      <small>
                        {o.from} → {o.to} ·{' '}
                        {{ accept: 'Accepted', decline: 'Declined', cancel: 'Withdrawn' }[o.action]}{' '}
                        · {dates.format(new Date(o.at))}
                      </small>
                    </div>
                  ))
                )}
              </section>
            </TreeDialog>
          </div>,
          document.body,
        )}
    </>
  );
}

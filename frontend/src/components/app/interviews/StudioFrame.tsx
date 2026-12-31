import { getDefaultsForRole } from '@/data/roleCatalog';
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CreateInterview } from './CreateInterview';
import { apiFetch } from '@/lib/api';
import type { JobRecord } from '@/types/app';
import { ModalDialog } from '@/components/shared/ModalDialog';

type Props = {
  mode: 'candidate' | 'builder' | 'reports';
  token?: string;
  paused?: boolean;
  job?: JobRecord | null;
  preset?: { title: string; category: string } | null;
  onDone?: () => void;
  onSaved?: (job: JobRecord) => void;
};
export function StudioFrame(props: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const [tab] = useState(() => crypto.randomUUID());
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const syncGate = () => {
    if (latest.current.mode === 'candidate') {
      frame.current?.contentWindow?.postMessage(
        { type: 'flexhire-room-gate', paused: Boolean(latest.current.paused) },
        location.origin,
      );
    }
  };
  useEffect(syncGate, [props.paused]);
  useEffect(() => {
    const listener = async (e: MessageEvent) => {
      if (
        e.origin !== location.origin ||
        e.source !== frame.current?.contentWindow ||
        e.data?.type !== 'flexhire-studio' ||
        !e.ports[0]
      )
        return;
      const { mode, token, job, preset, onSaved, onDone } = latest.current;
      const { route, body, event } = e.data;
      const port = e.ports[0];
      const post = <T,>(path: string, payload: unknown) =>
        apiFetch<T>(path, {
          method: 'POST',
          body: JSON.stringify(payload),
          skipAuth: mode === 'candidate',
        });
      try {
        let data: unknown;
        if (route === 'init') {
          setReady(true);
          const plan =
            mode === 'builder' && job?.question_mode === 'prompt_studio'
              ? await post('/api/studio/review/' + encodeURIComponent(job.id), {
                  route: 'load',
                  tab,
                })
              : null;
          const defaults =
            mode === 'builder' && preset ? getDefaultsForRole(preset.title, preset.category) : null;
          data = {
            mode,
            job: mode === 'candidate' ? null : job,
            preset: defaults ? { ...preset, skills: defaults.skills, jd: defaults.jd } : null,
            plan,
          };
        } else if (mode === 'candidate') {
          if (
            latest.current.paused &&
            ![
              'candidate/website',
              'candidate/clock',
              'candidate/checkpoint',
              'candidate/recover',
            ].includes(route)
          )
            throw Error('Resume in fullscreen to continue.');
          data = await post('/api/studio/candidate', { route, body, token });
          if ((data as { done?: boolean })?.done) onDone?.();
        } else if (mode === 'reports' && job) {
          data = await post('/api/studio/review/' + encodeURIComponent(job.id), {
            route,
            body,
            tab,
          });
        } else if (mode === 'builder' && route === 'approve') {
          const saved = await apiFetch<JobRecord>(
            job ? '/jobs/' + encodeURIComponent(job.id) : '/jobs',
            { method: job ? 'PUT' : 'POST', body: JSON.stringify({ studioPlan: body, tab }) },
          );
          if (!saved?.id) throw Error('Interview save could not be confirmed.');
          onSaved?.(saved);
          data = { saved: true };
        } else if (mode === 'builder') {
          data = await post('/api/studio/plan', { route, body, event, tab });
        } else throw Error('Unavailable studio view.');
        port.postMessage({ data });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Could not open the interview.';
        if (route === 'init' || route === 'status') setError(message);
        port.postMessage({ error: message });
      }
    };
    window.addEventListener('message', listener);
    setReady(true);
    return () => window.removeEventListener('message', listener);
  }, []);
  return (
    <>
      {error && (
        <p role="alert" className="p-3 text-red-700">
          {error}
        </p>
      )}
      {ready && (
        <iframe
          ref={frame}
          onLoad={syncGate}
          referrerPolicy="no-referrer"
          allow={
            props.mode === 'candidate'
              ? "microphone 'self'; camera 'none'; fullscreen 'none'"
              : 'microphone; fullscreen'
          }
          title={props.mode === 'candidate' ? 'Interview workspace' : 'Prompt interview studio'}
          style={{
            width: '100%',
            height: '100%',
            display: 'block',
            minWidth: 0,
            border: 0,
            flex: 1,
            minHeight: props.mode === 'reports' ? 380 : 0,
          }}
          src={
            '/api/studio/assets/' +
            (props.mode === 'candidate' ? 'candidate.html' : 'index.html') +
            '?view=' +
            props.mode +
            '&tab=' +
            tab +
            '#website'
          }
        />
      )}
    </>
  );
}

export function StudioModal({ onClose, ...props }: Props & { onClose: () => void }) {
  if (props.mode === 'builder' && !props.job) {
    return (
      <CreateInterview onClose={onClose}>
        <StudioFrame {...props} />
      </CreateInterview>
    );
  }
  return (
    <ModalDialog
      onCloseRequest={onClose}
      aria-label="Interview studio"
      className={
        props.mode === 'builder'
          ? 'fixed inset-0 z-50 p-0'
          : 'fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-5'
      }
    >
      <div
        className={
          props.mode === 'builder'
            ? 'flex h-dvh w-full flex-col overflow-hidden bg-white'
            : 'flex h-[95dvh] w-full max-w-[1560px] flex-col overflow-hidden rounded-2xl bg-white'
        }
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 text-slate-900">
          <strong>
            {props.mode === 'reports'
              ? 'Performance review'
              : props.job
                ? 'Edit interview via prompt'
                : 'Make interview via prompt'}
          </strong>
          <button
            type="button"
            className="rounded-lg p-2 hover:bg-slate-100"
            aria-label="Close studio"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>
        <StudioFrame {...props} />
      </div>
    </ModalDialog>
  );
}

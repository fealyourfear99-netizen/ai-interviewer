import { useLayoutEffect, useRef, type ComponentPropsWithoutRef } from 'react';

type Props = ComponentPropsWithoutRef<'dialog'> & { onCloseRequest: () => void };

export function ModalDialog({ onCloseRequest, className, ...props }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog {...props} ref={ref} className={`r1-modal-dialog ${className || ''}`}
    onCancel={(event) => { event.preventDefault(); onCloseRequest(); }} />;
}

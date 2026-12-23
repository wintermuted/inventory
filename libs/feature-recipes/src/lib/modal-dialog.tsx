import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import styles from './feature-recipes.module.css';

/** The props of {@link ModalDialog}. */
export interface ModalDialogProps {
  /** The ID of the element that names the dialog, usually its heading. */
  labelledBy: string;
  /**
   * Called when the reader presses Escape, or clicks the backdrop when
   * `closeOnBackdropClick` is set. The dialog stays open until the parent
   * stops rendering it.
   */
  onClose: () => void;
  /**
   * Whether a click on the backdrop, outside the dialog's content, calls
   * `onClose`. Defaults to `false`.
   */
  closeOnBackdropClick?: boolean;
  /**
   * The dialog's content. It renders once the dialog is open, so one control
   * with `autoFocus` chooses where focus starts; without one, focus starts on
   * the dialog.
   */
  children: ReactNode;
}

/**
 * Shows its content in a native modal `<dialog>` for as long as it is
 * rendered. Focus moves into the dialog and Tab can't reach the page behind
 * it. When the parent stops rendering it, focus returns to the control that
 * had focus when it opened.
 */
export function ModalDialog({
  labelledBy,
  onClose,
  closeOnBackdropClick = false,
  children,
}: ModalDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const isMounted = useRef(false);
  const [isOpen, setIsOpen] = useState(false);

  // A layout effect, so the cleanup runs while the dialog is still in the
  // document and can still be closed.
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) {
      return undefined;
    }
    isMounted.current = true;
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    element.showModal();
    setIsOpen(true);
    return () => {
      isMounted.current = false;
      if (element.open) {
        element.close();
      }
      if (opener?.isConnected && document.activeElement !== opener) {
        opener.focus();
      }
    };
  }, []);

  function requestClose(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    onClose();
  }

  return (
    <dialog
      aria-labelledby={labelledBy}
      className={styles.modalBackdrop}
      ref={dialog}
      onCancel={requestClose}
      onClose={() => {
        // Escape can close the dialog without a cancelable `cancel` event, and
        // a `close` event queued before the dialog unmounted mustn't close the
        // next one.
        if (isMounted.current && !dialog.current?.open) {
          onClose();
        }
      }}
      onMouseDown={(event) => {
        if (closeOnBackdropClick && event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      {isOpen ? children : null}
    </dialog>
  );
}

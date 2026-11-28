import { useApp } from '../store/useApp';

export function Toast() {
  const toast = useApp((s) => s.toast);
  const dismiss = useApp((s) => s.dismissToast);

  if (!toast) return null;

  return (
    <div className="toast-wrap">
      <div className="toast" key={toast.id}>
        <span>{toast.message}</span>
        {toast.actionLabel && (
          <button
            className="toast__action"
            onClick={() => {
              toast.onAction?.();
              dismiss();
            }}
          >
            {toast.actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}

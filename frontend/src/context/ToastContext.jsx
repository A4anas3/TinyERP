import { createContext, useCallback, useContext, useMemo } from 'react';
import { toast as sonnerToast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const dismissToast = useCallback((id) => {
    sonnerToast.dismiss(id);
  }, []);

  const pushToast = useCallback((toast) => {
    const options = {
      description: toast.description,
      duration: toast.tone === 'error' ? 7_000 : 4_500,
    };
    switch (toast.tone) {
      case 'success':
        sonnerToast.success(toast.title, options);
        break;
      case 'warning':
        sonnerToast.warning(toast.title, options);
        break;
      case 'error':
        sonnerToast.error(toast.title, options);
        break;
      case 'info':
      default:
        sonnerToast.info(toast.title, options);
        break;
    }
  }, []);

  const value = useMemo(() => ({ pushToast, dismissToast }), [pushToast, dismissToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Toaster position="bottom-right" richColors closeButton />
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}

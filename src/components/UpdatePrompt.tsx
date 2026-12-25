import { useRegisterSW } from 'virtual:pwa-register/react';
import { toast } from 'sonner';
import { useEffect } from 'react';

// Check for updates every 60 seconds
const UPDATE_CHECK_INTERVAL = 60 * 1000;

export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(swUrl, registration) {
      if (registration) {
        // Periodic update check
        setInterval(() => {
          registration.update();
        }, UPDATE_CHECK_INTERVAL);

        // Also check when tab regains focus
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            registration.update();
          }
        });
      }
    },
  });

  useEffect(() => {
    if (needRefresh) {
      toast('A new version of FluxPolo is available!', {
        duration: Infinity,
        action: {
          label: 'Update Now',
          onClick: () => updateServiceWorker(true),
        },
        cancel: {
          label: 'Later',
          onClick: () => toast.dismiss(),
        },
      });
    }
  }, [needRefresh, updateServiceWorker]);

  return null;
}

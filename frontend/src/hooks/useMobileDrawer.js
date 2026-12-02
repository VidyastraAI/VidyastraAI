import { useEffect } from 'react';

export default function useMobileDrawer(open, setOpen) {
  useEffect(() => {
    if (!open) return;
    const narrow = window.matchMedia('(max-width: 767px), (max-width: 1024px) and (pointer: coarse)');
    if (!narrow.matches) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = event => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      document.querySelector('.mobile-menu-toggle')?.focus();
    };
    const closeOnDesktop = event => { if (!event.matches) setOpen(false); };
    document.addEventListener('keydown', closeOnEscape);
    narrow.addEventListener('change', closeOnDesktop);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', closeOnEscape);
      narrow.removeEventListener('change', closeOnDesktop);
    };
  }, [open, setOpen]);
}

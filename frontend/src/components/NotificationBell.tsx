import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Bell } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getUnreadNotificationCountApi,
  listNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
} from '../services/notificationsApi';
import { getErrorMessage } from '../services/api';
import type { AppNotification } from '../types/notifications';
import { Button } from './Button';

interface NotificationBellProps {
  immersive?: boolean;
}

export function NotificationBell({ immersive = false }: NotificationBellProps) {
  const prefersReducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refreshUnread = useCallback(async () => {
    try {
      const result = await getUnreadNotificationCountApi();
      setUnreadCount(result.unreadCount);
    } catch {
      setUnreadCount(0);
    }
  }, []);

  useEffect(() => {
    void refreshUnread();
    const timer = window.setInterval(() => {
      void refreshUnread();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [refreshUnread]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  async function openDropdown() {
    const next = !open;
    setOpen(next);
    if (!next) return;
    setLoading(true);
    setError('');
    try {
      const result = await listNotificationsApi();
      setNotifications(result.notifications);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load notifications.'));
    } finally {
      setLoading(false);
    }
  }

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsReadApi();
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to mark notifications as read.'));
    }
  }

  async function handleMarkOne(notification: AppNotification) {
    if (notification.isRead) return;
    try {
      await markNotificationReadApi(notification.id);
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === notification.id ? { ...item, isRead: true } : item
        )
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to mark notification as read.'));
    }
  }

  return (
    <div ref={rootRef} className="relative" data-testid="notification-bell">
      <Button
        variant={immersive ? 'on-dark' : 'secondary'}
        size="icon"
        onClick={() => void openDropdown()}
        aria-label="Notifications"
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative h-10 w-10"
      >
        <Bell
          className={`h-4 w-4 ${immersive ? 'text-[#FFFCF7]' : 'text-[#0D5C63]'}`}
          aria-hidden="true"
        />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-count"
            className="absolute -right-1 -top-1 inline-flex min-w-5 items-center justify-center rounded-[4px] bg-[#C44900] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#FFFCF7]"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </Button>

      <AnimatePresence>
        {open && (
          <motion.div
            data-testid="notification-dropdown"
            role="dialog"
            aria-label="Notifications"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className={`absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-[5px] border shadow-lg ${
              immersive
                ? 'border-[#FFFCF7]/15 bg-[#121316] text-[#FFFCF7]'
                : 'border-[#121316]/15 bg-[#FFFCF7] text-[#121316]'
            }`}
          >
            <div
              className={`flex items-center justify-between gap-2 border-b px-3 py-2.5 ${
                immersive ? 'border-[#FFFCF7]/12' : 'border-[#121316]/10'
              }`}
            >
              <p className="text-sm font-semibold">Notifications</p>
              <Button
                variant={immersive ? 'on-dark' : 'secondary'}
                size="sm"
                className="h-8 px-2.5 text-xs"
                onClick={() => void handleMarkAllRead()}
              >
                Mark all as read
              </Button>
            </div>

            <div className="max-h-72 overflow-y-auto">
              {loading && (
                <p className="px-3 py-4 text-sm opacity-70">Loading notifications…</p>
              )}
              {error && (
                <p className="px-3 py-3 text-sm text-[#C44900]" role="alert">
                  {error}
                </p>
              )}
              {!loading && !error && notifications.length === 0 && (
                <p className="px-3 py-4 text-sm opacity-70">No notifications yet.</p>
              )}
              {!loading &&
                notifications.map((notification) => (
                  <button
                    key={notification.id}
                    type="button"
                    onClick={() => void handleMarkOne(notification)}
                    className={`block w-full border-b px-3 py-3 text-left transition-colors last:border-b-0 ${
                      immersive
                        ? 'border-[#FFFCF7]/08 hover:bg-[#FFFCF7]/08'
                        : 'border-[#121316]/08 hover:bg-[#EFEAE0]'
                    } ${notification.isRead ? 'opacity-70' : ''}`}
                  >
                    <p className="text-sm font-semibold">{notification.title}</p>
                    <p className="mt-1 text-xs leading-relaxed opacity-80">
                      {notification.message}
                    </p>
                  </button>
                ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

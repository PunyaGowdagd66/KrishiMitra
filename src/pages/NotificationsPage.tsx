import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { NotificationItem } from '../types';

export function NotificationsPage() {
  const { showToast } = useToast();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/notifications');
      setNotifications(res.notifications);
    } catch {
      showToast('Failed to load notifications', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: number) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PUT' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
      showToast('Notification marked as read.', 'success');
    } catch {
      showToast('Failed to update notification', 'error');
    }
  };

  return (
    <DashboardLayout title="Notifications & Field Alerts">
      <div className="bg-white rounded-xl border border-[#183B2B]/10 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-semibold text-[#183B2B]">Weather, Irrigation, Pest & Market Alerts</h2>
          <span className="text-xs font-mono text-[#14231B]/65 tabular-nums">
            {notifications.filter((n) => n.is_read === 0).length} unread
          </span>
        </div>

        {loading ? (
          <p className="text-sm text-[#14231B]/60">Loading notifications...</p>
        ) : notifications.length === 0 ? (
          <p className="text-sm text-[#14231B]/60">No notifications yet.</p>
        ) : (
          <div className="divide-y divide-[#183B2B]/10">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  n.is_read === 1 ? 'opacity-65' : ''
                }`}
              >
                <div>
                  <div className="text-xs font-medium text-[#347653]">
                    {n.notification_type.toUpperCase()} · <span className="font-mono">{n.created_at}</span>
                  </div>
                  <h3 className="font-semibold text-sm text-[#183B2B] mt-0.5">{n.title}</h3>
                  <p className="text-xs text-[#14231B]/75 mt-1 leading-relaxed">{n.message}</p>
                </div>
                {n.is_read === 0 ? (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="px-3.5 py-2 rounded-lg bg-[#E8F3E5] hover:bg-[#347653] hover:text-white text-[#183B2B] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Mark as Read</span>
                  </button>
                ) : (
                  <span className="text-xs text-[#14231B]/50 whitespace-nowrap">Read</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

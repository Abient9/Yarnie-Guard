import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bell, CheckCheck } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useNotifications } from "@/hooks/use-notifications";
import { formatDate } from "@/lib/format";

export function NotificationBell() {
  const { items, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Notifications"
        className="relative inline-flex items-center justify-center size-9 rounded-full ring-1 ring-border hover:ring-primary hover:shadow-soft hover:-translate-y-0.5 transition-all"
      >
        <Bell className="size-4" />
        <AnimatePresence>
          {unreadCount > 0 && (
            <motion.span
              key={unreadCount}
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 22 }}
              className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold font-mono tabular-nums flex items-center justify-center ring-2 ring-background"
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 mt-2 w-[340px] max-w-[calc(100vw-2rem)] bg-card ring-1 ring-border rounded-2xl shadow-lg overflow-hidden z-40"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <p className="font-display text-sm uppercase tracking-widest">Notifications</p>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllAsRead.mutate()}
                  className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-primary inline-flex items-center gap-1"
                >
                  <CheckCheck className="size-3" /> Mark all read
                </button>
              )}
            </div>

            <div className="max-h-[400px] overflow-y-auto">
              {items.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                  No notifications yet.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {items.map((n) => {
                    const isUnread = !n.read_at;
                    const content = (
                      <div
                        className={`px-4 py-3 flex gap-3 hover:bg-accent/40 transition-colors ${
                          isUnread ? "bg-accent/20" : ""
                        }`}
                      >
                        <div
                          className={`mt-1.5 size-2 rounded-full shrink-0 ${
                            isUnread ? "bg-primary" : "bg-transparent"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium truncate">{n.title}</p>
                          {n.body && (
                            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.body}</p>
                          )}
                          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mt-1">
                            {formatDate(n.created_at)}
                          </p>
                        </div>
                      </div>
                    );
                    const handleClick = () => {
                      if (isUnread) markAsRead.mutate([n.id]);
                      setOpen(false);
                    };
                    if (n.custom_order_id) {
                      return (
                        <Link
                          key={n.id}
                          to="/custom-orders/$requestId"
                          params={{ requestId: n.custom_order_id }}
                          onClick={handleClick}
                          className="block"
                        >
                          {content}
                        </Link>
                      );
                    }
                    if (n.order_id) {
                      return (
                        <Link
                          key={n.id}
                          to="/orders/$orderId"
                          params={{ orderId: n.order_id }}
                          onClick={handleClick}
                          className="block"
                        >
                          {content}
                        </Link>
                      );
                    }
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={handleClick}
                        className="w-full text-left"
                      >
                        {content}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

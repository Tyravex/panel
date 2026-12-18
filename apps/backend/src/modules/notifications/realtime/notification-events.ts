import { EventEmitter } from 'node:events';

type Change = { userId?: number; authorization?: boolean };
const events = new EventEmitter();
/** Internal invalidations contain no notification content and never grant socket access. */
export function invalidateNotifications(change: Change) {
  events.emit('changed', change);
}
export function onNotificationsInvalidated(listener: (change: Change) => void) {
  events.on('changed', listener);
  return () => {
    events.off('changed', listener);
  };
}

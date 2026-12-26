import {
  notificationsResponseSchema,
  notificationsReadAllResponseSchema,
  notificationUnreadCountSchema,
  notificationsClearResponseSchema,
  viberListResponseSchema,
  viberStatusResponseSchema,
  viberTestResponseSchema,
  type NotificationUnreadCount,
  type NotificationsResponse,
  type NotificationsClearResponse,
  type NotificationsReadAllResponse,
  type ViberListResponse,
  type ViberStatusResponse,
  type ViberTestResponse,
} from '@nexter/contracts';
import { apiFetch, apiPost } from './core';

export async function fetchViberStatus(): Promise<ViberStatusResponse> {
  return apiFetch('/api/v1/notifications/viber/status', {}, viberStatusResponseSchema);
}

export async function fetchViberNotifications(limit = 10): Promise<ViberListResponse> {
  return apiFetch(`/api/v1/notifications/viber?limit=${limit}`, {}, viberListResponseSchema);
}

export async function sendViberTest(): Promise<ViberTestResponse> {
  return apiPost('/api/v1/notifications/viber/test', {}, viberTestResponseSchema);
}

export async function fetchNotifications(limit = 100): Promise<NotificationsResponse> {
  return apiFetch(`/api/v1/notifications?limit=${limit}`, {}, notificationsResponseSchema);
}

export async function fetchNotificationUnreadCount(): Promise<NotificationUnreadCount> {
  return apiFetch('/api/v1/notifications/unread-count', {}, notificationUnreadCountSchema);
}

export async function markAllNotificationsRead(): Promise<NotificationsReadAllResponse> {
  return apiPost('/api/v1/notifications/read-all', {}, notificationsReadAllResponseSchema);
}

export async function clearNotifications(): Promise<NotificationsClearResponse> {
  return apiPost('/api/v1/notifications/clear', {}, notificationsClearResponseSchema);
}

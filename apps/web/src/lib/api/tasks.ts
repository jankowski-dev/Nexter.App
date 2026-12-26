import {
  taskImageSchema,
  taskSchema,
  tasksResponseSchema,
  type Task,
  type TaskCreateRequest,
  type TaskImage,
  type TaskImageCreateRequest,
  type TaskListQuery,
  type TaskUpdateRequest,
  type TasksResponse,
} from '@nexter/contracts';
import { apiDelete, apiFetch, apiPatch, apiPost, queryString } from './core';

export async function fetchTasks(params: Partial<TaskListQuery> = {}): Promise<TasksResponse> {
  return apiFetch(`/api/v1/tasks${queryString(params)}`, {}, tasksResponseSchema);
}

export async function fetchTask(id: string): Promise<Task> {
  return apiFetch(`/api/v1/tasks/${id}`, {}, taskSchema);
}

export async function createTask(body: TaskCreateRequest): Promise<Task> {
  return apiPost('/api/v1/tasks', body, taskSchema);
}

export async function updateTask(id: string, body: TaskUpdateRequest): Promise<Task> {
  return apiPatch(`/api/v1/tasks/${id}`, body, taskSchema);
}

export async function addTaskImage(
  taskId: string,
  body: TaskImageCreateRequest,
): Promise<TaskImage> {
  return apiPost(`/api/v1/tasks/${taskId}/images`, body, taskImageSchema);
}

export async function removeTaskImage(taskId: string, imageId: string): Promise<void> {
  await apiDelete(`/api/v1/tasks/${taskId}/images/${imageId}`);
}

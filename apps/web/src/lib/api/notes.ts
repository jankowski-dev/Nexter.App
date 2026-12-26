import {
  noteImageSchema,
  noteImproveResponseSchema,
  noteSchema,
  notesResponseSchema,
  type Note,
  type NoteCreateRequest,
  type NoteImage,
  type NoteImageCreateRequest,
  type NoteImproveResponse,
  type NoteListQuery,
  type NoteUpdateRequest,
  type NotesResponse,
} from '@nexter/contracts';
import { apiDelete, apiFetch, apiPatch, apiPost, queryString } from './core';

export async function fetchNotes(params: Partial<NoteListQuery> = {}): Promise<NotesResponse> {
  return apiFetch(`/api/v1/notes${queryString(params)}`, {}, notesResponseSchema);
}

export async function fetchNote(id: string): Promise<Note> {
  return apiFetch(`/api/v1/notes/${id}`, {}, noteSchema);
}

export async function createNote(body: NoteCreateRequest): Promise<Note> {
  return apiPost('/api/v1/notes', body, noteSchema);
}

export async function updateNote(id: string, body: NoteUpdateRequest): Promise<Note> {
  return apiPatch(`/api/v1/notes/${id}`, body, noteSchema);
}

export async function addNoteImage(
  noteId: string,
  body: NoteImageCreateRequest,
): Promise<NoteImage> {
  return apiPost(`/api/v1/notes/${noteId}/images`, body, noteImageSchema);
}

export async function removeNoteImage(noteId: string, imageId: string): Promise<void> {
  await apiDelete(`/api/v1/notes/${noteId}/images/${imageId}`);
}

export async function improveNoteText(text: string): Promise<NoteImproveResponse> {
  return apiPost('/api/v1/notes/improve', { text }, noteImproveResponseSchema);
}

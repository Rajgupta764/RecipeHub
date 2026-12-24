import { api } from './api';
import type { Page, RecipeSummary } from './recipes';

export interface CommentAuthor {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
}

export interface CommentView {
  id: string;
  body: string;
  deleted: boolean;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
  author: CommentAuthor;
  replyCount?: number;
  replies?: CommentView[];
}

export interface AttemptView {
  id: string;
  imageUrl: string;
  note: string | null;
  createdAt: string;
  author: CommentAuthor;
  recipe?: { title: string; slug: string };
}

export type NotificationType =
  | 'LIKE'
  | 'COMMENT'
  | 'RATING'
  | 'ATTEMPT'
  | 'FOLLOW'
  | 'ORDER_STATUS'
  | 'NEW_ORDER';

export interface NotificationView {
  id: string;
  type: NotificationType;
  actor: { name: string; username: string; avatarUrl: string | null };
  recipe?: { title: string; slug: string };
  order?: { id: string; kitchenName: string; status: string };
  stars?: number;
  createdAt: string;
}

export interface ReactionResult {
  liked: boolean;
  likeCount: number;
}

export interface FavoriteResult {
  favorited: boolean;
  favoriteCount: number;
}

export interface RateResult {
  viewerRating: number;
  ratingAvg: number;
  ratingCount: number;
}

// ------------------------------------------------------------------ likes
export function likeRecipe(id: string): Promise<ReactionResult> {
  return api.post<ReactionResult>(`/recipes/${id}/like`).then((r) => r.data);
}

export function unlikeRecipe(id: string): Promise<ReactionResult> {
  return api.delete<ReactionResult>(`/recipes/${id}/like`).then((r) => r.data);
}

// ------------------------------------------------------------- favorites
export function favoriteRecipe(id: string): Promise<FavoriteResult> {
  return api.post<FavoriteResult>(`/recipes/${id}/favorite`).then((r) => r.data);
}

export function unfavoriteRecipe(id: string): Promise<FavoriteResult> {
  return api.delete<FavoriteResult>(`/recipes/${id}/favorite`).then((r) => r.data);
}

export function listFavorites(page = 1): Promise<Page<RecipeSummary>> {
  return api
    .get<Page<RecipeSummary>>('/users/me/favorites', { params: { page } })
    .then((r) => r.data);
}

// ---------------------------------------------------------------- ratings
export function rateRecipe(
  id: string,
  stars: number,
  review?: string,
): Promise<RateResult> {
  return api.post<RateResult>(`/recipes/${id}/ratings`, { stars, review }).then((r) => r.data);
}

// --------------------------------------------------------------- comments
export function listComments(
  recipeId: string,
  page = 1,
): Promise<Page<CommentView>> {
  return api
    .get<Page<CommentView>>(`/recipes/${recipeId}/comments`, { params: { page } })
    .then((r) => r.data);
}

export function createComment(
  recipeId: string,
  body: string,
  parentId?: string,
): Promise<CommentView> {
  return api
    .post<CommentView>(`/recipes/${recipeId}/comments`, { body, parentId })
    .then((r) => r.data);
}

export function updateComment(id: string, body: string): Promise<CommentView> {
  return api.patch<CommentView>(`/comments/${id}`, { body }).then((r) => r.data);
}

export function deleteComment(id: string): Promise<void> {
  return api.delete(`/comments/${id}`).then(() => undefined);
}

// --------------------------------------------------------------- attempts
export function listAttempts(recipeId: string): Promise<Page<AttemptView>> {
  return api
    .get<Page<AttemptView>>(`/recipes/${recipeId}/attempts`, { params: { limit: 20 } })
    .then((r) => r.data);
}

export function createAttempt(
  recipeId: string,
  file: File,
  note?: string,
): Promise<AttemptView> {
  const form = new FormData();
  form.append('file', file);
  if (note) form.append('note', note);
  return api
    .post<AttemptView>(`/recipes/${recipeId}/attempts`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    .then((r) => r.data);
}

export function deleteAttempt(id: string): Promise<void> {
  return api.delete(`/attempts/${id}`).then(() => undefined);
}

export function listUserAttempts(username: string, page = 1): Promise<Page<AttemptView>> {
  return api
    .get<Page<AttemptView>>(`/users/${username}/attempts`, { params: { page } })
    .then((r) => r.data);
}

// ------------------------------------------------------------------- feed
export function listFollowingFeed(page = 1): Promise<Page<RecipeSummary>> {
  return api
    .get<Page<RecipeSummary>>('/feed/following', { params: { page } })
    .then((r) => r.data);
}

// ---------------------------------------------------------- notifications
export function listNotifications(): Promise<{ items: NotificationView[] }> {
  return api.get<{ items: NotificationView[] }>('/notifications').then((r) => r.data);
}

// ---------------------------------------------------------------- reports
export function createReport(input: {
  targetType: 'RECIPE' | 'COMMENT' | 'DISH_REVIEW';
  targetId: string;
  reason: string;
}): Promise<{ reported: true }> {
  return api.post<{ reported: true }>('/reports', input).then((r) => r.data);
}

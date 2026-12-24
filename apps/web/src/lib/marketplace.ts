import { api } from './api';
import type { DeliveryAddressFields } from './address';

export const ORDER_STATUSES = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Happy-path progression used by the tracking stepper (CANCELLED is off-path). */
export const STATUS_FLOW: OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  PLACED: 'Placed',
  ACCEPTED: 'Accepted',
  PREPARING: 'Preparing',
  READY: 'Ready',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

/** Button copy for the status a viewer can move the order to next. */
export const STATUS_ACTIONS: Record<OrderStatus, string> = {
  PLACED: 'Reopen order',
  ACCEPTED: 'Accept order',
  PREPARING: 'Start preparing',
  READY: 'Mark ready',
  OUT_FOR_DELIVERY: 'Send for delivery',
  DELIVERED: 'Mark delivered',
  CANCELLED: 'Cancel order',
};

/** Mirrors DELIVERY_FEE_CENTS on the API — the server always recomputes totals. */
export const DELIVERY_FEE_CENTS = 2500;

export interface KitchenOwner {
  username: string;
  name: string;
}

export interface KitchenSummary {
  id: string;
  slug: string;
  name: string;
  area: string;
  tagline: string | null;
  imageUrl: string | null;
  isOpen: boolean;
  owner: KitchenOwner;
  dishCount: number;
  minPriceCents: number | null;
}

export interface Dish {
  id: string;
  name: string;
  description: string | null;
  category: string;
  priceCents: number;
  prepTimeMin: number;
  isVeg: boolean;
  available: boolean;
  imageUrl: string | null;
  ratingAvg?: number | null;
  ratingCount?: number;
  flaggedForReview?: boolean;
  flagReason?: string | null;
  flaggedAt?: string | null;
}

export interface PublicDishReview {
  id: string;
  dishId: string;
  dishName: string;
  stars: number;
  comment: string | null;
  ownerReply: string | null;
  ownerRepliedAt: string | null;
  createdAt: string;
  user: { name: string; username: string; avatarUrl: string | null };
}

export interface KitchenDetail {
  kitchen: KitchenSummary;
  dishes: Dish[];
  reviews: PublicDishReview[];
}

/** A kitchen with its complete menu, as returned to owners and admins. */
export type KitchenStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export const KITCHEN_STATUS_LABELS: Record<KitchenStatus, string> = {
  PENDING: 'Pending review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

export interface ManagedKitchen {
  id: string;
  slug: string;
  name: string;
  area: string;
  tagline: string | null;
  imageUrl: string | null;
  isOpen: boolean;
  status: KitchenStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  owner: KitchenOwner;
  ownerId?: string;
  dishes: Dish[];
}

export interface AdminUser {
  id: string;
  name: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  role: 'USER' | 'ADMIN';
  isBanned: boolean;
  banReason: string | null;
  bannedAt: string | null;
  createdAt: string;
  recipesCount: number;
  kitchensCount: number;
  ordersCount: number;
}

export interface AdminStats {
  users: number;
  bannedUsers: number;
  kitchens: number;
  pendingKitchens: number;
  openKitchens: number;
  dishes: number;
  orders: number;
  activeOrders: number;
  deliveredRevenueCents: number;
}

export interface AdminReviewOverview {
  reviews: AdminDishReview[];
  flaggedDishes: AdminFlaggedDish[];
  counts: {
    totalReviews: number;
    visibleReviews: number;
    hiddenReviews: number;
    flaggedDishes: number;
  };
}

export interface AdminDishReview {
  id: string;
  orderId: string;
  dishId: string;
  stars: number;
  comment: string | null;
  ownerReply: string | null;
  ownerRepliedAt: string | null;
  status: 'VISIBLE' | 'HIDDEN';
  moderationNote: string | null;
  moderatedById: string | null;
  moderatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  user: { id: string; name: string; username: string; avatarUrl: string | null };
  moderator: { name: string; username: string } | null;
  dish: {
    id: string;
    name: string;
    flaggedForReview: boolean;
    flagReason: string | null;
    kitchenId: string;
  };
  kitchen: { id: string; name: string; slug: string };
}

export interface AdminFlaggedDish {
  id: string;
  name: string;
  available: boolean;
  flagReason: string | null;
  flaggedAt: string | null;
  kitchen: { id: string; name: string; slug: string };
  ratingAvg: number | null;
  ratingCount: number;
}

export type ReportStatus = 'PENDING' | 'REVIEWED' | 'RESOLVED' | 'DISMISSED';

export interface AdminReport {
  id: string;
  targetType: 'RECIPE' | 'COMMENT' | 'DISH_REVIEW';
  targetId: string;
  reason: string;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
  reporter: { id: string; name: string; username: string };
  targetSummary: string;
  targetStatus: string | null;
  kitchenSlug: string | null;
}

export interface SavedAddress extends Omit<DeliveryAddressFields, 'landmark'> {
  id: string;
  label: string;
  landmark: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AddressInput {
  fullName: string;
  phone: string;
  pincode: string;
  line1: string;
  line2: string;
  landmark?: string;
  city: string;
  state: string;
}

export interface AddressUpdateInput extends Partial<AddressInput> {
  label?: string;
  isDefault?: boolean;
}

export interface AddressCreateInput extends AddressInput {
  label?: string;
  isDefault?: boolean;
}

export interface OrderItem {
  id: string;
  dishId: string | null;
  name: string;
  priceCents: number;
  quantity: number;
}

export interface DeliveryAddressView {
  fullName: string;
  phone: string | null;
  pincode: string | null;
  line1: string;
  line2: string;
  landmark: string | null;
  city: string | null;
  state: string | null;
}

export interface OrderStatusHistoryEntry {
  status: OrderStatus;
  at: string;
}

export interface OrderDishReview {
  id: string;
  dishId: string;
  stars: number;
  comment: string | null;
  status: 'VISIBLE' | 'HIDDEN';
  createdAt: string;
}

export type PaymentMethod = 'COD' | 'ONLINE';
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';

export interface PaymentConfig {
  enabled: boolean;
  provider: 'razorpay' | 'none';
  keyId: string | null;
}

export interface InitiatedPayment {
  orderId: string;
  keyId: string;
  razorpayOrderId: string;
  amount: number;
  currency: string;
  kitchenName: string;
}

export interface OrderView {
  id: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paidAt: string | null;
  address: string;
  deliveryAddress: DeliveryAddressView;
  note: string | null;
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  placedAt: string;
  updatedAt: string;
  kitchen: {
    id: string;
    slug: string;
    name: string;
    area: string;
    ownerUsername: string;
  };
  customer: { username: string; name: string };
  items: OrderItem[];
  history: OrderStatusHistoryEntry[];
  reviews?: OrderDishReview[];
  /** Next legal statuses for the current viewer (role-aware from the API). */
  nextStatuses: OrderStatus[];
}

export interface PlaceOrderInput {
  kitchenId: string;
  items: { dishId: string; quantity: number }[];
  fullName: string;
  phone: string;
  pincode: string;
  line1: string;
  line2: string;
  landmark?: string;
  city: string;
  state: string;
  note?: string;
  saveAddress?: boolean;
  paymentMethod?: PaymentMethod;
}

export type OrderCheckoutInput = Omit<PlaceOrderInput, 'kitchenId' | 'items'>;

export interface DishInput {
  name: string;
  description?: string;
  category: string;
  priceCents: number;
  prepTimeMin: number;
  isVeg: boolean;
  available?: boolean;
  imageUrl?: string;
}

export type DishUpdateInput = Partial<{
  name: string;
  description: string | null;
  category: string;
  priceCents: number;
  prepTimeMin: number;
  isVeg: boolean;
  available: boolean;
  imageUrl: string | null;
}>;

export interface KitchenUpdateInput {
  name?: string;
  area?: string;
  tagline?: string | null;
  imageUrl?: string | null;
  isOpen?: boolean;
}

export interface CreateKitchenInput {
  name: string;
  area: string;
  tagline?: string;
  imageUrl?: string;
}

export function fetchKitchens(): Promise<KitchenSummary[]> {
  return api.get<KitchenSummary[]>('/kitchens').then((r) => r.data);
}

export function fetchKitchen(slug: string): Promise<KitchenDetail> {
  return api.get<KitchenDetail>(`/kitchens/${encodeURIComponent(slug)}`).then((r) => r.data);
}

export function fetchMyKitchens(): Promise<ManagedKitchen[]> {
  return api.get<ManagedKitchen[]>('/kitchens/mine').then((r) => r.data);
}

export function createKitchen(input: CreateKitchenInput): Promise<ManagedKitchen> {
  return api.post<ManagedKitchen>('/kitchens', input).then((r) => r.data);
}

export function uploadKitchenImage(file: File): Promise<{ imageUrl: string }> {
  const form = new FormData();
  form.append('file', file);
  return api
    .post<{ imageUrl: string }>('/kitchens/image', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    .then((r) => r.data);
}

export function updateKitchen(id: string, input: KitchenUpdateInput): Promise<ManagedKitchen> {
  return api
    .patch<ManagedKitchen>(`/kitchens/${encodeURIComponent(id)}`, input)
    .then((r) => r.data);
}

export function createDish(kitchenId: string, input: DishInput): Promise<Dish> {
  return api
    .post<Dish>(`/kitchens/${encodeURIComponent(kitchenId)}/dishes`, input)
    .then((r) => r.data);
}

export function updateDish(
  kitchenId: string,
  dishId: string,
  input: DishUpdateInput,
): Promise<Dish> {
  return api
    .patch<Dish>(
      `/kitchens/${encodeURIComponent(kitchenId)}/dishes/${encodeURIComponent(dishId)}`,
      input,
    )
    .then((r) => r.data);
}

export function deleteDish(kitchenId: string, dishId: string): Promise<void> {
  return api
    .delete(`/kitchens/${encodeURIComponent(kitchenId)}/dishes/${encodeURIComponent(dishId)}`)
    .then(() => undefined);
}

export function uploadDishImage(kitchenId: string, file: File): Promise<{ imageUrl: string }> {
  const form = new FormData();
  form.append('file', file);
  return api
    .post<{ imageUrl: string }>(
      `/kitchens/${encodeURIComponent(kitchenId)}/dishes/image`,
      form,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    )
    .then((r) => r.data);
}

export function fetchAdminKitchens(): Promise<ManagedKitchen[]> {
  return api.get<ManagedKitchen[]>('/admin/kitchens').then((r) => r.data);
}

export function fetchAdminOrders(): Promise<OrderView[]> {
  return api.get<OrderView[]>('/admin/orders').then((r) => r.data);
}

export function fetchAdminStats(): Promise<AdminStats> {
  return api.get<AdminStats>('/admin/stats').then((r) => r.data);
}

export function fetchAdminUsers(): Promise<AdminUser[]> {
  return api.get<AdminUser[]>('/admin/users').then((r) => r.data);
}

export function updateAdminUserRole(id: string, role: 'USER' | 'ADMIN'): Promise<AdminUser> {
  return api
    .patch<AdminUser>(`/admin/users/${encodeURIComponent(id)}/role`, { role })
    .then((r) => r.data);
}

export function setAdminUserBanned(
  id: string,
  input: { banned: boolean; reason?: string },
): Promise<AdminUser> {
  return api
    .patch<AdminUser>(`/admin/users/${encodeURIComponent(id)}/ban`, input)
    .then((r) => r.data);
}

export function reviewKitchen(
  id: string,
  input: { status: 'APPROVED' | 'REJECTED'; note?: string },
): Promise<ManagedKitchen> {
  return api
    .patch<ManagedKitchen>(`/admin/kitchens/${encodeURIComponent(id)}/review`, input)
    .then((r) => r.data);
}

export function fetchAddresses(): Promise<SavedAddress[]> {
  return api.get<SavedAddress[]>('/addresses').then((r) => r.data);
}

export function createAddress(input: AddressCreateInput): Promise<SavedAddress> {
  return api.post<SavedAddress>('/addresses', input).then((r) => r.data);
}

export function updateAddress(id: string, input: AddressUpdateInput): Promise<SavedAddress> {
  return api
    .patch<SavedAddress>(`/addresses/${encodeURIComponent(id)}`, input)
    .then((r) => r.data);
}

export function deleteAddress(id: string): Promise<void> {
  return api.delete(`/addresses/${encodeURIComponent(id)}`).then(() => undefined);
}

export function placeOrder(input: PlaceOrderInput): Promise<OrderView> {
  return api.post<OrderView>('/orders', input).then((r) => r.data);
}

export function fetchMyOrders(): Promise<OrderView[]> {
  return api.get<OrderView[]>('/orders').then((r) => r.data);
}

export function fetchOrder(id: string): Promise<OrderView> {
  return api.get<OrderView>(`/orders/${encodeURIComponent(id)}`).then((r) => r.data);
}

export function updateOrderStatus(id: string, status: OrderStatus): Promise<OrderView> {
  return api
    .patch<OrderView>(`/orders/${encodeURIComponent(id)}/status`, { status })
    .then((r) => r.data);
}

export function fetchKitchenOrders(): Promise<OrderView[]> {
  return api.get<OrderView[]>('/kitchen/orders').then((r) => r.data);
}

export function fetchPaymentConfig(): Promise<PaymentConfig> {
  return api.get<PaymentConfig>('/payments/config').then((r) => r.data);
}

export function initiateOrderPayment(orderId: string): Promise<InitiatedPayment> {
  return api
    .post<InitiatedPayment>(`/payments/orders/${encodeURIComponent(orderId)}/initiate`)
    .then((r) => r.data);
}

export function verifyOrderPayment(
  orderId: string,
  input: { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string },
): Promise<{ paid: boolean; orderId: string; paymentStatus: PaymentStatus }> {
  return api
    .post<{ paid: boolean; orderId: string; paymentStatus: PaymentStatus }>(
      `/payments/orders/${encodeURIComponent(orderId)}/verify`,
      input,
    )
    .then((r) => r.data);
}

export function submitDishReview(
  orderId: string,
  input: { dishId: string; stars: number; comment?: string },
): Promise<{ id: string }> {
  return api
    .post<{ id: string }>(`/orders/${encodeURIComponent(orderId)}/reviews`, input)
    .then((r) => r.data);
}

export function replyToDishReview(reviewId: string, reply: string): Promise<{ id: string }> {
  return api
    .patch<{ id: string }>(`/reviews/${encodeURIComponent(reviewId)}/reply`, { reply })
    .then((r) => r.data);
}

export function fetchAdminReviews(): Promise<AdminReviewOverview> {
  return api.get<AdminReviewOverview>('/admin/dish-reviews').then((r) => r.data);
}

export function moderateAdminReview(
  id: string,
  input: { hidden: boolean; note?: string },
): Promise<AdminDishReview> {
  return api
    .patch<AdminDishReview>(`/admin/dish-reviews/${encodeURIComponent(id)}`, input)
    .then((r) => r.data);
}

export function fetchAdminReports(): Promise<AdminReport[]> {
  return api.get<AdminReport[]>('/admin/reports').then((r) => r.data);
}

export function updateAdminReportStatus(
  id: string,
  status: 'REVIEWED' | 'RESOLVED' | 'DISMISSED',
): Promise<{ id: string; status: ReportStatus }> {
  return api
    .patch<{ id: string; status: ReportStatus }>(`/admin/reports/${encodeURIComponent(id)}`, {
      status,
    })
    .then((r) => r.data);
}

/** ₹189 (whole rupees) or ₹189.50 when paise are involved. Input is paise. */
export function formatINR(cents: number): string {
  const rupees = cents / 100;
  return `₹${Number.isInteger(rupees) ? rupees.toLocaleString('en-IN') : rupees.toFixed(2)}`;
}

/** "14 Dec, 07:45 pm" style timestamp for order cards. */
export function formatOrderTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

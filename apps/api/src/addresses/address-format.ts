export interface StructuredAddress {
  line1: string;
  line2: string;
  landmark?: string | null;
  city: string;
  state: string;
  pincode: string;
}

/** One-line snapshot kept in `orders.address` for compact displays. */
export function formatAddressText(address: StructuredAddress): string {
  const parts = [
    address.line1,
    address.line2,
    address.landmark?.trim() || null,
    address.city,
    `${address.state} ${address.pincode}`,
  ].filter((part): part is string => typeof part === 'string' && part.length > 0);
  return parts.join(', ');
}

/** Empty / whitespace landmark becomes null so optional fields stay clean. */
export function cleanOptional(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

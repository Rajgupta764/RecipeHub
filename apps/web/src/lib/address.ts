export interface DeliveryAddressFields {
  fullName: string;
  phone: string;
  pincode: string;
  line1: string;
  line2: string;
  landmark: string;
  city: string;
  state: string;
}

export const EMPTY_ADDRESS: DeliveryAddressFields = {
  fullName: '',
  phone: '',
  pincode: '',
  line1: '',
  line2: '',
  landmark: '',
  city: '',
  state: '',
};

export const PHONE_PATTERN = /^[6-9][0-9]{9}$/;
export const PINCODE_PATTERN = /^[1-9][0-9]{5}$/;

/** First validation problem with a delivery address, or null when valid. */
export function validateAddress(address: DeliveryAddressFields): string | null {
  const fullName = address.fullName.trim();
  if (fullName.length < 2 || fullName.length > 80) {
    return 'Enter the recipient’s full name (2–80 characters).';
  }
  if (!PHONE_PATTERN.test(address.phone.trim())) {
    return 'Enter a valid 10-digit Indian mobile number (starting 6–9).';
  }
  if (!PINCODE_PATTERN.test(address.pincode.trim())) {
    return 'Enter a valid 6-digit Indian PIN code (cannot start with 0).';
  }
  if (address.line1.trim().length < 3 || address.line1.trim().length > 150) {
    return 'Enter your house / flat / building (3–150 characters).';
  }
  if (address.line2.trim().length < 3 || address.line2.trim().length > 200) {
    return 'Enter your street / area (3–200 characters).';
  }
  if (address.landmark.trim().length > 100) {
    return 'Landmark must be 100 characters or fewer.';
  }
  if (address.city.trim().length < 2 || address.city.trim().length > 80) {
    return 'Enter a valid city (2–80 characters).';
  }
  if (address.state.trim().length < 2 || address.state.trim().length > 80) {
    return 'Enter a valid state (2–80 characters).';
  }
  return null;
}

/** One-line address snapshot matching the API's `orders.address`. */
export function addressToText(address: DeliveryAddressFields): string {
  return [
    address.line1.trim(),
    address.line2.trim(),
    address.landmark.trim() || null,
    address.city.trim(),
    `${address.state.trim()} ${address.pincode.trim()}`.trim(),
  ]
    .filter((part): part is string => typeof part === 'string' && part.length > 0)
    .join(', ');
}

export function savedAddressToFields(address: {
  fullName: string;
  phone: string;
  pincode: string;
  line1: string;
  line2: string;
  landmark: string | null;
  city: string;
  state: string;
}): DeliveryAddressFields {
  return {
    fullName: address.fullName,
    phone: address.phone,
    pincode: address.pincode,
    line1: address.line1,
    line2: address.line2,
    landmark: address.landmark ?? '',
    city: address.city,
    state: address.state,
  };
}

/** Digits only, capped — used by phone / pincode inputs. */
export function digitsOnly(value: string, maxLength: number): string {
  return value.replace(/\D/g, '').slice(0, maxLength);
}

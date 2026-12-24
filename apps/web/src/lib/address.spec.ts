import { describe, expect, it } from 'vitest';
import {
  addressToText,
  digitsOnly,
  EMPTY_ADDRESS,
  savedAddressToFields,
  validateAddress,
  type DeliveryAddressFields,
} from './address';

const VALID: DeliveryAddressFields = {
  fullName: 'Asha Sharma',
  phone: '9876543210',
  pincode: '560034',
  line1: 'Flat 302, Lake View Apartments',
  line2: 'Koramangala 5th Block',
  landmark: 'Near Forum Mall',
  city: 'Bengaluru',
  state: 'Karnataka',
};

describe('validateAddress', () => {
  it('accepts a complete valid Indian address', () => {
    expect(validateAddress(VALID)).toBeNull();
    expect(validateAddress({ ...VALID, landmark: '' })).toBeNull();
    expect(validateAddress({ ...VALID, phone: '6000000000', pincode: '110001' })).toBeNull();
  });

  it('rejects an empty address and short names', () => {
    expect(validateAddress(EMPTY_ADDRESS)).not.toBeNull();
    expect(validateAddress({ ...VALID, fullName: 'A' })).toMatch(/full name/i);
    expect(validateAddress({ ...VALID, fullName: '   A   ' })).toMatch(/full name/i);
    expect(validateAddress({ ...VALID, fullName: 'x'.repeat(81) })).toMatch(/full name/i);
  });

  it('validates Indian mobile numbers and PIN codes', () => {
    for (const phone of ['', '12345', '5876543210', '98765 43210', '98765432101']) {
      expect(validateAddress({ ...VALID, phone })).toMatch(/10-digit/i);
    }
    for (const pincode of ['', '12345', '012345', '5600345']) {
      expect(validateAddress({ ...VALID, pincode })).toMatch(/PIN code/i);
    }
  });

  it('validates address lines, city, state and landmark', () => {
    expect(validateAddress({ ...VALID, line1: '  ' })).toMatch(/house/i);
    expect(validateAddress({ ...VALID, line2: 'ab' })).toMatch(/street/i);
    expect(validateAddress({ ...VALID, landmark: 'x'.repeat(101) })).toMatch(/landmark/i);
    expect(validateAddress({ ...VALID, city: 'B' })).toMatch(/city/i);
    expect(validateAddress({ ...VALID, state: 'K' })).toMatch(/state/i);
  });
});

describe('address helpers', () => {
  it('formats the one-line snapshot with and without a landmark', () => {
    expect(addressToText(VALID)).toBe(
      'Flat 302, Lake View Apartments, Koramangala 5th Block, Near Forum Mall, Bengaluru, Karnataka 560034',
    );
    expect(addressToText({ ...VALID, landmark: '  ' })).toBe(
      'Flat 302, Lake View Apartments, Koramangala 5th Block, Bengaluru, Karnataka 560034',
    );
  });

  it('maps a saved address into editable fields', () => {
    expect(savedAddressToFields({ ...VALID, landmark: null })).toEqual({ ...VALID, landmark: '' });
    expect(savedAddressToFields({ ...VALID, landmark: 'Gate 2' })).toEqual({
      ...VALID,
      landmark: 'Gate 2',
    });
  });

  it('keeps digits only and caps the length', () => {
    expect(digitsOnly('98a76-543 210999', 10)).toBe('9876543210');
    expect(digitsOnly('5600347', 6)).toBe('560034');
  });
});

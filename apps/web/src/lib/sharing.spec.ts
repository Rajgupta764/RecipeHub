import { describe, expect, it } from 'vitest';
import { recipeShareMessage, recipeShareUrl, whatsAppShareUrl } from './sharing';

describe('sharing helpers', () => {
  it('builds a canonical recipe URL and trims trailing slashes from the origin', () => {
    expect(recipeShareUrl('masala-omelette-c5f8', 'https://recipe-hub-bice.vercel.app')).toBe(
      'https://recipe-hub-bice.vercel.app/recipes/masala-omelette-c5f8',
    );
    expect(recipeShareUrl('paneer bowl', 'https://recipe-hub-bice.vercel.app///')).toBe(
      'https://recipe-hub-bice.vercel.app/recipes/paneer%20bowl',
    );
  });

  it('formats a readable message with the title and URL', () => {
    expect(recipeShareMessage('Masala Omelette', 'https://example.com/recipes/omelette')).toBe(
      'Masala Omelette — https://example.com/recipes/omelette',
    );
  });

  it('encodes the WhatsApp message and URL', () => {
    const url = 'https://example.com/recipes/omelette';
    const wa = whatsAppShareUrl('Masala Omelette & Chai', url);
    expect(wa).toBe(`https://wa.me/?text=${encodeURIComponent(`Masala Omelette & Chai — ${url}`)}`);
    expect(wa).toContain('https%3A%2F%2Fexample.com%2Frecipes%2Fomelette');
  });
});

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ImagePlus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toastContext';
import { getErrorMessage } from '../../lib/api';
import {
  createDish,
  updateDish,
  uploadDishImage,
  type Dish,
  type DishUpdateInput,
} from '../../lib/marketplace';

interface DishFormModalProps {
  kitchenId: string;
  dish: Dish | null;
  categories: string[];
  onClose: () => void;
}

const inputCls =
  'mt-1.5 w-full rounded-xl border border-forest/10 bg-card px-3 py-2 text-sm text-ink-deep outline-none placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green disabled:opacity-60';
const labelCls = 'block text-xs font-semibold uppercase tracking-[0.1em] text-muted-grey';
const CATEGORY_SUGGESTIONS = [
  'Main Course',
  'Starters',
  'Rice & Biryani',
  'Breads & Pizzas',
  'Desserts',
  'Beverages',
  'Breakfast',
];

const IMAGE_URL_PATTERN = /^(https?:\/\/|\/uploads\/)/;

export function DishFormModal({ kitchenId, dish, categories, onClose }: DishFormModalProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [name, setName] = useState(dish?.name ?? '');
  const [category, setCategory] = useState(dish?.category ?? 'Main Course');
  const [description, setDescription] = useState(dish?.description ?? '');
  const [priceRupees, setPriceRupees] = useState(dish ? String(dish.priceCents / 100) : '');
  const [prepTimeMin, setPrepTimeMin] = useState(dish ? String(dish.prepTimeMin) : '15');
  const [isVeg, setIsVeg] = useState(dish?.isVeg ?? true);
  const [available, setAvailable] = useState(dish?.available ?? true);
  const [imageUrl, setImageUrl] = useState(dish?.imageUrl ?? '');
  const [error, setError] = useState<string | null>(null);

  const invalidateMenus = () => {
    queryClient.invalidateQueries({ queryKey: ['kitchens'] });
    queryClient.invalidateQueries({ queryKey: ['kitchen'] });
    queryClient.invalidateQueries({ queryKey: ['my-kitchens'] });
    queryClient.invalidateQueries({ queryKey: ['admin-kitchens'] });
  };

  const upload = useMutation({
    mutationFn: (file: File) => uploadDishImage(kitchenId, file),
    onSuccess: (result) => {
      setImageUrl(result.imageUrl);
      setError(null);
      toast('Photo uploaded — save the dish to keep it');
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const save = useMutation({
    mutationFn: (payload: {
      name: string;
      category: string;
      description: string;
      priceCents: number;
      prepTimeMin: number;
      isVeg: boolean;
      available: boolean;
      imageUrl: string;
    }) => {
      if (!dish) {
        return createDish(kitchenId, {
          name: payload.name,
          category: payload.category,
          priceCents: payload.priceCents,
          prepTimeMin: payload.prepTimeMin,
          isVeg: payload.isVeg,
          available: payload.available,
          ...(payload.description ? { description: payload.description } : {}),
          ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
        });
      }
      const update: DishUpdateInput = {
        name: payload.name,
        category: payload.category,
        description: payload.description,
        priceCents: payload.priceCents,
        prepTimeMin: payload.prepTimeMin,
        isVeg: payload.isVeg,
        available: payload.available,
        imageUrl: payload.imageUrl || null,
      };
      return updateDish(kitchenId, dish.id, update);
    },
    onSuccess: () => {
      invalidateMenus();
      toast(dish ? 'Dish updated' : 'Dish added');
      onClose();
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Only jpeg, png or webp images are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.');
      return;
    }
    setError(null);
    upload.mutate(file);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedCategory = category.trim();
    const trimmedDescription = description.trim();
    const trimmedImage = imageUrl.trim();

    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setError('Dish name must be 2–80 characters.');
      return;
    }
    if (trimmedCategory.length < 2 || trimmedCategory.length > 40) {
      setError('Category must be 2–40 characters.');
      return;
    }
    if (trimmedDescription.length > 300) {
      setError('Description must be 300 characters or fewer.');
      return;
    }
    const priceNumber = Number(priceRupees);
    if (!Number.isFinite(priceNumber) || priceNumber <= 0) {
      setError('Enter a valid price in rupees.');
      return;
    }
    const priceCents = Math.round(priceNumber * 100);
    if (priceCents < 100 || priceCents > 10_000_000) {
      setError('Price must be between ₹1 and ₹1,00,000.');
      return;
    }
    const prepTime = Number(prepTimeMin);
    if (!Number.isInteger(prepTime) || prepTime < 1 || prepTime > 240) {
      setError('Prep time must be a whole number between 1 and 240 minutes.');
      return;
    }
    if (trimmedImage && !IMAGE_URL_PATTERN.test(trimmedImage)) {
      setError('Image URL must start with http(s):// or be an uploaded image path.');
      return;
    }

    setError(null);
    save.mutate({
      name: trimmedName,
      category: trimmedCategory,
      description: trimmedDescription,
      priceCents,
      prepTimeMin: prepTime,
      isVeg,
      available,
      imageUrl: trimmedImage,
    });
  }

  const busy = save.isPending || upload.isPending;

  return (
    <Modal
      open
      title={dish ? 'Edit dish' : 'Add a dish'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="dish-form" size="sm" loading={save.isPending} disabled={upload.isPending}>
            {dish ? 'Save changes' : 'Add dish'}
          </Button>
        </>
      }
    >
      <form id="dish-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <p role="alert" className="rounded-xl bg-terracotta/10 px-3 py-2 text-sm text-terracotta">
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="dish-name" className={labelCls}>
              Dish name *
            </label>
            <input
              id="dish-name"
              value={name}
              disabled={busy}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder="Paneer Butter Masala"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="dish-category" className={labelCls}>
              Menu category *
            </label>
            <input
              id="dish-category"
              value={category}
              disabled={busy}
              onChange={(e) => setCategory(e.target.value)}
              maxLength={40}
              list="dish-category-suggestions"
              placeholder="Main Course"
              className={inputCls}
            />
            <datalist id="dish-category-suggestions">
              {[...new Set([...categories, ...CATEGORY_SUGGESTIONS])].map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          </div>
          <div>
            <label htmlFor="dish-price" className={labelCls}>
              Price (₹) *
            </label>
            <input
              id="dish-price"
              type="number"
              min={1}
              max={100000}
              step="0.01"
              value={priceRupees}
              disabled={busy}
              onChange={(e) => setPriceRupees(e.target.value)}
              placeholder="249"
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="dish-description" className={labelCls}>
              Description
            </label>
            <textarea
              id="dish-description"
              rows={3}
              maxLength={300}
              value={description}
              disabled={busy}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What makes this dish special?"
              className={`${inputCls} resize-none`}
            />
          </div>
          <div>
            <label htmlFor="dish-prep" className={labelCls}>
              Prep time (minutes) *
            </label>
            <input
              id="dish-prep"
              type="number"
              min={1}
              max={240}
              step={1}
              value={prepTimeMin}
              disabled={busy}
              onChange={(e) => setPrepTimeMin(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="flex flex-col justify-end gap-2 pb-1">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-deep">
              <input
                type="checkbox"
                checked={isVeg}
                disabled={busy}
                onChange={(e) => setIsVeg(e.target.checked)}
                className="h-4 w-4 accent-forest-deep"
              />
              Vegetarian
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-deep">
              <input
                type="checkbox"
                checked={available}
                disabled={busy}
                onChange={(e) => setAvailable(e.target.checked)}
                className="h-4 w-4 accent-forest-deep"
              />
              Available for ordering
            </label>
          </div>
        </div>

        <div>
          <label htmlFor="dish-image-url" className={labelCls}>
            Photo
          </label>
          <div className="mt-1.5 flex flex-col gap-3 rounded-xl border border-forest/10 bg-card p-3 sm:flex-row sm:items-center">
            <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-sage">
              {imageUrl.trim() ? (
                <img
                  src={imageUrl.trim()}
                  alt="Dish preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-muted-grey">
                  <ImagePlus className="h-5 w-5" aria-hidden />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <input
                id="dish-image-url"
                value={imageUrl}
                disabled={busy}
                onChange={(e) => setImageUrl(e.target.value)}
                maxLength={500}
                placeholder="https://… or upload below"
                className={inputCls.replace('mt-1.5 ', '')}
              />
              <div className="flex flex-wrap items-center gap-2">
                <label
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-forest-deep/30 px-3.5 py-1.5 text-xs font-semibold text-forest-deep transition-colors hover:bg-forest-deep hover:text-white ${
                    busy ? 'pointer-events-none opacity-50' : ''
                  }`}
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden />
                  {upload.isPending ? 'Uploading…' : 'Upload image'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={busy}
                    onChange={handleFile}
                    className="sr-only"
                  />
                </label>
                {imageUrl.trim() && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setImageUrl('')}
                    className="cursor-pointer text-xs font-semibold text-terracotta hover:underline disabled:opacity-50"
                  >
                    Remove photo
                  </button>
                )}
                <span className="text-[11px] text-muted-grey">JPEG/PNG/WebP · max 5 MB</span>
              </div>
            </div>
          </div>
        </div>
      </form>
    </Modal>
  );
}

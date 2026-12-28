import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm, useFieldArray, type Resolver } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { TextField } from '../../components/ui/TextField';
import { api, getErrorMessage } from '../../lib/api';
import {
  fetchCatalog,
  searchIngredients,
  type Catalog,
  type IngredientSuggestion,
  type RecipeDetail,
} from '../../lib/recipes';

const UNITS = ['g', 'kg', 'ml', 'l', 'tsp', 'tbsp', 'cup', 'piece', 'pinch', 'to-taste'] as const;

const recipeSchema = z.object({
  title: z.string().min(3, 'At least 3 characters').max(120),
  description: z.string().min(1, 'Write a short description').max(2000),
  prepTimeMin: z.coerce.number().min(0, 'Required').max(1440, 'Max 1440 min'),
  cookTimeMin: z.coerce.number().min(0, 'Required').max(1440, 'Max 1440 min'),
  servings: z.coerce.number().min(1, 'At least 1').max(50, 'Max 50'),
  categoryId: z.string().min(1, 'Pick a category'),
  cuisineId: z.string().min(1, 'Pick a cuisine'),
  visibility: z.enum(['PUBLIC', 'PRIVATE']),
  isVeg: z.boolean(),
  ingredients: z
    .array(
      z.object({
        ingredientId: z.string().optional(),
        name: z.string().min(1, 'Ingredient required').max(60),
        quantity: z.coerce.number().min(0.01, 'Enter a quantity'),
        unit: z.enum(UNITS),
        isOptional: z.boolean(),
      }),
    )
    .min(1, 'Add at least one ingredient'),
  instructions: z
    .array(z.object({ text: z.string().min(1, 'Step required').max(2000) }))
    .min(1, 'Add at least one step'),
});

type RecipeFormValues = z.infer<typeof recipeSchema>;

const emptyIngredient = {
  ingredientId: '',
  name: '',
  quantity: 1,
  unit: 'g' as const,
  isOptional: false,
};

/** Detail payload carries category/cuisine names, not ids — resolve ids from catalog. */
function catalogIdOf(
  kind: 'category' | 'cuisine',
  detail: RecipeDetail,
  catalog: Catalog | undefined,
): string {
  const list = catalog?.[kind === 'category' ? 'categories' : 'cuisines'] ?? [];
  const ref = kind === 'category' ? detail.category : detail.cuisine;
  return list.find((c) => c.name === ref.name)?.id ?? '';
}

/** DESIGN §6 #11 — typeahead input used by ingredient rows. */
function IngredientCombobox({
  value,
  onSelect,
  onChange,
  error,
}: {
  value: string;
  onSelect: (suggestion: IngredientSuggestion) => void;
  onChange: (name: string) => void;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<IngredientSuggestion[]>([]);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function onDocClick(event: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (!open) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void searchIngredients(value)
        .then((res) => setSuggestions(res))
        .catch(() => setSuggestions([]));
    }, 250);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [value, open]);

  return (
    <div className="relative" ref={boxRef}>
      <input
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, suggestions.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, -1));
          } else if (e.key === 'Enter' && open && active >= 0) {
            e.preventDefault();
            onSelect(suggestions[active]);
            setOpen(false);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        placeholder="e.g. potato, rice, ghee…"
        aria-label="Ingredient"
        aria-invalid={error ? true : undefined}
        className={`h-11 w-full rounded-xl border bg-card px-4 text-base text-ink-deep outline-none transition-shadow placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green ${
          error ? 'border-terracotta' : 'border-forest/10'
        }`}
      />
      {open && suggestions.length > 0 && (
        <ul className="absolute left-0 top-12 z-30 max-h-52 w-full overflow-auto rounded-xl border border-forest/10 bg-card shadow-soft">
          {suggestions.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                onMouseEnter={() => setActive(i)}
                onClick={() => {
                  onSelect(s);
                  setOpen(false);
                }}
                className={`flex w-full cursor-pointer items-center gap-2 px-4 py-2.5 text-left text-sm ${
                  i === active ? 'bg-tint' : 'bg-card'
                } hover:bg-tint`}
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${s.isVeg ? 'bg-veg' : 'bg-terracotta'}`}
                  aria-hidden
                />
                <span className="truncate text-ink-deep">{s.name}</span>
                {s.isStaple && (
                  <span className="ml-auto text-[10px] font-semibold uppercase tracking-wide text-muted-grey">
                    staple
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="mt-1.5 text-sm text-terracotta" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

interface RecipeFormProps {
  /** Existing recipe when editing; undefined for create. */
  initial?: RecipeDetail;
}

export function RecipeForm({ initial }: RecipeFormProps) {
  const navigate = useNavigate();
  const isEdit = !!initial;
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(initial?.coverImageUrl ?? null);
  const fileRef = useRef<HTMLInputElement>(null);

  const catalogQuery = useQuery({ queryKey: ['catalog'], queryFn: fetchCatalog });

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RecipeFormValues>({
    // z.coerce widens input types; the form only ever deals in output values.
    resolver: zodResolver(recipeSchema) as Resolver<RecipeFormValues>,
    defaultValues: {
      title: initial?.title ?? '',
      description: initial?.description ?? '',
      prepTimeMin: initial?.prepTimeMin ?? 10,
      cookTimeMin: initial?.cookTimeMin ?? 20,
      servings: initial?.servings ?? 2,
      categoryId: initial?.category ? catalogIdOf('category', initial, catalogQuery.data) : '',
      cuisineId: initial?.cuisine ? catalogIdOf('cuisine', initial, catalogQuery.data) : '',
      visibility: initial?.visibility ?? 'PUBLIC',
      isVeg: initial?.isVeg ?? true,
      ingredients: initial
        ? initial.ingredients.map((row) => ({
            ingredientId: row.ingredientId,
            name: row.name,
            quantity: row.quantity,
            unit: row.unit as (typeof UNITS)[number],
            isOptional: row.isOptional,
          }))
        : [{ ...emptyIngredient }],
      instructions: initial
        ? initial.instructions.map((step) => ({ text: step.text }))
        : [{ text: '' }],
    },
  });

  useEffect(() => {
    if (initial && catalogQuery.data) {
      reset((prev) => ({
        ...prev,
        categoryId: catalogIdOf('category', initial, catalogQuery.data),
        cuisineId: catalogIdOf('cuisine', initial, catalogQuery.data),
      }));
    }
    // Re-resolve ids once the catalog arrives for an edit form.
  }, [catalogQuery.data, initial, reset]);

  const {
    fields: ingredientFields,
    append: appendIngredient,
    remove: removeIngredient,
  } = useFieldArray({ control, name: 'ingredients' });

  const {
    fields: stepFields,
    append: appendStep,
    remove: removeStep,
  } = useFieldArray({ control, name: 'instructions' });

  const submit = useMutation({
    mutationFn: async (values: RecipeFormValues) => {
      const payload = {
        title: values.title,
        description: values.description,
        prepTimeMin: values.prepTimeMin,
        cookTimeMin: values.cookTimeMin,
        servings: values.servings,
        categoryId: values.categoryId,
        cuisineId: values.cuisineId,
        visibility: values.visibility,
        isVeg: values.isVeg,
        ingredients: values.ingredients.map((row) => ({
          ...(row.ingredientId ? { ingredientId: row.ingredientId } : {}),
          name: row.name,
          quantity: row.quantity,
          unit: row.unit,
          isOptional: row.isOptional,
        })),
        instructions: values.instructions.map((step) => ({ text: step.text })),
      };

      const res = isEdit
        ? await api.patch<RecipeDetail>(`/recipes/${initial!.id}`, payload)
        : await api.post<RecipeDetail>('/recipes', payload);
      const saved = res.data;

      if (coverFile) {
        const form = new FormData();
        form.append('file', coverFile);
        await api.post(`/recipes/${saved.id}/cover`, form);
      }
      return saved;
    },
    onSuccess: (saved) => navigate(`/recipes/${saved.slug}`, { replace: true }),
  });

  function onCoverChange(file: File | null) {
    setCoverFile(file);
    if (coverPreview && coverPreview.startsWith('blob:')) URL.revokeObjectURL(coverPreview);
    setCoverPreview(file ? URL.createObjectURL(file) : initial?.coverImageUrl ?? null);
  }

  const categories = catalogQuery.data?.categories ?? [];
  const cuisines = catalogQuery.data?.cuisines ?? [];
  const selectClass =
    'mt-1.5 h-11 w-full rounded-xl border border-forest/10 bg-card px-4 text-base text-ink-deep outline-none focus:ring-2 focus:ring-accent-green';

  const formError = submit.error ? getErrorMessage(submit.error) : null;

  if (catalogQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-64 w-full rounded-panel" />
        <Skeleton className="h-96 w-full rounded-panel" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit((v) => submit.mutate(v))} noValidate className="space-y-6">
      {formError && (
        <p role="alert" className="rounded-xl bg-terracotta/10 px-4 py-3 text-sm text-terracotta">
          {formError}
        </p>
      )}

      {/* Cover dropzone */}
      <div className="rounded-panel border border-forest/10 bg-card p-6">
        <p className="text-sm font-semibold text-ink-deep">Cover photo</p>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            if (file) onCoverChange(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="mt-3 flex min-h-44 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-forest/10 bg-cream/50 p-6 text-center transition-colors hover:border-forest-deep hover:bg-tint/40"
        >
          {coverPreview ? (
            <img src={coverPreview} alt="Cover preview" className="max-h-56 rounded-lg object-cover" />
          ) : (
            <>
              <ImagePlus className="h-8 w-8 text-muted-grey" aria-hidden />
              <span className="text-sm font-semibold text-ink-deep">Click to upload a cover</span>
              <span className="text-xs text-muted-grey">JPEG, PNG or WebP · max 5 MB</span>
            </>
          )}
          {coverPreview && <span className="text-xs font-semibold text-forest-deep">Change photo</span>}
        </button>
        {coverFile && (
          <p className="mt-2 flex items-center gap-1 text-xs text-veg">
            <Check className="h-3.5 w-3.5" aria-hidden /> {coverFile.name} ready to upload
          </p>
        )}
      </div>

      {/* Basics */}
      <div className="rounded-panel border border-forest/10 bg-card p-6">
        <p className="text-sm font-semibold text-ink-deep">Basics</p>
        <div className="mt-4 space-y-4">
          <TextField
            label="Title"
            placeholder="e.g. Weeknight Veg Pulao"
            error={errors.title?.message}
            {...register('title')}
          />
          <div>
            <label htmlFor="description" className="block text-sm font-semibold text-ink-deep">
              Description
            </label>
            <textarea
              id="description"
              rows={3}
              placeholder="What makes this dish special?"
              aria-invalid={errors.description ? true : undefined}
              className={`mt-1.5 w-full rounded-xl border bg-card px-4 py-3 text-base text-ink-deep outline-none transition-shadow placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green ${
                errors.description ? 'border-terracotta' : 'border-forest/10'
              }`}
              {...register('description')}
            />
            {errors.description && (
              <p className="mt-1.5 text-sm text-terracotta" role="alert">
                {errors.description.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <TextField
              label="Prep (min)"
              type="number"
              inputMode="numeric"
              error={errors.prepTimeMin?.message}
              {...register('prepTimeMin')}
            />
            <TextField
              label="Cook (min)"
              type="number"
              inputMode="numeric"
              error={errors.cookTimeMin?.message}
              {...register('cookTimeMin')}
            />
            <TextField
              label="Servings"
              type="number"
              inputMode="numeric"
              error={errors.servings?.message}
              {...register('servings')}
            />
            <div>
              <span className="block text-sm font-semibold text-ink-deep">Diet</span>
              <label className="mt-1.5 flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-forest/10 bg-card px-4 text-sm text-ink-deep">
                <input type="checkbox" className="h-4 w-4 accent-forest-deep" {...register('isVeg')} />
                Vegetarian
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="categoryId" className="block text-sm font-semibold text-ink-deep">
                Category
              </label>
              <select
                id="categoryId"
                className={selectClass}
                aria-invalid={errors.categoryId ? true : undefined}
                {...register('categoryId')}
              >
                <option value="">Select…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {errors.categoryId && (
                <p className="mt-1.5 text-sm text-terracotta" role="alert">
                  {errors.categoryId.message}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="cuisineId" className="block text-sm font-semibold text-ink-deep">
                Cuisine
              </label>
              <select
                id="cuisineId"
                className={selectClass}
                aria-invalid={errors.cuisineId ? true : undefined}
                {...register('cuisineId')}
              >
                <option value="">Select…</option>
                {cuisines.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {errors.cuisineId && (
                <p className="mt-1.5 text-sm text-terracotta" role="alert">
                  {errors.cuisineId.message}
                </p>
              )}
            </div>
          </div>

          <fieldset>
            <legend className="text-sm font-semibold text-ink-deep">Visibility</legend>
            <div className="mt-2 flex gap-4">
              {(
                [
                  { value: 'PUBLIC', label: 'Public', hint: 'Anyone can find it' },
                  { value: 'PRIVATE', label: 'Private', hint: 'Only you' },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.value}
                  className={`flex flex-1 cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                    watch('visibility') === opt.value
                      ? 'border-forest-deep bg-tint/50 ring-1 ring-forest-deep'
                      : 'border-forest/10 bg-card'
                  }`}
                >
                  <input
                    type="radio"
                    value={opt.value}
                    className="mt-1 accent-forest-deep"
                    {...register('visibility')}
                  />
                  <span>
                    <span className="block text-sm font-semibold text-ink-deep">{opt.label}</span>
                    <span className="block text-xs text-muted-grey">{opt.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </div>

      {/* Ingredients */}
      <div className="rounded-panel border border-forest/10 bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-ink-deep">Ingredients</p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => appendIngredient({ ...emptyIngredient })}
          >
            <Plus className="h-4 w-4" aria-hidden /> Add ingredient
          </Button>
        </div>
        {errors.ingredients?.root && (
          <p className="mt-2 text-sm text-terracotta" role="alert">
            {errors.ingredients.root.message}
          </p>
        )}
        <div className="mt-4 space-y-3">
          {ingredientFields.map((field, index) => (
            <div
              key={field.id}
              className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-2 sm:grid-cols-[minmax(0,1fr)_88px_110px_auto_auto]"
            >
              <div className="col-span-full min-w-0 sm:col-span-1">
                <IngredientCombobox
                  value={watch(`ingredients.${index}.name`) ?? ''}
                  onChange={(name) => {
                    // Typing invalidates a previous catalog selection.
                    setValue(`ingredients.${index}.ingredientId`, '', { shouldDirty: true });
                    setValue(`ingredients.${index}.name`, name, { shouldDirty: true });
                  }}
                  onSelect={(s) => {
                    setValue(`ingredients.${index}.ingredientId`, s.id, { shouldDirty: true });
                    setValue(`ingredients.${index}.name`, s.name, { shouldDirty: true });
                  }}
                  error={errors.ingredients?.[index]?.name?.message}
                />
              </div>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="Qty"
                aria-label="Quantity"
                aria-invalid={errors.ingredients?.[index]?.quantity ? true : undefined}
                className={`h-11 w-full min-w-0 rounded-xl border bg-card px-3 text-base text-ink-deep outline-none focus:ring-2 focus:ring-accent-green ${
                  errors.ingredients?.[index]?.quantity ? 'border-terracotta' : 'border-forest/10'
                }`}
                {...register(`ingredients.${index}.quantity`, { valueAsNumber: true })}
              />
              <select
                aria-label="Unit"
                className="h-11 w-24 min-w-0 rounded-xl border border-forest/10 bg-card px-3 text-base text-ink-deep outline-none focus:ring-2 focus:ring-accent-green sm:w-full"
                {...register(`ingredients.${index}.unit`)}
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label="Remove ingredient"
                onClick={() => removeIngredient(index)}
                disabled={ingredientFields.length === 1}
                className="mt-1 cursor-pointer rounded-lg p-2.5 text-muted-grey hover:bg-tint hover:text-terracotta disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
              <span className="hidden sm:block" />
              {errors.ingredients?.[index]?.quantity && (
                <p
                  className="col-span-full text-sm text-terracotta"
                  role="alert"
                >
                  {errors.ingredients[index]?.quantity?.message}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Instructions */}
      <div className="rounded-panel border border-forest/10 bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-ink-deep">Instructions</p>
          <Button type="button" variant="ghost" size="sm" onClick={() => appendStep({ text: '' })}>
            <Plus className="h-4 w-4" aria-hidden /> Add step
          </Button>
        </div>
        <div className="mt-4 space-y-3">
          {stepFields.map((field, index) => (
            <div key={field.id} className="flex items-start gap-3">
              <span className="mt-3 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest text-sm font-semibold text-cream">
                {index + 1}
              </span>
              <textarea
                rows={2}
                placeholder={`Step ${index + 1}…`}
                aria-label={`Step ${index + 1}`}
                className={`min-h-16 w-full rounded-xl border bg-card px-4 py-3 text-base text-ink-deep outline-none transition-shadow placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green ${
                  errors.instructions?.[index]?.text ? 'border-terracotta' : 'border-forest/10'
                }`}
                {...register(`instructions.${index}.text`)}
              />
              <button
                type="button"
                aria-label="Remove step"
                onClick={() => removeStep(index)}
                disabled={stepFields.length === 1}
                className="mt-2 cursor-pointer rounded-lg p-2.5 text-muted-grey hover:bg-tint hover:text-terracotta disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
          ))}
        </div>
        {errors.instructions?.[0]?.text && stepFields.length > 0 && (
          <p className="mt-2 text-sm text-terracotta" role="alert">
            {errors.instructions[0].text.message}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" loading={isSubmitting || submit.isPending}>
          {isEdit ? 'Save changes' : 'Publish recipe'}
        </Button>
        <Button type="button" variant="ghost" size="lg" onClick={() => navigate(-1)}>
          <X className="h-4 w-4" aria-hidden /> Cancel
        </Button>
      </div>
    </form>
  );
}

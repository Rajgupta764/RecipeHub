#!/usr/bin/env node
/**
 * RecipeHub seed — categories, cuisines, ≥150 ingredients + aliases,
 * demo users and demo recipes (ROADMAP 3.2, SCHEMA §9).
 *
 * Idempotent (ON CONFLICT DO NOTHING / seed-prefixed deletes).
 * Run against an empty catalog:  pnpm --filter api prisma:seed
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PasswordHasher } from '@nestjs/authentication';
import { breakfastRecipes } from './seed-data/breakfast.ts';
import { lunchRecipes } from './seed-data/lunch.ts';
import { dinnerRecipes } from './seed-data/dinner.ts';
import { aggregateIngredients, scaleQuantity } from '../src/grocery/unit-merge.ts';

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const norm = (name) => name.toLowerCase().trim().replace(/\s+/g, ' ');
const ingId = (name) => `ing_${norm(name).replace(/[^a-z0-9]+/g, '_')}`;
const bool = (v) => (v ? 'TRUE' : 'FALSE');

// --- lookup tables ---------------------------------------------------------
// [name, imageUrl] — images reuse seed recipe covers (Unsplash)
const categories = [
  ['Breakfast', 'https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=800&q=60'],
  ['Lunch', 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=800&q=60'],
  ['Dinner', 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=60'],
  ['Dessert', 'https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=800&q=60'],
  ['Snack', 'https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=800&q=60'],
  ['Beverage', 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=60'],
];
const cuisines = [
  'Indian', 'Chinese', 'Italian', 'Mexican', 'Continental',
  'South Indian', 'North Indian', 'Asian', 'American', 'Other',
];

// [name, category, isVeg, isStaple, aliases...]
const ingredients = [
  // vegetables
  ['Potato', 'vegetable', 1, 0, ['aloo', 'potatoes']],
  ['Onion', 'vegetable', 1, 0, ['onions', 'pyaz', 'pyaaz']],
  ['Tomato', 'vegetable', 1, 0, ['tomatoes', 'tamatar']],
  ['Garlic', 'vegetable', 1, 0, ['garlic cloves', 'lehsun']],
  ['Ginger', 'vegetable', 1, 0, ['adrak']],
  ['Carrot', 'vegetable', 1, 0, ['gajar', 'carrots']],
  ['Cabbage', 'vegetable', 1, 0, ['patta gobhi']],
  ['Cauliflower', 'vegetable', 1, 0, ['phool gobhi', 'gobi', 'gobhi']],
  ['Broccoli', 'vegetable', 1, 0, []],
  ['Spinach', 'vegetable', 1, 0, ['palak']],
  ['Pumpkin', 'vegetable', 1, 0, ['kaddu']],
  ['Cucumber', 'vegetable', 1, 0, ['kheera']],
  ['Capsicum', 'vegetable', 1, 0, ['bell pepper', 'shimla mirch']],
  ['Green Chilli', 'spice', 1, 0, ['hari mirch', 'green chili', 'hari mirchi']],
  ['Eggplant', 'vegetable', 1, 0, ['brinjal', 'baingan', 'aubergine']],
  ['Okra', 'vegetable', 1, 0, ['bhindi', 'lady finger']],
  ['Radish', 'vegetable', 1, 0, ['mooli']],
  ['Beetroot', 'vegetable', 1, 0, ['beet']],
  ['Sweet Potato', 'vegetable', 1, 0, ['shakarkandi']],
  ['Green Peas', 'vegetable', 1, 0, ['matar', 'peas']],
  ['Sweet Corn', 'vegetable', 1, 0, ['corn']],
  ['Mushroom', 'vegetable', 1, 0, []],
  ['Celery', 'vegetable', 1, 0, []],
  ['Lettuce', 'vegetable', 1, 0, []],
  ['Zucchini', 'vegetable', 1, 0, ['courgette']],
  ['Asparagus', 'vegetable', 1, 0, []],
  ['Leek', 'vegetable', 1, 0, []],
  ['Spring Onion', 'vegetable', 1, 0, ['scallion', 'green onion']],
  ['Turnip', 'vegetable', 1, 0, ['shalgam']],
  ['Ridge Gourd', 'vegetable', 1, 0, ['turai']],
  ['Bottle Gourd', 'vegetable', 1, 0, ['lauki', 'doodhi']],
  ['Bitter Gourd', 'vegetable', 1, 0, ['karela']],
  ['Drumstick', 'vegetable', 1, 0, ['sahjan']],
  ['Colocasia', 'vegetable', 1, 0, ['arbi', 'taro']],
  ['Yam', 'vegetable', 1, 0, ['suran']],
  ['Olives', 'vegetable', 1, 0, []],
  // fruits
  ['Lemon', 'fruit', 1, 0, ['lemon juice']],
  ['Lime', 'fruit', 1, 0, []],
  ['Mango', 'fruit', 1, 0, ['aam']],
  ['Banana', 'fruit', 1, 0, ['kela']],
  ['Apple', 'fruit', 1, 0, ['seb']],
  ['Orange', 'fruit', 1, 0, []],
  ['Strawberry', 'fruit', 1, 0, []],
  ['Pineapple', 'fruit', 1, 0, ['ananas']],
  ['Grapes', 'fruit', 1, 0, ['angoor']],
  ['Pomegranate', 'fruit', 1, 0, ['anar']],
  ['Coconut', 'fruit', 1, 0, ['nariyal', 'fresh coconut']],
  ['Avocado', 'fruit', 1, 0, []],
  ['Papaya', 'fruit', 1, 0, ['papita']],
  ['Guava', 'fruit', 1, 0, ['amrood']],
  ['Cherry', 'fruit', 1, 0, []],
  ['Blueberry', 'fruit', 1, 0, []],
  ['Peach', 'fruit', 1, 0, []],
  ['Pear', 'fruit', 1, 0, []],
  ['Watermelon', 'fruit', 1, 0, ['tarbooj']],
  ['Raisin', 'fruit', 1, 0, ['kishmish']],
  ['Dates', 'fruit', 1, 0, ['khajoor']],
  ['Fig', 'fruit', 1, 0, ['anjeer']],
  ['Kiwi', 'fruit', 1, 0, []],
  // grains & flour
  ['Rice', 'grain', 1, 0, ['chawal']],
  ['Basmati Rice', 'grain', 1, 0, ['basmati chawal']],
  ['Whole Wheat Flour', 'grain', 1, 0, ['atta', 'gehun ka atta']],
  ['All Purpose Flour', 'grain', 1, 0, ['maida', 'plain flour']],
  ['Bread', 'grain', 1, 0, ['bread slices']],
  ['Pasta', 'grain', 1, 0, ['penne', 'spaghetti']],
  ['Noodles', 'grain', 1, 0, ['chow mein']],
  ['Oats', 'grain', 1, 0, []],
  ['Barley', 'grain', 1, 0, ['jau']],
  ['Millet', 'grain', 1, 0, ['bajra', 'ragi']],
  ['Semolina', 'grain', 1, 0, ['suji', 'rava', 'sooji']],
  ['Cornmeal', 'grain', 1, 0, ['makki ka atta']],
  ['Quinoa', 'grain', 1, 0, []],
  ['Couscous', 'grain', 1, 0, []],
  ['Tortilla', 'grain', 1, 0, []],
  ['Breadcrumbs', 'grain', 1, 0, []],
  ['Poha', 'grain', 1, 0, ['flattened rice']],
  ['Sago', 'grain', 1, 0, ['sabudana']],
  // pulses & legumes
  ['Chickpeas', 'pulse', 1, 0, ['chana', 'garbanzo beans']],
  ['Kidney Beans', 'pulse', 1, 0, ['rajma']],
  ['Black Beans', 'pulse', 1, 0, []],
  ['Moong Dal', 'pulse', 1, 0, ['mung dal', 'green gram']],
  ['Masoor Dal', 'pulse', 1, 0, ['red lentils']],
  ['Toor Dal', 'pulse', 1, 0, ['arhar dal', 'pigeon peas']],
  ['Urad Dal', 'pulse', 1, 0, ['black gram']],
  ['Lentils', 'pulse', 1, 0, []],
  ['Soybeans', 'pulse', 1, 0, []],
  ['Peanuts', 'pulse', 1, 0, ['moongphali']],
  ['Butter Beans', 'pulse', 1, 0, ['lima beans']],
  ['Tofu', 'pulse', 1, 0, ['bean curd']],
  // dairy
  ['Milk', 'dairy', 1, 0, ['doodh']],
  ['Butter', 'dairy', 1, 0, ['makhan']],
  ['Ghee', 'dairy', 1, 0, ['desi ghee']],
  ['Yogurt', 'dairy', 1, 0, ['curd', 'dahi']],
  ['Fresh Cream', 'dairy', 1, 0, ['heavy cream', 'malai']],
  ['Cheese', 'dairy', 1, 0, []],
  ['Paneer', 'dairy', 1, 0, ['cottage cheese']],
  ['Mozzarella', 'dairy', 1, 0, []],
  ['Cheddar', 'dairy', 1, 0, []],
  ['Condensed Milk', 'dairy', 1, 0, []],
  ['Buttermilk', 'dairy', 1, 0, ['chaas', 'lassi']],
  // meat, fish, egg
  ['Chicken', 'meat', 0, 0, ['chicken pieces', 'murgh', 'chicken curry cut']],
  ['Chicken Breast', 'meat', 0, 0, []],
  ['Mutton', 'meat', 0, 0, ['goat meat', 'mutton curry cut']],
  ['Lamb', 'meat', 0, 0, []],
  ['Beef', 'meat', 0, 0, []],
  ['Pork', 'meat', 0, 0, []],
  ['Prawns', 'meat', 0, 0, ['shrimp']],
  ['Fish', 'meat', 0, 0, ['machli', 'machhli']],
  ['Salmon', 'meat', 0, 0, []],
  ['Tuna', 'meat', 0, 0, []],
  ['Egg', 'meat', 0, 0, ['eggs', 'anda']],
  ['Sausage', 'meat', 0, 0, []],
  ['Bacon', 'meat', 0, 0, []],
  ['Minced Meat', 'meat', 0, 0, ['keema', 'ground meat']],
  // spices
  ['Salt', 'spice', 1, 1, ['namak']],
  ['Black Pepper', 'spice', 1, 0, ['kali mirch']],
  ['Red Chilli Powder', 'spice', 1, 0, ['lal mirch powder', 'chili powder', 'lal mirch']],
  ['Turmeric', 'spice', 1, 0, ['haldi']],
  ['Cumin', 'spice', 1, 0, ['jeera', 'cumin seeds']],
  ['Coriander Powder', 'spice', 1, 0, ['dhania powder', 'dhaniya']],
  ['Garam Masala', 'spice', 1, 0, []],
  ['Paprika', 'spice', 1, 0, []],
  ['Cinnamon', 'spice', 1, 0, ['dalchini']],
  ['Clove', 'spice', 1, 0, ['laung']],
  ['Cardamom', 'spice', 1, 0, ['elaichi', 'green cardamom']],
  ['Bay Leaf', 'spice', 1, 0, ['tej patta']],
  ['Mustard Seeds', 'spice', 1, 0, ['rai']],
  ['Fennel Seeds', 'spice', 1, 0, ['saunf']],
  ['Oregano', 'spice', 1, 0, []],
  ['Thyme', 'spice', 1, 0, []],
  ['Rosemary', 'spice', 1, 0, []],
  ['Basil', 'spice', 1, 0, ['tulsi']],
  ['Parsley', 'spice', 1, 0, []],
  ['Chilli Flakes', 'spice', 1, 0, ['red pepper flakes']],
  ['Nutmeg', 'spice', 1, 0, ['jaiphal']],
  ['Saffron', 'spice', 1, 0, ['kesar']],
  ['Curry Leaves', 'spice', 1, 0, ['kadi patta']],
  ['Asafoetida', 'spice', 1, 0, ['hing']],
  ['Dry Mango Powder', 'spice', 1, 0, ['amchur']],
  ['Chaat Masala', 'spice', 1, 0, []],
  ['Black Salt', 'spice', 1, 0, ['kala namak']],
  ['Star Anise', 'spice', 1, 0, ['chakri phool']],
  ['Sage', 'spice', 1, 0, []],
  ['Mint', 'spice', 1, 0, ['pudina', 'mint leaves']],
  ['Dill', 'spice', 1, 0, []],
  // sweeteners
  ['Sugar', 'sweetener', 1, 1, ['cheeni']],
  ['Brown Sugar', 'sweetener', 1, 0, []],
  ['Honey', 'sweetener', 1, 0, ['shahad']],
  ['Jaggery', 'sweetener', 1, 0, ['gur']],
  ['Maple Syrup', 'sweetener', 1, 0, []],
  ['Powdered Sugar', 'sweetener', 1, 0, ['icing sugar']],
  // oils & liquids
  ['Oil', 'oil', 1, 1, ['tel', 'cooking oil']],
  ['Vegetable Oil', 'oil', 1, 0, []],
  ['Olive Oil', 'oil', 1, 0, []],
  ['Mustard Oil', 'oil', 1, 0, []],
  ['Sesame Oil', 'oil', 1, 0, []],
  ['Coconut Oil', 'oil', 1, 0, []],
  ['Water', 'liquid', 1, 1, ['pani']],
  ['Ice', 'liquid', 1, 0, ['ice cubes']],
  ['Vegetable Stock', 'liquid', 1, 0, []],
  ['Chicken Stock', 'liquid', 0, 0, ['chicken broth']],
  ['Coconut Milk', 'liquid', 1, 0, []],
  ['Soy Sauce', 'liquid', 1, 0, []],
  ['Vinegar', 'liquid', 1, 0, ['sirka']],
  ['Tomato Ketchup', 'condiment', 1, 0, ['ketchup']],
  ['Mayonnaise', 'condiment', 1, 0, ['mayo']],
  // nuts & seeds
  ['Almond', 'nut', 1, 0, ['badam', 'almonds']],
  ['Cashew', 'nut', 1, 0, ['kaju', 'cashews']],
  ['Walnut', 'nut', 1, 0, ['akhrot']],
  ['Pistachio', 'nut', 1, 0, ['pista']],
  ['Peanut Butter', 'nut', 1, 0, []],
  ['Sesame Seeds', 'seed', 1, 0, ['til']],
  ['Chia Seeds', 'seed', 1, 0, []],
  ['Flax Seeds', 'seed', 1, 0, ['alsi']],
  ['Sunflower Seeds', 'seed', 1, 0, []],
  ['Pumpkin Seeds', 'seed', 1, 0, []],
  // baking
  ['Baking Powder', 'baking', 1, 0, []],
  ['Baking Soda', 'baking', 1, 0, ['sodium bicarbonate']],
  ['Yeast', 'baking', 1, 0, []],
  ['Vanilla Extract', 'baking', 1, 0, ['vanilla essence']],
  ['Cocoa Powder', 'baking', 1, 0, []],
  ['Chocolate', 'baking', 1, 0, ['chocolate chips', 'dark chocolate']],
  ['Cornstarch', 'baking', 1, 0, ['corn flour']],
  // south indian staples
  ['Tamarind', 'fruit', 1, 0, ['imli', 'tamarind pulp']],
  ['Sambar Powder', 'spice', 1, 0, ['sambar masala', 'sambhar powder']],
  // regional indian pantry additions (typed recipe sets)
  ['Green Beans', 'vegetable', 1, 0, ['french beans', 'beans', 'phali']],
  ['Cluster Beans', 'vegetable', 1, 0, ['gavar', 'guar', 'cluster bean']],
  ['Raw Banana', 'vegetable', 1, 0, ['kacha kela', 'plantain', 'green banana']],
  ['Mustard Greens', 'vegetable', 1, 0, ['sarson', 'sarson ka saag', 'mustard leaves']],
  ['Fenugreek Leaves', 'vegetable', 1, 0, ['methi', 'methi leaves']],
  ['Coriander Leaves', 'vegetable', 1, 0, ['dhania patta', 'hara dhania', 'cilantro', 'fresh coriander']],
  ['Dried Ker', 'vegetable', 1, 0, ['ker', 'caper berries']],
  ['Dried Sangri', 'vegetable', 1, 0, ['sangri', 'khejri beans']],
  ['Sprouts', 'pulse', 1, 0, ['moong sprouts', 'bean sprouts', 'ankurit']],
  ['Whole Moong', 'pulse', 1, 0, ['sabut moong', 'whole green gram', 'mung beans']],
  ['Chana Dal', 'pulse', 1, 0, ['bengal gram', 'split chickpeas']],
  ['Black Chickpeas', 'pulse', 1, 0, ['kala chana', 'black chana']],
  ['Soya Chaap', 'pulse', 1, 0, ['chaap', 'soy chaap']],
  ['Gram Flour', 'grain', 1, 0, ['besan', 'chickpea flour']],
  ['Rice Flour', 'grain', 1, 0, ['chawal ka atta', 'rice atta']],
  ['Broken Wheat', 'grain', 1, 0, ['dalia', 'lapsi', 'bulgur']],
  ['Pav', 'grain', 1, 0, ['bread rolls', 'pav buns', 'ladi pav']],
  ['Khoya', 'dairy', 1, 0, ['mawa', 'khoa']],
  ['Farsan', 'condiment', 1, 0, ['sev', 'namkeen']],
  ['Coriander Seeds', 'spice', 1, 0, ['dhania', 'sabut dhania', 'whole coriander']],
  ['Dry Red Chilli', 'spice', 1, 0, ['sookhi lal mirch', 'dried red chillies']],
  ['Kasuri Methi', 'spice', 1, 0, ['dried fenugreek leaves']],
  ['Fenugreek Seeds', 'spice', 1, 0, ['methi dana', 'methi seeds']],
  ['Nigella Seeds', 'spice', 1, 0, ['kalonji', 'onion seeds']],
  ['Poppy Seeds', 'spice', 1, 0, ['khus khus', 'posto']],
  ['Black Cardamom', 'spice', 1, 0, ['badi elaichi', 'motu elaichi']],
];

// --- demo recipes ----------------------------------------------------------
const stapleByName = new Map(ingredients.map(([name, , , isStaple]) => [name, isStaple]));
const legacyRecipes = [
  {
    id: 'seed_recipe_1', user: 'demo_chef', title: 'Veg Pulao', slug: 'veg-pulao-a3f2',
    category: 'Lunch', cuisine: 'Indian', isVeg: 1, prep: 15, cook: 25, servings: 4,
    cover: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=800&q=60',
    description: 'Fragrant basmati rice tossed with garden vegetables and whole spices — a one-pot meal that never disappoints.',
    ingredients: [
      ['Basmati Rice', 1.5, 'cup', 0], ['Potato', 1, 'piece', 0], ['Carrot', 2, 'piece', 0],
      ['Green Peas', 0.5, 'cup', 0], ['Onion', 1, 'piece', 0], ['Cumin', 1, 'tsp', 0],
      ['Bay Leaf', 2, 'piece', 0], ['Ghee', 2, 'tbsp', 0], ['Salt', 1, 'tsp', 0],
    ],
    steps: [
      'Rinse the basmati rice until the water runs clear, then soak for 15 minutes and drain.',
      'Heat ghee in a heavy pot, add cumin and bay leaf, then sauté sliced onions until golden.',
      'Add chopped vegetables, salt and a splash of water; cook for 3–4 minutes.',
      'Fold in the drained rice, add 3 cups of water, bring to a boil, then cover and simmer for 15 minutes.',
      'Rest off the heat for 5 minutes, fluff with a fork and serve hot with raita.',
    ],
  },
  {
    id: 'seed_recipe_2', user: 'demo_chef', title: 'Paneer Butter Masala', slug: 'paneer-butter-masala-b7c1',
    category: 'Dinner', cuisine: 'North Indian', isVeg: 1, prep: 20, cook: 30, servings: 4,
    cover: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=60',
    description: 'Soft paneer cubes simmered in a silky tomato-cashew gravy finished with butter and cream.',
    ingredients: [
      ['Paneer', 250, 'g', 0], ['Tomato', 4, 'piece', 0], ['Onion', 1, 'piece', 0],
      ['Cashew', 10, 'piece', 0], ['Fresh Cream', 3, 'tbsp', 0], ['Butter', 2, 'tbsp', 0],
      ['Ginger', 1, 'piece', 0], ['Garlic', 4, 'piece', 0], ['Garam Masala', 1, 'tsp', 0],
      ['Turmeric', 0.5, 'tsp', 0], ['Red Chilli Powder', 1, 'tsp', 0], ['Salt', 1, 'tsp', 0],
      ['Sugar', 1, 'tsp', 1],
    ],
    steps: [
      'Simmer tomatoes, onion, ginger, garlic and cashews until soft, then blend into a smooth purée.',
      'Melt butter in a pan, pour in the purée and cook on medium until it thickens and the butter separates.',
      'Stir in turmeric, chilli powder, garam masala and salt; simmer for 5 minutes.',
      'Add cubed paneer and simmer gently for 4 minutes so the cubes stay soft.',
      'Finish with fresh cream and a knob of butter; serve with naan or jeera rice.',
    ],
  },
  {
    id: 'seed_recipe_3', user: 'demo_baker', title: 'Chocolate Chip Cookies', slug: 'chocolate-chip-cookies-e9d4',
    category: 'Dessert', cuisine: 'American', isVeg: 1, prep: 15, cook: 12, servings: 18,
    cover: 'https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=800&q=60',
    description: 'Chewy-centred, crisp-edged cookies loaded with melty chocolate chips — the classic, done right.',
    ingredients: [
      ['All Purpose Flour', 2.25, 'cup', 0], ['Butter', 1, 'cup', 0], ['Brown Sugar', 0.75, 'cup', 0],
      ['Sugar', 0.75, 'cup', 0], ['Egg', 2, 'piece', 0], ['Vanilla Extract', 1, 'tsp', 0],
      ['Chocolate', 1.5, 'cup', 0], ['Baking Soda', 1, 'tsp', 0], ['Salt', 1, 'tsp', 0],
      ['Baking Powder', 0.5, 'tsp', 1],
    ],
    steps: [
      'Cream softened butter with both sugars until light and fluffy, about 3 minutes.',
      'Beat in the eggs one at a time, then the vanilla extract.',
      'Whisk flour, baking soda and salt separately, then fold into the wet mixture.',
      'Fold in the chocolate chips and chill the dough for 20 minutes.',
      'Scoop onto a lined tray and bake at 180°C for 11–12 minutes until the edges are golden.',
    ],
  },
  {
    id: 'seed_recipe_4', user: 'demo_chef', title: 'Masala Omelette', slug: 'masala-omelette-c5f8',
    category: 'Breakfast', cuisine: 'Indian', isVeg: 0, prep: 5, cook: 8, servings: 2,
    cover: 'https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=800&q=60',
    description: 'Fluffy eggs whisked with onion, chilli and coriander — a spicy start to any morning.',
    ingredients: [
      ['Egg', 4, 'piece', 0], ['Onion', 0.5, 'piece', 0], ['Green Chilli', 1, 'piece', 0],
      ['Tomato', 0.5, 'piece', 0], ['Mint', 2, 'tbsp', 0], ['Salt', 0.5, 'tsp', 0],
      ['Black Pepper', 0.25, 'tsp', 0], ['Oil', 1, 'tbsp', 0],
    ],
    steps: [
      'Whisk the eggs vigorously with salt and pepper until frothy.',
      'Fold in finely chopped onion, tomato, green chilli and mint.',
      'Heat oil in a non-stick pan over medium heat and pour in the egg mixture.',
      'Cook until the base sets, flip carefully, cook 1 minute more, then slide onto a plate.',
    ],
  },
  {
    id: 'seed_recipe_5', user: 'demo_baker', title: 'Margherita Pizza', slug: 'margherita-pizza-4a19',
    category: 'Dinner', cuisine: 'Italian', isVeg: 1, prep: 90, cook: 15, servings: 2,
    cover: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=800&q=60',
    description: 'Blistered crust, San Marzano tomato sauce, milky mozzarella and fresh basil — simplicity at its best.',
    ingredients: [
      ['All Purpose Flour', 2, 'cup', 0], ['Yeast', 1, 'tsp', 0], ['Salt', 1, 'tsp', 0],
      ['Olive Oil', 1, 'tbsp', 0], ['Water', 0.75, 'cup', 0], ['Tomato', 3, 'piece', 0],
      ['Mozzarella', 200, 'g', 0], ['Basil', 8, 'piece', 0], ['Sugar', 0.5, 'tsp', 1],
    ],
    steps: [
      'Mix flour, yeast, salt, oil and warm water; knead 10 minutes until smooth, then prove for 1 hour.',
      'Crush tomatoes with salt and a pinch of sugar for a quick sauce.',
      'Stretch the dough into a thin round, spread the sauce and tear over mozzarella.',
      'Bake at the highest heat (250°C) for 12–15 minutes until the crust blisters.',
      'Top with fresh basil leaves and a drizzle of olive oil before serving.',
    ],
  },
  {
    id: 'seed_recipe_6', user: 'demo_baker', title: 'Mango Banana Smoothie', slug: 'mango-banana-smoothie-88be',
    category: 'Beverage', cuisine: 'Other', isVeg: 1, prep: 10, cook: 0, servings: 2,
    cover: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=60',
    description: 'Creamy mango and banana blitzed with milk and a spoon of honey — sunshine in a glass.',
    ingredients: [
      ['Mango', 1, 'piece', 0], ['Banana', 1, 'piece', 0], ['Milk', 1.5, 'cup', 0],
      ['Yogurt', 0.5, 'cup', 0], ['Honey', 2, 'tbsp', 0], ['Ice', 4, 'piece', 1],
    ],
    steps: [
      'Peel and chop the mango and banana.',
      'Add fruit, milk, yogurt and honey to a blender.',
      'Blend on high for 45 seconds until completely smooth.',
      'Pour over ice and serve immediately.',
    ],
  },
  {
    id: 'seed_recipe_7', user: 'demo_chef', title: 'Aloo Paratha', slug: 'aloo-paratha-b4k9',
    category: 'Breakfast', cuisine: 'Indian', isVeg: 1, prep: 20, cook: 25, servings: 4,
    cover: 'https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=800&q=60',
    description: 'Stuffed whole-wheat flatbreads with a spiced potato filling — serve hot with butter and curd.',
    ingredients: [
      ['Whole Wheat Flour', 2, 'cup', 0], ['Potato', 3, 'piece', 0], ['Onion', 1, 'piece', 0],
      ['Green Chilli', 1, 'piece', 0], ['Cumin', 1, 'tsp', 0], ['Ginger', 1, 'piece', 0],
      ['Red Chilli Powder', 0.5, 'tsp', 0], ['Salt', 1, 'tsp', 0], ['Ghee', 2, 'tbsp', 0],
    ],
    steps: [
      'Boil, peel and mash the potatoes with chopped onion, green chilli, ginger, cumin and salt.',
      'Knead the wheat flour with water and a pinch of salt into a soft dough; rest 15 minutes.',
      'Stuff golf-ball portions of dough with the potato mixture and roll gently into flat rounds.',
      'Cook on a hot tava, flipping and brushing with ghee until golden brown spots appear.',
      'Serve stacked with butter, curd and pickle.',
    ],
  },
  {
    id: 'seed_recipe_8', user: 'demo_chef', title: 'Jeera Rice', slug: 'jeera-rice-c7m2',
    category: 'Lunch', cuisine: 'Indian', isVeg: 1, prep: 5, cook: 15, servings: 4,
    cover: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?auto=format&fit=crop&w=800&q=60',
    description: 'Fluffy basmati rice tempered with crackling cumin and ghee — the perfect partner for any curry.',
    ingredients: [
      ['Rice', 1, 'cup', 0], ['Cumin', 1, 'tsp', 0], ['Ghee', 1, 'tbsp', 0],
      ['Salt', 1, 'tsp', 0], ['Water', 2, 'cup', 0],
    ],
    steps: [
      'Rinse the rice and soak for 10 minutes, then drain.',
      'Heat ghee, crackle the cumin, add water and salt and bring to a boil.',
      'Stir in the rice, cover and simmer on low for 12 minutes.',
      'Rest 5 minutes and fluff gently before serving.',
    ],
  },
  {
    id: 'seed_recipe_9', user: 'demo_chef', title: 'Tomato Rice', slug: 'tomato-rice-p5n8',
    category: 'Lunch', cuisine: 'South Indian', isVeg: 1, prep: 10, cook: 25, servings: 4,
    cover: 'https://images.unsplash.com/photo-1516684732162-798a0062be99?auto=format&fit=crop&w=800&q=60',
    description: 'Tangy one-pot rice tossed with sautéed tomato, onion and warm spices — a lunchbox favourite.',
    ingredients: [
      ['Rice', 1, 'cup', 0], ['Tomato', 3, 'piece', 0], ['Onion', 1, 'piece', 0],
      ['Green Chilli', 1, 'piece', 0], ['Cumin', 1, 'tsp', 0], ['Turmeric', 0.5, 'tsp', 0],
      ['Salt', 1, 'tsp', 0], ['Oil', 1, 'tbsp', 0],
    ],
    steps: [
      'Cook the rice and spread it on a plate to cool slightly.',
      'Heat oil, crackle cumin, then sauté onion and green chilli until soft.',
      'Add chopped tomato, turmeric and salt; cook until the tomato turns jammy.',
      'Fold in the rice, stir gently and simmer covered for 5 minutes.',
      'Serve warm with curd or papad.',
    ],
  },
  {
    id: 'seed_recipe_10', user: 'demo_chef', title: 'Rajma Masala', slug: 'rajma-masala-w3q6',
    category: 'Dinner', cuisine: 'North Indian', isVeg: 1, prep: 15, cook: 60, servings: 4,
    cover: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=60',
    description: 'Kidney beans simmered in a rich onion-tomato gravy with ginger, garlic and warming spices.',
    ingredients: [
      ['Kidney Beans', 1, 'cup', 0], ['Onion', 1, 'piece', 0], ['Tomato', 3, 'piece', 0],
      ['Ginger', 1, 'piece', 0], ['Garlic', 4, 'piece', 0], ['Cumin', 1, 'tsp', 0],
      ['Turmeric', 0.5, 'tsp', 0], ['Red Chilli Powder', 1, 'tsp', 0],
      ['Garam Masala', 1, 'tsp', 0], ['Salt', 1, 'tsp', 0], ['Oil', 1, 'tbsp', 0],
    ],
    steps: [
      'Soak the kidney beans overnight, then pressure-cook until tender with salt.',
      'Heat oil, crackle cumin, sauté onion until golden, then add ginger-garlic paste.',
      'Add tomato, turmeric and chilli powder; cook until the oil separates.',
      'Add the beans with their liquid, simmer 20 minutes, then finish with garam masala.',
      'Serve with steamed rice or jeera rice.',
    ],
  },
  {
    id: 'seed_recipe_11', user: 'demo_grill', title: 'Tandoori Chicken', slug: 'tandoori-chicken-h5m2',
    category: 'Dinner', cuisine: 'North Indian', isVeg: 0, prep: 20, cook: 40, servings: 4,
    cover: 'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&w=800&q=60',
    description: 'Yogurt-marinated chicken charred at high heat with Kashmiri chilli and warm spices.',
    ingredients: [
      ['Chicken', 500, 'g', 0], ['Yogurt', 0.5, 'cup', 0], ['Lemon', 1, 'piece', 0],
      ['Ginger', 1, 'piece', 0], ['Garlic', 4, 'piece', 0], ['Red Chilli Powder', 1.5, 'tsp', 0],
      ['Turmeric', 0.5, 'tsp', 0], ['Garam Masala', 1, 'tsp', 0], ['Oil', 1, 'tbsp', 0], ['Salt', 1, 'tsp', 0],
    ],
    steps: [
      'Slit the chicken pieces so the marinade reaches the bone.',
      'Whisk yogurt with ginger-garlic paste, chilli, turmeric, garam masala, salt and lemon juice.',
      'Coat the chicken and rest in the fridge for at least 2 hours, overnight is better.',
      'Roast at 230°C for 20 minutes, brush with oil, then grill 15 minutes until charred at the edges.',
      'Rest 5 minutes and serve with onion rings and lemon wedges.',
    ],
  },
  {
    id: 'seed_recipe_12', user: 'demo_grill', title: 'Grilled Veg Skewers', slug: 'grilled-veg-skewers-p4t8',
    category: 'Dinner', cuisine: 'Continental', isVeg: 1, prep: 15, cook: 20, servings: 3,
    cover: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=60',
    description: 'Smoky capsicum, onion and mushroom skewers finished with olive oil, oregano and lemon.',
    ingredients: [
      ['Capsicum', 2, 'piece', 0], ['Onion', 1, 'piece', 0], ['Mushroom', 150, 'g', 0],
      ['Olive Oil', 2, 'tbsp', 0], ['Oregano', 1, 'tsp', 0], ['Lemon', 1, 'piece', 0],
      ['Black Pepper', 0.5, 'tsp', 0], ['Salt', 0.75, 'tsp', 0],
    ],
    steps: [
      'Cut the vegetables into chunks large enough to stay on the skewer.',
      'Toss with olive oil, oregano, pepper and salt.',
      'Thread onto skewers, alternating the vegetables.',
      'Grill on a hot pan or barbecue for 12–15 minutes, turning once, until charred in spots.',
      'Squeeze lemon over the top and serve hot.',
    ],
  },
  {
    id: 'seed_recipe_13', user: 'demo_grill', title: 'Paneer Tikka', slug: 'paneer-tikka-k9w3',
    category: 'Snack', cuisine: 'Indian', isVeg: 1, prep: 20, cook: 20, servings: 3,
    cover: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=800&q=60',
    description: 'Charred paneer and peppers in a spiced yogurt marinade — smoky without a tandoor.',
    ingredients: [
      ['Paneer', 250, 'g', 0], ['Yogurt', 0.5, 'cup', 0], ['Capsicum', 1, 'piece', 0],
      ['Onion', 1, 'piece', 0], ['Lemon', 1, 'piece', 0], ['Red Chilli Powder', 1, 'tsp', 0],
      ['Turmeric', 0.25, 'tsp', 0], ['Garam Masala', 0.75, 'tsp', 0], ['Oil', 1, 'tbsp', 0], ['Salt', 0.75, 'tsp', 0],
    ],
    steps: [
      'Whisk the yogurt with chilli, turmeric, garam masala, salt and lemon juice.',
      'Add paneer cubes and vegetable chunks, coat well, rest 30 minutes.',
      'Thread onto skewers with the peppers and onion.',
      'Grill or air-fry at 200°C for 15 minutes, turning once, until the edges char.',
      'Serve with mint chutney and extra lemon.',
    ],
  },
  // --- punjabi ---
  {
    id: 'seed_recipe_17', user: 'demo_chef', title: 'Chole Bhature', slug: 'chole-bhature-m3k8',
    category: 'Lunch', cuisine: 'North Indian', isVeg: 1, prep: 20, cook: 45, servings: 4,
    cover: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=800&q=60',
    description: 'Fluffy fried bhature with spicy Punjabi chickpea curry — the classic Sunday lunch.',
    ingredients: [
      ['Chickpeas', 1, 'cup', 0], ['All Purpose Flour', 2, 'cup', 0], ['Yogurt', 0.25, 'cup', 0],
      ['Baking Soda', 0.25, 'tsp', 0], ['Onion', 1, 'piece', 0], ['Tomato', 2, 'piece', 0],
      ['Ginger', 1, 'piece', 0], ['Garlic', 3, 'piece', 0], ['Cumin', 1, 'tsp', 0],
      ['Red Chilli Powder', 1, 'tsp', 0], ['Garam Masala', 1, 'tsp', 0], ['Oil', 3, 'tbsp', 0], ['Salt', 1, 'tsp', 0],
    ],
    steps: [
      'Soak the chickpeas overnight, then pressure-cook until tender with salt.',
      'Mix flour with yogurt, baking soda and salt; knead soft and rest 30 minutes.',
      'Brown onion, ginger and garlic; add tomato, chilli and garam masala, then the chickpeas.',
      'Roll the dough into ovals and deep-fry until the bhature balloon and turn golden.',
      'Serve the chole hot with bhature, onion rings and lemon.',
    ],
  },
  {
    id: 'seed_recipe_18', user: 'demo_chef', title: 'Dal Makhani', slug: 'dal-makhani-q7w2',
    category: 'Dinner', cuisine: 'North Indian', isVeg: 1, prep: 15, cook: 70, servings: 4,
    cover: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=60',
    description: 'Black lentils simmered low and slow with butter, cream and a touch of tomato.',
    ingredients: [
      ['Urad Dal', 1, 'cup', 0], ['Kidney Beans', 0.25, 'cup', 0], ['Butter', 3, 'tbsp', 0],
      ['Fresh Cream', 3, 'tbsp', 0], ['Tomato', 2, 'piece', 0], ['Ginger', 1, 'piece', 0],
      ['Garlic', 3, 'piece', 0], ['Red Chilli Powder', 1, 'tsp', 0], ['Garam Masala', 1, 'tsp', 0], ['Salt', 1, 'tsp', 0],
    ],
    steps: [
      'Soak the lentils and kidney beans overnight, then pressure-cook until completely soft.',
      'Blend the tomato with ginger and garlic into a smooth paste.',
      'Cook the paste in butter until it darkens, then stir in the lentils and their liquid.',
      'Simmer on low heat for 45 minutes, stirring often, adding water if it thickens too much.',
      'Finish with cream, a swirl of butter and garam masala; rest 10 minutes before serving.',
    ],
  },
  {
    id: 'seed_recipe_19', user: 'demo_baker', title: 'Butter Chicken', slug: 'butter-chicken-t5r9',
    category: 'Dinner', cuisine: 'North Indian', isVeg: 0, prep: 20, cook: 40, servings: 4,
    cover: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=800&q=60',
    description: 'Charred yogurt-marinated chicken folded into a silky tomato-butter-cream gravy.',
    ingredients: [
      ['Chicken', 500, 'g', 0], ['Yogurt', 0.5, 'cup', 0], ['Tomato', 4, 'piece', 0],
      ['Butter', 3, 'tbsp', 0], ['Fresh Cream', 0.25, 'cup', 0], ['Cashew', 10, 'piece', 0],
      ['Garam Masala', 1, 'tsp', 0], ['Red Chilli Powder', 1, 'tsp', 0], ['Cumin', 1, 'tsp', 0], ['Salt', 1, 'tsp', 0],
    ],
    steps: [
      'Marinate the chicken in yogurt, half the chilli and garam masala for 1 hour.',
      'Sear or grill the chicken until lightly charred; set aside.',
      'Simmer tomato with cashew until soft, cool and blend to a smooth gravy.',
      'Cook the gravy with butter, cumin and remaining spices, then add the chicken.',
      'Stir in cream, simmer 10 minutes and serve with naan or rice.',
    ],
  },
  {
    id: 'seed_recipe_20', user: 'demo_baker', title: 'Sweet Lassi', slug: 'sweet-lassi-b8n4',
    category: 'Beverage', cuisine: 'Indian', isVeg: 1, prep: 5, cook: 0, servings: 2,
    cover: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=800&q=60',
    description: 'Chilled, creamy yogurt drink sweetened just right with a whisper of cardamom.',
    ingredients: [
      ['Yogurt', 1, 'cup', 0], ['Milk', 0.5, 'cup', 0], ['Sugar', 2, 'tbsp', 0], ['Cardamom', 2, 'piece', 0], ['Ice', 4, 'piece', 0],
    ],
    steps: [
      'Whisk the yogurt until completely smooth with no lumps.',
      'Add milk, sugar and crushed cardamom; whisk until frothy.',
      'Drop in ice cubes and chill for 10 minutes.',
      'Pour into tall glasses and serve with lunch or on a hot afternoon.',
    ],
  },
  // --- south indian ---
  {
    id: 'seed_recipe_21', user: 'demo_chef', title: 'Masala Dosa', slug: 'masala-dosa-j2x6',
    category: 'Breakfast', cuisine: 'South Indian', isVeg: 1, prep: 15, cook: 30, servings: 3,
    cover: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=60',
    description: 'Crisp golden dosa rolled around buttery spiced potato, with mustard and curry leaves.',
    ingredients: [
      ['Rice', 1, 'cup', 0], ['Urad Dal', 0.25, 'cup', 0], ['Potato', 3, 'piece', 0],
      ['Onion', 1, 'piece', 0], ['Mustard Seeds', 1, 'tsp', 0], ['Curry Leaves', 8, 'piece', 0],
      ['Green Chilli', 1, 'piece', 0], ['Turmeric', 0.25, 'tsp', 0], ['Oil', 2, 'tbsp', 0], ['Salt', 1, 'tsp', 0],
    ],
    steps: [
      'Soak rice and urad dal separately for 4 hours, then grind to a smooth batter; ferment overnight.',
      'Boil, peel and crush the potatoes roughly.',
      'Temper mustard seeds, curry leaves and green chilli in oil; add onion, turmeric and the potatoes.',
      'Spread the batter thin on a hot griddle, drizzle oil and cook until the base is crisp and golden.',
      'Spoon the potato masala into the centre, fold and serve with sambar and chutney.',
    ],
  },
  {
    id: 'seed_recipe_22', user: 'demo_grill', title: 'Medu Vada', slug: 'medu-vada-v9c3',
    category: 'Snack', cuisine: 'South Indian', isVeg: 1, prep: 15, cook: 25, servings: 3,
    cover: 'https://images.unsplash.com/photo-1610057099431-d73a1c9d2f2f?auto=format&fit=crop&w=800&q=60',
    description: 'Crisp outside, soft inside lentil doughnuts with curry leaf and green chilli bite.',
    ingredients: [
      ['Urad Dal', 1, 'cup', 0], ['Curry Leaves', 8, 'piece', 0], ['Green Chilli', 1, 'piece', 0],
      ['Ginger', 1, 'piece', 0], ['Asafoetida', 0.25, 'tsp', 0], ['Oil', 3, 'tbsp', 0], ['Salt', 0.75, 'tsp', 0],
    ],
    steps: [
      'Soak the urad dal for 3 hours, then grind thick and fluffy with minimal water.',
      'Beat the batter with a little salt until it feels light and airy.',
      'Fold in chopped green chilli, ginger, curry leaves and asafoetida.',
      'Shape into doughnuts with a wet hand and slide into medium-hot oil.',
      'Fry until deep golden and drain; serve hot with sambar and coconut chutney.',
    ],
  },
  {
    id: 'seed_recipe_23', user: 'demo_grill', title: 'Lemon Rice', slug: 'lemon-rice-s4h7',
    category: 'Lunch', cuisine: 'South Indian', isVeg: 1, prep: 10, cook: 15, servings: 3,
    cover: 'https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=800&q=60',
    description: 'Sunny turmeric rice with crunchy peanuts, mustard seeds and fresh curry leaves.',
    ingredients: [
      ['Rice', 2, 'cup', 0], ['Mustard Seeds', 1, 'tsp', 0], ['Peanuts', 3, 'tbsp', 0],
      ['Curry Leaves', 8, 'piece', 0], ['Turmeric', 0.25, 'tsp', 0], ['Lemon', 1, 'piece', 0],
      ['Oil', 1.5, 'tbsp', 0], ['Salt', 0.75, 'tsp', 0],
    ],
    steps: [
      'Cook the rice and spread it out to cool so the grains stay separate.',
      'Fry the peanuts in oil until golden, then crackle the mustard seeds and curry leaves.',
      'Stir in turmeric and salt, then fold through the cooled rice gently.',
      'Squeeze lemon over the top and toss once more.',
      'Serve at room temperature with curd or pickle.',
    ],
  },
  {
    id: 'seed_recipe_24', user: 'demo_baker', title: 'Drumstick Sambar', slug: 'sambar-d5p1',
    category: 'Dinner', cuisine: 'South Indian', isVeg: 1, prep: 15, cook: 40, servings: 4,
    cover: 'https://images.unsplash.com/photo-1606491956689-2ea866880c84?auto=format&fit=crop&w=800&q=60',
    description: 'Tangy toor dal stew with drumstick, tamarind and a fragrant sambar-powder tempering.',
    ingredients: [
      ['Toor Dal', 0.75, 'cup', 0], ['Drumstick', 4, 'piece', 0], ['Tamarind', 1, 'tbsp', 0],
      ['Sambar Powder', 2, 'tsp', 0], ['Onion', 1, 'piece', 0], ['Tomato', 1, 'piece', 0],
      ['Mustard Seeds', 1, 'tsp', 0], ['Curry Leaves', 8, 'piece', 0], ['Turmeric', 0.25, 'tsp', 0], ['Salt', 1, 'tsp', 0],
    ],
    steps: [
      'Pressure-cook the toor dal with turmeric until mushy and whisk it smooth.',
      'Simmer drumstick with onion, tomato and tamarind water until tender.',
      'Stir in sambar powder and salt, then add the cooked dal; simmer 10 minutes.',
      'Temper mustard seeds and curry leaves in a spoon of oil and pour it over the sambar.',
      'Rest 5 minutes so the flavours settle; serve with rice, dosa or idli.',
    ],
  },
  // --- indian meal-plan set (F25) — breakfast ---
  {
    id: 'seed_recipe_25', user: 'demo_baker', title: 'Oats Bowl', slug: 'oats-bowl-a1n4',
    category: 'Breakfast', cuisine: 'Indian', isVeg: 1, prep: 5, cook: 8, servings: 1,
    cover: 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=800&q=60',
    description: 'Warm creamy oats topped with banana, a drizzle of honey and crunchy peanuts.',
    ingredients: [
      ['Oats', 0.5, 'cup', 0], ['Milk', 1, 'cup', 0], ['Banana', 1, 'piece', 0],
      ['Peanuts', 1, 'tbsp', 0], ['Sugar', 1, 'tsp', 0], ['Salt', 0.25, 'tsp', 0],
    ],
    steps: [
      'Simmer the oats in milk for 5 minutes until creamy.',
      'Sweeten with sugar and a pinch of salt.',
      'Top with sliced banana and a spoon of crushed peanuts.',
    ],
  },
  {
    id: 'seed_recipe_26', user: 'demo_baker', title: 'Fruit Bowl', slug: 'fruit-bowl-b2p7',
    category: 'Breakfast', cuisine: 'Indian', isVeg: 1, prep: 10, cook: 0, servings: 1,
    cover: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=800&q=60',
    description: 'A fresh bowl of seasonal fruit with cool yogurt and a squeeze of lemon.',
    ingredients: [
      ['Banana', 1, 'piece', 0], ['Apple', 1, 'piece', 0], ['Grapes', 0.5, 'cup', 0],
      ['Yogurt', 0.5, 'cup', 0], ['Honey', 1, 'tsp', 0],
    ],
    steps: [
      'Chop the banana and apple into bite-size pieces.',
      'Fold everything together with the yogurt.',
      'Drizzle honey on top and serve chilled.',
    ],
  },
  {
    id: 'seed_recipe_27', user: 'demo_baker', title: 'Avocado Toast', slug: 'avocado-toast-c3q1',
    category: 'Breakfast', cuisine: 'Continental', isVeg: 1, prep: 8, cook: 4, servings: 1,
    cover: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5b/Avocado_toast_at_Voyager_Espresso_%2833134505776%29.jpg/960px-Avocado_toast_at_Voyager_Espresso_%2833134505776%29.jpg',
    description: 'Crisp toast layered with mashed avocado, a pinch of salt and a crack of pepper.',
    ingredients: [
      ['Bread', 2, 'piece', 0], ['Avocado', 1, 'piece', 0], ['Lemon', 0.5, 'piece', 0],
      ['Black Pepper', 0.25, 'tsp', 0], ['Salt', 0.25, 'tsp', 0],
    ],
    steps: [
      'Toast the bread until golden.',
      'Mash the avocado with lemon, salt and pepper.',
      'Spread thickly over the toast and serve right away.',
    ],
  },
  {
    id: 'seed_recipe_28', user: 'demo_baker', title: 'Greek Yogurt', slug: 'greek-yogurt-d4r6',
    category: 'Breakfast', cuisine: 'Continental', isVeg: 1, prep: 5, cook: 0, servings: 1,
    cover: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=800&q=60',
    description: 'Thick creamy yogurt loosened with a spoon of honey and fresh fruit.',
    ingredients: [
      ['Yogurt', 1, 'cup', 0], ['Honey', 1, 'tbsp', 0], ['Apple', 0.5, 'piece', 0],
    ],
    steps: [
      'Whisk the yogurt until smooth.',
      'Swirl in the honey.',
      'Top with chopped fruit and serve.',
    ],
  },
  {
    id: 'seed_recipe_29', user: 'demo_baker', title: 'Smoothie Bowl', slug: 'smoothie-bowl-e5s8',
    category: 'Breakfast', cuisine: 'Continental', isVeg: 1, prep: 10, cook: 0, servings: 1,
    cover: 'https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=800&q=60',
    description: 'Thick blended fruit poured into a bowl and finished with seeds and sliced banana.',
    ingredients: [
      ['Banana', 1, 'piece', 0], ['Milk', 0.5, 'cup', 0], ['Oats', 2, 'tbsp', 0],
      ['Peanuts', 1, 'tbsp', 0], ['Honey', 1, 'tsp', 0],
    ],
    steps: [
      'Blend banana, milk and oats until thick.',
      'Pour into a bowl.',
      'Top with sliced banana, crushed peanuts and honey.',
    ],
  },
  {
    id: 'seed_recipe_30', user: 'demo_chef', title: 'Poha', slug: 'poha-f6t2',
    category: 'Breakfast', cuisine: 'Indian', isVeg: 1, prep: 10, cook: 12, servings: 2,
    cover: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=800&q=60',
    description: 'Flattened rice tossed with mustard seeds, curry leaves, turmeric and peanuts.',
    ingredients: [
      ['Poha', 2, 'cup', 0], ['Onion', 1, 'piece', 0], ['Potato', 1, 'piece', 0],
      ['Mustard Seeds', 1, 'tsp', 0], ['Curry Leaves', 8, 'piece', 0], ['Peanuts', 2, 'tbsp', 0],
      ['Turmeric', 0.25, 'tsp', 0], ['Lemon', 0.5, 'piece', 0], ['Oil', 1, 'tbsp', 0], ['Salt', 0.75, 'tsp', 0],
    ],
    steps: [
      'Rinse the poha gently and let it soften for 5 minutes.',
      'Temper mustard seeds and curry leaves in oil; sauté onion and potato.',
      'Add turmeric, then fold in the poha and peanuts; steam 3 minutes.',
      'Finish with lemon juice and serve warm.',
    ],
  },
  // --- lunches ---
  {
    id: 'seed_recipe_31', user: 'demo_chef', title: 'Dal Khichdi', slug: 'dal-khichdi-g7u4',
    category: 'Lunch', cuisine: 'Indian', isVeg: 1, prep: 10, cook: 35, servings: 3,
    cover: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=60',
    description: 'Comforting one-pot rice and lentil porridge with ghee, cumin and soft vegetables.',
    ingredients: [
      ['Rice', 1, 'cup', 0], ['Moong Dal', 0.5, 'cup', 0], ['Ghee', 1, 'tbsp', 0],
      ['Cumin', 1, 'tsp', 0], ['Turmeric', 0.25, 'tsp', 0], ['Ginger', 1, 'piece', 0],
      ['Green Chilli', 1, 'piece', 0], ['Salt', 1, 'tsp', 0],
    ],
    steps: [
      'Wash rice and moong dal together.',
      'Pressure-cook with turmeric, ginger, green chilli and salt until very soft.',
      'Temper cumin in ghee and pour over the khichdi.',
      'Stir and simmer 5 minutes to a porridge consistency.',
    ],
  },
  {
    id: 'seed_recipe_32', user: 'demo_chef', title: 'Paneer Wrap', slug: 'paneer-wrap-h8v9',
    category: 'Lunch', cuisine: 'Indian', isVeg: 1, prep: 15, cook: 15, servings: 2,
    cover: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=800&q=60',
    description: 'Spiced paneer and crunchy veg rolled up in a warm whole-wheat wrap.',
    ingredients: [
      ['Paneer', 200, 'g', 0], ['Whole Wheat Flour', 1, 'cup', 0], ['Capsicum', 1, 'piece', 0],
      ['Onion', 1, 'piece', 0], ['Yogurt', 2, 'tbsp', 0], ['Garam Masala', 0.75, 'tsp', 0],
      ['Red Chilli Powder', 0.5, 'tsp', 0], ['Oil', 1, 'tbsp', 0], ['Salt', 0.75, 'tsp', 0],
    ],
    steps: [
      'Knead the flour with water, salt and a little oil into soft roti dough.',
      'Sauté crumbled paneer with capsicum, onion and spices.',
      'Roll and cook the rotis, then fill with the paneer mix.',
      'Roll tightly and serve with curd.',
    ],
  },
  {
    id: 'seed_recipe_33', user: 'demo_chef', title: 'Rajma Rice', slug: 'rajma-rice-i9w3',
    category: 'Lunch', cuisine: 'North Indian', isVeg: 1, prep: 15, cook: 60, servings: 3,
    cover: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=60',
    description: 'Kidney beans simmered in a rich gravy, served over fluffy steamed rice.',
    ingredients: [
      ['Kidney Beans', 1, 'cup', 0], ['Rice', 2, 'cup', 0], ['Onion', 1, 'piece', 0],
      ['Tomato', 2, 'piece', 0], ['Ginger', 1, 'piece', 0], ['Garlic', 3, 'piece', 0],
      ['Cumin', 1, 'tsp', 0], ['Red Chilli Powder', 1, 'tsp', 0], ['Garam Masala', 1, 'tsp', 0],
      ['Oil', 1, 'tbsp', 0], ['Salt', 1, 'tsp', 0],
    ],
    steps: [
      'Soak the beans overnight and pressure-cook until tender.',
      'Brown onion with ginger-garlic, then add tomato and spices.',
      'Add the beans and simmer 15 minutes to thicken.',
      'Serve hot over steamed rice.',
    ],
  },
  {
    id: 'seed_recipe_34', user: 'demo_baker', title: 'Masala Roti', slug: 'masala-roti-j1x5',
    category: 'Lunch', cuisine: 'Indian', isVeg: 1, prep: 15, cook: 20, servings: 3,
    cover: 'https://images.unsplash.com/photo-1606491956689-2ea866880c84?auto=format&fit=crop&w=800&q=60',
    description: 'Soft whole-wheat flatbread spiced with cumin and coriander, cooked on a hot tawa.',
    ingredients: [
      ['Whole Wheat Flour', 2, 'cup', 0], ['Cumin', 1, 'tsp', 0], ['Coriander Powder', 1, 'tsp', 0],
      ['Green Chilli', 1, 'piece', 0], ['Oil', 1, 'tbsp', 0], ['Salt', 0.75, 'tsp', 0],
    ],
    steps: [
      'Mix the flour with cumin, coriander, chopped chilli, salt and oil.',
      'Knead with warm water into a soft dough; rest 15 minutes.',
      'Roll into rounds and cook on a hot tawa, pressing the edges.',
      'Smear with a little butter and serve warm.',
    ],
  },
  {
    id: 'seed_recipe_35', user: 'demo_grill', title: 'Mixed Veg', slug: 'mixed-veg-k2y7',
    category: 'Lunch', cuisine: 'Indian', isVeg: 1, prep: 15, cook: 25, servings: 3,
    cover: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=800&q=60',
    description: 'A colourful medley of seasonal vegetables tossed with cumin and warm spices.',
    ingredients: [
      ['Potato', 1, 'piece', 0], ['Carrot', 1, 'piece', 0], ['Capsicum', 1, 'piece', 0],
      ['Green Peas', 0.5, 'cup', 0], ['Tomato', 1, 'piece', 0], ['Cumin', 1, 'tsp', 0],
      ['Turmeric', 0.25, 'tsp', 0], ['Coriander Powder', 1, 'tsp', 0], ['Oil', 1, 'tbsp', 0], ['Salt', 0.75, 'tsp', 0],
    ],
    steps: [
      'Heat oil and crackle the cumin.',
      'Add the chopped vegetables and sauté 5 minutes.',
      'Stir in turmeric, coriander and salt; cover and cook until tender.',
      'Toss once and serve with roti or rice.',
    ],
  },
  // --- dinners ---
  {
    id: 'seed_recipe_36', user: 'demo_grill', title: 'Tomato Soup', slug: 'tomato-soup-l3z8',
    category: 'Dinner', cuisine: 'Continental', isVeg: 1, prep: 8, cook: 25, servings: 2,
    cover: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=800&q=60',
    description: 'Smooth roasted tomato soup finished with a swirl of fresh cream and black pepper.',
    ingredients: [
      ['Tomato', 4, 'piece', 0], ['Onion', 1, 'piece', 0], ['Garlic', 2, 'piece', 0],
      ['Fresh Cream', 2, 'tbsp', 0], ['Black Pepper', 0.25, 'tsp', 0], ['Butter', 1, 'tbsp', 0], ['Salt', 0.75, 'tsp', 0],
    ],
    steps: [
      'Sauté onion and garlic in butter, then add tomatoes and simmer 15 minutes.',
      'Blend until smooth and pass through a sieve.',
      'Return to the heat, season with salt and pepper.',
      'Finish with a swirl of cream and serve.',
    ],
  },
  {
    id: 'seed_recipe_37', user: 'demo_chef', title: 'Stuffed Paratha', slug: 'stuffed-paratha-m4a1',
    category: 'Dinner', cuisine: 'North Indian', isVeg: 1, prep: 20, cook: 25, servings: 3,
    cover: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=60',
    description: 'Soft whole-wheat bread stuffed with spiced mashed potato and cooked in ghee.',
    ingredients: [
      ['Whole Wheat Flour', 2, 'cup', 0], ['Potato', 3, 'piece', 0], ['Green Chilli', 1, 'piece', 0],
      ['Coriander Powder', 1, 'tsp', 0], ['Cumin', 1, 'tsp', 0], ['Ghee', 2, 'tbsp', 0],
      ['Salt', 0.75, 'tsp', 0], ['Oil', 1, 'tsp', 0],
    ],
    steps: [
      'Boil, peel and mash the potatoes with chilli, cumin, coriander and salt.',
      'Knead the flour into a soft dough and divide into balls.',
      'Stuff each ball with the potato mix, seal and roll carefully.',
      'Cook on a hot tawa with ghee until golden on both sides.',
    ],
  },
  {
    id: 'seed_recipe_38', user: 'demo_grill', title: 'Veg Stir Fry', slug: 'veg-stir-fry-n5b6',
    category: 'Dinner', cuisine: 'Asian', isVeg: 1, prep: 10, cook: 12, servings: 2,
    cover: 'https://images.unsplash.com/photo-1476224203421-9ac39bcb3327?auto=format&fit=crop&w=800&q=60',
    description: 'Crunchy vegetables flash-fried with garlic, soy sauce and a hint of chilli.',
    ingredients: [
      ['Capsicum', 1, 'piece', 0], ['Carrot', 1, 'piece', 0], ['Cucumber', 0.5, 'piece', 0],
      ['Spring Onion', 2, 'piece', 0], ['Garlic', 2, 'piece', 0], ['Soy Sauce', 1, 'tbsp', 0],
      ['Green Chilli', 1, 'piece', 0], ['Oil', 1, 'tbsp', 0], ['Salt', 0.5, 'tsp', 0],
    ],
    steps: [
      'Heat oil and stir-fry garlic and chilli for 30 seconds.',
      'Add the vegetables and toss on high heat for 4 minutes.',
      'Splash in soy sauce and salt; toss once more.',
      'Garnish with spring onion and serve immediately.',
    ],
  },
  {
    id: 'seed_recipe_39', user: 'demo_baker', title: 'Sprouts Salad', slug: 'sprouts-salad-o6c9',
    category: 'Dinner', cuisine: 'Indian', isVeg: 1, prep: 12, cook: 5, servings: 2,
    cover: 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=800&q=60',
    description: 'Crunchy sprouted moong tossed with cucumber, tomato, lemon and toasted peanuts.',
    ingredients: [
      ['Moong Dal', 1, 'cup', 0], ['Cucumber', 1, 'piece', 0], ['Tomato', 1, 'piece', 0],
      ['Onion', 0.5, 'piece', 0], ['Lemon', 1, 'piece', 0], ['Peanuts', 2, 'tbsp', 0],
      ['Green Chilli', 1, 'piece', 0], ['Salt', 0.5, 'tsp', 0],
    ],
    steps: [
      'Sprout the moong dal over a day and rinse well.',
      'Dice the cucumber, tomato and onion.',
      'Toss everything with lemon, salt and chopped chilli.',
      'Top with roasted peanuts and serve fresh.',
    ],
  },
  {
    id: 'seed_recipe_40', user: 'demo_grill', title: 'Paneer Sabzi', slug: 'paneer-sabzi-p7d3',
    category: 'Dinner', cuisine: 'North Indian', isVeg: 1, prep: 12, cook: 22, servings: 3,
    cover: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=60',
    description: 'Golden paneer cubes simmered in a thick onion-tomato masala with warm spices.',
    ingredients: [
      ['Paneer', 250, 'g', 0], ['Onion', 1, 'piece', 0], ['Tomato', 2, 'piece', 0],
      ['Ginger', 1, 'piece', 0], ['Garlic', 3, 'piece', 0], ['Cumin', 1, 'tsp', 0],
      ['Turmeric', 0.25, 'tsp', 0], ['Red Chilli Powder', 1, 'tsp', 0], ['Garam Masala', 0.75, 'tsp', 0],
      ['Oil', 1, 'tbsp', 0], ['Salt', 0.75, 'tsp', 0],
    ],
    steps: [
      'Temper cumin in oil, then brown the onion with ginger and garlic.',
      'Add tomato, turmeric, chilli and salt; cook until the oil separates.',
      'Fold in the paneer cubes and simmer 8 minutes.',
      'Finish with garam masala and serve with roti.',
    ],
  },
  {
    id: 'seed_recipe_41', user: 'demo_chef', title: 'Dal Tadka', slug: 'dal-tadka-q8e5',
    category: 'Dinner', cuisine: 'North Indian', isVeg: 1, prep: 10, cook: 35, servings: 3,
    cover: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=800&q=60',
    description: 'Yellow lentils finished with a sizzling tempering of cumin, garlic and red chilli.',
    ingredients: [
      ['Toor Dal', 1, 'cup', 0], ['Ghee', 1, 'tbsp', 0], ['Cumin', 1, 'tsp', 0],
      ['Garlic', 3, 'piece', 0], ['Green Chilli', 1, 'piece', 0], ['Turmeric', 0.25, 'tsp', 0],
      ['Red Chilli Powder', 0.5, 'tsp', 0], ['Coriander Powder', 1, 'tsp', 0], ['Salt', 1, 'tsp', 0],
    ],
    steps: [
      'Pressure-cook the toor dal with turmeric until soft and whisk smooth.',
      'Heat ghee and crackle cumin, garlic and green chilli.',
      'Stir in the spice powders, then pour the tempering over the dal.',
      'Simmer 5 minutes and serve with rice or roti.',
    ],
  },
];

// --- merge legacy + typed indian sets --------------------------------------
// Typed recipes own their dish: any legacy row with the same title is replaced
// in place (same id/slug/author) so ratings, likes and links keep working.
const typedRecipes = [...breakfastRecipes, ...lunchRecipes, ...dinnerRecipes];
const legacyByTitle = new Map(legacyRecipes.map((r) => [r.title, r]));
for (const r of typedRecipes) {
  const old = legacyByTitle.get(r.title);
  if (old && (old.id !== r.id || old.slug !== r.slug || old.user !== r.user)) {
    throw new Error(`Overlap mismatch for "${r.title}": expected ${old.id}/${old.slug}/${old.user}`);
  }
}
const typedTitles = new Set(typedRecipes.map((r) => r.title));
const recipes = [...legacyRecipes.filter((r) => !typedTitles.has(r.title)), ...typedRecipes];
const recipeTitles = new Set(recipes.map((r) => r.title));
if (recipeTitles.size !== recipes.length) throw new Error('Duplicate recipe title in merged seed set');

// D15 — nutrition per serving (kcal, protein g) for the summary bar.
const NUTRITION = {
  'Veg Pulao': [380, 9], 'Paneer Butter Masala': [420, 14], 'Chocolate Chip Cookies': [240, 4],
  'Masala Omelette': [220, 15], 'Margherita Pizza': [300, 12], 'Mango Banana Smoothie': [220, 4],
  'Aloo Paratha': [360, 8], 'Jeera Rice': [340, 7], 'Tomato Rice': [330, 7],
  'Rajma Masala': [430, 18], 'Tandoori Chicken': [380, 34], 'Grilled Veg Skewers': [180, 6],
  'Paneer Tikka': [320, 18], 'Chole Bhature': [520, 16], 'Dal Makhani': [410, 16],
  'Butter Chicken': [460, 32], 'Sweet Lassi': [180, 6], 'Masala Dosa': [330, 8],
  'Medu Vada': [300, 9], 'Lemon Rice': [340, 6], 'Drumstick Sambar': [300, 11],
  'Oats Bowl': [350, 12], 'Fruit Bowl': [180, 3], 'Avocado Toast': [320, 9],
  'Greek Yogurt': [150, 10], 'Smoothie Bowl': [290, 8], 'Poha': [320, 6],
  'Dal Khichdi': [420, 15], 'Paneer Wrap': [450, 20], 'Rajma Rice': [480, 18],
  'Masala Roti': [300, 8], 'Mixed Veg': [280, 8], 'Tomato Soup': [180, 4],
  'Stuffed Paratha': [400, 10], 'Veg Stir Fry': [250, 6], 'Sprouts Salad': [220, 11],
  'Paneer Sabzi': [380, 19], 'Dal Tadka': [400, 17],
};

// --- build SQL -------------------------------------------------------------
const sql = [];
sql.push('-- RecipeHub seed (generated by prisma/seed.mjs)');
sql.push(`-- catalog: ${categories.length} categories, ${cuisines.length} cuisines, ${ingredients.length} ingredients`);

// demo users: KEEP the three active accounts across re-runs — deleting them
// cascades away refresh tokens and silently logs out anyone signed in as them.
// Only purge legacy demo usernames that are no longer seeded, plus any stale
// row that carries an active demo username under a different id.
// Keep it small — Popular home cooks should be driven by REAL registrations.
const seedUsers = [
  ['seed_user_chef', 'Chef Arjun', 'demo_chef', 'demo_chef@recipehub.test',
    'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=200&q=60',
    'North Indian comfort food, dal-rice classics and one-pot weeknight magic.',
    ['indian', 'comfort food', 'one-pot'], 'USER'],
  ['seed_user_baker', 'Baker Mira', 'demo_baker', 'demo_baker@recipehub.test',
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=200&q=60',
    'Bakes bread, cookies and pizza — patience is the main ingredient.',
    ['baking', 'bread', 'desserts'], 'USER'],
  ['seed_user_grill', 'Grill Master Kabir', 'demo_grill', 'demo_grill@recipehub.test',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=60',
    'Smoke, char and skewers — tandoor-style grilling in a home kitchen.',
    ['grilling', 'bbq', 'tandoor'], 'USER'],
];
const ADMIN_USER = ['seed_user_admin', 'RecipeHub Admin', 'demo_admin', 'demo_admin@recipehub.test',
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=60',
  'Platform administrator — manages cloud kitchens, menus and deliveries.',
  ['operations'], 'ADMIN'];
const activeUsernames = seedUsers.map(([, , u]) => u);
const activeIds = seedUsers.map(([id]) => id);
sql.push(`DELETE FROM users WHERE username IN (${['demo_spice'].map(q).join(', ')});`);
sql.push(`DELETE FROM users WHERE username IN (${activeUsernames.map(q).join(', ')}) AND id NOT IN (${activeIds.map(q).join(', ')});`);
sql.push(`DELETE FROM users WHERE username = ${q(ADMIN_USER[2])} AND id <> ${q(ADMIN_USER[0])};`);
for (const [id, name, username, email, avatar, bio, interests, role] of [...seedUsers, ADMIN_USER]) {
  // password hash appended at runtime (async) — placeholder replaced later
  sql.push(`INSERT INTO users (id, name, username, email, password_hash, avatar_url, bio, interests, role, updated_at) VALUES (${q(id)}, ${q(name)}, ${q(username)}, ${q(email)}, '__HASH__', ${q(avatar)}, ${q(bio)}, ARRAY[${interests.map(q).join(', ')}]::TEXT[], ${q(role)}, NOW())
    ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, username = EXCLUDED.username, email = EXCLUDED.email, password_hash = EXCLUDED.password_hash, avatar_url = EXCLUDED.avatar_url, bio = EXCLUDED.bio, interests = EXCLUDED.interests, role = EXCLUDED.role, updated_at = NOW();`);
}

for (const [c, image] of categories) {
  const slug = norm(c).replace(/\s+/g, '-');
  sql.push(`INSERT INTO categories (id, name, slug, image_url, updated_at) VALUES (${q(`cat_${slug}`)}, ${q(c)}, ${q(slug)}, ${q(image)}, NOW()) ON CONFLICT (name) DO NOTHING;`);
  sql.push(`UPDATE categories SET image_url = ${q(image)}, updated_at = NOW() WHERE name = ${q(c)};`);
}
for (const c of cuisines) {
  const slug = norm(c).replace(/\s+/g, '-');
  sql.push(`INSERT INTO cuisines (id, name, slug, updated_at) VALUES (${q(`cus_${slug}`)}, ${q(c)}, ${q(slug)}, NOW()) ON CONFLICT (name) DO NOTHING;`);
}
for (const [name, category, isVeg, isStaple, aliases] of ingredients) {
  sql.push(`INSERT INTO ingredients (id, name, normalized_name, category, is_veg, is_staple, updated_at) VALUES (${q(ingId(name))}, ${q(name)}, ${q(norm(name))}, ${q(category)}, ${bool(isVeg)}, ${bool(isStaple)}, NOW()) ON CONFLICT (name) DO NOTHING;`);
  for (const alias of aliases) {
    sql.push(`INSERT INTO ingredient_aliases (id, ingredient_id, alias) VALUES (${q(`ali_${norm(alias).replace(/[^a-z0-9]+/g, '_')}`)}, ${q(ingId(name))}, ${q(norm(alias))}) ON CONFLICT (alias) DO NOTHING;`);
  }
}

// Demo recipes: refresh CONTENT in place. Never DELETE the recipe rows — the
// cascade wipes every rating/like/comment/planner row real users have
// attached to seed recipes (their testimonials vanished on each re-seed).
// Only the child rows we regenerate are cleared.
sql.push(`DELETE FROM recipe_ingredients WHERE recipe_id LIKE 'seed_recipe_%';`);
sql.push(`DELETE FROM instructions WHERE recipe_id LIKE 'seed_recipe_%';`);
for (const r of recipes) {
  const authorId = seedUsers.find(([, , u]) => u === r.user)?.[0];
  if (!authorId) throw new Error(`Unknown recipe author: ${r.user}`);
  const catSlug = norm(r.category).replace(/\s+/g, '-');
  const cusSlug = norm(r.cuisine).replace(/\s+/g, '-');
  const [kcal, protein] = r.kcal !== undefined ? [r.kcal, r.protein] : NUTRITION[r.title] ?? [400, 12];
  sql.push(`INSERT INTO recipes (id, user_id, title, slug, description, cover_image_url, prep_time_min, cook_time_min, servings, kcal_per_serving, protein_per_serving, category_id, cuisine_id, visibility, is_veg, updated_at) VALUES (${q(r.id)}, ${q(authorId)}, ${q(r.title)}, ${q(r.slug)}, ${q(r.description)}, ${q(r.cover)}, ${r.prep}, ${r.cook}, ${r.servings}, ${kcal}, ${protein}, ${q(`cat_${catSlug}`)}, ${q(`cus_${cusSlug}`)}, 'PUBLIC', ${bool(r.isVeg)}, NOW())
    ON CONFLICT (id) DO UPDATE SET user_id = EXCLUDED.user_id, title = EXCLUDED.title, slug = EXCLUDED.slug, description = EXCLUDED.description, cover_image_url = EXCLUDED.cover_image_url, prep_time_min = EXCLUDED.prep_time_min, cook_time_min = EXCLUDED.cook_time_min, servings = EXCLUDED.servings, kcal_per_serving = EXCLUDED.kcal_per_serving, protein_per_serving = EXCLUDED.protein_per_serving, category_id = EXCLUDED.category_id, cuisine_id = EXCLUDED.cuisine_id, visibility = EXCLUDED.visibility, is_veg = EXCLUDED.is_veg, updated_at = NOW();`);
  r.ingredients.forEach(([name, qty, unit, optional], i) => {
    sql.push(`INSERT INTO recipe_ingredients (id, recipe_id, ingredient_id, quantity, unit, is_optional, is_staple, position) VALUES (${q(`ri_${r.id}_${i}`)}, ${q(r.id)}, ${q(ingId(name))}, ${qty}, ${q(unit)}, ${bool(optional)}, ${bool(stapleByName.get(name) ?? 0)}, ${i});`);
  });
  r.steps.forEach((text, i) => {
    sql.push(`INSERT INTO instructions (id, recipe_id, "stepNumber", text) VALUES (${q(`ins_${r.id}_${i}`)}, ${q(r.id)}, ${i + 1}, ${q(text)});`);
  });
}

// Complete follow graph among demo accounts (SCHEMA §9: ~20 edges) so
// "popular" ranking and follow buttons are meaningful out of the box.
for (const [followerId] of seedUsers) {
  for (const [followingId] of seedUsers) {
    if (followerId === followingId) continue;
    sql.push(`INSERT INTO follows (follower_id, following_id, created_at) VALUES (${q(followerId)}, ${q(followingId)}, NOW()) ON CONFLICT DO NOTHING;`);
  }
}

// Real 5★ reviews → home testimonials (GET /testimonials). Cross-authored only.
// Upsert (never delete) and PIN demo reviews to an old date: re-seeding must
// not re-date them ahead of real users' newer reviews, and must never touch
// ratings real accounts have written on seed recipes.
const DEMO_REVIEW_DATE = '2026-01-01 00:00:00+00';
const pinnedRatingKeys = new Set();
for (const [reviewer, recipeId, text] of [
  ['demo_baker', 'seed_recipe_1', 'Weeknight winner — the rice came out fluffy and every grain stayed separate. My kids asked for seconds.'],
  ['demo_baker', 'seed_recipe_2', 'Restaurant-quality gravy at home. The cashew tip makes it so silky, I am never ordering in again.'],
  ['demo_baker', 'seed_recipe_10', 'Soaked the beans overnight like suggested — creamy, rich and perfect with jeera rice on a Sunday.'],
  ['demo_chef', 'seed_recipe_3', 'Chewy in the middle, crisp at the edges, exactly as promised. Chilling the dough really does work.'],
  ['demo_chef', 'seed_recipe_5', 'Best homemade pizza base I have ever tried — blistered crust, four ingredients, huge flavour.'],
  ['demo_chef', 'seed_recipe_6', 'My go-to breakfast now: five minutes, no added sugar, and it keeps me full right through to lunch.'],
]) {
  const uid = reviewer === 'demo_chef' ? 'seed_user_chef' : 'seed_user_baker';
  pinnedRatingKeys.add(`${uid}:${recipeId}`);
  sql.push(`INSERT INTO ratings (user_id, recipe_id, stars, review, created_at, updated_at) VALUES (${q(uid)}, ${q(recipeId)}, 5, ${q(text)}, '${DEMO_REVIEW_DATE}', NOW())
    ON CONFLICT (user_id, recipe_id) DO UPDATE SET stars = EXCLUDED.stars, review = EXCLUDED.review, created_at = '${DEMO_REVIEW_DATE}', updated_at = NOW();`);
}

// Demo social activity across the curated Indian collection (ratings, likes,
// comments, cooked attempts) so every seeded dish looks lived-in. The other
// demo accounts are always the actors (never the recipe's own author) and all
// timestamps are pinned to early 2026 so real users' newer activity ranks above.
const demoUserId = new Map(seedUsers.map(([id, , username]) => [username, id]));
const demoUsernames = seedUsers.map(([, , username]) => username);
const demoReviewByTitle = new Map([
  ['Rajma Chawal', 'Soaked the beans overnight as suggested and they turned out creamy and soft. Tastes just like home — thank you for this one.'],
  ['Sarson da Saag with Makki di Roti', 'Slow-cooked the saag patiently and it turned out beautifully rustic. Makki di roti with a knob of white butter was pure comfort.'],
  ['Laal Maas', 'Bold, fiery and unapologetically Rajasthani. I dialled the chilli down slightly for the kids and it was still packed with flavour.'],
  ['Chicken Chettinad', 'Toasted and ground the spices fresh — the peppery depth was incredible. This is easily the best chicken curry I have made.'],
  ['Appam with Vegetable Stew', 'The appams came out lacy at the edges and soft in the centre. The mild coconut stew was the perfect partner.'],
  ['Paneer Paratha', 'Stuffed generously and cooked with ghee until crisp. My kids polished off two each for breakfast.'],
  ['Masala Dosa', 'Crisp, golden and properly fermented — the batter tips made all the difference. My family said these were better than our local dosa joint.'],
  ['Chole Bhature', 'The bhature puffed up beautifully on the first try. The chole had just the right tang and heat — Sunday breakfast is sorted.'],
  ['Hyderabadi Chicken Biryani', 'Layered the rice and chicken exactly as written and the aroma filled the whole house. Restaurant-style biryani at home, finally.'],
  ['Butter Chicken', 'The gravy came out silky and perfectly balanced. My flatmates finished every last bit with naan and asked when I am making it again.'],
  ['Paneer Tikka Masala', 'Charred the paneer first like the recipe says and it held its shape in the gravy. Smoky, creamy and genuinely restaurant quality.'],
  ['Hyderabadi Haleem', 'Took my time with the slow cooking and the result was velvety and rich. A proper festive treat that I will make again.'],
]);
for (const title of demoReviewByTitle.keys()) {
  if (!typedRecipes.some((r) => r.title === title)) {
    throw new Error(`Demo review references unknown dish: ${title}`);
  }
}
const COMMENT_TEXTS = [
  'Tried this last night and it came out so good — the step-by-step made it easy to follow.',
  'Made this for my family on Sunday and there were no leftovers. Bookmarking it!',
  'Such a comforting dish. I added a little extra coriander at the end and loved it.',
  'First time making this at home and it was surprisingly simple. Great recipe.',
  'Restaurant-style result at home — my flatmates asked for the recipe straight away.',
  'Followed the measurements exactly and it turned out perfect. Thank you for sharing!',
  'This has become a regular in our weekly rotation. So flavourful and filling.',
  'Cooked it for a potluck and everyone went back for seconds. Highly recommend.',
];
const REPLY_TEXTS = [
  'That looks amazing — going to try it this weekend too!',
  'Glad it worked out! The extra coriander is a great call.',
  'Same here, it is on repeat at our place now.',
  'Thanks for sharing your experience — enjoy!',
];
const ATTEMPT_NOTES = [
  'Turned out so well — added a little extra coriander at the end.',
  'First attempt and it was delicious. Will definitely make it again.',
  'Made this for Sunday lunch and the family loved it.',
  'Followed the recipe closely and it came out great.',
  'A keeper! The house smelled amazing while it cooked.',
  'Simple to follow and full of flavour. Highly recommend.',
];
const STARS_PAIRS = [[5, 4], [5, 5], [4, 5], [4, 4], [5, 5], [4, 5]];
sql.push(`DELETE FROM comments WHERE id LIKE 'seed_comment_%';`);
sql.push(`DELETE FROM cooked_attempts WHERE id LIKE 'seed_attempt_%';`);
const socialTyped = [...typedRecipes].sort(
  (a, b) => Number(a.id.replace('seed_recipe_', '')) - Number(b.id.replace('seed_recipe_', '')),
);
const socialCounts = { ratings: 0, likes: 0, comments: 0, attempts: 0 };
let reviewIndex = 0;
socialTyped.forEach((r, i) => {
  const others = demoUsernames.filter((username) => username !== r.user);
  const [starA, starB] = STARS_PAIRS[i % STARS_PAIRS.length];
  others.forEach((username, actorIndex) => {
    const uid = demoUserId.get(username);
    const baseMs = Date.UTC(2026, 0, 5, 10) + i * 8 * 3600000 + actorIndex * 3600000;
    const activityAt = new Date(baseMs).toISOString();
    if (!pinnedRatingKeys.has(`${uid}:${r.id}`)) {
      const reviewText = actorIndex === 0 ? demoReviewByTitle.get(r.title) : undefined;
      let stars = actorIndex === 0 ? starA : starB;
      let createdAt = activityAt;
      if (reviewText) {
        stars = 5;
        createdAt = new Date(Date.UTC(2026, 2, 1 + reviewIndex, 12)).toISOString();
        reviewIndex += 1;
      }
      sql.push(`INSERT INTO ratings (user_id, recipe_id, stars, review, created_at, updated_at) VALUES (${q(uid)}, ${q(r.id)}, ${stars}, ${reviewText ? q(reviewText) : 'NULL'}, ${q(createdAt)}, NOW())
        ON CONFLICT (user_id, recipe_id) DO UPDATE SET stars = EXCLUDED.stars, review = EXCLUDED.review, created_at = EXCLUDED.created_at, updated_at = NOW();`);
      socialCounts.ratings += 1;
    }
    sql.push(`INSERT INTO likes (user_id, recipe_id, created_at) VALUES (${q(uid)}, ${q(r.id)}, ${q(activityAt)}) ON CONFLICT (user_id, recipe_id) DO NOTHING;`);
    socialCounts.likes += 1;
  });
  if (i % 4 === 0) {
    const commenters = others.map((username) => demoUserId.get(username));
    const topId = `seed_comment_${i}_top`;
    const commentAt = new Date(Date.UTC(2026, 1, 1, 9) + i * 3600000).toISOString();
    const replyAt = new Date(Date.UTC(2026, 1, 1, 13) + i * 3600000).toISOString();
    sql.push(`INSERT INTO comments (id, recipe_id, user_id, parent_id, body, created_at, updated_at) VALUES (${q(topId)}, ${q(r.id)}, ${q(commenters[0])}, NULL, ${q(COMMENT_TEXTS[(i / 4) % COMMENT_TEXTS.length])}, ${q(commentAt)}, NOW());`);
    sql.push(`INSERT INTO comments (id, recipe_id, user_id, parent_id, body, created_at, updated_at) VALUES (${q(`seed_comment_${i}_reply`)}, ${q(r.id)}, ${q(commenters[1])}, ${q(topId)}, ${q(REPLY_TEXTS[(i / 4) % REPLY_TEXTS.length])}, ${q(replyAt)}, NOW());`);
    socialCounts.comments += 2;
  }
  if (i % 5 === 0) {
    const actor = demoUserId.get(others[1 - (i % 2)]);
    const attemptAt = new Date(Date.UTC(2026, 1, 10, 12) + i * 3600000).toISOString();
    sql.push(`INSERT INTO cooked_attempts (id, recipe_id, user_id, image_url, note, created_at, updated_at) VALUES (${q(`seed_attempt_${i}`)}, ${q(r.id)}, ${q(actor)}, ${q(r.cover)}, ${q(ATTEMPT_NOTES[(i / 5) % ATTEMPT_NOTES.length])}, ${q(attemptAt)}, NOW());`);
    socialCounts.attempts += 1;
  }
});
// Keep denormalized counters truthful — includes ratings from real accounts too.
sql.push(`UPDATE recipes r SET
  rating_count = (SELECT COUNT(*) FROM ratings rt WHERE rt.recipe_id = r.id),
  rating_sum = (SELECT COALESCE(SUM(rt.stars), 0) FROM ratings rt WHERE rt.recipe_id = r.id),
  like_count = (SELECT COUNT(*) FROM likes l WHERE l.recipe_id = r.id),
  favorite_count = (SELECT COUNT(*) FROM favorites f WHERE f.recipe_id = r.id),
  comment_count = (SELECT COUNT(*) FROM comments c WHERE c.recipe_id = r.id AND c.deleted_at IS NULL),
  updated_at = NOW();`);

// --- F26 — seed the CURRENT week's meal plan + grocery list (reference layout) ---
const mondayMs = (() => {
  const now = new Date();
  const utcToday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dow = utcToday.getUTCDay(); // 0 Sun .. 6 Sat
  const back = dow === 0 ? 6 : dow - 1;
  return utcToday.getTime() - back * 86400000;
})();
const dayStr = (offset) => new Date(mondayMs + offset * 86400000).toISOString().slice(0, 10);
const weekStart = dayStr(0);

// Every demo user gets a full 7-day, 3-slot week: 21 distinct dishes drawn from
// their slot's category (breakfast/lunch/dinner), rotated per user so no two
// accounts share the same day, with a natural veg + non-veg mix.
const recipeByTitle = new Map(recipes.map((r) => [r.title, r]));
const planUsers = ['rajgupta', 'demo_chef', 'demo_baker', 'demo_grill'];
const PLAN_SLOTS = [
  ['BREAKFAST', 'Breakfast'],
  ['LUNCH', 'Lunch'],
  ['DINNER', 'Dinner'],
];
const poolByCategory = new Map(
  ['Breakfast', 'Lunch', 'Dinner'].map((category) => [
    category,
    typedRecipes
      .filter((r) => r.category === category)
      .sort((a, b) => a.title.localeCompare(b.title)),
  ]),
);
for (const [category, pool] of poolByCategory) {
  if (pool.length < 7) throw new Error(`Not enough ${category} recipes for a varied week`);
}
const userOffsets = [0, 5, 10, 15];
const planEntriesByUser = new Map();
planUsers.forEach((username, userIndex) => {
  const offset = userOffsets[userIndex];
  const entries = [];
  for (let day = 0; day < 7; day += 1) {
    PLAN_SLOTS.forEach(([slot, category]) => {
      const pool = poolByCategory.get(category);
      const recipe = pool[(offset + day * 3) % pool.length];
      entries.push({ day, slot, recipe, servings: recipe.servings });
    });
  }
  const dishIds = new Set(entries.map((entry) => entry.recipe.id));
  if (dishIds.size !== entries.length) {
    throw new Error(`Plan for ${username} repeats a dish within the week`);
  }
  planEntriesByUser.set(username, entries);
});

const uidExpr = (username) => `(SELECT id FROM users WHERE username = ${q(username)})`;
const userInList = planUsers.map(q).join(', ');

// Clear any prior plan/list for this week (other weeks' entries now survive
// re-seeds too — recipes are upserted, not deleted).
sql.push(`DELETE FROM grocery_lists WHERE week_start = ${q(weekStart)}::date AND user_id IN (SELECT id FROM users WHERE username IN (${userInList}));`);
sql.push(`DELETE FROM meal_plans WHERE week_start = ${q(weekStart)}::date AND user_id IN (SELECT id FROM users WHERE username IN (${userInList}));`);

for (const username of planUsers) {
  const uid = uidExpr(username);
  const entries = planEntriesByUser.get(username);
  const planId = `plan_${username}_${weekStart.replace(/-/g, '')}`;
  const weekKey = weekStart.replace(/-/g, '');
  sql.push(`INSERT INTO meal_plans (id, user_id, week_start, updated_at) VALUES (${q(planId)}, ${uid}, ${q(weekStart)}::date, NOW());`);
  for (const { day, slot, recipe, servings } of entries) {
    sql.push(`INSERT INTO meal_entries (id, meal_plan_id, date, slot, recipe_id, servings, updated_at) VALUES (${q(`entry_${username}_${weekKey}_${day}_${slot}`)}, ${q(planId)}, ${q(dayStr(day))}::date, ${q(slot)}, ${q(recipe.id)}, ${servings}, NOW());`);
  }

  // Grocery list generated exactly like POST /grocery-lists/from-plan: scale each
  // entry to its servings, aggregate same-family units with the shared helper.
  const scaled = [];
  for (const { recipe, servings } of entries) {
    for (const [name, qty, unit] of recipe.ingredients) {
      scaled.push({
        ingredientId: ingId(name),
        name,
        quantity: scaleQuantity(qty, servings, recipe.servings),
        unit,
      });
    }
  }
  const lines = aggregateIngredients(scaled);
  const listId = `glist_${username}_${weekStart.replace(/-/g, '')}`;
  sql.push(`INSERT INTO grocery_lists (id, user_id, meal_plan_id, week_start, updated_at) VALUES (${q(listId)}, ${uid}, ${q(planId)}, ${q(weekStart)}::date, NOW());`);
  lines.forEach((line, index) => {
    const unit = line.unit ? q(line.unit.slice(0, 20)) : 'NULL';
    const qtySql = line.quantity === null ? 'NULL' : line.quantity;
    sql.push(`INSERT INTO grocery_items (id, grocery_list_id, ingredient_id, name, quantity, unit, source, checked, position, updated_at) VALUES (${q(`gitem_${username}_${weekKey}_${index}`)}, ${q(listId)}, ${q(line.ingredientId)}, ${q(line.name.slice(0, 60))}, ${qtySql}, ${unit}, 'GENERATED', false, ${index}, NOW());`);
  });
}

// --- P9 — seed cloud kitchens, dishes + one sample order (marketplace) ------
const KITCHENS = [
  { id: 'seed_kitchen_spice', owner: 'seed_user_chef', name: 'Spice Route Kitchen', slug: 'spice-route-kitchen', area: 'Koramangala', tagline: 'North Indian comfort food, packed hot and fresh.', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=60' },
  { id: 'seed_kitchen_bake', owner: 'seed_user_baker', name: "Mira's Bake House", slug: 'miras-bake-house', area: 'Indiranagar', tagline: 'Bakes, bowls and quick bites for any hour.', image: 'https://images.unsplash.com/photo-1482049016688-2d3e1b311543?auto=format&fit=crop&w=800&q=60' },
];
// [id, kitchenId, name, description, priceCents, prepTimeMin, isVeg, image, category]
const DISHES = [
  ['seed_dish_spice_paneer', 'seed_kitchen_spice', 'Paneer Butter Masala', 'Creamy tomato-gravy paneer with a spoon of butter.', 18900, 25, 1, 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=60', 'Main Course'],
  ['seed_dish_spice_pulao', 'seed_kitchen_spice', 'Veg Pulao', 'Fragrant basmati rice with seasonal vegetables.', 14900, 20, 1, 'https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=800&q=60', 'Rice & Biryani'],
  ['seed_dish_spice_omelette', 'seed_kitchen_spice', 'Masala Omelette', 'Three-egg masala omelette with onion and green chilli.', 9900, 12, 0, 'https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=800&q=60', 'Breakfast'],
  ['seed_dish_spice_dal', 'seed_kitchen_spice', 'Dal Makhani', 'Slow-cooked black lentils finished with cream.', 16900, 30, 1, 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=60', 'Main Course'],
  ['seed_dish_spice_paratha', 'seed_kitchen_spice', 'Aloo Paratha', 'Two stuffed potato parathas with curd and pickle.', 7900, 15, 1, 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=60', 'Breakfast'],
  ['seed_dish_spice_chole', 'seed_kitchen_spice', 'Chole Bhature', 'Spiced chickpeas with two fluffy bhature.', 15900, 25, 1, 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=800&q=60', 'Main Course'],
  ['seed_dish_bake_cookies', 'seed_kitchen_bake', 'Chocolate Chip Cookies (6 pc)', 'Warm, chewy cookies loaded with dark chocolate.', 12900, 10, 1, 'https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=800&q=60', 'Desserts'],
  ['seed_dish_bake_pizza', 'seed_kitchen_bake', 'Margherita Pizza', 'Thin-crust pizza with tomato, basil and mozzarella.', 21900, 30, 1, 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=800&q=60', 'Breads & Pizzas'],
  ['seed_dish_bake_smoothie', 'seed_kitchen_bake', 'Mango Banana Smoothie', 'Mango and banana blended with chilled milk.', 9900, 5, 1, 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=60', 'Beverages'],
  ['seed_dish_bake_yogurt', 'seed_kitchen_bake', 'Greek Yogurt Bowl', 'Thick yoghurt with honey, granola and seasonal fruit.', 13900, 5, 1, 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=800&q=60', 'Breakfast'],
  ['seed_dish_bake_butterchicken', 'seed_kitchen_bake', 'Butter Chicken', 'Tandoori chicken simmered in a silky tomato-butter gravy.', 24900, 35, 0, 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=800&q=60', 'Main Course'],
];
const dishById = new Map(DISHES.map((d) => [d[0], d]));
const DELIVERY_FEE_CENTS = 2500;
const SAMPLE_ORDER = {
  id: 'seed_order_1',
  username: 'rajgupta',
  kitchenId: 'seed_kitchen_spice',
  status: 'PREPARING',
  address: 'Flat 302, Lake View Apartments, Koramangala 5th Block, Bengaluru, Karnataka 560034',
  recipientName: 'Raj Gupta',
  phone: '9876543210',
  pincode: '560034',
  line1: 'Flat 302, Lake View Apartments',
  line2: 'Koramangala 5th Block',
  landmark: 'Near Forum Mall',
  city: 'Bengaluru',
  state: 'Karnataka',
  note: 'Less spicy, extra onions please.',
  items: [
    ['seed_dish_spice_paneer', 1],
    ['seed_dish_spice_paratha', 2],
  ],
};

// Re-seed only the seed-prefixed reference rows; real accounts' orders are untouched.
sql.push(`DELETE FROM order_items WHERE order_id LIKE 'seed_order_%';`);
sql.push(`DELETE FROM orders WHERE id LIKE 'seed_order_%';`);
sql.push(`DELETE FROM dishes WHERE kitchen_id LIKE 'seed_kitchen_%' OR id LIKE 'seed_dish_%';`);
sql.push(`DELETE FROM kitchens WHERE id LIKE 'seed_kitchen_%';`);

for (const k of KITCHENS) {
  sql.push(`INSERT INTO kitchens (id, owner_id, name, slug, area, tagline, image_url, is_open, updated_at) VALUES (${q(k.id)}, ${q(k.owner)}, ${q(k.name)}, ${q(k.slug)}, ${q(k.area)}, ${q(k.tagline)}, ${q(k.image)}, TRUE, NOW());`);
}
for (const [id, kitchenId, name, description, priceCents, prepTimeMin, isVeg, image, category] of DISHES) {
  sql.push(`INSERT INTO dishes (id, kitchen_id, name, description, category, price_cents, prep_time_min, is_veg, available, image_url, updated_at) VALUES (${q(id)}, ${q(kitchenId)}, ${q(name)}, ${q(description)}, ${q(category)}, ${priceCents}, ${prepTimeMin}, ${bool(isVeg)}, TRUE, ${q(image)}, NOW());`);
}

const orderLines = SAMPLE_ORDER.items.map(([dishId, quantity]) => {
  const dish = dishById.get(dishId);
  if (!dish) throw new Error(`Sample order references unknown dish: ${dishId}`);
  return { dishId, name: dish[2], priceCents: dish[4], quantity };
});
const orderSubtotal = orderLines.reduce((n, l) => n + l.priceCents * l.quantity, 0);
const o = SAMPLE_ORDER;
sql.push(`INSERT INTO orders (id, user_id, kitchen_id, status, address, recipient_name, phone, pincode, line1, line2, landmark, city, state, note, subtotal_cents, delivery_fee_cents, total_cents, placed_at, updated_at) VALUES (${q(o.id)}, ${uidExpr(o.username)}, ${q(o.kitchenId)}, ${q(o.status)}, ${q(o.address)}, ${q(o.recipientName)}, ${q(o.phone)}, ${q(o.pincode)}, ${q(o.line1)}, ${q(o.line2)}, ${q(o.landmark)}, ${q(o.city)}, ${q(o.state)}, ${q(o.note)}, ${orderSubtotal}, ${DELIVERY_FEE_CENTS}, ${orderSubtotal + DELIVERY_FEE_CENTS}, NOW() - INTERVAL '18 minutes', NOW() - INTERVAL '8 minutes');`);
sql.push(`INSERT INTO order_status_events (id, order_id, status, created_at) VALUES
  (${q(`${o.id}_hist_placed`)}, ${q(o.id)}, 'PLACED', NOW() - INTERVAL '18 minutes'),
  (${q(`${o.id}_hist_accepted`)}, ${q(o.id)}, 'ACCEPTED', NOW() - INTERVAL '15 minutes'),
  (${q(`${o.id}_hist_preparing`)}, ${q(o.id)}, 'PREPARING', NOW() - INTERVAL '8 minutes');`);
orderLines.forEach((l, index) => {
  sql.push(`INSERT INTO order_items (id, order_id, dish_id, name, price_cents, quantity) VALUES (${q(`${SAMPLE_ORDER.id}_item_${index}`)}, ${q(SAMPLE_ORDER.id)}, ${q(l.dishId)}, ${q(l.name)}, ${l.priceCents}, ${l.quantity});`);
});

// --- run -------------------------------------------------------------------
const main = async () => {
  const hasher = new PasswordHasher();
  const hash = await hasher.hash('Demo1234!');
  const script = sql.join('\n').replace(/'__HASH__'/g, q(hash));

  const file = join(tmpdir(), 'recipehub-seed.sql');
  writeFileSync(file, script, 'utf8');
  try {
    execFileSync('pnpm', ['exec', 'prisma', 'db', 'execute', '--file', file], {
      cwd: process.cwd(),
      shell: true,
      stdio: ['ignore', 'inherit', 'inherit'],
    });
    const aliasCount = ingredients.reduce((n, r) => n + r[4].length, 0);
    const stepCount = recipes.reduce((n, r) => n + r.steps.length, 0);
    const linkCount = recipes.reduce((n, r) => n + r.ingredients.length, 0);
    console.log(`Seeded: ${categories.length} categories, ${cuisines.length} cuisines,`);
    console.log(`${ingredients.length} ingredients + ${aliasCount} aliases,`);
    console.log(`${recipes.length} recipes (${linkCount} ingredient links, ${stepCount} steps), 3 demo cooks (password: Demo1234!), 6 five-star reviews for testimonials.`);
    console.log(`Social demo activity: ${socialCounts.ratings} ratings, ${socialCounts.likes} likes, ${socialCounts.comments} comments, ${socialCounts.attempts} cooked attempts across the Indian collection.`);
    console.log(`${KITCHENS.length} cloud kitchens, ${DISHES.length} dishes, 1 sample order (seed_order_1) with delivery history.`);
    console.log(`Admin account: demo_admin (password: Demo1234!).`);
  } finally {
    rmSync(file, { force: true });
  }
};

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

export { recipes, typedRecipes, ingredients, planEntriesByUser, planUsers, poolByCategory, socialCounts, sql };

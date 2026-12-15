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
import { join } from 'node:path';
import { PasswordHasher } from '@nestjs/authentication';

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
  ['Onion', 'vegetable', 1, 0, ['onions', 'pyaz']],
  ['Tomato', 'vegetable', 1, 0, ['tomatoes', 'tamatar']],
  ['Garlic', 'vegetable', 1, 0, ['garlic cloves']],
  ['Ginger', 'vegetable', 1, 0, ['adrak']],
  ['Carrot', 'vegetable', 1, 0, ['gajar', 'carrots']],
  ['Cabbage', 'vegetable', 1, 0, ['patta gobhi']],
  ['Cauliflower', 'vegetable', 1, 0, ['phool gobhi', 'gobi']],
  ['Broccoli', 'vegetable', 1, 0, []],
  ['Spinach', 'vegetable', 1, 0, ['palak']],
  ['Pumpkin', 'vegetable', 1, 0, ['kaddu']],
  ['Cucumber', 'vegetable', 1, 0, ['kheera']],
  ['Capsicum', 'vegetable', 1, 0, ['bell pepper', 'shimla mirch']],
  ['Green Chilli', 'spice', 1, 0, ['hari mirch', 'green chili']],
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
  ['Basmati Rice', 'grain', 1, 0, []],
  ['Whole Wheat Flour', 'grain', 1, 0, ['atta']],
  ['All Purpose Flour', 'grain', 1, 0, ['maida', 'plain flour']],
  ['Bread', 'grain', 1, 0, ['bread slices']],
  ['Pasta', 'grain', 1, 0, ['penne', 'spaghetti']],
  ['Noodles', 'grain', 1, 0, ['chow mein']],
  ['Oats', 'grain', 1, 0, []],
  ['Barley', 'grain', 1, 0, ['jau']],
  ['Millet', 'grain', 1, 0, ['bajra', 'ragi']],
  ['Semolina', 'grain', 1, 0, ['suji', 'rava']],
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
  ['Ghee', 'dairy', 1, 0, []],
  ['Yogurt', 'dairy', 1, 0, ['curd', 'dahi']],
  ['Fresh Cream', 'dairy', 1, 0, ['heavy cream', 'malai']],
  ['Cheese', 'dairy', 1, 0, []],
  ['Paneer', 'dairy', 1, 0, ['cottage cheese']],
  ['Mozzarella', 'dairy', 1, 0, []],
  ['Cheddar', 'dairy', 1, 0, []],
  ['Condensed Milk', 'dairy', 1, 0, []],
  ['Buttermilk', 'dairy', 1, 0, ['chaas', 'lassi']],
  // meat, fish, egg
  ['Chicken', 'meat', 0, 0, ['chicken pieces']],
  ['Chicken Breast', 'meat', 0, 0, []],
  ['Mutton', 'meat', 0, 0, ['goat meat']],
  ['Lamb', 'meat', 0, 0, []],
  ['Beef', 'meat', 0, 0, []],
  ['Pork', 'meat', 0, 0, []],
  ['Prawns', 'meat', 0, 0, ['shrimp']],
  ['Fish', 'meat', 0, 0, ['machli']],
  ['Salmon', 'meat', 0, 0, []],
  ['Tuna', 'meat', 0, 0, []],
  ['Egg', 'meat', 0, 0, ['eggs', 'anda']],
  ['Sausage', 'meat', 0, 0, []],
  ['Bacon', 'meat', 0, 0, []],
  ['Minced Meat', 'meat', 0, 0, ['keema', 'ground meat']],
  // spices
  ['Salt', 'spice', 1, 1, ['namak']],
  ['Black Pepper', 'spice', 1, 0, ['kali mirch']],
  ['Red Chilli Powder', 'spice', 1, 0, ['lal mirch powder', 'chili powder']],
  ['Turmeric', 'spice', 1, 0, ['haldi']],
  ['Cumin', 'spice', 1, 0, ['jeera', 'cumin seeds']],
  ['Coriander Powder', 'spice', 1, 0, ['dhania powder']],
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
];

// --- demo recipes ----------------------------------------------------------
const stapleByName = new Map(ingredients.map(([name, , , isStaple]) => [name, isStaple]));
const recipes = [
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
];

// --- build SQL -------------------------------------------------------------
const sql = [];
sql.push('-- RecipeHub seed (generated by prisma/seed.mjs)');
sql.push(`-- catalog: ${categories.length} categories, ${cuisines.length} cuisines, ${ingredients.length} ingredients`);

// demo users: replace prior seed users (cascade clears their recipes)
sql.push(`DELETE FROM users WHERE username IN ('demo_chef', 'demo_baker');`);
for (const [id, name, username, email] of [
  ['seed_user_chef', 'Chef Arjun', 'demo_chef', 'demo_chef@recipehub.test'],
  ['seed_user_baker', 'Baker Mira', 'demo_baker', 'demo_baker@recipehub.test'],
]) {
  // password hash appended at runtime (async) — placeholder replaced later
  sql.push(`INSERT INTO users (id, name, username, email, password_hash, bio, interests, updated_at) VALUES (${q(id)}, ${q(name)}, ${q(username)}, ${q(email)}, '__HASH__', ${q('Seed account for demo recipes.')}, ARRAY['indian','baking']::TEXT[], NOW());`);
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

// demo recipes (fresh each run)
sql.push(`DELETE FROM recipes WHERE id LIKE 'seed_recipe_%';`);
for (const r of recipes) {
  const catSlug = norm(r.category).replace(/\s+/g, '-');
  const cusSlug = norm(r.cuisine).replace(/\s+/g, '-');
  sql.push(`INSERT INTO recipes (id, user_id, title, slug, description, cover_image_url, prep_time_min, cook_time_min, servings, category_id, cuisine_id, visibility, is_veg, updated_at) VALUES (${q(r.id)}, ${q(`seed_user_${r.user === 'demo_chef' ? 'chef' : 'baker'}`)}, ${q(r.title)}, ${q(r.slug)}, ${q(r.description)}, ${q(r.cover)}, ${r.prep}, ${r.cook}, ${r.servings}, ${q(`cat_${catSlug}`)}, ${q(`cus_${cusSlug}`)}, 'PUBLIC', ${bool(r.isVeg)}, NOW());`);
  r.ingredients.forEach(([name, qty, unit, optional], i) => {
    sql.push(`INSERT INTO recipe_ingredients (id, recipe_id, ingredient_id, quantity, unit, is_optional, is_staple, position) VALUES (${q(`ri_${r.id}_${i}`)}, ${q(r.id)}, ${q(ingId(name))}, ${qty}, ${q(unit)}, ${bool(optional)}, ${bool(stapleByName.get(name) ?? 0)}, ${i});`);
  });
  r.steps.forEach((text, i) => {
    sql.push(`INSERT INTO instructions (id, recipe_id, "stepNumber", text) VALUES (${q(`ins_${r.id}_${i}`)}, ${q(r.id)}, ${i + 1}, ${q(text)});`);
  });
}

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
    console.log(`${recipes.length} recipes (${linkCount} ingredient links, ${stepCount} steps), 2 demo users (password: Demo1234!).`);
  } finally {
    rmSync(file, { force: true });
  }
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

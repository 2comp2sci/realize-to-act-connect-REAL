// Catalog behind the supply request form on the Search page. It mirrors the
// subtype structure of the Realize to Act school request form on Tally
// (https://tally.so/r/q4VR7Y): picking a category, subtype or sub-subtype
// reveals the next level, and every final type (a node with no children)
// takes its own quantity.
//
// A node is one checkbox. Nodes with `children` open a nested group when
// checked; nodes without children are line items with a quantity, unless
// `noQuantity` is set (free-text "Other" entries). `questions` are
// tick-the-options follow-ups and `details` are free-text follow-ups; both
// show once their node (or, on a category, the tab) is in use.

export interface CatalogQuestion {
  id: string;
  label: string;
  options: string[];
  /** true: tick any number of options; false: pick one. */
  multi: boolean;
}

export interface CatalogDetailField {
  id: string;
  label: string;
  placeholder?: string;
  /** Free-text that must be filled in when its node is selected. */
  required?: boolean;
}

export interface CatalogNode {
  id: string;
  label: string;
  /** Heading shown above this node's children once it is checked. */
  prompt?: string;
  /** Short note shown under `prompt`. */
  hint?: string;
  children?: CatalogNode[];
  /** Plural unit for a final type's quantity, e.g. "rolls". */
  unit?: string;
  /** A final type that takes a description instead of a quantity. */
  noQuantity?: boolean;
  questions?: CatalogQuestion[];
  details?: CatalogDetailField[];
}

export interface CatalogCategory extends CatalogNode {
  /** One-line summary shown on the category tab panel. */
  description: string;
  children: CatalogNode[];
}

const GRADE_BANDS = ['Kindergarten - 2nd grade', '3rd grade - 5th grade', '6th grade - 8th grade', '9th grade - 12th grade'];

const APPAREL_SIZES = [
  'Kids XS', 'Kids S', 'Kids M', 'Kids L', 'Kids XL',
  'Adult XS', 'Adult S', 'Adult M', 'Adult L', 'Adult XL', 'Adult XXL', 'Adult XXXL',
];

const SOCK_SIZES = [
  'Kids XS (1Y-3Y)', 'Kids S (3Y-5Y)', 'Kids M (5Y-7Y)',
  'Adult S (4W-6W)', 'Adult M (6W-10W; 6M-8M)', 'Adult L (10W-13W; 8M-12M)', 'Adult XL (12M-15M)',
];

const slug = (label: string) =>
  label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Final types that only need a quantity, e.g. leaves('rolls', ['Paper towels']). */
const leaves = (unit: string, labels: string[]): CatalogNode[] =>
  labels.map(label => ({ id: slug(label), label, unit }));

/** One quantity per size, as on the Tally clothing questions. */
const sizes = (unit: string, labels: string[] = APPAREL_SIZES): CatalogNode[] => leaves(unit, labels);

const otherItem = (label: string, placeholder: string): CatalogNode => ({
  id: 'other',
  label: 'Other',
  noQuantity: true,
  details: [{ id: 'description', label, placeholder, required: true }],
});

export const REQUEST_CATALOG: CatalogCategory[] = [
  {
    id: 'backpacks',
    label: 'Backpacks',
    description: 'Solid color and clear transparent backpacks.',
    prompt: 'What kinds of backpacks would you be needing?',
    questions: [
      { id: 'age-groups', label: 'What age groups would these backpacks be for?', options: GRADE_BANDS, multi: true },
    ],
    children: [
      {
        id: 'solid',
        label: 'Solid backpacks (color, not clear) (15" and 17")',
        prompt: 'How many solid (not clear) backpacks would you need for each grade band?',
        children: leaves('backpacks', ['K - 4th grade', '5th - 8th grade', '9th - 12th grade']),
      },
      {
        id: 'clear',
        label: 'Clear backpacks (transparent) (17")',
        unit: 'backpacks',
        questions: [
          {
            id: 'mandate',
            label: 'Tell us more about your clear backpack requirements',
            options: [
              'My school district mandated clear backpacks this year for the first time',
              'My school district has had a clear backpacks mandate in the recent past',
              'The clear backpack mandate is for K-12 students',
              'The clear backpack mandate is for older students',
              'Other',
            ],
            multi: true,
          },
        ],
        details: [{ id: 'requirement-details', label: 'Additional details about the clear backpack requirement' }],
      },
    ],
    details: [
      {
        id: 'notes',
        label: 'Anything else about backpacks that would be helpful?',
        placeholder: 'e.g. different amounts for different age groups, when they are needed by',
      },
    ],
  },
  {
    id: 'school-supplies',
    label: 'School Supplies',
    description: 'Individually packaged kits and bulk supplies.',
    prompt: 'What school supplies would you need for the school year?',
    children: [
      {
        id: 'kits',
        label: 'Individually packaged school supply kits',
        unit: 'kits',
        questions: [
          {
            id: 'pack-into-backpacks',
            label: 'Would you like the kits packed into the backpacks (if backpacks were requested)?',
            options: [
              'Yes - pack into backpacks',
              'No - students will pick them out separately from backpacks',
              'N/A - did not request any backpacks this year',
            ],
            multi: false,
          },
        ],
        details: [
          {
            id: 'kit-contents',
            label: 'Each kit contains 1 handwritten note, 1 composition notebook, 1 spiral notebook, 1 pencil pouch, 1 backpack, 2 pencils, 1 eraser and 1 folder. Want a different set?',
            placeholder: 'Optional: describe a different kit',
          },
        ],
      },
      {
        id: 'notebooks',
        label: 'Notebooks',
        prompt: 'What kinds of notebooks would you need?',
        children: [
          {
            id: 'wide-ruled',
            label: 'Wide-ruled',
            prompt: 'Would these wide-ruled notebooks be...',
            children: leaves('notebooks', ['Spiral', 'Composition']),
          },
          {
            id: 'college-ruled',
            label: 'College-ruled',
            prompt: 'Would these college-ruled notebooks be...',
            children: leaves('notebooks', ['Spiral', 'Composition']),
          },
        ],
      },
      { id: 'binders', label: 'Binders', unit: 'binders' },
      { id: 'erasers', label: 'Erasers', unit: 'erasers' },
      {
        id: 'pencils-pens',
        label: 'Pencils/Pens',
        prompt: 'What kinds of pencils/pens would you need?',
        children: [
          { id: 'mechanical-pencils', label: 'Mechanical pencils', unit: 'pencils' },
          { id: '2-pencils', label: '#2 pencils', unit: 'pencils' },
          { id: 'pens', label: 'Pens', unit: 'pens' },
          { id: 'colored-pencils', label: 'Colored pencils', unit: 'colored pencils' },
        ],
      },
      { id: 'calculators', label: 'Calculators', unit: 'calculators' },
      { id: 'rulers', label: 'Rulers', unit: 'rulers' },
      { id: 'folders', label: 'Folders', unit: 'folders' },
      { id: 'markers', label: 'Markers', unit: 'markers' },
      { id: 'crayons', label: 'Crayons', unit: 'crayons' },
      {
        id: 'glue',
        label: 'Glue',
        prompt: 'What kind of glue would you need?',
        children: [
          { id: 'liquid-glue', label: 'Liquid glue', unit: 'bottles' },
          { id: 'glue-sticks', label: 'Glue sticks', unit: 'glue sticks' },
        ],
      },
      { id: 'sticky-notes', label: 'Sticky notes', unit: 'packs' },
      { id: 'highlighters', label: 'Highlighters', unit: 'highlighters' },
      { id: 'sharpies', label: 'Sharpies', unit: 'sharpies' },
      { id: 'tape', label: 'Tape', unit: 'rolls' },
      {
        id: 'headphones',
        label: 'Headphones',
        prompt: 'What kinds of headphones would you need?',
        children: leaves('headphones', ['Over-ear headphones', 'Wired in-ear headphones']),
      },
      otherItem('What other school supplies would be needed, and how many?', 'e.g. 40 pencil sharpeners'),
    ],
    questions: [
      {
        id: 'delivery',
        label: 'I would like school supplies:',
        options: [
          'Packed in backpacks',
          'Packed together for students to pick up along with new backpacks',
          'Delivered directly to the administrator/teachers',
          'Other',
        ],
        multi: true,
      },
    ],
    details: [
      { id: 'age-groups', label: 'What age groups of students are these school supplies for?' },
      { id: 'preferences', label: 'What are your color/type/material preferences?' },
      { id: 'per-backpack', label: 'Which school supplies, and how many, would you like packed in 1 student backpack?' },
      { id: 'direct-delivery', label: 'Which supplies would you like delivered directly to admin/school?' },
    ],
  },
  {
    id: 'hygiene',
    label: 'Hygiene Products',
    description: 'Deodorant, menstrual products and everyday essentials.',
    prompt: 'What kinds of hygiene products would you need?',
    children: [
      {
        id: 'deodorant',
        label: 'Deodorant',
        prompt: 'What kind of deodorant would you need?',
        children: leaves('deodorants', ['Spray deodorant', 'Stick deodorant']),
      },
      {
        id: 'menstrual',
        label: 'Menstrual products',
        prompt: 'What kinds of menstrual products would you need?',
        children: [
          { id: 'pads', label: 'Pads', unit: 'pads' },
          { id: 'tampons', label: 'Tampons', unit: 'tampons' },
        ],
      },
      { id: 'chapstick', label: 'Chapstick', unit: 'chapsticks' },
      { id: 'mints', label: 'Mints', unit: 'packs' },
      { id: 'tissues', label: 'Tissues', unit: 'packs' },
      { id: 'cough-drops', label: 'Cough drops', unit: 'cough drops' },
      otherItem('What other hygiene products would be needed, and how many?', 'e.g. 100 travel toothbrush kits'),
    ],
    details: [
      {
        id: 'notes',
        label: 'Anything else about hygiene products that would be helpful?',
        placeholder: 'e.g. what age group they serve, when they are needed by',
      },
    ],
  },
  {
    id: 'books',
    label: 'Books',
    description: 'Books by age group, genre and subject.',
    prompt: 'How many books would you need?',
    questions: [
      { id: 'age-groups', label: 'What age groups would these books be for?', options: GRADE_BANDS, multi: true },
    ],
    children: [{ id: 'books', label: 'Books', unit: 'books' }],
    details: [
      { id: 'genres', label: 'What genres would you need?', placeholder: 'e.g. fantasy, mystery, nonfiction/memoir, textbook' },
      {
        id: 'subjects',
        label: 'What subjects would you need?',
        placeholder: 'School subjects like science or history, or topics such as war or coming of age',
      },
      { id: 'titles', label: 'Do any titles come to mind specifically?' },
    ],
  },
  {
    id: 'cleaning',
    label: 'Cleaning Supplies',
    description: 'Wipes, paper towels, disinfectants and detergent.',
    prompt: 'What kinds of cleaning products would you need?',
    children: [
      { id: 'paper-towels', label: 'Paper towels', unit: 'rolls' },
      { id: 'baby-wipes', label: 'Baby wipes', unit: 'packs' },
      { id: 'disinfecting-wipes', label: 'Disinfecting wipes', unit: 'packs' },
      { id: 'disinfecting-spray', label: 'Disinfecting spray', unit: 'sprays' },
      { id: 'sponges', label: 'Sponges', unit: 'sponges' },
      { id: 'dish-soap', label: 'Dish soap', unit: 'bottles' },
      {
        id: 'disinfecting-liquid',
        label: 'Disinfecting liquid / all-purpose cleaner (Clorox, Pine-Sol, Fabuloso, etc.)',
        unit: 'containers',
      },
      { id: 'laundry-detergent', label: 'Laundry detergent', unit: 'containers' },
      otherItem('What other cleaning products would be needed, and how many?', 'e.g. 20 brooms'),
    ],
    details: [
      {
        id: 'notes',
        label: 'Anything else about cleaning products that would be helpful?',
        placeholder: 'e.g. what age group they serve, when they are needed by',
      },
    ],
  },
  {
    id: 'clothing',
    label: 'Clothes',
    description: 'Shirts, pants, uniforms, socks, shoes and coats by size.',
    prompt: 'What kinds of clothing would you need?',
    questions: [
      { id: 'age-groups', label: 'What age groups would the clothing be for?', options: GRADE_BANDS, multi: true },
    ],
    children: [
      {
        id: 't-shirts',
        label: 'T-shirts',
        prompt: 'Select the sizes that apply:',
        children: sizes('t-shirts'),
        details: [{ id: 'material', label: 'Type(s) and preferred material of the shirts', placeholder: 'e.g. cotton' }],
      },
      { id: 'pants', label: 'Pants', prompt: 'Select the sizes that apply:', children: sizes('pants') },
      {
        id: 'dress-clothes',
        label: 'Dress clothes',
        prompt: 'Select the sizes that apply:',
        children: sizes('pieces'),
        details: [{ id: 'kinds', label: 'What kinds of dress clothes would you need?', placeholder: 'e.g. blazer, dress' }],
      },
      {
        id: 'uniforms',
        label: 'Uniforms',
        prompt: 'Select the sizes that apply:',
        children: sizes('pieces'),
        details: [
          { id: 'kinds', label: 'What kinds of uniform clothes would you need?', placeholder: 'e.g. formal shirt, pants, skirt' },
        ],
      },
      { id: 'underwear', label: 'Underwear', prompt: 'Select the sizes that apply:', children: sizes('pairs') },
      {
        id: 'socks',
        label: 'Socks',
        prompt: "Select the sizes that apply (men's, women's and youth shoe sizes where indicated):",
        children: sizes('pairs', SOCK_SIZES),
      },
      {
        id: 'shoes',
        label: 'Shoes',
        unit: 'pairs',
        details: [
          {
            id: 'preferences',
            label: "Size range, color and other preferences. Shoes can't be provided in bulk, so this helps match you with partners who can provide them.",
            placeholder: 'e.g. 3Y-5Y sneakers, black and white',
            required: true,
          },
        ],
      },
      {
        id: 'coats',
        label: 'Coats',
        prompt: 'Select the sizes that apply:',
        children: sizes('coats'),
        details: [{ id: 'preferences', label: 'Materials, colors and other preferences for coats', placeholder: 'e.g. raincoats, sweaters, cotton' }],
      },
    ],
  },
  {
    id: 'food',
    label: 'Food',
    description: 'Snacks, nonperishables and frozen food.',
    prompt: 'What kinds of food would be most helpful?',
    children: [
      {
        id: 'snacks',
        label: 'Snacks (granola bars, fruit snacks, crackers, cookies, etc.)',
        prompt: 'What kinds of snacks would you need?',
        children: [
          { id: 'granola-bars', label: 'Granola bars', unit: 'bars' },
          { id: 'fruit-snacks', label: 'Fruit snacks', unit: 'packs' },
          { id: 'crackers-goldfish', label: 'Crackers/Goldfish', unit: 'packs' },
          { id: 'pretzels', label: 'Pretzels', unit: 'packs' },
          { id: 'chips-cookies', label: 'Chips/cookies', unit: 'packs' },
        ],
      },
      {
        id: 'nonperishables',
        label: 'Nonperishable food items (mac and cheese, canned soup/fruit/veg, etc.)',
        prompt: 'What kinds of nonperishable food items would you need?',
        children: [
          { id: 'mac-and-cheese', label: 'Mac and cheese', unit: 'packs' },
          { id: 'canned-soup', label: 'Canned soup', unit: 'cans' },
          { id: 'canned-fruit', label: 'Canned fruit', unit: 'cans' },
          { id: 'canned-vegetables', label: 'Canned vegetables', unit: 'cans' },
        ],
      },
      {
        id: 'frozen',
        label: 'Frozen food (fruit/veg, meals, waffles, ice cream, etc.)',
        prompt: 'What kinds of frozen food would you need?',
        children: [
          { id: 'waffles', label: 'Waffles', unit: 'boxes' },
          { id: 'fruit-veg', label: 'Fruit/veg', unit: 'packs' },
          { id: 'reheatable-meals', label: 'Reheatable meals', unit: 'meals' },
          { id: 'ice-cream', label: 'Ice cream', unit: 'boxes/cartons' },
        ],
      },
      otherItem('What food is needed, and how much?', 'e.g. 50 boxes of cereal'),
    ],
  },
  {
    id: 'service-science',
    label: 'Service & Science Resources',
    description: 'TIME for Kids magazines, "What Sparks You" workshops and STEM kits.',
    prompt: 'Select any resources you would be interested in (quantities are numbers of students):',
    children: [
      { id: 'time-for-kids', label: 'TIME for Kids Service Stars Magazines for K-6 students', unit: 'students' },
      {
        id: 'what-sparks-you',
        label: '"What Sparks You" Workshop for Pre-K to 12 students',
        unit: 'students',
        questions: [
          { id: 'format', label: 'Would you prefer an in-person or virtual workshop?', options: ['In-person', 'Virtual'], multi: false },
        ],
      },
      { id: 'stem-kits', label: 'STEM Kits with a DIY Hoop Glider Activity (K-12)', unit: 'students' },
      otherItem('What resource is needed, how much of it, and anything else helpful for distributing?', ''),
    ],
    details: [{ id: 'age-group', label: 'What is the age group of the students?' }],
  },
  {
    id: 'other',
    label: 'Other',
    description: 'Anything not covered by the categories above.',
    children: [
      {
        id: 'other-resource',
        label: 'Other resource',
        noQuantity: true,
        details: [
          {
            id: 'description',
            label: 'What resource is needed, how much of it, and anything else helpful for distributing?',
            placeholder: 'Questions to consider: what age group is it needed for? When is it needed by?',
            required: true,
          },
        ],
      },
    ],
  },
];

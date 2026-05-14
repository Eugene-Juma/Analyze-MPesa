import type { TransactionCategory, TransactionType } from '@/types';
import type { ParsedTransaction } from './mpesa-parser';

// =====================================================
// Category definitions with colors for the UI
// =====================================================
export const CATEGORY_CONFIG: Record<
  TransactionCategory,
  { label: string; emoji: string; color: string; description: string }
> = {
  food_restaurants: {
    label: 'Food & Restaurants',
    emoji: '🍔',
    color: '#FF6B35',
    description: 'Restaurants, fast food, supermarkets',
  },
  transport: {
    label: 'Transport',
    emoji: '🚌',
    color: '#0EA5E9',
    description: 'Matatu, Uber, fuel, parking',
  },
  utilities: {
    label: 'Utilities',
    emoji: '💡',
    color: '#F59E0B',
    description: 'Electricity (KPLC), water, waste',
  },
  airtime_data: {
    label: 'Airtime & Data',
    emoji: '📱',
    color: '#00C896',
    description: 'Airtime, data bundles, subscriptions',
  },
  banking: {
    label: 'Banking',
    emoji: '🏦',
    color: '#7C3AED',
    description: 'Bank transfers, M-Shwari, KCB M-Pesa',
  },
  healthcare: {
    label: 'Healthcare',
    emoji: '🏥',
    color: '#EC4899',
    description: 'Hospitals, pharmacies, insurance',
  },
  shopping: {
    label: 'Shopping',
    emoji: '🛒',
    color: '#8B5CF6',
    description: 'Retail stores, online shopping',
  },
  entertainment: {
    label: 'Entertainment',
    emoji: '🎬',
    color: '#F97316',
    description: 'Netflix, DSTV, games, events',
  },
  education: {
    label: 'Education',
    emoji: '🎓',
    color: '#06B6D4',
    description: 'School fees, books, courses',
  },
  person_to_person: {
    label: 'Person to Person',
    emoji: '👤',
    color: '#64748b',
    description: 'Send/receive money to/from individuals',
  },
  business: {
    label: 'Business',
    emoji: '💼',
    color: '#0EA5E9',
    description: 'Business payments, supplier payments',
  },
  government: {
    label: 'Government',
    emoji: '🏛️',
    color: '#475569',
    description: 'KRA, NTSA, county services, eCitizen',
  },
  charges_fees: {
    label: 'Charges & Fees',
    emoji: '💳',
    color: '#94a3b8',
    description: 'M-Pesa transaction fees, charges',
  },
  other: {
    label: 'Other',
    emoji: '📦',
    color: '#6B7280',
    description: 'Uncategorized transactions',
  },
};

// =====================================================
// Keyword-based categorization rules
// =====================================================
interface CategoryRule {
  category: TransactionCategory;
  keywords: string[];
  paybillNumbers?: string[];
  tillPatterns?: RegExp[];
}

const CATEGORIZATION_RULES: CategoryRule[] = [
  {
    category: 'utilities',
    keywords: ['kplc', 'kenya power', 'nairobi water', 'nawasco', 'nwsc', 'nema', 'electricity', 'water bill', 'garbage'],
    paybillNumbers: ['888880', '888884', '20561', '504700', '501800'],
  },
  {
    category: 'airtime_data',
    keywords: ['airtime', 'bundles', 'data bundle', 'safaricom', 'airtel', 'telkom', 'faiba'],
    paybillNumbers: ['400200', '400201', '400203'],
  },
  {
    category: 'banking',
    keywords: ['m-shwari', 'mshwari', 'kcb mpesa', 'kcb m-pesa', 'fuliza', 'equity', 'cooperative', 'stanchart', 'absa', 'standard chartered', 'bank transfer', 'dtb', 'ncba'],
    paybillNumbers: ['522533', '522522', '329329', '220220', '911'],
  },
  {
    category: 'food_restaurants',
    keywords: ['java', 'kfc', 'artcaffe', 'dominos', 'pizza', 'nairobi java', 'chicken', 'restaurant', 'eatery', 'carrefour', 'nakumatt', 'naivas', 'quickmart', 'tuskys', 'food'],
    tillPatterns: [/^naivas/i, /^carrefour/i, /^quickmart/i],
  },
  {
    category: 'transport',
    keywords: ['uber', 'bolt', 'little', 'taxify', 'bus', 'matatu', 'fuel', 'kenol', 'shell', 'total', 'rubis', 'oil libya', 'parking', 'expressway', 'kenya railways', 'sgr'],
    paybillNumbers: ['898630'],
  },
  {
    category: 'healthcare',
    keywords: ['hospital', 'clinic', 'pharmacy', 'chemist', 'nhif', 'aap', 'aga khan', 'nairobi hospital', 'kenyatta', 'doctor', 'medical', 'health', 'dentist'],
    paybillNumbers: ['200999', '700600'],
  },
  {
    category: 'education',
    keywords: ['school', 'university', 'college', 'tuition', 'fees', 'uon', 'ku', 'kenyatta university', 'strathmore', 'helb'],
  },
  {
    category: 'entertainment',
    keywords: ['netflix', 'showmax', 'dstv', 'gotv', 'canal', 'spotify', 'youtube', 'cinema', 'movies', 'century', 'imax'],
    paybillNumbers: ['637498', '251020'],
  },
  {
    category: 'shopping',
    keywords: ['jumia', 'kilimall', 'masoko', 'amazon', 'aliexpress', 'clothing', 'shoes', 'fashion', 'boutique'],
  },
  {
    category: 'government',
    keywords: ['kra', 'ntsa', 'ecitizen', 'county', 'nairobi city', 'kfs', 'government', 'immigration', 'passport'],
    paybillNumbers: ['572572', '572522'],
  },
  {
    category: 'charges_fees',
    keywords: ['charge', 'transaction fee', 'service fee', 'withdrawal charge', 'safaricom charge'],
  },
  {
    category: 'person_to_person',
    keywords: ['send money', 'received from', 'sent to', 'transfer to', 'transfer from'],
  },
];

// =====================================================
// Categorize a single transaction
// =====================================================
export function categorizeTransaction(txn: ParsedTransaction): TransactionCategory {
  const desc = txn.description.toLowerCase();
  const party = txn.party.toLowerCase();
  const combined = `${desc} ${party}`;

  // Override: transaction charges are always charges_fees
  if (txn.txn_type === 'charges') return 'charges_fees';

  // P2P: send/receive money transactions (unless we can identify business context)
  if (txn.txn_type === 'send_money' || txn.txn_type === 'receive_money') {
    // Check if it matches a known business first
    for (const rule of CATEGORIZATION_RULES) {
      if (rule.category === 'person_to_person') continue;
      if (matchesRule(combined, rule)) return rule.category;
    }
    return 'person_to_person';
  }

  // Bank transfers
  if (txn.txn_type === 'bank_transfer') return 'banking';

  // Airtime
  if (txn.txn_type === 'airtime') return 'airtime_data';

  // Withdrawals are their own type but we track them
  if (txn.txn_type === 'withdraw' || txn.txn_type === 'deposit') {
    return 'banking';
  }

  // Match against categorization rules
  for (const rule of CATEGORIZATION_RULES) {
    if (matchesRule(combined, rule)) return rule.category;
  }

  // Extract paybill number from description
  const paybillMatch = txn.description.match(/(?:Paybill|Business No|PayBill)[:\s]+(\d{4,7})/i);
  if (paybillMatch) {
    const paybillNo = paybillMatch[1];
    for (const rule of CATEGORIZATION_RULES) {
      if (rule.paybillNumbers?.includes(paybillNo)) return rule.category;
    }
  }

  return 'other';
}

function matchesRule(text: string, rule: CategoryRule): boolean {
  for (const keyword of rule.keywords) {
    if (text.includes(keyword.toLowerCase())) return true;
  }
  if (rule.tillPatterns) {
    for (const pattern of rule.tillPatterns) {
      if (pattern.test(text)) return true;
    }
  }
  return false;
}

// =====================================================
// Batch categorize all transactions
// =====================================================
export function categorizeAll(
  transactions: ParsedTransaction[]
): Array<ParsedTransaction & { category: TransactionCategory }> {
  return transactions.map(txn => ({
    ...txn,
    category: categorizeTransaction(txn),
  }));
}

// =====================================================
// Get category config by key
// =====================================================
export function getCategoryConfig(category: TransactionCategory) {
  return CATEGORY_CONFIG[category] ?? CATEGORY_CONFIG.other;
}

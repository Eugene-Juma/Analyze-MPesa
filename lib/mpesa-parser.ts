/**
 * M-Pesa Statement Parser
 *
 * Handles Safaricom M-Pesa PDF statements which are password-protected
 * with a 6-digit code sent by Safaricom via email/SMS.
 *
 * Statement format:
 * Receipt No. | Completion Time | Details | Transaction Status | Paid In | Withdrawn | Balance
 */

import type { Transaction, TransactionType } from '@/types';

export interface ParsedStatement {
  account_name: string;
  phone_number: string;
  period_start: string | null;
  period_end: string | null;
  opening_balance: number;
  closing_balance: number;
  transactions: ParsedTransaction[];
  raw_text: string;
}

export interface ParsedTransaction {
  txn_id: string;
  txn_date: string;
  txn_type: TransactionType;
  amount: number;
  balance_after: number;
  party: string;
  description: string;
  is_credit: boolean;
  raw_text: string;
}

// =====================================================
// Main parser — accepts a Buffer of the PDF and password
// =====================================================
export async function parseMpesaStatement(
  pdfBuffer: Buffer,
  password: string
): Promise<ParsedStatement> {
  const text = await extractTextFromPDF(pdfBuffer, password);
  return parseStatementText(text);
}

// =====================================================
// Extract text from password-protected PDF using pdfjs-dist
// =====================================================
async function extractTextFromPDF(buffer: Buffer, password: string): Promise<string> {
  // Dynamic import to avoid SSR issues and allow webpack to externalize
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.js');

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    password: password,
    useWorkerFetch: false,
    isEvalSupported: false,
    useSystemFonts: true,
  });

  let pdf: any;
  try {
    pdf = await loadingTask.promise;
  } catch (err: any) {
    if (err?.name === 'PasswordException' || err?.code === 1 || err?.code === 2) {
      throw new Error('INVALID_PASSWORD');
    }
    throw new Error(`PDF_PARSE_ERROR: ${err?.message || 'Unknown error'}`);
  }

  const textParts: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    // Get items with their positions for proper row reconstruction
    const items = textContent.items as Array<{
      str: string;
      transform: number[];
      width: number;
      height: number;
    }>;

    // Group items by y-position (row) then sort by x (column)
    const rowMap = new Map<number, Array<{ x: number; text: string }>>();

    for (const item of items) {
      if (!item.str.trim()) continue;
      const y = Math.round(item.transform[5]);
      const x = Math.round(item.transform[4]);

      if (!rowMap.has(y)) {
        rowMap.set(y, []);
      }
      rowMap.get(y)!.push({ x, text: item.str });
    }

    // Sort rows by y (descending = top to bottom in PDF coords)
    const sortedRows = Array.from(rowMap.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([, cells]) =>
        cells.sort((a, b) => a.x - b.x).map(c => c.text).join('\t')
      );

    textParts.push(sortedRows.join('\n'));
  }

  return textParts.join('\n');
}

// =====================================================
// Parse the extracted text into structured data
// =====================================================
function parseStatementText(text: string): ParsedStatement {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

  // Extract header information
  const accountName = extractAccountName(lines);
  const phoneNumber = extractPhoneNumber(lines);
  const { periodStart, periodEnd } = extractPeriod(lines);

  // Find and parse transaction rows
  const transactions = extractTransactions(lines);

  // Calculate balances
  const openingBalance = transactions.length > 0
    ? transactions[0].balance_after - (transactions[0].is_credit ? transactions[0].amount : -transactions[0].amount)
    : 0;
  const closingBalance = transactions.length > 0
    ? transactions[transactions.length - 1].balance_after
    : 0;

  return {
    account_name: accountName,
    phone_number: phoneNumber,
    period_start: periodStart,
    period_end: periodEnd,
    opening_balance: openingBalance,
    closing_balance: closingBalance,
    transactions,
    raw_text: text,
  };
}

// =====================================================
// Extract account holder name
// =====================================================
function extractAccountName(lines: string[]): string {
  for (const line of lines) {
    const nameMatch = line.match(/Customer\s+Name[:\s]+([A-Z][A-Z\s]+)/i);
    if (nameMatch) return nameMatch[1].trim();

    const match2 = line.match(/^Name[:\s]+(.+)$/i);
    if (match2) return match2[1].trim();
  }
  return 'Unknown';
}

// =====================================================
// Extract M-Pesa phone number
// =====================================================
function extractPhoneNumber(lines: string[]): string {
  for (const line of lines) {
    const phoneMatch = line.match(/(?:Mobile Number|Phone|Mobile)[:\s]+(\+?254\d{9}|07\d{8}|01\d{8})/i);
    if (phoneMatch) return phoneMatch[1];

    const match2 = line.match(/(\+254\d{9}|07\d{8}|01\d{8})/);
    if (match2) return match2[1];
  }
  return '';
}

// =====================================================
// Extract statement period
// =====================================================
function extractPeriod(lines: string[]): { periodStart: string | null; periodEnd: string | null } {
  for (const line of lines) {
    // Format: "01 Jan 2024 To 31 Jan 2024" or "From 01/01/2024 To 31/01/2024"
    const periodMatch = line.match(
      /(\d{1,2}[\s\/\-]\w+[\s\/\-]\d{4})\s+(?:to|To|TO)\s+(\d{1,2}[\s\/\-]\w+[\s\/\-]\d{4})/i
    );
    if (periodMatch) {
      return {
        periodStart: normalizeDateString(periodMatch[1]),
        periodEnd: normalizeDateString(periodMatch[2]),
      };
    }

    // Format: "Statement Period: 2024-01-01 to 2024-01-31"
    const isoMatch = line.match(/(\d{4}-\d{2}-\d{2})\s+(?:to|To)\s+(\d{4}-\d{2}-\d{2})/i);
    if (isoMatch) {
      return { periodStart: isoMatch[1], periodEnd: isoMatch[2] };
    }
  }
  return { periodStart: null, periodEnd: null };
}

// =====================================================
// Extract all transactions from text rows
// =====================================================
function extractTransactions(lines: string[]): ParsedTransaction[] {
  const transactions: ParsedTransaction[] = [];
  let inTransactionSection = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Detect start of transaction table
    if (
      line.includes('Receipt No') ||
      line.includes('Completion Time') ||
      line.includes('Transaction Status')
    ) {
      inTransactionSection = true;
      continue;
    }

    if (!inTransactionSection) continue;

    // Parse transaction row — try multiple formats
    const txn = parseTransactionLine(line, lines[i + 1]);
    if (txn) {
      transactions.push(txn);
    }
  }

  // Sort by date ascending
  return transactions.sort(
    (a, b) => new Date(a.txn_date).getTime() - new Date(b.txn_date).getTime()
  );
}

// =====================================================
// Parse a single transaction line (tab-separated or space-separated)
// =====================================================
function parseTransactionLine(line: string, nextLine?: string): ParsedTransaction | null {
  // M-Pesa statement columns (tab-separated from PDF extraction):
  // Receipt No. | Completion Time | Details | Status | Paid In | Withdrawn | Balance

  // Try tab-separated first
  const tabs = line.split('\t').map(s => s.trim());

  if (tabs.length >= 5) {
    return parseTabbedRow(tabs, line);
  }

  // Try to extract receipt number pattern: starts with letters followed by digits
  const receiptMatch = line.match(/^([A-Z]{2,4}\d{7,12})\s+(.+)/);
  if (receiptMatch) {
    return parseReceiptRow(receiptMatch, line, nextLine);
  }

  return null;
}

function parseTabbedRow(tabs: string[], rawLine: string): ParsedTransaction | null {
  if (tabs.length < 5) return null;

  // Try to find the receipt number (column 0 or embedded)
  let receiptNo = '';
  let dateStr = '';
  let details = '';
  let paidIn = '';
  let withdrawn = '';
  let balance = '';

  // Format 1: 7 columns
  if (tabs.length >= 7) {
    [receiptNo, dateStr, details, , paidIn, withdrawn, balance] = tabs;
  } else if (tabs.length >= 6) {
    [receiptNo, dateStr, details, paidIn, withdrawn, balance] = tabs;
  } else {
    [receiptNo, dateStr, details, paidIn, balance] = tabs;
    withdrawn = '';
  }

  // Validate receipt number format
  if (!receiptNo.match(/^[A-Z]{2,4}\d{7,12}$/)) return null;

  const txnDate = parseMpesaDate(dateStr);
  if (!txnDate) return null;

  const creditAmount = parseAmount(paidIn);
  const debitAmount = parseAmount(withdrawn);
  const balanceAmount = parseAmount(balance);

  if (creditAmount === 0 && debitAmount === 0) return null;

  const isCredit = creditAmount > 0;
  const amount = isCredit ? creditAmount : debitAmount;

  const { party, txnType } = extractPartyAndType(details);

  return {
    txn_id: receiptNo,
    txn_date: txnDate,
    txn_type: txnType,
    amount,
    balance_after: balanceAmount,
    party,
    description: details.trim(),
    is_credit: isCredit,
    raw_text: rawLine,
  };
}

function parseReceiptRow(
  match: RegExpMatchArray,
  rawLine: string,
  nextLine?: string
): ParsedTransaction | null {
  const receiptNo = match[1];
  const rest = match[2];

  // Try to extract date: DD/MM/YYYY HH:MM:SS or similar
  const dateMatch = rest.match(
    /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?)/i
  );
  if (!dateMatch) return null;

  const txnDate = parseMpesaDate(dateMatch[1]);
  if (!txnDate) return null;

  const afterDate = rest.slice(rest.indexOf(dateMatch[1]) + dateMatch[1].length).trim();

  // Extract amounts — look for KES or number patterns at end of line
  const amounts = afterDate.match(/[\d,]+\.?\d*/g) || [];
  if (amounts.length < 2) return null;

  const lastTwo = amounts.slice(-2).map(a => parseFloat(a.replace(/,/g, '')));
  const balanceAmount = lastTwo[lastTwo.length - 1];
  const txnAmount = lastTwo[lastTwo.length - 2];

  // Determine credit/debit from context
  const isCredit = afterDate.toLowerCase().includes('paid in') ||
    afterDate.toLowerCase().includes('received') ||
    afterDate.toLowerCase().includes('deposit');

  const { party, txnType } = extractPartyAndType(afterDate);

  return {
    txn_id: receiptNo,
    txn_date: txnDate,
    txn_type: txnType,
    amount: txnAmount,
    balance_after: balanceAmount,
    party,
    description: afterDate.trim(),
    is_credit: isCredit,
    raw_text: rawLine,
  };
}

// =====================================================
// Parse M-Pesa date formats to ISO string
// =====================================================
function parseMpesaDate(dateStr: string): string | null {
  if (!dateStr) return null;

  const str = dateStr.trim();

  // Format: "1/1/2024 10:00 AM" or "01/01/2024 10:00:00"
  const format1 = str.match(
    /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i
  );
  if (format1) {
    let [, day, month, year, hours, minutes, seconds = '00', meridiem] = format1;
    let h = parseInt(hours);
    if (meridiem?.toUpperCase() === 'PM' && h !== 12) h += 12;
    if (meridiem?.toUpperCase() === 'AM' && h === 12) h = 0;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T${String(h).padStart(2, '0')}:${minutes}:${seconds}+03:00`;
  }

  // Format: "Jan 1, 2024, 10:00 AM"
  const format2 = str.match(
    /(\w{3})\s+(\d{1,2}),?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})\s*(AM|PM)/i
  );
  if (format2) {
    const [, monthName, day, year, hours, minutes, meridiem] = format2;
    const months: Record<string, string> = {
      jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
      jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
    };
    const month = months[monthName.toLowerCase()] || '01';
    let h = parseInt(hours);
    if (meridiem?.toUpperCase() === 'PM' && h !== 12) h += 12;
    if (meridiem?.toUpperCase() === 'AM' && h === 12) h = 0;
    return `${year}-${month}-${day.padStart(2, '0')}T${String(h).padStart(2, '0')}:${minutes}:00+03:00`;
  }

  return null;
}

// =====================================================
// Parse amount strings like "1,234.50" or "KES 1,234"
// =====================================================
function parseAmount(str: string): number {
  if (!str) return 0;
  const cleaned = str.replace(/[^0-9.]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

// =====================================================
// Extract party name and transaction type from description
// =====================================================
function extractPartyAndType(description: string): {
  party: string;
  txnType: TransactionType;
} {
  const desc = description.toLowerCase();

  // Send Money
  if (desc.includes('send money') || desc.includes('transfer to')) {
    const party = extractName(description, ['Send Money to', 'Transfer to', 'Sent to']);
    return { party, txnType: 'send_money' };
  }

  // Receive Money
  if (desc.includes('received') || desc.includes('from') && desc.includes('transfer')) {
    const party = extractName(description, ['Received from', 'Transfer from', 'From']);
    return { party, txnType: 'receive_money' };
  }

  // Paybill
  if (desc.includes('paybill') || desc.includes('pay bill') || desc.includes('business no')) {
    const party = extractName(description, ['Pay Bill to', 'Paybill to', 'Pay to']);
    return { party, txnType: 'paybill' };
  }

  // Buy Goods (Till)
  if (desc.includes('buy goods') || desc.includes('till') || desc.includes('merchant')) {
    const party = extractName(description, ['Buy Goods and Services', 'Buy Goods', 'Till']);
    return { party, txnType: 'buy_goods' };
  }

  // Withdrawal
  if (desc.includes('withdraw') || desc.includes('agent')) {
    const party = extractName(description, ['Withdraw Cash from', 'Withdrawal from', 'Agent']);
    return { party, txnType: 'withdraw' };
  }

  // Deposit
  if (desc.includes('deposit') || desc.includes('cash in')) {
    const party = extractName(description, ['Cash Deposit', 'Deposit by', 'Cash In']);
    return { party, txnType: 'deposit' };
  }

  // Airtime
  if (desc.includes('airtime') || desc.includes('bundles') || desc.includes('data')) {
    return { party: 'Safaricom', txnType: 'airtime' };
  }

  // Bank transfer
  if (desc.includes('bank') || desc.includes('m-shwari') || desc.includes('kcb')) {
    const party = extractName(description, ['Transfer to', 'Bank Transfer', 'From']);
    return { party, txnType: 'bank_transfer' };
  }

  // Reversal
  if (desc.includes('reversal') || desc.includes('reversed')) {
    return { party: extractName(description, ['Reversal from', 'Reversal']), txnType: 'reversal' };
  }

  // Charges / Fees
  if (desc.includes('charge') || desc.includes('fee') || desc.includes('tax')) {
    return { party: 'Safaricom', txnType: 'charges' };
  }

  return { party: extractPartyFallback(description), txnType: 'other' };
}

function extractName(description: string, prefixes: string[]): string {
  for (const prefix of prefixes) {
    const idx = description.toLowerCase().indexOf(prefix.toLowerCase());
    if (idx !== -1) {
      const after = description.slice(idx + prefix.length).trim();
      // Take the name part (up to the next keyword or end)
      const nameMatch = after.match(/^([A-Za-z\s'-]+?)(?:\s+(?:New|A\/C|Account|Ref|0\d|\+254)|\s*$)/);
      if (nameMatch) return nameMatch[1].trim();
      return after.split(/\s{2,}/)[0].trim();
    }
  }
  return extractPartyFallback(description);
}

function extractPartyFallback(description: string): string {
  // Try to get a capitalized name from the description
  const nameMatch = description.match(/\b([A-Z][A-Z\s]{2,30})\b/);
  if (nameMatch) return nameMatch[1].trim();
  return description.split(' ').slice(0, 3).join(' ');
}

function normalizeDateString(dateStr: string): string | null {
  try {
    const months: Record<string, string> = {
      jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
      jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
    };

    const match = dateStr.match(/(\d{1,2})\s+(\w{3})\s+(\d{4})/i);
    if (match) {
      const [, day, monthStr, year] = match;
      const month = months[monthStr.toLowerCase()] || '01';
      return `${year}-${month}-${day.padStart(2, '0')}`;
    }

    const isoMatch = dateStr.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) return isoMatch[0];

    return null;
  } catch {
    return null;
  }
}

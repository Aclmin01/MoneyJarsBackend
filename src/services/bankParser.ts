export interface ParsedTransaction {
  amount: number;
  type: 'income' | 'expense';
  note: string;
  rawMessage: string;
}

/**
 * Universal Regex Parser for Vietnamese Banks (VCB, MB, TCB, ACB, BIDV, Agribank, etc.)
 * Extracts amount (+/-) and note from notification text.
 * 
 * Supports these common formats:
 *  - "+2,000,000 VND" / "- 50.000VND" / "+100000đ"
 *  - "So tien GD: -150,000 VND"
 *  - "CT 500,000 VND" (Chi tien - no sign)
 *  - "PS có 1,000,000 VND" (Phat sinh)
 *  - "GD: 200.000 VND" (some banks omit sign)
 */

// Helper: parse a numeric string with dots/commas as separators
function parseAmount(raw: string): number {
  // Remove all dots and commas (they are thousands separators in VN format)
  return parseInt(raw.replace(/[,.]/g, ''), 10);
}

// Helper: currency pattern (VND, VNĐ, đ) — must be followed by non-alpha or end of string
const CURR = '(?:VND|VNĐ|đ)';
// Helper: amount pattern — digits with optional dot/comma groups
const AMT = '([\\d]+(?:[.,]\\d{3})*)';

export function parseBankNotification(message: string): ParsedTransaction | null {
  // Normalize: collapse whitespace, trim
  const cleanMessage = message.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();

  let sign: '+' | '-' | null = null;
  let amountStr: string | null = null;

  // Strategy 1: Explicit sign before amount + currency
  // Matches: "+2,000,000 VND", "- 50.000VND", "GD: -150,000 VND", "+10.000.000VNĐ"
  const explicitSignRegex = new RegExp(`([+-])\\s*${AMT}\\s*${CURR}`, 'i');
  const explicitMatch = cleanMessage.match(explicitSignRegex);

  if (explicitMatch) {
    sign = explicitMatch[1] as '+' | '-';
    amountStr = explicitMatch[2];
  }

  // Strategy 2: No sign but has specific banking keywords + currency
  // Only match when followed by VND/VNĐ/đ to avoid false positives
  if (!amountStr) {
    // Debit keywords: CT (Chi tien), tru/trừ, ghi no/nợ, thanh toan/toán
    const debitRegex = new RegExp(`(?:CT|trừ|tru|ghi\\s*nợ|ghi\\s*no|thanh\\s*toán|thanh\\s*toan)\\s*:?\\s*${AMT}\\s*${CURR}`, 'i');
    const debitMatch = cleanMessage.match(debitRegex);
    if (debitMatch) {
      sign = '-';
      amountStr = debitMatch[1];
    }
  }

  if (!amountStr) {
    // Credit keywords: PS co/có, nhận/nhan, cộng/cong
    const creditRegex = new RegExp(`(?:PS\\s*có|PS\\s*co|nhận|nhan|cộng|cong)\\s*:?\\s*${AMT}\\s*${CURR}`, 'i');
    const creditMatch = cleanMessage.match(creditRegex);
    if (creditMatch) {
      sign = '+';
      amountStr = creditMatch[1];
    }
  }

  // Strategy 3: Fallback — "So tien" or "GD" followed by optional sign + amount + currency
  if (!amountStr) {
    const fallbackRegex = new RegExp(`(?:GD|So\\s*tien|Số\\s*tiền)\\s*:?\\s*([+-])?\\s*${AMT}\\s*${CURR}`, 'i');
    const fallbackMatch = cleanMessage.match(fallbackRegex);
    if (fallbackMatch) {
      sign = (fallbackMatch[1] as '+' | '-') || '-'; // Default to expense if no sign
      amountStr = fallbackMatch[2];
    }
  }

  if (!amountStr || !sign) return null;

  // Parse amount
  const amount = parseAmount(amountStr);
  if (isNaN(amount) || amount === 0) return null;

  const type: 'income' | 'expense' = sign === '+' ? 'income' : 'expense';

  // Extract note. Usually follows "ND:", "Noi dung:", "Nội dung:", "Ref:", "Ghi chu:", "Ly do:"
  let note = 'Giao dịch ngân hàng';
  const noteRegex = /(?:\bND\b|Noi dung|Nội dung|Ref|Ghi chu|Ghi chú|Ly do|Lý do)\s*[:\-]?\s*(.+)/i;
  const noteMatch = cleanMessage.match(noteRegex);

  if (noteMatch && noteMatch[1]) {
    // Clean trailing pipes, dots, extra whitespace
    note = noteMatch[1].replace(/\s*\|.*$/, '').replace(/\.\s*$/, '').trim();
    if (note.length === 0) note = 'Giao dịch ngân hàng';
  } else {
    // Fallback: truncated raw message
    note = cleanMessage.length > 60 ? cleanMessage.substring(0, 57) + '...' : cleanMessage;
  }

  return {
    amount,
    type,
    note,
    rawMessage: cleanMessage,
  };
}

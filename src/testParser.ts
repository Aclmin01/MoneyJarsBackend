import { parseBankNotification } from './services/bankParser';

const testCases = [
  // ===== CASE 1: Vietcombank - Explicit sign =====
  {
    input: "TK 0123456789. So tien GD: -150,000 VND. Ngay GD: 01/01/2026. Noi dung: Mua do sieu thi",
    expect: { amount: 150000, type: 'expense', noteContains: 'Mua do sieu thi' }
  },
  // ===== CASE 2: MB Bank - Explicit sign with ND =====
  {
    input: "TK 0987654321 | GD: +2,000,000 VND 01/01/26 12:00 | SD: 5,000,000 VND | ND: Luong thang 12",
    expect: { amount: 2000000, type: 'income', noteContains: 'Luong thang 12' }
  },
  // ===== CASE 3: Techcombank - Space between sign and amount =====
  {
    input: "TK 190...888. GD: - 50.000VND. Thoi gian: 12:00 01/01. ND: Tien an.",
    expect: { amount: 50000, type: 'expense', noteContains: 'Tien an' }
  },
  // ===== CASE 4: No sign - CT (Chi tien) keyword =====
  {
    input: "TK 123456 CT 500,000 VND luc 12:30 01/01/2026. ND: Chuyen tien cho A",
    expect: { amount: 500000, type: 'expense', noteContains: 'Chuyen tien cho A' }
  },
  // ===== CASE 5: No sign - "PS co" (Phat sinh co = credit) =====
  {
    input: "TK 123456 PS có 1,200,000 VND luc 09:00 01/01. ND: Nhan luong",
    expect: { amount: 1200000, type: 'income', noteContains: 'Nhan luong' }
  },
  // ===== CASE 6: VNĐ currency symbol =====
  {
    input: "GD: -300,000 VNĐ. ND: Thanh toan hoa don dien",
    expect: { amount: 300000, type: 'expense', noteContains: 'Thanh toan hoa don dien' }
  },
  // ===== CASE 7: "đ" currency symbol =====
  {
    input: "So tien GD: +75,000đ. Noi dung: Hoan tien",
    expect: { amount: 75000, type: 'income', noteContains: 'Hoan tien' }
  },
  // ===== CASE 8: Invalid - not a transaction =====
  {
    input: "Chuc mung nam moi! Khuyen mai dac biet cho ban.",
    expect: null
  },
  // ===== CASE 9: Invalid - random text =====
  {
    input: "Ban vua bi tru 500,000 d cho dich vu abc",
    expect: null
  },
  // ===== CASE 10: Edge case - Nội dung with Vietnamese diacritics =====
  {
    input: "TK 555666. Số tiền: -1,500,000 VND. Nội dung: Thanh toán tiền điện tháng 12",
    expect: { amount: 1500000, type: 'expense', noteContains: 'Thanh toán tiền điện' }
  },
  // ===== CASE 11: "thanh toan" keyword, no sign =====
  {
    input: "TK 999888 thanh toan 200,000 VND tai VinMart luc 18:00. Ghi chu: Mua rau cu",
    expect: { amount: 200000, type: 'expense', noteContains: 'Mua rau cu' }
  },
  // ===== CASE 12: Dots as thousands separators (common in VN) =====
  {
    input: "GD: +10.000.000VNĐ. ND: Thuong cuoi nam",
    expect: { amount: 10000000, type: 'income', noteContains: 'Thuong cuoi nam' }
  },
];

console.log("=== 🧪 BANK PARSER TEST SUITE ===\n");

let passed = 0;
let failed = 0;

testCases.forEach((tc, idx) => {
  const result = parseBankNotification(tc.input);
  const testNum = idx + 1;

  if (tc.expect === null) {
    if (result === null) {
      console.log(`✅ Test ${testNum}: PASS (correctly returned null)`);
      passed++;
    } else {
      console.log(`❌ Test ${testNum}: FAIL — Expected null but got:`, result);
      failed++;
    }
    return;
  }

  if (!result) {
    console.log(`❌ Test ${testNum}: FAIL — Expected data but got null`);
    console.log(`   Input: ${tc.input}`);
    failed++;
    return;
  }

  const errors: string[] = [];
  if (result.amount !== tc.expect.amount) errors.push(`amount: got ${result.amount}, expected ${tc.expect.amount}`);
  if (result.type !== tc.expect.type) errors.push(`type: got ${result.type}, expected ${tc.expect.type}`);
  if (tc.expect.noteContains && !result.note.includes(tc.expect.noteContains)) {
    errors.push(`note: "${result.note}" does not contain "${tc.expect.noteContains}"`);
  }

  if (errors.length === 0) {
    console.log(`✅ Test ${testNum}: PASS — ${result.type.toUpperCase()} ${result.amount.toLocaleString()} | Note: "${result.note}"`);
    passed++;
  } else {
    console.log(`❌ Test ${testNum}: FAIL`);
    console.log(`   Input: ${tc.input}`);
    errors.forEach(e => console.log(`   → ${e}`));
    failed++;
  }
});

console.log(`\n=== RESULTS: ${passed} passed, ${failed} failed out of ${testCases.length} ===`);
if (failed > 0) {
  console.log("🔴 SOME TESTS FAILED — NEEDS FIX");
  process.exit(1);
} else {
  console.log("🟢 ALL TESTS PASSED — Parser is PRODUCTION READY");
}

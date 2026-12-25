/** a number of baht, or one of the ways people write an income without one */
export const detectIncome = (s: string) => /\d[\d,]*\s*บาท|หลักหมื่น|หลักแสน|หลักล้าน|การันตี|รายได้แน่นอน/.test(s);

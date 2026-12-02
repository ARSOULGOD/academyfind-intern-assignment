// Relative import: Node runs this file directly in scripts/ask.test.mjs, so no "@/" alias.
import type { Institute } from "./institutes.ts";

export const MISSING = "Not verified / not available";

const fee = (n: number | null) => (n === null ? MISSING : `₹${n.toLocaleString("en-IN")}`);
const yesNo = (b: boolean | null) => (b === null ? MISSING : b ? "Yes" : "No");
const rating = (i: Institute) =>
  i.rating !== null && i.reviewCount > 0 ? `${i.rating} (${i.reviewCount} reviews)` : MISSING;

export function factsText(insts: Institute[]): string {
  return insts
    .map((i) =>
      [
        `Name: ${i.name}`,
        `City: ${i.city}`,
        `Exam: ${i.exam}`,
        `Address: ${i.address}`,
        `Annual fee: ${fee(i.annualFeeInr)}`,
        `Batch size: ${i.batchSize ?? MISSING}`,
        `Rating: ${rating(i)}`,
        `Hostel: ${yesNo(i.hostelAvailable)}`,
        `Scholarship: ${yesNo(i.scholarshipAvailable)}`,
        `Founded: ${i.foundedYear ?? MISSING}`,
        `Description: ${i.description ?? MISSING}`,
        `Highlights: ${i.highlights.length ? i.highlights.join("; ") : MISSING}`,
        `FAQs: ${i.faqs.length ? i.faqs.map((f) => `${f.q} ${f.a}`).join(" | ") : MISSING}`,
      ].join("\n")
    )
    .join("\n\n");
}

export function factsFallback(insts: Institute[]): string {
  const lines = insts.map(
    (i) =>
      `${i.name}: Annual fee: ${fee(i.annualFeeInr)}, Batch size: ${i.batchSize ?? MISSING}, ` +
      `Hostel: ${yesNo(i.hostelAvailable)}, Scholarship: ${yesNo(i.scholarshipAvailable)}, Rating: ${rating(i)}`
  );
  return ["AI is unavailable right now. Here are the verified facts:", ...lines].join("\n");
}

const numbers = (s: string) => (s.match(/\p{Nd}[\p{Nd},]*(?:\.\p{Nd}+)?/gu) ?? []).map((m) => m.replaceAll(",", ""));

// Blocks invented figures: every number in the answer must already appear in the facts.
export function onlyKnownNumbers(answer: string, facts: string): boolean {
  const known = new Set(numbers(facts));
  return numbers(answer).every((n) => known.has(n));
}

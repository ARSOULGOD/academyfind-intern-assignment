import institutesData from "@/data/institutes.json";

export interface InstituteFaq {
  q: string;
  a: string;
}

export interface Institute {
  slug: string;
  name: string;
  city: string;
  exam: string;
  address: string;
  annualFeeInr: number | null;
  batchSize: number | null;
  rating: number | null;
  reviewCount: number;
  hostelAvailable: boolean | null;
  scholarshipAvailable: boolean | null;
  foundedYear: number | null;
  highlights: string[];
  description: string | null;
  faqs: InstituteFaq[];
}

export const ALL_INSTITUTES: Institute[] = institutesData as Institute[];

export function getInstitutesByCityAndExam(city: string, exam: string): Institute[] {
  return ALL_INSTITUTES.filter(
    (item) =>
      item.city.toLowerCase() === city.toLowerCase() &&
      item.exam.toLowerCase() === exam.toLowerCase()
  );
}

export function getInstituteBySlug(slug: string): Institute | undefined {
  return ALL_INSTITUTES.find((item) => item.slug === slug);
}

export function getCityExamCombos(): Array<{ city: string; exam: string }> {
  const seen = new Set<string>();
  const combos: Array<{ city: string; exam: string }> = [];
  for (const inst of ALL_INSTITUTES) {
    const key = `${inst.city}/${inst.exam}`;
    if (!seen.has(key)) {
      seen.add(key);
      combos.push({ city: inst.city, exam: inst.exam });
    }
  }
  return combos;
}

export function isRichInstitute(inst: Institute): boolean {
  return inst.annualFeeInr !== null || inst.reviewCount > 0 || inst.description !== null;
}

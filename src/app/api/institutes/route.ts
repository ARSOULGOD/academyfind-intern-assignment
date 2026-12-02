import { NextRequest, NextResponse } from "next/server";
import { getCityExamCombos, getInstitutesByCityAndExam } from "@/lib/institutes";

const PAGE_SIZE = 10;

const err = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const city = searchParams.get("city") ?? "";
  const exam = searchParams.get("exam") ?? "";
  const pageParam = searchParams.get("page");

  if (!/^[a-z-]{1,40}$/.test(city) || !/^[a-z-]{1,40}$/.test(exam)) return err("Invalid city or exam.");
  if (pageParam !== null && !/^[1-9]\d{0,4}$/.test(pageParam)) return err("Invalid page.");
  if (!getCityExamCombos().some((c) => c.city === city && c.exam === exam)) {
    return err("No institutes for this city and exam.", 404);
  }

  const all = getInstitutesByCityAndExam(city, exam);
  const page = Number(pageParam ?? 1);
  const institutes = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((inst) => ({
    slug: inst.slug,
    name: inst.name,
    address: inst.address,
    annualFeeInr: inst.annualFeeInr,
    batchSize: inst.batchSize,
    rating: inst.rating,
    reviewCount: inst.reviewCount,
  }));

  return NextResponse.json({
    institutes,
    page,
    totalPages: Math.ceil(all.length / PAGE_SIZE),
  });
}

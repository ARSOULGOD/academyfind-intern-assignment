import { NextRequest, NextResponse } from "next/server";
import { getInstitutesByCityAndExam } from "@/lib/institutes";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const city = searchParams.get("city") || "";
  const exam = searchParams.get("exam") || "";

  const institutes = getInstitutesByCityAndExam(city, exam);
  return NextResponse.json({ institutes });
}

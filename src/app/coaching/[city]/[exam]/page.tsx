import type { Metadata } from "next";
import Link from "next/link";
import InstituteAiSummary from "@/components/InstituteAiSummary";
import { SITE_URL } from "@/lib/site";
import {
  getCityExamCombos,
  getInstitutesByCityAndExam,
  isRichInstitute,
} from "@/lib/institutes";

type Props = { params: Promise<{ city: string; exam: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return getCityExamCombos();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city, exam } = await params;
  const institutes = getInstitutesByCityAndExam(city, exam);
  const EXAM = exam.toUpperCase();
  const City = city.charAt(0).toUpperCase() + city.slice(1);
  const rich = institutes.some(isRichInstitute);
  const n = institutes.length;
  return {
    title: `Best ${EXAM} Coaching in ${City} | AcademyFind`,
    description: rich
      ? `Compare ${n} ${EXAM} coaching institutes in ${City}: annual fees, batch sizes, hostel availability and student ratings.`
      : `${n} ${EXAM} coaching ${n === 1 ? "institute" : "institutes"} in ${City}.`,
    alternates: { canonical: `/coaching/${city}/${exam}` },
    ...(!rich && { robots: { index: false, follow: true } }),
  };
}

export default async function CityExamPage({ params }: Props) {
  const { city, exam } = await params;
  const institutes = getInstitutesByCityAndExam(city, exam);
  const EXAM = exam.toUpperCase();
  const City = city.charAt(0).toUpperCase() + city.slice(1);
  const rich = institutes.filter(isRichInstitute);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Best ${EXAM} coaching in ${City}`,
    itemListElement: institutes.map((inst, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: inst.name,
      url: `${SITE_URL}/institute/${inst.slug}`,
    })),
  };

  return (
    <div className="space-y-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <div>
        <h1 className="text-2xl font-bold capitalize text-stone-900">
          Best {exam.toUpperCase()} Coaching in {city}
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Showing {institutes.length} institutes in {city}.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {institutes.map((inst) => (
          <Link
            key={inst.slug}
            href={`/institute/${inst.slug}`}
            className="rounded-xl border border-stone-200 bg-white p-5 transition hover:border-amber-400 hover:shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-lg font-semibold text-stone-900">{inst.name}</h2>
              {inst.rating ? (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  {inst.rating} ★ ({inst.reviewCount})
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-stone-500">{inst.address}</p>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-stone-700">
              <span>
                Fee:{" "}
                {inst.annualFeeInr
                  ? `₹${inst.annualFeeInr.toLocaleString("en-IN")}/yr`
                  : "Not listed"}
              </span>
              <span>Batch: {inst.batchSize ?? "N/A"}</span>
            </div>
          </Link>
        ))}
      </div>

      {rich.length >= 2 && (
        <InstituteAiSummary
          institutes={rich.map(({ slug, name }) => ({ slug, name }))}
        />
      )}
    </div>
  );
}

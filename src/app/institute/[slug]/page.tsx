import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { SITE_URL } from "@/lib/site";
import { ALL_INSTITUTES, getInstituteBySlug, isRichInstitute } from "@/lib/institutes";
import InstituteAiSummary from "@/components/InstituteAiSummary";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return ALL_INSTITUTES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const inst = getInstituteBySlug(slug);
  if (!inst) return {};
  const EXAM = inst.exam.toUpperCase();
  const City = inst.city.charAt(0).toUpperCase() + inst.city.slice(1);
  return {
    title: `${inst.name} — ${EXAM} Coaching in ${City} | AcademyFind`,
    description:
      inst.description ?? `${inst.name}, ${EXAM} coaching institute at ${inst.address}.`,
    alternates: { canonical: `/institute/${slug}` },
    ...(!isRichInstitute(inst) && { robots: { index: false, follow: true } }),
  };
}

export default async function InstituteDetailPage({ params }: Props) {
  const { slug } = await params;
  const inst = getInstituteBySlug(slug);

  if (!inst) {
    notFound();
  }

  const rich = isRichInstitute(inst);
  const City = inst.city.charAt(0).toUpperCase() + inst.city.slice(1);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    name: inst.name,
    url: `${SITE_URL}/institute/${inst.slug}`,
    ...(inst.description && { description: inst.description }),
    address: {
      "@type": "PostalAddress",
      streetAddress: inst.address,
      addressLocality: City,
      addressCountry: "IN",
    },
    ...(inst.rating !== null &&
      inst.reviewCount > 0 && {
        aggregateRating: {
          "@type": "AggregateRating",
          ratingValue: inst.rating,
          reviewCount: inst.reviewCount,
        },
      }),
  };

  return (
    <div className="space-y-6">
      {rich && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <div className="text-sm text-stone-500">
        <Link href={`/coaching/${inst.city}/${inst.exam}`} className="hover:text-amber-700 capitalize">
          {inst.city} {inst.exam.toUpperCase()}
        </Link>{" "}
        / {inst.name}
      </div>

      <section className="rounded-2xl border border-stone-200 bg-white p-6">
        <h1 className="text-2xl font-bold text-stone-900">{inst.name}</h1>
        <p className="mt-1 text-sm text-stone-600">{inst.address}</p>

        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-lg bg-stone-50 p-3">
            <div className="text-xs text-stone-500">Annual Fee</div>
            <div className="font-semibold text-stone-900">
              {inst.annualFeeInr ? `₹${inst.annualFeeInr.toLocaleString("en-IN")}` : "Not verified"}
            </div>
          </div>
          <div className="rounded-lg bg-stone-50 p-3">
            <div className="text-xs text-stone-500">Batch Size</div>
            <div className="font-semibold text-stone-900">
              {inst.batchSize ?? "Not verified"}
            </div>
          </div>
          <div className="rounded-lg bg-stone-50 p-3">
            <div className="text-xs text-stone-500">Rating</div>
            <div className="font-semibold text-stone-900">
              {inst.rating ? `${inst.rating} ★ (${inst.reviewCount})` : "No reviews"}
            </div>
          </div>
          <div className="rounded-lg bg-stone-50 p-3">
            <div className="text-xs text-stone-500">Hostel</div>
            <div className="font-semibold text-stone-900">
              {inst.hostelAvailable === null
                ? "Unknown"
                : inst.hostelAvailable
                  ? "Available"
                  : "Not included"}
            </div>
          </div>
        </div>

        {inst.description ? (
          <p className="mt-5 text-sm leading-relaxed text-stone-700">{inst.description}</p>
        ) : null}

        {inst.highlights.length > 0 ? (
          <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-stone-700">
            {inst.highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        ) : null}
      </section>

      {rich && <InstituteAiSummary institutes={[{ slug: inst.slug, name: inst.name }]} />}
    </div>
  );
}

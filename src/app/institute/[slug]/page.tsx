import { notFound } from "next/navigation";
import Link from "next/link";
import { getInstituteBySlug } from "@/lib/institutes";
import InstituteAiSummary from "@/components/InstituteAiSummary";

export default async function InstituteDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const inst = getInstituteBySlug(slug);

  if (!inst) {
    notFound();
  }

  return (
    <div className="space-y-6">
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

      <InstituteAiSummary slug={inst.slug} name={inst.name} />
    </div>
  );
}

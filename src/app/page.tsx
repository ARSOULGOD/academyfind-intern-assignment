import type { Metadata } from "next";
import Link from "next/link";
import { getCityExamCombos } from "@/lib/institutes";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function HomePage() {
  const combos = getCityExamCombos();

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 p-8">
        <h1 className="text-3xl font-bold tracking-tight text-stone-900">
          Discover Verified Coaching Institutes Across India
        </h1>
        <p className="mt-2 max-w-2xl text-stone-600">
          Compare transparent annual fees, batch sizes, hostel availability, and verified student reviews for JEE, NEET, and UPSC.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold text-stone-900">Popular City &amp; Exam Hubs</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {combos.map(({ city, exam }) => (
            <Link
              key={`${city}-${exam}`}
              href={`/coaching/${city}/${exam}`}
              className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm transition hover:border-amber-400 hover:shadow-md"
            >
              <div className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                {exam}
              </div>
              <div className="mt-1 text-lg font-semibold capitalize text-stone-900">
                {city} Coaching
              </div>
              <div className="mt-2 text-sm text-stone-500">
                View fees, ratings &amp; batches →
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

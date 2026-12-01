"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { Institute } from "@/lib/institutes";

export default function CityExamPage() {
  const params = useParams<{ city: string; exam: string }>();
  const city = params?.city || "";
  const exam = params?.exam || "";

  const [institutes, setInstitutes] = useState<Institute[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!city || !exam) return;
    fetch(`/api/institutes?city=${encodeURIComponent(city)}&exam=${encodeURIComponent(exam)}`)
      .then((res) => res.json())
      .then((data) => {
        setInstitutes(data.institutes || []);
      })
      .finally(() => setLoading(false));
  }, [city, exam]);

  if (loading) {
    return (
      <div className="py-12 text-center text-stone-500">
        Loading coaching institutes...
      </div>
    );
  }

  return (
    <div className="space-y-6">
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
    </div>
  );
}

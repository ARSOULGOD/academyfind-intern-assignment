"use client";

import { useState } from "react";

export default function InstituteAiSummary({
  institutes,
}: {
  institutes: { slug: string; name: string }[];
}) {
  const compare = institutes.length >= 2;
  const [a, setA] = useState(institutes[0].slug);
  const [b, setB] = useState(institutes[1]?.slug ?? "");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string>("");
  const [loading, setLoading] = useState(false);

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setLoading(true);
    try {
      // The API rejects duplicate slugs, so the same pick twice means one institute.
      const slugs = !compare || a === b ? [a] : [a, b];
      const res = await fetch("/api/ask-institute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slugs, question }),
      });
      if (res.status === 429) {
        setAnswer("Too many questions — please wait a minute and try again.");
        return;
      }
      // Proxy and route errors are JSON; anything else (e.g. a platform error page) is not.
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setAnswer(data?.answer || "No answer returned.");
      } else {
        setAnswer(data?.error || "Something went wrong. Please try again.");
      }
    } catch {
      setAnswer("Couldn't reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-6">
      <h2 className="text-base font-semibold text-stone-900">
        {compare ? "Compare institutes with AI" : `Ask AI about ${institutes[0].name}`}
      </h2>

      {compare && (
        <div className="mt-3 flex flex-wrap gap-2">
          {[
            { label: "First institute", value: a, set: setA },
            { label: "Second institute", value: b, set: setB },
          ].map(({ label, value, set }) => (
            <select
              key={label}
              aria-label={label}
              value={value}
              onChange={(e) => {
                set(e.target.value);
                setAnswer("");
              }}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              {institutes.map((i) => (
                <option key={i.slug} value={i.slug}>
                  {i.name}
                </option>
              ))}
            </select>
          ))}
        </div>
      )}

      {(loading || answer) && (
        <div className="mt-3 rounded-lg bg-white p-4 text-sm whitespace-pre-line text-stone-700 shadow-xs">
          {loading ? "Thinking..." : answer}
        </div>
      )}

      <form onSubmit={handleAsk} className="mt-4 flex gap-2">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={300}
          placeholder="Ask about fees, hostel, batch size, or dropper batches..."
          className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50"
        >
          Ask
        </button>
      </form>
    </section>
  );
}

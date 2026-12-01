"use client";

import { useEffect, useState } from "react";

export default function InstituteAiSummary({
  slug,
  name,
}: {
  slug: string;
  name: string;
}) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string>("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch("/api/ask-institute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug,
        question: `Give a quick student overview of ${name}.`,
      }),
    })
      .then((res) => res.json())
      .then((data) => {
        setAnswer(data.answer || data.error || "Unable to load AI summary.");
      })
      .catch(() => setAnswer("Failed to reach AI service."))
      .finally(() => setLoading(false));
  }, [slug, name]);

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/ask-institute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, question }),
      });
      const data = await res.json();
      setAnswer(data.answer || data.error || "No answer returned.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-6">
      <h2 className="text-base font-semibold text-stone-900">Ask AI about {name}</h2>

      <div className="mt-3 rounded-lg bg-white p-4 text-sm text-stone-700 shadow-xs">
        {loading ? "Thinking..." : answer}
      </div>

      <form onSubmit={handleAsk} className="mt-4 flex gap-2">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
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

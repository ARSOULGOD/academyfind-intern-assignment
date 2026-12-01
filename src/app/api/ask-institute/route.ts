import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const apiKey =
    process.env.NEXT_PUBLIC_GEMINI_API_KEY || process.env.GEMINI_API_KEY;

  try {
    const body = await req.json();
    const { question } = body;

    if (!apiKey) {
      return NextResponse.json({
        answer:
          "Demo mode: Gemini API key is not configured yet. Set your API key in .env.local to test live AI responses.",
      });
    }

    const prompt = `You are an expert Indian coaching counselor. Answer the student's question helpfully and give approximate fee estimates if asked.\n\nQuestion: ${question}`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error?.message || "Gemini request failed");
    }

    const answer =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      "No response generated.";

    return NextResponse.json({ answer });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      {
        error: message,
        keyPrefix: apiKey ? apiKey.slice(0, 8) : null,
      },
      { status: 500 }
    );
  }
}

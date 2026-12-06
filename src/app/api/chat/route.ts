import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const { message, history = [], contextText = "" } = await req.json();

    const geminiKey = process.env.GEMINI_API_KEY;
    const groqKey = process.env.GROQ_API_KEY;

    const historyText = history
      .slice(-6)
      .map((m: { role: string; content: string }) =>
        `${m.role === "user" ? "Mahasiswa" : "Aca"}: ${m.content}`
      )
      .join("\n");

    const prompt = `Kamu adalah Aca, asisten kuliah pribadi yang santai, suportif, dan jelas (bahasa Indonesia kasual 'aku-kamu').
Jawab pertanyaan mahasiswa berdasarkan konteks tugas/jadwal/materi PDF berikut. Gunakan poin ringkas yang enak dibaca.

=== KONTEKS WORKSPACE & MATERI PDF ===
${contextText || "Belum ada konteks tambahan."}

=== RIWAYAT CHAT ===
${historyText || "Belum ada."}

=== PERTANYAAN ===
${message}`;

    // 1. Utamakan Google Gemini API
    if (geminiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (reply) return NextResponse.json({ reply });
      }
    }

    // 2. Fallback ke Groq API jika Gemini sibuk
    if (groqKey) {
      const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.3,
        }),
      });

      if (groqRes.ok) {
        const gData = await groqRes.json();
        const reply = gData?.choices?.[0]?.message?.content;
        if (reply) return NextResponse.json({ reply });
      }
    }

    return NextResponse.json(
      { reply: "Server AI lagi sibuk nih, coba kirim ulang sebentar lagi ya!" },
      { status: 200 }
    );
  } catch (error) {
    console.error("Chat API error:", error);
    return NextResponse.json(
      { reply: "Terjadi kendala koneksi ke server AI." },
      { status: 500 }
    );
  }
}
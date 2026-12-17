export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "Missing GEMINI_API_KEY on server" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const ocrText = String(body.ocrText || body.text || body.rawText || "").trim();
    const categories = Array.isArray(body.categories) ? body.categories : [];

    if (!ocrText) {
      return res.status(400).json({ error: "ocrText is required" });
    }

    const categoryHint = categories.length
      ? `Available categories (choose exact name when possible): ${categories
          .map((c) => `${c.name} (${c.kind || "expense"})`)
          .join(", ")}`
      : "Choose a concise Thai category such as อาหาร, เครื่องดื่ม, เดินทาง, น้ำมัน, ช้อปปิ้ง, ผ่อนชำระ, ค่าน้ำ, ค่าไฟ, อินเทอร์เน็ต, ค่าบ้าน, เงินเดือน, รายได้เสริม, เงินออม, อื่น ๆ.";

    const prompt = [
      "You are a Thai bank slip parser. Extract transaction details from the OCR text below.",
      "Return ONLY valid JSON with keys:",
      '{ "title": string, "amount": number, "kind": "expense" | "income", "category": string, "date": string | null, "confidence": number }',
      "Rules:",
      "- amount must be a positive number (no currency symbols or commas).",
      "- date should be YYYY-MM-DD if clearly present (convert Buddhist year BE -543 to AD), otherwise null.",
      "- confidence is between 0 and 1.",
      categoryHint,
      "OCR text:",
      ocrText,
    ].join("\n");

    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const geminiRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
    });

    const geminiData = await geminiRes.json();
    if (!geminiRes.ok) {
      return res.status(geminiRes.status).json({
        error: "Gemini API error",
        details: geminiData?.error?.message || geminiData,
      });
    }

    const rawJson = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const parsed = JSON.parse(rawJson);

    return res.status(200).json({
      title: String(parsed.title || "โอนเงิน/ชำระเงิน").trim(),
      amount: Number(parsed.amount) || 0,
      kind: parsed.kind === "income" ? "income" : "expense",
      category: String(parsed.category || "อื่น ๆ").trim(),
      date: parsed.date || null,
      confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0.7,
    });
  } catch (err) {
    return res.status(500).json({
      error: "Failed to analyze slip",
      message: err?.message || String(err),
    });
  }
}

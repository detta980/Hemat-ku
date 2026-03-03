import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function parseTransaction(text: string) {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Analisa teks berikut untuk mencatat transaksi keuangan (pemasukan atau pengeluaran): "${text}". 
    Tentukan apakah ini 'income' (pemasukan) atau 'expense' (pengeluaran).
    Gunakan kategori standar (Gaji, Bonus, Makan, Transportasi, Belanja, Hiburan, Investasi, Lainnya). 
    Mata uang dalam Rupiah, ambil angkanya saja.
    Berikan respon dalam JSON.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          amount: { type: Type.NUMBER, description: "Jumlah uang" },
          category: { type: Type.STRING, description: "Kategori transaksi" },
          description: { type: Type.STRING, description: "Deskripsi singkat" },
          type: { type: Type.STRING, enum: ["income", "expense"], description: "Tipe transaksi" },
          isAnalysisRequest: { type: Type.BOOLEAN, description: "Apakah user meminta analisis/saran keuangan?" }
        },
        required: ["amount", "category", "description", "type", "isAnalysisRequest"],
      },
    },
  });

  return JSON.parse(response.text || "{}");
}

export async function getSmartAnalysis(transactions: any[], userQuery?: string) {
  const summary = transactions
    .slice(0, 30)
    .map((t) => `${t.date}: [${t.type}] ${t.category} - ${t.amount} (${t.description})`)
    .join("\n");

  const prompt = userQuery 
    ? `User bertanya: "${userQuery}". Berdasarkan data keuangan berikut, berikan jawaban yang cerdas, solutif, dan ramah.\n\nData:\n${summary}`
    : `Berikan analisis singkat dan saran hemat yang menenangkan berdasarkan data keuangan berikut. Gunakan nada bicara asisten pintar yang akrab.\n\nData:\n${summary}`;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
  });

  return response.text;
}

export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";

/**
 * POST /api/invoices/extract-text
 * Accepts a file upload (PDF, Excel, CSV, TXT) and returns extracted text.
 * The frontend then sends this text to /api/invoices/parse for AI parsing.
 */
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const name = file.name.toLowerCase();
    let text = "";

    if (name.endsWith(".pdf")) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const { PDFParse } = await import("pdf-parse");
      const pdf = new PDFParse({ data: new Uint8Array(buffer) });
      const result = await pdf.getText();
      text = result.text;
      await pdf.destroy();
    } else if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
      const XLSX = (await import("xlsx")).default;
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      text = workbook.SheetNames.map((sheetName) => {
        const sheet = workbook.Sheets[sheetName];
        return `Sheet: ${sheetName}\n${XLSX.utils.sheet_to_csv(sheet)}`;
      }).join("\n\n");
    } else if (name.endsWith(".csv") || name.endsWith(".txt")) {
      text = await file.text();
    } else {
      // Try reading as text
      try {
        text = await file.text();
      } catch {
        return NextResponse.json({ error: "Unsupported file type" }, { status: 400 });
      }
    }

    if (!text.trim()) {
      return NextResponse.json({ error: "No text could be extracted from the file" }, { status: 400 });
    }

    return NextResponse.json({ text, fileName: file.name });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to extract text" },
      { status: 500 }
    );
  }
}

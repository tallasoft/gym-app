"use client";

/**
 * Utilidades de exportación (Excel / PDF). Las librerías se cargan con import()
 * dinámico para no inflar el bundle inicial de las páginas.
 */

function safeName(name: string) {
  return (
    name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9-_ ]/g, "")
      .trim()
      .replace(/\s+/g, "_") || "reporte"
  );
}

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

/** Exporta filas (objetos planos: clave = encabezado) a un archivo .xlsx. */
export async function exportExcel(filename: string, rows: Record<string, unknown>[], sheetName = "Datos") {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.json_to_sheet(rows);
  // Ancho de columnas aproximado según contenido
  const keys = rows.length ? Object.keys(rows[0]) : [];
  ws["!cols"] = keys.map((k) => ({
    wch: Math.min(50, Math.max(k.length, ...rows.map((r) => String(r[k] ?? "").length)) + 2),
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, `${safeName(filename)}_${stamp()}.xlsx`);
}

/** Exporta una tabla a PDF con título y fecha de generación. */
export async function exportPdf(
  title: string,
  headers: string[],
  rows: (string | number)[][],
  landscape = false,
) {
  const { default: jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "mm", format: "a4" });
  doc.setFontSize(14);
  doc.text(title, 14, 15);
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text(`Generado: ${new Date().toLocaleString("es-PE")}`, 14, 20);
  autoTable(doc, {
    head: [headers],
    body: rows.map((r) => r.map((c) => String(c ?? ""))),
    startY: 24,
    styles: { fontSize: 8, cellPadding: 1.8 },
    headStyles: { fillColor: [22, 120, 95], textColor: 255 },
    alternateRowStyles: { fillColor: [245, 247, 250] },
  });
  doc.save(`${safeName(title)}_${stamp()}.pdf`);
}

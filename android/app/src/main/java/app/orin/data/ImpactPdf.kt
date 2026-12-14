package app.orin.data

import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import java.io.OutputStream

/** One section of the report: a heading and its lines. */
data class ImpactSection(val heading: String, val lines: List<ImpactLine>)

/** Draws the impact report on A4 pages and writes it as a PDF. Plain text and spacing, so it prints cleanly. */
fun writeImpactPdf(out: OutputStream, title: String, subtitle: String, sections: List<ImpactSection>) {
    val doc = PdfDocument()
    val width = 595
    val height = 842
    val margin = 48f
    val heading = Paint().apply { textSize = 22f; typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD) }
    val sub = Paint().apply { textSize = 12f; color = 0xFF666666.toInt() }
    val section = Paint().apply { textSize = 15f; typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD) }
    val label = Paint().apply { textSize = 13f }
    val value = Paint().apply { textSize = 13f; typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD); textAlign = Paint.Align.RIGHT }

    var number = 1
    var page = doc.startPage(PdfDocument.PageInfo.Builder(width, height, number).create())
    var canvas = page.canvas
    var y = margin + 22f
    fun newPage() {
        doc.finishPage(page)
        number++
        page = doc.startPage(PdfDocument.PageInfo.Builder(width, height, number).create())
        canvas = page.canvas
        y = margin
    }
    canvas.drawText(title, margin, y, heading)
    y += 20f
    canvas.drawText(subtitle, margin, y, sub)
    y += 34f
    for (s in sections) {
        if (y > height - 120f) newPage()
        canvas.drawText(s.heading, margin, y, section)
        y += 22f
        for (l in s.lines) {
            if (y > height - margin) newPage()
            canvas.drawText(l.label, margin, y, label)
            canvas.drawText(l.value, width - margin, y, value)
            y += 20f
        }
        y += 14f
    }
    doc.finishPage(page)
    doc.writeTo(out)
    doc.close()
}

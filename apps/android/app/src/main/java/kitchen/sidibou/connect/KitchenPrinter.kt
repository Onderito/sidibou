package kitchen.sidibou.connect

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.hardware.usb.*
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import org.json.JSONObject
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

class KitchenPrinter(val device: UsbDevice, private val intf: UsbInterface, private val output: UsbEndpoint) {
    enum class Stage { OPEN, CLAIM, TRANSFER }
    class Failure(val stage: Stage, val sent: Int = 0) : Exception("$stage, $sent")

    val model = "%04X:%04X:%d".format(device.vendorId, device.productId, intf.id)
    override fun toString() = "%04X:%04X · USB %d".format(device.vendorId, device.productId, intf.id)

    companion object {
        private val port = Any()

        fun find(manager: UsbManager): List<KitchenPrinter> = manager.deviceList.values.flatMap { device ->
            (0 until device.interfaceCount).mapNotNull { index ->
                val intf = device.getInterface(index)
                if (intf.interfaceClass != UsbConstants.USB_CLASS_PRINTER) return@mapNotNull null
                val output = (0 until intf.endpointCount).map { intf.getEndpoint(it) }.firstOrNull {
                    it.direction == UsbConstants.USB_DIR_OUT && it.type == UsbConstants.USB_ENDPOINT_XFER_BULK
                } ?: return@mapNotNull null
                KitchenPrinter(device, intf, output)
            }
        }

        fun render(ticket: JSONObject): String = buildString {
            val date = OffsetDateTime.parse(ticket.getString("created_at")).atZoneSameInstant(ZoneId.of("Asia/Bangkok"))
            appendLine("SIDI BOU   #${ticket.getLong("order_number")}")
            // The mark keeps the number at the end, after the Arabic word.
            appendLine("Table / โต๊ะ / الطاولة\u200E   ${ticket.getString("table")}")
            appendLine(date.format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm")) + " Phuket")
            val lines = ticket.getJSONArray("lines")
            for (i in 0 until lines.length()) {
                val line = lines.getJSONObject(i)
                val qty = line.getInt("quantity")
                appendLine("────────────")
                // Tickets saved before the French names stay printable.
                line.optString("name_fr").takeIf { it.isNotBlank() }?.let { appendLine("$qty × $it") }
                appendLine("$qty × ${line.getString("name_th")}")
                appendLine("\u200F$qty × ${line.getString("name_ar")}")
            }
            val note = ticket.optString("note")
            if (note.isNotBlank()) appendLine("Note / หมายเหตุ / ملاحظة\n$note")
        }

        fun raster(text: String, width: Int): ByteArray {
            require(width in 256..640 && width % 8 == 0)
            val paint = TextPaint().apply { color = Color.BLACK; textSize = 29f; isAntiAlias = true }
            val layout = StaticLayout.Builder.obtain(text, 0, text.length, paint, width - 16)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL).setLineSpacing(4f, 1f).build()
            require(layout.height in 1..16000)
            val bitmap = Bitmap.createBitmap(width, layout.height, Bitmap.Config.ARGB_8888)
            Canvas(bitmap).apply { drawColor(Color.WHITE); translate(8f, 0f); layout.draw(this) }
            return raster(bitmap)
        }

        /** Rows are {left, right?, style?}: amounts stay aligned on the right. */
        fun receipt(rows: org.json.JSONArray, width: Int): ByteArray {
            require(width in 256..640 && width % 8 == 0 && rows.length() in 1..600)
            val room = width - 16
            fun layout(text: String, size: Float, bold: Boolean, space: Int, align: Layout.Alignment) =
                StaticLayout.Builder.obtain(text, 0, text.length, TextPaint().apply {
                    color = Color.BLACK; textSize = size; isAntiAlias = true; isFakeBoldText = bold
                }, space).setAlignment(align).build()
            val lines = (0 until rows.length()).map { index ->
                val row = rows.getJSONObject(index)
                val style = row.optString("style")
                if (style == "rule") return@map null
                val title = style == "title"
                val bold = title || style == "bold"
                val size = if (title) 44f else if (bold) 30f else 24f
                val amount = row.optString("right").takeIf { it.isNotEmpty() }?.let {
                    val need = TextPaint().apply { textSize = size; isFakeBoldText = bold }.measureText(it).toInt() + 4
                    layout(it, size, bold, minOf(need, room * 2 / 3), Layout.Alignment.ALIGN_NORMAL)
                }
                layout(row.getString("left"), size, bold, room - (amount?.let { it.width + 12 } ?: 0),
                    if (title || style == "center") Layout.Alignment.ALIGN_CENTER else Layout.Alignment.ALIGN_NORMAL) to amount
            }
            val heights = lines.map { if (it == null) 20 else maxOf(it.first.height, it.second?.height ?: 0) + 4 }
            require(heights.sum() in 1..16000)
            val bitmap = Bitmap.createBitmap(width, heights.sum(), Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap).apply { drawColor(Color.WHITE); translate(8f, 0f) }
            lines.forEachIndexed { index, line ->
                if (line == null) canvas.drawRect(0f, 9f, room.toFloat(), 11f, android.graphics.Paint())
                else {
                    line.first.draw(canvas)
                    line.second?.let {
                        canvas.save()
                        canvas.translate((room - it.width).toFloat(), 0f)
                        it.draw(canvas)
                        canvas.restore()
                    }
                }
                canvas.translate(0f, heights[index].toFloat())
            }
            return raster(bitmap)
        }

        private fun raster(bitmap: Bitmap): ByteArray {
            val width = bitmap.width
            val stride = width / 8
            val bytes = java.io.ByteArrayOutputStream()
            val pixels = IntArray(width)
            for (top in 0 until bitmap.height step 128) {
                val rows = minOf(128, bitmap.height - top)
                bytes.write(byteArrayOf(29, 118, 48, 0, stride.toByte(), 0, rows.toByte(), 0))
                for (y in top until top + rows) {
                    bitmap.getPixels(pixels, 0, width, 0, y, width, 1)
                    for (x in pixels.indices step 8) {
                        var bits = 0
                        for (bit in 0..7) {
                            if (Color.red(pixels[x + bit]) < 160) bits = bits or (128 shr bit)
                        }
                        bytes.write(bits)
                    }
                }
            }
            bitmap.recycle()
            // Feed the last line past the cutter.
            repeat(8) { bytes.write(10) }
            return bytes.toByteArray()
        }
    }

    /** One transfer at a time in this app. The interface is released at once for GPOS. */
    fun send(manager: UsbManager, data: ByteArray) = synchronized(port) {
        val connection = manager.openDevice(device) ?: throw Failure(Stage.OPEN)
        try {
            if (!connection.claimInterface(intf, false)) throw Failure(Stage.CLAIM)
            try {
                var offset = 0
                while (offset < data.size) {
                    val sent = connection.bulkTransfer(output, data, offset, minOf(4096, data.size-offset), 4000)
                    if (sent <= 0) throw Failure(Stage.TRANSFER, offset)
                    offset += sent
                }
            } finally { connection.releaseInterface(intf) }
        } finally { connection.close() }
    }
}

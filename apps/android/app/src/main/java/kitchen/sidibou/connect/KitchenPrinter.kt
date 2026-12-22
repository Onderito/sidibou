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
            appendLine("โต๊ะ / الطاولة   ${ticket.getString("table")}")
            appendLine(date.format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm")) + " Phuket")
            val lines = ticket.getJSONArray("lines")
            for (i in 0 until lines.length()) {
                val line = lines.getJSONObject(i)
                val qty = line.getInt("quantity")
                appendLine("────────────")
                appendLine("$qty × ${line.getString("name_th")}")
                appendLine("\u200F$qty × ${line.getString("name_ar")}")
            }
            val note = ticket.optString("note")
            if (note.isNotBlank()) appendLine("หมายเหตุ / ملاحظة\n$note")
        }

        fun raster(text: String, width: Int): ByteArray {
            require(width in 256..640 && width % 8 == 0)
            val paint = TextPaint().apply { color = Color.BLACK; textSize = 29f; isAntiAlias = true }
            val layout = StaticLayout.Builder.obtain(text, 0, text.length, paint, width - 16)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL).setLineSpacing(4f, 1f).build()
            require(layout.height in 1..16000)
            val bitmap = Bitmap.createBitmap(width, layout.height, Bitmap.Config.ARGB_8888)
            Canvas(bitmap).apply { drawColor(Color.WHITE); translate(8f, 0f); layout.draw(this) }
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

package kitchen.sidibou.connect

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbManager
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

class DiagnosticActivity : Activity() {
    private lateinit var report: TextView
    private lateinit var share: Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (24 * resources.displayMetrics.density).toInt()
            setPadding(pad, pad, pad, pad)
        }
        setContentView(ScrollView(this).apply { addView(column) })
        column.addView(TextView(this).apply {
            text = "Sidi Bou Connect · 0.5"
            textSize = 28f
            setTextColor(Color.rgb(17, 69, 72))
        })
        column.addView(TextView(this).apply {
            text = "Laissez l’imprimante branchée et allumée. La détection liste les appareils USB visibles sur ce terminal."
            textSize = 18f
        })
        column.addView(Button(this).apply {
            text = "Détecter les périphériques USB"
            setOnClickListener {
                report.text = scan()
                share.isEnabled = true
            }
        })
        share = Button(this).apply {
            text = "Partager le diagnostic"
            isEnabled = savedInstanceState?.containsKey("report") == true
            setOnClickListener {
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, report.text.toString())
                }
                startActivity(Intent.createChooser(send, "Partager le diagnostic"))
            }
        }
        column.addView(share)
        report = TextView(this).apply {
            text = savedInstanceState?.getString("report")
            typeface = Typeface.MONOSPACE
            textSize = 16f
            setTextIsSelectable(true)
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        column.addView(report)
        column.addView(Button(this).apply {
            text = "Tests papier et jumelage"
            setOnClickListener { startActivity(Intent(this@DiagnosticActivity, PreviewActivity::class.java)) }
        })
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        if (share.isEnabled) outState.putString("report", report.text.toString())
    }

    private fun scan(): String = buildString {
        appendLine("Sidi Bou Connect 0.4")
        appendLine(OffsetDateTime.now().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME))
        appendLine("${Build.MANUFACTURER} ${Build.MODEL} · Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})")
        val host = packageManager.hasSystemFeature(PackageManager.FEATURE_USB_HOST)
        appendLine("USB Host déclaré : " + if (host) "oui" else "non")
        val manager = getSystemService(UsbManager::class.java)
        if (manager == null) {
            appendLine("Service USB indisponible.")
            return@buildString
        }
        try {
            val devices = manager.deviceList.values.sortedBy { it.deviceId }
            appendLine("Périphériques visibles : ${devices.size}")
            if (devices.isEmpty()) appendLine("Vérifiez le câble et l’alimentation, puis relancez la détection.")
            for ((index, device) in devices.withIndex()) {
                appendLine()
                appendLine("Périphérique ${index + 1}")
                appendLine("VID %04X · PID %04X".format(Locale.ROOT, device.vendorId, device.productId))
                appendLine("Classe USB ${device.deviceClass} · ${device.interfaceCount} interface(s)")
                for (i in 0 until device.interfaceCount) {
                    val intf = device.getInterface(i)
                    appendLine("Interface ${intf.id} · classe ${intf.interfaceClass}/${intf.interfaceSubclass}/${intf.interfaceProtocol}")
                    for (j in 0 until intf.endpointCount) {
                        val ep = intf.getEndpoint(j)
                        val direction = if (ep.direction == UsbConstants.USB_DIR_IN) "IN" else "OUT"
                        val type = when (ep.type) {
                            UsbConstants.USB_ENDPOINT_XFER_BULK -> "bulk"
                            UsbConstants.USB_ENDPOINT_XFER_INT -> "interrupt"
                            UsbConstants.USB_ENDPOINT_XFER_ISOC -> "isochronous"
                            else -> "control"
                        }
                        appendLine("  Endpoint ${ep.address} · $direction $type · ${ep.maxPacketSize} octets")
                    }
                }
            }
        } catch (_: SecurityException) {
            appendLine("Lecture USB restreinte par le terminal.")
        }
    }
}

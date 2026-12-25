package kitchen.sidibou.connect

import android.app.Activity
import android.hardware.usb.UsbManager
import android.os.Bundle
import android.view.View
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import java.util.concurrent.Executors

/** Technician screen: print width and the Thai / Arabic paper test. */
class PreviewActivity : Activity() {
    private val worker = Executors.newSingleThreadExecutor()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = (28 * resources.displayMetrics.density).toInt()
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
        }
        setContentView(ScrollView(this).apply { fitsSystemWindows = true; addView(column) })
        fun text(value: String, size: Float) = TextView(this).apply {
            text = value
            textSize = size
            column.addView(this)
        }
        text("Réglages du ticket", 28f)
        val status = text("Hors service uniquement. Largeur d’impression en points :", 18f)
        val widths = listOf(384, 432, 512, 576)
        val settings = PrintService.settings(this)
        column.addView(Spinner(this).apply {
            adapter = ArrayAdapter(this@PreviewActivity, android.R.layout.simple_spinner_dropdown_item, widths)
            setSelection(widths.indexOf(settings.getInt("width", 384)).coerceAtLeast(0))
            onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
                override fun onItemSelected(parent: AdapterView<*>, view: View?, position: Int, id: Long) {
                    settings.edit().putInt("width", widths[position]).apply()
                }
                override fun onNothingSelected(parent: AdapterView<*>) = Unit
            }
        })
        column.addView(Button(this).apply {
            text = "Test papier français / thaï / arabe"
            setOnClickListener {
                val usb = getSystemService(UsbManager::class.java)
                val printer = PrintService.printer(this@PreviewActivity)
                if (printer == null || !usb.hasPermission(printer.device)) {
                    status.text = "Reviens en arrière et touche d’abord « Imprimer un test »."
                    return@setOnClickListener
                }
                val width = settings.getInt("width", 384)
                isEnabled = false
                status.text = "Envoi en cours…"
                worker.execute {
                    val sent = runCatching { printer.send(usb, KitchenPrinter.raster(SAMPLE, width)) }
                    runOnUiThread {
                        isEnabled = true
                        status.text = if (sent.isSuccess) "Envoi terminé. Vérifie le papier." else "Envoi impossible ou interrompu. Vérifie le papier avant de recommencer."
                    }
                }
            }
        })
    }

    override fun onDestroy() {
        worker.shutdown()
        super.onDestroy()
    }

    private companion object {
        const val SAMPLE = "SIDI BOU TEST · TABLE 2\n1 × Sandwich merguez\n  + Mayonnaise\n  + Sans oignon\n1 × แซนด์วิชไส้กรอกเมอร์เกซ\n  + มายองเนส\n  + ไม่ใส่หัวหอม\n" +
            "\u200F1 × شطيرة مرقاز\n  + مايونيز\n  + بدون بصل\n2 × Brik tunisien\n2 × บริกตูนิเซีย\n\u200F2 × بريك تونسي"
    }
}

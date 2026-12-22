package kitchen.sidibou.connect

import android.app.Activity
import android.app.AlertDialog
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.graphics.Typeface
import android.hardware.usb.UsbManager
import android.os.Bundle
import android.os.SystemClock
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.util.concurrent.Executors

/** One button, and every press ends with a visible explanation. */
class SetupActivity : Activity() {
    private val worker = Executors.newSingleThreadExecutor()
    private val usb by lazy { getSystemService(UsbManager::class.java) }
    private lateinit var title: TextView
    private lateinit var detail: TextView
    private lateinit var test: Button
    private var awaiting: KitchenPrinter? = null
    private var busy = false
    private var journal = "Aucun test lancé."

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.action != PERMISSION) {
                awaiting = null
                if (!busy) look()
                return
            }
            val printer = awaiting ?: return
            awaiting = null
            if (usb.hasPermission(printer.device)) print(printer)
            else {
                journal = "Autorisation USB refusée."
                show("Autorisation refusée", "Touche à nouveau « Imprimer un test », puis OK dans la fenêtre qui s’ouvre.", BAD)
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val density = resources.displayMetrics.density
        val pad = (28 * density).toInt()
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
        }
        setContentView(ScrollView(this).apply { addView(column) })
        fun text(value: String, size: Float) = TextView(this).apply {
            text = value
            textSize = size
            setPadding(0, 0, 0, pad / 2)
            column.addView(this)
        }
        text("Sidi Bou Connect · ${BuildConfig.VERSION_NAME}", 18f)
        title = text("", 30f).apply {
            setTypeface(typeface, Typeface.BOLD)
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        detail = text("", 20f).apply { accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE }
        test = Button(this).apply {
            text = "Imprimer un test"
            textSize = 24f
            minHeight = (80 * density).toInt()
            setOnClickListener { start() }
            column.addView(this)
        }
        text("À faire hors service. Imprime un ticket depuis GPOS avant et après le test.", 16f)
            .setPadding(0, pad / 2, 0, pad)
        fun link(label: String, action: () -> Unit) = column.addView(Button(this).apply {
            text = label
            setOnClickListener { action() }
        })
        link("Ça ne marche pas ? Envoyer le diagnostic") {
            val send = Intent(Intent.ACTION_SEND).setType("text/plain")
                .putExtra(Intent.EXTRA_TEXT, usbReport(this) + "\nDernier test : " + journal)
            startActivity(Intent.createChooser(send, "Envoyer le diagnostic"))
        }
        link("Voir le diagnostic (à photographier)") {
            startActivity(Intent(this, DiagnosticActivity::class.java).putExtra("journal", journal))
        }
        link("Jumelage et réglages avancés") { startActivity(Intent(this, PreviewActivity::class.java)) }
        val filter = IntentFilter(PERMISSION).apply {
            addAction(UsbManager.ACTION_USB_DEVICE_ATTACHED)
            addAction(UsbManager.ACTION_USB_DEVICE_DETACHED)
        }
        registerReceiver(receiver, filter, RECEIVER_NOT_EXPORTED)
        look()
    }

    override fun onDestroy() {
        unregisterReceiver(receiver)
        worker.shutdown()
        super.onDestroy()
    }

    private fun show(heading: String, body: String, color: Int = Color.rgb(8, 30, 82)) {
        title.text = heading
        title.setTextColor(color)
        detail.text = body
    }

    /** Shows what the terminal sees and returns the usable printers. */
    private fun look(): List<KitchenPrinter> {
        val devices = usb?.deviceList?.size ?: 0
        val printers = usb?.let { KitchenPrinter.find(it) }.orEmpty()
        when {
            printers.isNotEmpty() -> show("Imprimante détectée", "Touche « Imprimer un test ».", GOOD)
            devices == 0 -> show("Aucune imprimante USB visible",
                "Vérifie qu’elle est allumée et que son câble USB va bien jusqu’à la caisse. " +
                "Si elle est reliée par un câble réseau (Ethernet), cette version ne peut pas l’utiliser : dis-le au responsable.", BAD)
            else -> show("Imprimante non reconnue",
                "La caisse voit $devices appareil(s) USB, mais aucun ne se présente comme une imprimante. Envoie le diagnostic au responsable.", BAD)
        }
        return printers
    }

    private fun start() {
        if (busy) return
        val printers = look()
        when (printers.size) {
            0 -> {
                journal = "Aucune imprimante USB utilisable."
                AlertDialog.Builder(this).setTitle(title.text).setMessage(detail.text)
                    .setPositiveButton("OK", null).show()
            }
            1 -> authorize(printers[0])
            else -> AlertDialog.Builder(this).setTitle("Quelle imprimante ?")
                .setItems(printers.map { "${it.device.productName ?: "Imprimante"} · $it" }.toTypedArray()) { _, i ->
                    authorize(printers[i])
                }.setNegativeButton("Annuler", null).show()
        }
    }

    private fun authorize(printer: KitchenPrinter) {
        if (usb.hasPermission(printer.device)) return print(printer)
        awaiting = printer
        journal = "Autorisation USB demandée, sans réponse."
        show("Touche OK dans la fenêtre", "Android demande l’accès à l’imprimante. Si aucune fenêtre ne s’ouvre, envoie le diagnostic au responsable.")
        usb.requestPermission(printer.device, PendingIntent.getBroadcast(this, 0,
            Intent(PERMISSION).setPackage(packageName), PendingIntent.FLAG_IMMUTABLE))
    }

    private fun print(printer: KitchenPrinter) {
        if (busy) return
        busy = true
        test.isEnabled = false
        show("Envoi en cours…", "Regarde l’imprimante.")
        // Extra feeds bring the short text past the paper cutter.
        val data = ("SIDI BOU TEST\nIMPRIMANTE OK" + "\n".repeat(8)).toByteArray()
        worker.execute {
            val began = SystemClock.elapsedRealtime()
            val failure = runCatching { printer.send(usb, data) }.exceptionOrNull()
            val elapsed = SystemClock.elapsedRealtime() - began
            runOnUiThread {
                busy = false
                if (isDestroyed) return@runOnUiThread
                test.isEnabled = true
                val stage = (failure as? KitchenPrinter.Failure)?.stage
                journal = "$printer · $elapsed ms · " + when {
                    failure == null -> "${data.size} octets transférés"
                    failure is KitchenPrinter.Failure -> "échec $stage, ${failure.sent}/${data.size} octets"
                    else -> "échec ${failure.javaClass.simpleName}"
                }
                when {
                    failure == null -> confirm()
                    stage == KitchenPrinter.Stage.OPEN -> show("Connexion impossible", "Éteins puis rallume l’imprimante, attends 10 secondes et recommence.", BAD)
                    stage == KitchenPrinter.Stage.CLAIM -> show("Imprimante déjà utilisée",
                        "Une autre application, sans doute GPOS, garde l’imprimante. Rien n’a été envoyé. N’insiste pas : vérifie que GPOS imprime et envoie le diagnostic.", BAD)
                    else -> show("Envoi interrompu", "Regarde si du papier est sorti avant de recommencer, puis envoie le diagnostic.", BAD)
                }
            }
        }
    }

    private fun confirm() {
        show("Envoi terminé", "Regarde si le ticket est sorti.")
        AlertDialog.Builder(this).setTitle("Le ticket est sorti ?")
            .setMessage("Il doit indiquer SIDI BOU TEST.")
            .setCancelable(false)
            .setPositiveButton("Oui") { _, _ ->
                journal += " · papier constaté"
                show("L’imprimante fonctionne", "Imprime maintenant un ticket depuis GPOS pour vérifier que tout marche encore. " +
                    "Les commandes QR ne s’impriment pas encore toutes seules.", GOOD)
            }
            .setNegativeButton("Non") { _, _ ->
                journal += " · aucun papier constaté"
                show("Rien n’est sorti", "Vérifie le rouleau, le capot et les voyants de l’imprimante, puis essaie depuis GPOS. Envoie ensuite le diagnostic au responsable.", BAD)
            }.show()
    }

    private companion object {
        const val PERMISSION = "kitchen.sidibou.USB_SETUP"
        val GOOD = Color.rgb(24, 110, 74)
        val BAD = Color.rgb(171, 32, 54)
    }
}

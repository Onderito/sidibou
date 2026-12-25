package kitchen.sidibou.connect

import android.app.Activity
import android.app.AlertDialog
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.hardware.usb.UsbManager
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.util.concurrent.Executors

/** Printer test, then connection, then one start / stop button. Every press ends with a visible explanation. */
class SetupActivity : Activity() {
    private val worker = Executors.newSingleThreadExecutor()
    private val usb by lazy { getSystemService(UsbManager::class.java) }
    private lateinit var title: TextView
    private lateinit var detail: TextView
    private lateinit var test: Button
    private var awaiting: KitchenPrinter? = null
    private var busy = false
    private var refused = false
    private lateinit var auto: Button
    private lateinit var till: Button
    private lateinit var autoStatus: TextView
    private lateinit var advanced: Button
    private lateinit var update: Button
    private val main = Handler(Looper.getMainLooper())
    private var starting = false
    private var codeUntil = 0L
    private var asked = 0L
    private val pairing by lazy { getSharedPreferences("pairing", MODE_PRIVATE) }
    private var journal = "Aucun test lancé."

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.action != PERMISSION) {
                awaiting = null
                refused = false
                if (!busy && !PrintService.enabled(context)) look()
                return
            }
            val printer = awaiting ?: return
            awaiting = null
            if (usb.hasPermission(printer.device)) {
                if (starting) startAutomatic() else print(printer)
            }
            else {
                journal = "Autorisation USB refusée."
                refused = true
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
        setContentView(ScrollView(this).apply { fitsSystemWindows = true; addView(column) })
        fun text(value: String, size: Float) = TextView(this).apply {
            text = value
            textSize = size
            setPadding(0, 0, 0, pad / 2)
            column.addView(this)
        }
        text("Sidi Bou · ${BuildConfig.VERSION_NAME}", 18f)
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
        till = Button(this).apply {
            text = "Ouvrir la caisse"
            textSize = 24f
            minHeight = (80 * density).toInt()
            setOnClickListener { till() }
            column.addView(this, 3)
        }
        autoStatus = text("", 20f).apply { setPadding(0, pad / 2, 0, pad / 2) }
        auto = Button(this).apply {
            textSize = 20f
            minHeight = (72 * density).toInt()
            setOnClickListener { toggle() }
            column.addView(this)
        }
        text("Tests à faire hors service.", 16f)
            .setPadding(0, pad / 2, 0, pad)
        fun link(label: String, action: () -> Unit) = Button(this).apply {
            text = label
            setOnClickListener { action() }
            column.addView(this)
        }
        link("Ça ne marche pas ? Envoyer le diagnostic") {
            val send = Intent(Intent.ACTION_SEND).setType("text/plain")
                .putExtra(Intent.EXTRA_TEXT, usbReport(this) + "\nDernier test : " + journal)
            startActivity(Intent.createChooser(send, "Envoyer le diagnostic"))
        }
        link("Voir le diagnostic (à photographier)") {
            startActivity(Intent(this, DiagnosticActivity::class.java).putExtra("journal", journal))
        }
        link("Espace du responsable (Manager)") {
            runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://sidibou-flame.vercel.app/manager"))) }
                .onFailure { show("Navigateur introuvable", "Ouvre sidibou-flame.vercel.app/manager sur un autre appareil.", BAD) }
        }
        update = link("") { update() }
        update.visibility = View.GONE
        advanced = link("Réglages du ticket (technicien)") { startActivity(Intent(this, PreviewActivity::class.java)) }
        val filter = IntentFilter(PERMISSION).apply {
            addAction(UsbManager.ACTION_USB_DEVICE_ATTACHED)
            addAction(UsbManager.ACTION_USB_DEVICE_DETACHED)
        }
        registerReceiver(receiver, filter, RECEIVER_NOT_EXPORTED)
        look()
        // The icon leads straight to the till once the terminal is connected.
        if (savedInstanceState == null && intent.action == Intent.ACTION_MAIN && paired()) till()
    }

    private fun till() = startActivity(Intent(this, TillActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))

    override fun onStart() {
        super.onStart()
        PrintService.resume(this)
        main.post(ticker)
        if (Api.configured && paired()) worker.execute {
            val version = runCatching { Updater.available() }.getOrNull()
            runOnUiThread {
                update.text = "Mettre à jour l’application ($version)"
                update.isEnabled = true
                update.visibility = if (version == null) View.GONE else View.VISIBLE
            }
        }
    }

    private fun update() {
        update.isEnabled = false
        update.text = "Téléchargement…"
        worker.execute {
            val done = runCatching { Updater.install(applicationContext) }.isSuccess
            runOnUiThread {
                update.isEnabled = true
                update.text = if (done) "Touche « Mettre à jour » dans la fenêtre d’Android" else "Mise à jour impossible. Toucher pour réessayer"
            }
        }
    }

    override fun onStop() {
        main.removeCallbacks(ticker)
        super.onStop()
    }

    private val ticker = object : Runnable {
        override fun run() {
            display()
            main.postDelayed(this, 1000)
        }
    }

    private fun paired() = pairing.getBoolean("connected", false)

    private fun display() {
        val on = PrintService.enabled(this)
        val status = PrintService.status
        test.visibility = if (on) View.GONE else View.VISIBLE
        till.visibility = if (paired()) View.VISIBLE else View.GONE
        advanced.isEnabled = !on
        auto.text = when {
            on && status.review > 0 -> "Répondre pour le ticket n° ${status.review}"
            on -> "Arrêter l’impression automatique"
            paired() -> "Démarrer l’impression automatique"
            else -> "Connecter la caisse au restaurant"
        }
        if (on) {
            show(if (status.alert) "Attention" else "Impression automatique", status.text, if (status.alert) BAD else GOOD)
            autoStatus.text = "Tu peux quitter cet écran, les tickets sortent tout seuls."
            autoStatus.visibility = if (status.alert) View.GONE else View.VISIBLE
            if (status.review > 0 && asked != status.review) question(status.review)
            val printer = PrintService.printer(this)
            if (printer != null && awaiting == null && !usb.hasPermission(printer.device) && !refused) {
                starting = true
                ask(printer)
            }
        } else autoStatus.visibility = View.VISIBLE
    }

    private fun toggle() {
        val review = PrintService.status.review
        when {
            PrintService.enabled(this) && review > 0 -> question(review)
            PrintService.enabled(this) -> AlertDialog.Builder(this).setTitle("Arrêter l’impression ?")
                .setMessage("Les commandes QR ne sortiront plus en cuisine.")
                .setNegativeButton("Annuler", null)
                .setPositiveButton("Arrêter") { _, _ ->
                    PrintService.set(this, false)
                    autoStatus.text = "Impression automatique arrêtée."
                    look()
                    display()
                }.show()
            paired() -> startAutomatic()
            else -> connect()
        }
    }

    private fun startAutomatic() {
        starting = true
        refused = false
        val printer = PrintService.printer(this)
        if (printer == null) {
            look()
            autoStatus.text = "Fais d’abord sortir un ticket avec « Imprimer un test »."
            return
        }
        if (!usb.hasPermission(printer.device)) return ask(printer)
        if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 1)
        val first = !PrintService.enabled(this)
        if (first) PrintService.set(this, true)
        display()
        if (first) till()
    }

    private fun question(order: Long) {
        asked = order
        AlertDialog.Builder(this).setTitle("Le ticket n° $order est-il sorti ?")
            .setMessage("Regarde l’imprimante et demande en cuisine. S’il est coupé ou illisible, réponds Non.")
            .setPositiveButton("Oui, il est sorti") { _, _ -> reply(order, true) }
            .setNegativeButton("Non, réimprimer") { _, _ -> reply(order, false) }
            .setNeutralButton("Plus tard", null).show()
    }

    private fun reply(order: Long, printed: Boolean) {
        PrintService.loop(applicationContext).answer(order, printed)
        asked = 0
        main.removeCallbacks(ticker)
        main.postDelayed(ticker, 6000)
        show("C’est noté", if (printed) "On passe aux tickets suivants." else "Le ticket va être réimprimé.")
    }

    /** Shows the code, then waits for the manager to accept it. */
    private fun connect() {
        if (!Api.configured) {
            autoStatus.text = "Cette version de test n’est pas reliée au restaurant."
            return
        }
        codeUntil = SystemClock.elapsedRealtime() + 600_000
        auto.isEnabled = false
        autoStatus.text = "Préparation du code…"
        poll()
    }

    private fun poll() {
        worker.execute {
            val code = runCatching { Api.code() }.getOrNull()
            val accepted = runCatching { Api.paired() }
            runOnUiThread {
                if (isDestroyed) return@runOnUiThread
                when {
                    accepted.getOrNull() == true -> {
                        pairing.edit().putBoolean("connected", true).apply()
                        auto.isEnabled = true
                        autoStatus.text = "Caisse connectée."
                        display()
                    }
                    code == null || SystemClock.elapsedRealtime() > codeUntil -> {
                        auto.isEnabled = true
                        autoStatus.text = "Connexion non terminée. Recommence avec le responsable."
                    }
                    else -> {
                        autoStatus.text = "Envoie ce code au responsable :\n\n$code\n\n" +
                            if (accepted.isFailure) "Pas de connexion Internet, nouvel essai…" else "En attente de son accord…"
                        main.postDelayed({ if (!isDestroyed) poll() }, 5000)
                    }
                }
            }
        }
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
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
        starting = false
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
        ask(printer)
    }

    private fun ask(printer: KitchenPrinter) {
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
                    failure == null -> confirm(printer)
                    stage == KitchenPrinter.Stage.OPEN -> show("Connexion impossible", "Éteins puis rallume l’imprimante, attends 10 secondes et recommence.", BAD)
                    stage == KitchenPrinter.Stage.CLAIM -> show("Imprimante déjà utilisée",
                        "Une autre application garde l’imprimante. Rien n’a été envoyé. Ferme-la, puis recommence. Si ça continue, envoie le diagnostic.", BAD)
                    else -> show("Envoi interrompu", "Regarde si du papier est sorti avant de recommencer, puis envoie le diagnostic.", BAD)
                }
            }
        }
    }

    private fun confirm(printer: KitchenPrinter) {
        show("Envoi terminé", "Regarde si le ticket est sorti.")
        AlertDialog.Builder(this).setTitle("Le ticket est sorti ?")
            .setMessage("Il doit indiquer SIDI BOU TEST.")
            .setCancelable(false)
            .setPositiveButton("Oui") { _, _ ->
                journal += " · papier constaté"
                PrintService.settings(this).edit().putString("printer", printer.model).apply()
                show("L’imprimante fonctionne", "Tu peux passer à l’étape suivante.", GOOD)
            }
            .setNegativeButton("Non") { _, _ ->
                journal += " · aucun papier constaté"
                show("Rien n’est sorti", "Vérifie le rouleau, le capot et les voyants de l’imprimante, puis envoie le diagnostic au responsable.", BAD)
            }.show()
    }

    private companion object {
        const val PERMISSION = "kitchen.sidibou.USB_SETUP"
        val GOOD = Color.rgb(24, 110, 74)
        val BAD = Color.rgb(171, 32, 54)
    }
}

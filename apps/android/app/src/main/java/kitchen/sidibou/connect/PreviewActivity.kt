package kitchen.sidibou.connect

import android.app.Activity
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.View
import android.view.WindowManager
import android.widget.*
import org.json.JSONArray
import org.json.JSONObject
import java.net.URL
import android.hardware.usb.UsbManager
import android.app.PendingIntent
import android.content.Intent
import java.util.UUID
import java.util.concurrent.Executors
import javax.net.ssl.HttpsURLConnection

class PreviewActivity : Activity() {
    private val worker = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private lateinit var column: LinearLayout
    private lateinit var form: LinearLayout
    private lateinit var status: TextView
    private lateinit var tickets: TextView
    private var endpoint: URL? = null
    private var key = ""
    private var token = ""
    private var generation = 0
    private val incidents by lazy { getSharedPreferences("print_review", MODE_PRIVATE) }
    private lateinit var review: Button
    private val poll = Runnable { refresh() }
    private var running = false
    private fun remember(number: Long?): Boolean {
        val edit = incidents.edit()
        if (number == null) edit.remove("order") else edit.putLong("order", number)
        return edit.commit()
    }

    private fun displayIncident() {
        if (!::review.isInitialized) return
        val number = incidents.getLong("order", 0)
        review.visibility = if (number > 0) View.VISIBLE else View.GONE
        review.text = "Vérifier le ticket n° $number"
        if (number > 0) {
            automatic.isChecked = false
            printerStatus.text = "Ticket n° $number incertain. Vérifiez le papier et la file dans Manager."
        }
    }

    private lateinit var manager: UsbManager
    private lateinit var printerList: Spinner
    private lateinit var widthList: Spinner
    private lateinit var automatic: Switch
    private lateinit var printerStatus: TextView
    private val printing = java.util.concurrent.atomic.AtomicBoolean(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (20 * resources.displayMetrics.density).toInt()
            setPadding(pad,pad,pad,pad)
        }
        setContentView(ScrollView(this).apply { addView(column) })
        column.addView(TextView(this).apply { text = "Tickets cuisine"; textSize = 26f })
        form = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val pairing = BuildConfig.PROJECT_URL.isNotEmpty() && BuildConfig.PUBLIC_KEY.isNotEmpty()
        form.visibility = if (pairing) View.GONE else View.VISIBLE
        val project = field("URL du projet Supabase")
        val publishable = field("Clé publique sb_publishable_…")
        val credential = field("Code du terminal", true)
        status = TextView(this)
        tickets = TextView(this).apply { textSize = 19f }
        form.addView(Button(this).apply {
            text = "Connecter le terminal"
            setOnClickListener {
                val url = project.text.toString().trim().trimEnd('/')
                val pub = publishable.text.toString().trim()
                val code = credential.text.toString().trim()
                if (!url.matches(Regex("https://[a-z0-9-]+[.]supabase[.]co")) ||
                    !pub.startsWith("sb_publishable_") || code.length != 72) {
                    status.text = "Vérifiez l’URL, la clé publique et le code du terminal."
                    return@setOnClickListener
                }
                endpoint = URL("$url/rest/v1/rpc/preview_kitchen_tickets")
                key = pub
                token = code
                form.visibility = View.GONE
                credential.text.clear()
                refresh()
            }
        })
        column.addView(TextView(this).apply {
            text = "Les essais papier fonctionnent hors ligne, sans code. Hors service, contrôlez GPOS avant et après chaque essai."
        })
        manager = getSystemService(UsbManager::class.java) ?: return
        printerStatus = TextView(this).apply { textSize = 18f }
        column.addView(printerStatus)
        printerList = Spinner(this)
        widthList = Spinner(this).apply {
            adapter = ArrayAdapter(this@PreviewActivity, android.R.layout.simple_spinner_dropdown_item, listOf(384, 432, 512, 576))
        }
        automatic = Switch(this).apply {
            text = "Impression automatique · écran ouvert"
            setOnCheckedChangeListener { _, checked ->
                if (checked && incidents.contains("order")) {
                    isChecked = false
                    displayIncident()
                } else if (checked && (endpoint == null || selectedPrinter() == null)) {
                    isChecked = false
                    printerStatus.text = "Connectez l’aperçu et autorisez une imprimante."
                }
                printing.set(isChecked)
                printerList.isEnabled = !isChecked
                widthList.isEnabled = !isChecked
                column.keepScreenOn = isChecked
                if (isChecked && !running) {
                    main.removeCallbacks(poll)
                    main.post(poll)
                }
            }
        }
        column.addView(Button(this).apply {
            text = "Rechercher les imprimantes USB"
            setOnClickListener {
                automatic.isChecked = false
                val devices = KitchenPrinter.find(manager)
                printerList.adapter = ArrayAdapter(this@PreviewActivity, android.R.layout.simple_spinner_dropdown_item, devices)
                printerStatus.text = if (devices.isEmpty()) "Aucune interface d’imprimante USB standard." else "Choisissez l’imprimante et la largeur en pixels."
            }
        })
        column.addView(printerList)
        column.addView(widthList)
        column.addView(Button(this).apply {
            text = "Autoriser l’imprimante sélectionnée"
            setOnClickListener {
                val printer = printerList.selectedItem as? KitchenPrinter
                if (printer == null) {
                    printerStatus.text = "Touchez d’abord « Rechercher les imprimantes USB »."
                    return@setOnClickListener
                }
                val permission = PendingIntent.getBroadcast(this@PreviewActivity, 0,
                    Intent("kitchen.sidibou.USB").setPackage(packageName), PendingIntent.FLAG_IMMUTABLE)
                manager.requestPermission(printer.device, permission)
            }
        })
        for (bitmap in listOf(false, true)) {
            column.addView(Button(this).apply {
                text = if (bitmap) "Test papier thaï / arabe" else "Test papier texte"
                setOnClickListener {
                    val printer = selectedPrinter()
                    if (printer == null || printing.get()) {
                        printerStatus.text = "Désactivez le mode automatique et vérifiez l’autorisation USB."
                        return@setOnClickListener
                    }
                    val width = widthList.selectedItem as Int
                    isEnabled = false
                    worker.execute {
                        val sent = runCatching {
                            val data = if (bitmap) KitchenPrinter.raster(
                                "SIDI BOU TEST · TABLE 2\n1 × แซนด์วิชไส้กรอกเมอร์เกซ\n  + มายองเนส\n  + ไม่ใส่หัวหอม\n" +
                                "\u200F1 × شطيرة مرقاز\n  + مايونيز\n  + بدون بصل\n2 × บริกตูนิเซีย\n\u200F2 × بريك تونسي", width)
                                else "SIDI BOU TEST\n\n\n".toByteArray()
                            printer.send(manager, data)
                        }
                        main.post {
                            isEnabled = true
                            printerStatus.text = if (sent.isSuccess) "Transfert USB terminé. Vérifiez le papier." else "Échec ou transfert partiel. Vérifiez le papier."
                        }
                    }
                }
            })
        }
        automatic.visibility = if (pairing) View.GONE else View.VISIBLE
        column.addView(automatic)
        review = Button(this).apply {
            setOnClickListener {
                val number = incidents.getLong("order", 0)
                if (number == 0L || running) return@setOnClickListener
                android.app.AlertDialog.Builder(this@PreviewActivity)
                    .setTitle("Ticket n° $number")
                    .setMessage("Contrôlez la sortie papier et le traitement de la commande avec la cuisine. Cette action enlève uniquement l’alerte locale. Elle ne relance pas le ticket et ne débloque pas une réservation serveur.")
                    .setNegativeButton("Annuler", null)
                    .setPositiveButton("Contrôle effectué") { _, _ ->
                        if (incidents.getLong("order", 0) == number && remember(null)) {
                            printerStatus.text = "Contrôle enregistré localement. Mode automatique désactivé."
                            displayIncident()
                        }
                    }.show()
            }
        }
        column.addView(review)
        if (pairing) setupPairing()
        column.addView(form)
        column.addView(status)
        column.addView(tickets)
        displayIncident()
    }

    private fun setupPairing() {
        val project = BuildConfig.PROJECT_URL.trimEnd('/')
        val panel = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        column.addView(panel)
        val label = TextView(this).apply { textSize = 20f }
        val check = Button(this).apply { text = "Afficher mon code de jumelage" }
        val manual = Button(this).apply {
            text = "Connexion manuelle avancée"
            setOnClickListener {
                panel.visibility = View.GONE
                form.visibility = View.VISIBLE
                automatic.visibility = View.VISIBLE
            }
        }
        panel.addView(label)
        panel.addView(check)
        panel.addView(manual)
        val preferences = getSharedPreferences("pairing", MODE_PRIVATE)
        var reconnect = preferences.getBoolean("connected", false)
        var secret = ""
        check.setOnClickListener {
            val verify = reconnect || secret.isNotEmpty()
            check.isEnabled = false
            manual.isEnabled = false
            status.text = "Vérification…"
            worker.execute {
                val result = runCatching {
                    val candidate = Pairing.credential(project)
                    val connected = verify && request(URL("$project/rest/v1/rpc/pair_preview"),
                        BuildConfig.PUBLIC_KEY, JSONObject().put("p_terminal_token", candidate)).trim() == "true"
                    candidate to connected
                }
                main.post {
                    if (isDestroyed || isFinishing) return@post
                    manual.isEnabled = true
                    check.isEnabled = true
                    result.onSuccess { (candidate, connected) ->
                        secret = candidate
                        reconnect = connected
                        preferences.edit().putBoolean("connected", connected).apply()
                        if (connected) {
                            panel.visibility = View.GONE
                            endpoint = URL("$project/rest/v1/rpc/preview_kitchen_tickets")
                            token = candidate
                            key = BuildConfig.PUBLIC_KEY
                            status.text = "Caisse jumelée · lecture seule"
                            if (lifecycleStarted) refresh()
                        } else {
                            label.text = "Manager → Paramètres → Caisse Android\n" + Pairing.code(candidate)
                            check.text = "Vérifier la connexion"
                            status.text = if (verify) "En attente. Vérifiez le code dans Manager ou renouvelez l’autorisation."
                                else "Autorisez ce code dans Manager puis vérifiez la connexion sous 10 minutes."
                        }
                    }.onFailure { status.text = "Jumelage indisponible. Réessayez ou utilisez les tests hors ligne." }
                }
            }
        }
        if (reconnect) {
            check.text = "Vérifier la connexion"
            check.performClick()
        }
    }

    private var lifecycleStarted = false
    private fun field(hintText: String, secret: Boolean = false) = EditText(this).apply {
        hint = hintText
        isSingleLine = true
        inputType = InputType.TYPE_CLASS_TEXT or if (secret) InputType.TYPE_TEXT_VARIATION_PASSWORD else InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
        isSaveEnabled = false
        importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO
        form.addView(this)
    }

    override fun onStart() {
        super.onStart()
        lifecycleStarted = true
        displayIncident()
        if (endpoint != null) refresh()
    }

    override fun onStop() {
        lifecycleStarted = false
        if (::automatic.isInitialized) automatic.isChecked = false
        generation++
        running = false
        main.removeCallbacksAndMessages(null)
        super.onStop()
    }

    override fun onDestroy() {
        worker.shutdownNow()
        super.onDestroy()
    }

    private fun refresh() {
        val url = endpoint ?: return
        if (running) return
        running = true
        main.removeCallbacks(poll)
        val current = generation
        val apiKey = key
        val credential = token
        val requested = printing.get()
        val printer = if (requested) selectedPrinter() else null
        val width = if (printer != null) widthList.selectedItem as Int else 0
        status.text = "Lecture des tickets…"
        worker.execute {
            val result = runCatching {
                if (printer != null && printing.get()) {
                    val attempt = UUID.randomUUID().toString()
                    fun transfer(action: String): JSONObject {
                        val args = JSONObject().put("p_terminal_token", credential)
                            .put("p_action", action).put("p_attempt", attempt)
                        return JSONObject(request(URL(url, "kitchen_transfer"), apiKey, args))
                    }
                    if (incidents.contains("order")) throw PrintCycle.Review(incidents.getLong("order", 0))
                    val claim = PrintCycle.read { transfer("claim") }
                    if (claim.optBoolean("blocked")) throw PrintCycle.Review(null)
                    claim.optJSONObject("ticket")?.let { ticket ->
                        val number = ticket.getLong("order_number")
                        PrintCycle.process(number, ::remember, {
                            val bytes = KitchenPrinter.raster(KitchenPrinter.render(ticket), width)
                            check(printing.get())
                            printer.send(manager, bytes)
                        }, { action -> check(transfer(action).optBoolean("ok")) })
                        main.post {
                            if (current == generation) printerStatus.text = "Ticket n° $number · transfert USB terminé. Vérifiez le papier."
                        }
                    }
                }
                val rows = PrintCycle.read { JSONArray(request(url, apiKey, JSONObject().put("p_terminal_token",credential))) }
                if (rows.length() == 0) "Aucun ticket en attente."
                else (0 until rows.length()).joinToString("\n") { KitchenPrinter.render(rows.getJSONObject(it)) }
            }
            main.post {
                if (current != generation || isDestroyed) return@post
                running = false
                val failure = result.exceptionOrNull()
                if (printing.get() && ((requested && printer == null) || (failure != null && failure !is PrintCycle.Offline))) {
                    automatic.isChecked = false
                    printerStatus.text = "Impression suspendue. Vérifiez la file, la connexion et le papier."
                }
                if (failure is PrintCycle.Review && failure.order == null)
                    printerStatus.text = "Envoi déjà réservé. Vérifiez la file et le papier avant toute reprise."
                displayIncident()
                result.onSuccess {
                    status.text = "Tickets en attente"
                    tickets.text = it
                }.onFailure {
                    if (it is SecurityException) {
                        endpoint = null
                        token = ""
                        tickets.text = ""
                        if (automatic.visibility == View.VISIBLE) form.visibility = View.VISIBLE
                        else {
                            getSharedPreferences("pairing", MODE_PRIVATE).edit().clear().apply()
                            recreate()
                        }
                        status.text = "Accès refusé. Vérifiez les identifiants du terminal."
                    } else if (it is PrintCycle.Offline && printing.get()) {
                        status.text = "Réseau indisponible · reprise automatique dans 10 s. Dernier aperçu conservé."
                    } else status.text = "Lecture interrompue · nouvel aperçu dans 30 s"
                }
                if (endpoint != null) main.postDelayed(poll, when {
                    !printing.get() -> 30_000L
                    failure is PrintCycle.Offline -> 10_000L
                    !requested -> 0L
                    else -> 5_000L
                })
            }
        }
    }

    private fun selectedPrinter(): KitchenPrinter? {
        val printer = printerList.selectedItem as? KitchenPrinter ?: return null
        return printer.takeIf { manager.hasPermission(it.device) }
    }

    private fun request(url: URL, apiKey: String, args: JSONObject): String {
        val conn = url.openConnection() as HttpsURLConnection
        try {
            conn.requestMethod = "POST"
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 8000
            conn.readTimeout = 8000
            conn.doOutput = true
            conn.setRequestProperty("Content-Type","application/json")
            conn.setRequestProperty("apikey", apiKey)
            conn.outputStream.use { it.write(args.toString().toByteArray()) }
            if (conn.responseCode in listOf(401,403)) throw SecurityException()
            if (conn.responseCode in 500..599 || conn.responseCode == 429) throw java.io.IOException()
            check(conn.responseCode == 200)
            return conn.inputStream.bufferedReader().use { it.readText() }
        } finally { conn.disconnect() }
    }
}

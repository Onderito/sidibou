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
        column.addView(TextView(this).apply { text = "Tickets cuisine · aperçu"; textSize = 26f })
        form = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        column.addView(form)
        val project = field("URL du projet Supabase")
        val publishable = field("Clé publique sb_publishable_…")
        val credential = field("Code du terminal", true)
        status = TextView(this)
        tickets = TextView(this).apply { textSize = 19f }
        form.addView(Button(this).apply {
            text = "Connecter cet aperçu"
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
        column.addView(status)
        column.addView(tickets)
        manager = getSystemService(UsbManager::class.java) ?: return
        printerStatus = TextView(this)
        printerList = Spinner(this)
        widthList = Spinner(this).apply {
            adapter = ArrayAdapter(this@PreviewActivity, android.R.layout.simple_spinner_dropdown_item, listOf(384, 432, 512, 576))
        }
        automatic = Switch(this).apply {
            text = "Impression automatique · écran ouvert"
            setOnCheckedChangeListener { _, checked ->
                if (checked && (endpoint == null || selectedPrinter() == null)) {
                    isChecked = false
                    printerStatus.text = "Connectez l’aperçu et autorisez une imprimante."
                }
                printing.set(isChecked)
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
                val printer = printerList.selectedItem as? KitchenPrinter ?: return@setOnClickListener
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
                            val data = if (bitmap) KitchenPrinter.raster("SIDI BOU TEST\n2 × บริกตูนิเซีย\n\u200F2 × بريك تونسي", width)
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
        column.addView(automatic)
        column.addView(printerStatus)
    }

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
        if (endpoint != null) refresh()
    }

    override fun onStop() {
        if (::automatic.isInitialized) automatic.isChecked = false
        generation++
        main.removeCallbacksAndMessages(null)
        super.onStop()
    }

    override fun onDestroy() {
        worker.shutdownNow()
        super.onDestroy()
    }

    private fun refresh() {
        val url = endpoint ?: return
        val current = generation
        val apiKey = key
        val credential = token
        val printer = if (printing.get()) selectedPrinter() else null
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
                    val claim = transfer("claim")
                    if (claim.optBoolean("blocked")) error("Review required")
                    claim.optJSONObject("ticket")?.let { ticket ->
                        val sent = runCatching {
                            val bytes = KitchenPrinter.raster(KitchenPrinter.render(ticket), width)
                            check(printing.get())
                            printer.send(manager, bytes)
                        }
                        transfer(if (sent.isSuccess) "transfer_complete" else "needs_review")
                        sent.getOrThrow()
                        main.post { printerStatus.text = "Transfert USB terminé · vérifiez le papier." }
                    }
                }
                val rows = JSONArray(request(url, apiKey, JSONObject().put("p_terminal_token",credential)))
                if (rows.length() == 0) "Aucun ticket en attente."
                else (0 until rows.length()).joinToString("\n") { KitchenPrinter.render(rows.getJSONObject(it)) }
            }
            main.post {
                if (current != generation || isDestroyed) return@post
                if (printing.get() && (printer == null || result.isFailure)) {
                    automatic.isChecked = false
                    printerStatus.text = "Impression suspendue. Vérifiez la file, la connexion et le papier."
                }
                result.onSuccess {
                    status.text = "Tickets en attente"
                    tickets.text = it
                }.onFailure {
                    if (it is SecurityException) {
                        endpoint = null
                        token = ""
                        tickets.text = ""
                        form.visibility = View.VISIBLE
                        status.text = "Accès refusé. Vérifiez les identifiants du terminal."
                    } else status.text = "Lecture indisponible · nouvel essai dans 30 s"
                }
                if (endpoint != null) main.postDelayed({ refresh() }, if (printing.get()) 5_000 else 30_000)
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
            check(conn.responseCode == 200)
            return conn.inputStream.bufferedReader().use { it.readText() }
        } finally { conn.disconnect() }
    }
}

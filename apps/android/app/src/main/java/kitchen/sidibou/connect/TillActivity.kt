package kitchen.sidibou.connect

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.hardware.usb.UsbManager
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import org.json.JSONArray
import java.util.concurrent.Executors

/** The daily screen: the restaurant till, opened with the credential of this terminal. */
class TillActivity : Activity() {
    private val worker = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private lateinit var web: WebView
    private lateinit var alert: Button
    private lateinit var offline: TextView
    private var failed = false
    private val pages = listOf("/caisse", "/manager")
    private var photo: ValueCallback<Array<Uri>>? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val fill = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
        alert = Button(this).apply {
            visibility = View.GONE
            textSize = 18f
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.rgb(171, 32, 54))
            setOnClickListener { settings() }
        }
        offline = TextView(this).apply {
            visibility = View.GONE
            textSize = 24f
            setPadding(60, 120, 60, 60)
            text = "Pas de connexion Internet.\nNouvel essai automatique…\n\nไม่มีอินเทอร์เน็ต กำลังลองใหม่…"
        }
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webChromeClient = Chrome()
            setDownloadListener { _, _, _, _, _ ->
                Toast.makeText(this@TillActivity, "Ouvre Manager sur un téléphone ou un ordinateur pour enregistrer ce fichier.", Toast.LENGTH_LONG).show()
            }
            webViewClient = Client()
            // Only pages of the restaurant site can be opened here, see Client.
            addJavascriptInterface(Bridge(), "SidiBou")
        }
        setContentView(LinearLayout(this).apply {
            fitsSystemWindows = true
            orientation = LinearLayout.VERTICAL
            addView(alert, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
            addView(offline, fill)
            addView(web, fill)
        })
        open()
    }

    private fun open() {
        worker.execute {
            val body = ("token=" + Api.token()).toByteArray()
            runOnUiThread {
                if (isDestroyed) return@runOnUiThread
                failed = false
                web.postUrl("${BuildConfig.SITE_URL}/caisse/enter", body)
            }
        }
    }

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) =
            pages.none { request.url.toString().startsWith(BuildConfig.SITE_URL + it) }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) retry()
        }

        override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
            if (request.isForMainFrame) retry()
        }

        override fun onPageFinished(view: WebView, url: String) {
            if (failed) return
            // Keeps the sign-in even if the terminal loses power right after.
            CookieManager.getInstance().flush()
            offline.visibility = View.GONE
            web.visibility = View.VISIBLE
        }

        private fun retry() {
            if (failed) return
            failed = true
            web.visibility = View.GONE
            offline.visibility = View.VISIBLE
            main.postDelayed(::open, 5000)
        }
    }

    /** Expense receipts are attached from Manager. */
    private inner class Chrome : WebChromeClient() {
        override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            photo?.onReceiveValue(null)
            photo = callback
            return runCatching { startActivityForResult(params.createIntent(), PHOTO) }.isSuccess.also {
                if (!it) photo = null
            }
        }
    }

    @Deprecated("Framework activity without AndroidX")
    override fun onActivityResult(request: Int, result: Int, data: Intent?) {
        super.onActivityResult(request, result, data)
        if (request != PHOTO) return
        photo?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data))
        photo = null
    }

    @Deprecated("Framework activity without AndroidX")
    override fun onBackPressed() {
        val url = web.url.orEmpty()
        when {
            url.startsWith("${BuildConfig.SITE_URL}/manager/") && web.canGoBack() -> web.goBack()
            url.startsWith("${BuildConfig.SITE_URL}/manager") -> web.loadUrl("${BuildConfig.SITE_URL}/caisse")
            else -> moveTaskToBack(true)
        }
    }

    private inner class Bridge {
        @JavascriptInterface fun settings() = runOnUiThread { this@TillActivity.settings() }

        @JavascriptInterface fun printReceipt(rows: String) {
            if (rows.length > 60_000) return
            worker.execute {
                val sent = runCatching { print(JSONArray(rows)) }.isSuccess
                runOnUiThread { if (!isDestroyed) web.evaluateJavascript("window.sidibouPrinted?.($sent)", null) }
            }
        }
    }

    /** Waits a few seconds when a kitchen ticket holds the printer. Never repeats a started transfer. */
    private fun print(rows: JSONArray) {
        val printer = checkNotNull(PrintService.printer(this))
        val usb = getSystemService(UsbManager::class.java)
        check(usb.hasPermission(printer.device))
        val data = KitchenPrinter.receipt(rows, PrintService.settings(this).getInt("width", 384))
        repeat(3) {
            try {
                return printer.send(usb, data)
            } catch (e: KitchenPrinter.Failure) {
                if (e.stage == KitchenPrinter.Stage.TRANSFER) throw e
                Thread.sleep(1500)
            }
        }
        throw IllegalStateException()
    }

    private fun settings() = startActivity(Intent(this, SetupActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))

    private val ticker = object : Runnable {
        override fun run() {
            val status = PrintService.status
            val on = PrintService.enabled(this@TillActivity)
            alert.visibility = if (!on || status.alert) View.VISIBLE else View.GONE
            val text = (if (on) status.text else "Impression en cuisine arrêtée") + "  ›  Toucher ici"
            if (alert.text.toString() != text) alert.text = text
            main.postDelayed(this, 1000)
        }
    }

    override fun onStart() {
        super.onStart()
        PrintService.resume(this)
        main.post(ticker)
    }

    override fun onStop() {
        main.removeCallbacks(ticker)
        super.onStop()
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        worker.shutdown()
        web.destroy()
        super.onDestroy()
    }

    private companion object { const val PHOTO = 7 }
}

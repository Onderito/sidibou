package kitchen.sidibou.connect

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.hardware.usb.UsbManager
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import org.json.JSONObject
import java.io.IOException
import java.util.UUID

/** Prints QR orders while another app stays on screen. */
class PrintService : Service() {
    data class Status(val text: String, val alert: Boolean = false, val review: Long = 0)

    companion object {
        private const val RUNNING = "running"
        private const val ALERT = "alert"
        private val turn = Any()
        @Volatile var status = Status("Impression automatique arrêtée.")
            private set

        fun settings(context: Context) = context.getSharedPreferences("printing", MODE_PRIVATE)
        fun enabled(context: Context) = settings(context).getBoolean("auto", false)

        fun loop(context: Context) = PrintLoop(Saved(context), { UUID.randomUUID().toString() }, Api::transfer)

        fun set(context: Context, on: Boolean) {
            settings(context).edit().putBoolean("auto", on).commit()
            val intent = Intent(context, PrintService::class.java)
            if (on) {
                status = Status("Démarrage…")
                context.startForegroundService(intent)
            } else {
                context.stopService(intent)
                status = Status("Impression automatique arrêtée.")
            }
        }

        /** Opening the app restores a service stopped by Android. Harmless when it already runs. */
        fun resume(context: Context) {
            if (enabled(context)) context.startForegroundService(Intent(context, PrintService::class.java))
        }

        /** The tested printer, or the only one connected. */
        fun printer(context: Context): KitchenPrinter? {
            val found = KitchenPrinter.find(context.getSystemService(UsbManager::class.java) ?: return null)
            val saved = settings(context).getString("printer", null)
            return found.firstOrNull { it.model == saved } ?: found.singleOrNull()?.takeIf { saved == null }
        }
    }

    private class Saved(context: Context) : PrintLoop.Store {
        private val preferences = context.getSharedPreferences("print_job", MODE_PRIVATE)
        override fun load(): PrintLoop.State? {
            val attempt = preferences.getString("attempt", null) ?: return null
            return PrintLoop.State(attempt, PrintLoop.Phase.valueOf(preferences.getString("phase", null)!!), preferences.getLong("order", 0))
        }
        override fun save(state: PrintLoop.State?): Boolean = preferences.edit().run {
            if (state == null) clear()
            else putString("attempt", state.attempt).putString("phase", state.phase.name).putLong("order", state.order)
            commit()
        }
    }

    @Volatile private var active = false
    private var worker: Thread? = null
    private var wake: PowerManager.WakeLock? = null
    private var troubleSince = 0L
    private var alertedAt = 0L

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        notifications().createNotificationChannels(listOf(
            NotificationChannel(RUNNING, "Impression en marche", NotificationManager.IMPORTANCE_LOW),
            NotificationChannel(ALERT, "Problème d’impression", NotificationManager.IMPORTANCE_HIGH),
        ))
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForeground(1, notification(RUNNING, status.text))
        if (!enabled(this)) { stopSelf(); return START_NOT_STICKY }
        if (worker == null) {
            active = true
            status = Status("Démarrage…")
            wake = getSystemService(PowerManager::class.java)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "sidibou:print").apply { acquire() }
            worker = Thread(::run, "print").apply { start() }
        }
        return START_STICKY
    }

    override fun onDestroy() {
        active = false
        // A transfer in progress finishes normally: only the pause between steps is cut short.
        synchronized(pause) { pause.notifyAll() }
        wake?.release()
        notifications().cancel(2)
        super.onDestroy()
    }

    private val pause = Object()

    private fun run() {
        val loop = loop(this)
        while (active) {
            val (next, delay) = synchronized(turn) { if (active) tick(loop) else return }
            if (active) publish(next)
            synchronized(pause) { if (active) pause.wait(delay) }
        }
    }

    private fun tick(loop: PrintLoop): Pair<Status, Long> {
        try {
            var target: KitchenPrinter? = null
            val usb = getSystemService(UsbManager::class.java)
            if (loop.needsPrinter()) {
                target = printer(this) ?: return trouble("Imprimante introuvable. Vérifie qu’elle est allumée et branchée.", 0)
                if (!usb.hasPermission(target.device))
                    return trouble("Ouvre Sidi Bou Connect pour réautoriser l’imprimante.", 0)
            }
            val width = settings(this).getInt("width", 384)
            val outcome = loop.step { ticket ->
                val bytes = KitchenPrinter.raster(KitchenPrinter.render(ticket as JSONObject), width)
                try {
                    checkNotNull(target).send(usb, bytes)
                } catch (e: KitchenPrinter.Failure) {
                    if (e.stage != KitchenPrinter.Stage.TRANSFER) throw PrintLoop.NothingSent(e)
                    throw e
                }
            }
            return when (outcome) {
                PrintLoop.Outcome.Busy -> trouble("Imprimante occupée par une autre application. Nouvel essai automatique.", 45_000, 3000)
                PrintLoop.Outcome.Blocked -> trouble("Un autre envoi est en cours. Demande au responsable de vérifier Manager.", 45_000)
                is PrintLoop.Outcome.Review -> Status("Ticket n° ${outcome.order} : vérifie s’il est sorti, puis réponds dans l’application.", true, outcome.order) to 5000L
                is PrintLoop.Outcome.Done -> fine("En marche · dernier ticket envoyé : n° ${outcome.order}", 500)
                PrintLoop.Outcome.Idle -> fine(if (status.alert || !status.text.startsWith("En marche")) "En marche · en attente de commandes" else status.text, 5000)
            }
        } catch (_: SecurityException) {
            troubleSince = 0
            if (runCatching { Api.paired() }.getOrNull() == false) {
                getSharedPreferences("pairing", MODE_PRIVATE).edit().putBoolean("connected", false).apply()
                return Status("Caisse déconnectée du restaurant. Arrête l’impression puis reconnecte la caisse.", true) to 15_000L
            }
            return Status("En attente : le responsable doit activer l’impression dans Manager.") to 15_000L
        } catch (_: IOException) {
            return trouble("Pas de connexion Internet. Reprise automatique.", 30_000)
        } catch (e: Exception) {
            return trouble("Erreur inattendue (${e.javaClass.simpleName}). Préviens le responsable.", 0, 15_000)
        }
    }

    private fun fine(text: String, delay: Long): Pair<Status, Long> {
        troubleSince = 0
        return Status(text) to delay
    }

    /** Short interruptions stay silent, lasting ones ring. */
    private fun trouble(text: String, patience: Long, delay: Long = 5000): Pair<Status, Long> {
        val now = SystemClock.elapsedRealtime()
        if (troubleSince == 0L) troubleSince = now
        return Status(text, now - troubleSince >= patience) to delay
    }

    private fun publish(next: Status) {
        val changed = next != status
        status = next
        if (changed) notifications().notify(1, notification(RUNNING, next.text))
        val now = SystemClock.elapsedRealtime()
        if (!next.alert) {
            if (alertedAt != 0L) notifications().cancel(2)
            alertedAt = 0
        } else if (changed || now - alertedAt > 60_000) {
            // Cancel first so that the reminder rings again.
            notifications().cancel(2)
            notifications().notify(2, notification(ALERT, next.text))
            alertedAt = now
        }
    }

    private fun notifications() = getSystemService(NotificationManager::class.java)

    private fun notification(channel: String, text: String) = Notification.Builder(this, channel)
        .setSmallIcon(android.R.drawable.ic_menu_send)
        .setContentTitle(if (channel == ALERT) "Tickets cuisine à vérifier" else "Sidi Bou Connect")
        .setContentText(text)
        .setStyle(Notification.BigTextStyle().bigText(text))
        .setOngoing(channel == RUNNING)
        .setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
        .setContentIntent(PendingIntent.getActivity(this, 0, Intent(this, SetupActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE))
        .build()
}

/** Resumes after a restart of the terminal or an update of this app. */
class RestartReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action in listOf(Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED) && PrintService.enabled(context))
            context.startForegroundService(Intent(context, PrintService::class.java))
    }
}

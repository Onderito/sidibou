package kitchen.sidibou.connect

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller

/** Android itself refuses an update signed with another key and asks for confirmation. */
object Updater {
    /** Returns the newer version name, or null. */
    fun available(): String? = Api.update("check").decodeToString().trim().ifEmpty { null }

    fun install(context: Context) {
        val apk = Api.update("download")
        check(apk.isNotEmpty())
        val installer = context.packageManager.packageInstaller
        val id = installer.createSession(PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(context.packageName)
        })
        installer.openSession(id).use { session ->
            session.openWrite("update", 0, apk.size.toLong()).use {
                it.write(apk)
                session.fsync(it)
            }
            session.commit(PendingIntent.getBroadcast(context, 0, Intent(context, UpdateReceiver::class.java),
                PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT).intentSender)
        }
    }
}

class UpdateReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, -1) != PackageInstaller.STATUS_PENDING_USER_ACTION) return
        val confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java) ?: return
        context.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}

package kitchen.sidibou.connect

import android.content.Context

/** Google Play installs the updates: this version never downloads one itself. */
object Updater {
    fun available(): String? = null
    fun install(context: Context): Unit = error("Updates come from Google Play on ${context.packageName}")
}

package kitchen.sidibou.connect

import java.io.IOException

/** Only a failed network read before USB is safe to retry automatically.
 * The server serializes claims and blocks another claim while a job is sending.
 */
object PrintCycle {
    class Review(val order: Long?) : Exception()
    class Offline : Exception()

    fun <T> read(block: () -> T): T = try {
        block()
    } catch (_: IOException) {
        throw Offline()
    }

    fun process(
        order: Long,
        remember: (Long?) -> Boolean,
        send: () -> Unit,
        report: (String) -> Unit
    ) {
        // Persist only the number before the first byte. Never replay a payload.
        try {
            check(remember(order))
            send()
        } catch (_: Exception) {
            runCatching { report("needs_review") }
            throw Review(order)
        }
        try {
            report("transfer_complete")
            check(remember(null))
        } catch (_: Exception) {
            // The server might already have accepted the acknowledgement.
            throw Review(order)
        }
    }
}

import kitchen.sidibou.connect.PrintCycle
import java.io.IOException

fun main() {
    var sends = 0
    var marker: Long? = null
    val reports = mutableListOf<String>()
    fun run(failAt: String) = runCatching {
        PrintCycle.read { if (failAt == "claim") throw IOException() }
        PrintCycle.process(42, {
            marker = it
            failAt != "storage"
        }, {
            check(marker == 42L)
            sends++
            if (failAt == "usb") throw IOException()
        }, {
            reports.add(it)
            if (failAt == "ack") throw IOException()
        })
    }.exceptionOrNull()
    check(run("claim") is PrintCycle.Offline && sends == 0 && reports.isEmpty())
    check(run("ok") == null && marker == null && sends == 1 && reports == listOf("transfer_complete"))
    check(run("usb") is PrintCycle.Review && marker == 42L && sends == 2 && reports.last() == "needs_review")
    check(run("ack") is PrintCycle.Review && marker == 42L && sends == 3 && reports.size == 3)
    check(run("storage") is PrintCycle.Review && sends == 3 && reports.last() == "needs_review")
    println("OK: offline, recovery, partial USB, lost acknowledgement, unavailable storage")
}

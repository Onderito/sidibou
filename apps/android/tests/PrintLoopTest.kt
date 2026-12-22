import kitchen.sidibou.connect.PrintLoop
import kitchen.sidibou.connect.PrintLoop.*
import java.io.IOException

/** Same rules as kitchen_transfer in SQL. */
class Server(vararg orders: Long) {
    val state = orders.associateWith { "pending" }.toMutableMap()
    val attempts = mutableMapOf<String, Long>()
    var dropReply = ""
    fun call(action: String, attempt: String): Reply {
        val reply = run {
            val order = attempts[attempt]
            if (action == "claim") {
                if (order != null) return@run if (state[order] == "sending") Reply(order = order, ticket = order) else Reply(closed = true)
                if (state.containsValue("sending")) return@run Reply(blocked = true)
                val next = state.entries.firstOrNull { it.value == "pending" }?.key ?: return@run Reply()
                state[next] = "sending"; attempts.entries.removeIf { it.value == next }; attempts[attempt] = next
                Reply(order = next, ticket = next)
            } else {
                if (order == null) return@run Reply()
                state[order] = if (action == "reprint") "pending" else action
                Reply(ok = true)
            }
        }
        if (dropReply == action) { dropReply = ""; throw IOException() }
        return reply
    }
}
class Memory : Store {
    var state: State? = null
    var broken = false
    override fun load() = state
    override fun save(state: State?): Boolean { if (broken) return false; this.state = state; return true }
}

fun main() {
    var n = 0
    val paper = mutableListOf<Long>()
    fun setup(vararg orders: Long): Triple<Server, Memory, PrintLoop> {
        paper.clear()
        val s = Server(*orders); val m = Memory()
        return Triple(s, m, PrintLoop(m, { "a${n++}" }, s::call))
    }
    val print = { t: Any -> paper.add(t as Long); Unit }
    fun offline(block: () -> Unit) = check(runCatching(block).exceptionOrNull() is IOException)

    setup(1, 2, 3).let { (_, _, loop) ->
        repeat(3) { check(loop.step(print) is Outcome.Done) }
        check(loop.step(print) == Outcome.Idle && paper == listOf(1L, 2L, 3L))
    }
    setup(1).let { (s, _, loop) -> // claim answer lost
        s.dropReply = "claim"; offline { loop.step(print) }
        check(loop.step(print) == Outcome.Done(1) && paper == listOf(1L))
    }
    setup(1, 2).let { (s, _, loop) -> // acknowledgement lost
        s.dropReply = "transfer_complete"; offline { loop.step(print) }
        check(!loop.needsPrinter())
        check(loop.step(print) == Outcome.Done(1) && loop.step(print) == Outcome.Done(2) && paper == listOf(1L, 2L))
    }
    setup(1).let { (_, _, loop) -> // printer held by GPOS, nothing sent
        repeat(3) { check(loop.step { throw NothingSent(Exception()) } == Outcome.Busy) }
        check(loop.step(print) == Outcome.Done(1) && paper == listOf(1L))
    }
    for (printed in listOf(true, false)) setup(1, 2).let { (s, _, loop) -> // partial transfer
        check(loop.step { throw IOException() } == Outcome.Review(1))
        repeat(3) { check(loop.step(print) == Outcome.Review(1)) }
        check(paper.isEmpty() && s.state[1] == "needs_review")
        check(!loop.answer(2, true) && loop.answer(1, printed) && !loop.answer(1, printed))
        s.dropReply = if (printed) "printed" else "reprint"
        offline { loop.step(print) }
        loop.step(print); while (loop.step(print) != Outcome.Idle) {}
        check(paper == if (printed) listOf(2L) else listOf(1L, 2L))
    }
    setup(1).let { (s, m, loop) -> // process killed during the transfer
        check(runCatching { loop.step { throw Error("killed") } }.exceptionOrNull() is Error)
        val restarted = PrintLoop(m, { "b" }, s::call)
        check(restarted.step(print) == Outcome.Review(1) && paper.isEmpty())
    }
    setup(1).let { (_, m, loop) -> // storage full: never print
        m.state = State("x", Phase.CLAIM); m.broken = true
        check(runCatching { loop.step(print) }.isFailure && paper.isEmpty())
    }
    println("OK: order, lost claim, lost ack, busy printer, partial transfer, crash, storage")
}

package kitchen.sidibou.connect

/** One ticket at a time. The phase is saved before each step so a crash never causes a silent reprint. */
class PrintLoop(
    private val store: Store,
    private val newAttempt: () -> String,
    private val server: (action: String, attempt: String) -> Reply,
) {
    enum class Phase { CLAIM, SENDING, SENT, REVIEW, PRINTED, REPRINT }
    data class State(val attempt: String, val phase: Phase, val order: Long = 0)
    interface Store {
        fun load(): State?
        fun save(state: State?): Boolean
    }
    class Reply(val ok: Boolean = false, val blocked: Boolean = false, val closed: Boolean = false,
        val order: Long = 0, val ticket: Any? = null)
    /** The printer refused the connection before the first byte. */
    class NothingSent(cause: Throwable) : Exception(cause)

    sealed interface Outcome {
        data object Idle : Outcome
        data object Busy : Outcome
        data object Blocked : Outcome
        data class Done(val order: Long) : Outcome
        data class Review(val order: Long) : Outcome
    }

    fun needsPrinter() = store.load().let { it == null || it.phase == Phase.CLAIM }

    /** Network failures propagate: the saved phase makes the next call safe. */
    fun step(send: (Any) -> Unit): Outcome {
        val state = store.load() ?: State(newAttempt(), Phase.CLAIM).also { save(it) }
        return when (state.phase) {
            Phase.CLAIM -> claim(state, send)
            // The process stopped during a transfer. Nobody knows what the paper shows.
            Phase.SENDING -> review(state)
            Phase.REVIEW -> Outcome.Review(state.order)
            Phase.SENT -> finish(state, "transfer_complete")
            Phase.PRINTED -> finish(state, "printed")
            Phase.REPRINT -> finish(state, "reprint")
        }
    }

    /** Records what a person saw on paper. */
    fun answer(order: Long, printed: Boolean): Boolean {
        val state = store.load() ?: return false
        if (state.phase != Phase.REVIEW || state.order != order) return false
        return store.save(state.copy(phase = if (printed) Phase.PRINTED else Phase.REPRINT))
    }

    private fun save(state: State?) = check(store.save(state)) { "Storage unavailable" }

    private fun claim(state: State, send: (Any) -> Unit): Outcome {
        val reply = server("claim", state.attempt)
        if (reply.blocked) return Outcome.Blocked
        if (reply.closed) { save(null); return Outcome.Idle }
        val ticket = reply.ticket ?: return Outcome.Idle
        val sending = state.copy(phase = Phase.SENDING, order = reply.order)
        save(sending)
        try {
            send(ticket)
        } catch (_: NothingSent) {
            save(state)
            return Outcome.Busy
        } catch (_: Exception) {
            return review(sending)
        }
        val sent = sending.copy(phase = Phase.SENT)
        save(sent)
        return finish(sent, "transfer_complete")
    }

    private fun review(state: State): Outcome {
        save(state.copy(phase = Phase.REVIEW))
        runCatching { server("needs_review", state.attempt) }
        return Outcome.Review(state.order)
    }

    // ok=false means the manager already settled this ticket.
    private fun finish(state: State, action: String): Outcome {
        server(action, state.attempt)
        save(null)
        return Outcome.Done(state.order)
    }
}

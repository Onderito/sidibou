package kitchen.sidibou.connect

import org.json.JSONObject
import java.io.IOException
import java.net.URL
import javax.net.ssl.HttpsURLConnection

object Api {
    private val project = BuildConfig.PROJECT_URL.trimEnd('/')
    val configured = project.isNotEmpty() && BuildConfig.PUBLIC_KEY.isNotEmpty()
    private val credential by lazy { Pairing.credential(project) }

    /** Opens the till page. Never logged, never put in an address. */
    fun token() = credential
    fun code() = Pairing.code(credential)
    fun paired() = rpc("pair_preview", JSONObject()).trim() == "true"

    fun transfer(action: String, attempt: String): PrintLoop.Reply {
        val json = JSONObject(rpc("kitchen_transfer", JSONObject().put("p_action", action).put("p_attempt", attempt)))
        val ticket = json.optJSONObject("ticket")
        return PrintLoop.Reply(json.optBoolean("ok"), json.optBoolean("blocked"), json.optBoolean("closed"),
            ticket?.getLong("order_number") ?: 0, ticket)
    }

    /** Empty answer: already up to date. */
    fun update(action: String): ByteArray {
        val conn = URL("${BuildConfig.SITE_URL}/install/update").openConnection() as HttpsURLConnection
        try {
            conn.requestMethod = "POST"
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 8000
            conn.readTimeout = 30_000
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json")
            conn.outputStream.use {
                it.write(JSONObject().put("token", credential).put("action", action)
                    .put("code", BuildConfig.VERSION_CODE).toString().toByteArray())
            }
            if (conn.responseCode == 204) return ByteArray(0)
            if (conn.responseCode != 200) throw IOException("HTTP ${conn.responseCode}")
            return conn.inputStream.use { it.readBytes() }
        } finally { conn.disconnect() }
    }

    private fun rpc(name: String, args: JSONObject): String {
        val conn = URL("$project/rest/v1/rpc/$name").openConnection() as HttpsURLConnection
        try {
            conn.requestMethod = "POST"
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 8000
            conn.readTimeout = 8000
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json")
            conn.setRequestProperty("apikey", BuildConfig.PUBLIC_KEY)
            conn.outputStream.use { it.write(args.put("p_terminal_token", credential).toString().toByteArray()) }
            if (conn.responseCode in listOf(401, 403)) throw SecurityException()
            if (conn.responseCode != 200) throw IOException("HTTP ${conn.responseCode}")
            return conn.inputStream.bufferedReader().use { it.readText() }
        } finally { conn.disconnect() }
    }
}

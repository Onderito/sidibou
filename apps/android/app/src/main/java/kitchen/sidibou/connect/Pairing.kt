package kitchen.sidibou.connect

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.security.KeyStore
import java.security.MessageDigest
import javax.crypto.KeyGenerator
import javax.crypto.Mac

object Pairing {
    private const val alias = "sidi.preview.v1"
    private const val algorithm = KeyProperties.KEY_ALGORITHM_HMAC_SHA512

    // The device key stays in Android Keystore. Derive a credential for this project only.
    @Synchronized fun credential(project: String): String {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val key = store.getKey(alias, null) ?: KeyGenerator.getInstance(algorithm, "AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN).build())
            generateKey()
        }
        val mac = Mac.getInstance(algorithm).apply { init(key) }
        return mac.doFinal(project.toByteArray()).take(36).joinToString("") { "%02x".format(it) }
    }

    fun code(secret: String) = MessageDigest.getInstance("SHA-256").digest(secret.toByteArray())
        .take(8).joinToString("") { "%02X".format(it) }.chunked(4).joinToString(" ")
}

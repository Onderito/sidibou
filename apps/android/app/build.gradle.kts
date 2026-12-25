import java.util.Properties

plugins {
    id("com.android.application") version "9.2.0"
}

val config = Properties()
val local = rootProject.file("../web/.env.local")
if (local.exists()) local.inputStream().use { config.load(it) }
fun publicValue(name: String, pattern: String): String {
    val value = config.getProperty(name, "").trim().removeSurrounding("\"").removeSurrounding("'")
    require(value.isEmpty() || value.matches(Regex(pattern))) { "Invalid public setting: $name" }
    return "\"$value\""
}

// Upload key for Google Play. Both files stay on this Mac, out of Git.
val upload = Properties()
rootProject.file("keystore.properties").takeIf { it.exists() }?.inputStream()?.use { upload.load(it) }

android {
    namespace = "kitchen.sidibou.connect"
    compileSdk = 37
    buildFeatures { buildConfig = true }
    defaultConfig {
        applicationId = "kitchen.sidibou.connect"
        minSdk = 33
        targetSdk = 36
        versionCode = 10
        versionName = "0.10"
        // Local tests only: -Psite=http://10.0.2.2:3018
        val site = (findProperty("site") as String?) ?: "https://sidibou-flame.vercel.app"
        manifestPlaceholders["cleartext"] = (!site.startsWith("https://")).toString()
        buildConfigField("String", "SITE_URL", "\"$site\"")
        buildConfigField("String", "PROJECT_URL", publicValue("SUPABASE_URL", "https://[a-z0-9-]+[.]supabase[.]co/?"))
        buildConfigField("String", "PUBLIC_KEY", publicValue("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_[a-zA-Z0-9_-]+"))
    }
    if (!upload.isEmpty) {
        signingConfigs.create("upload") {
            storeFile = rootProject.file(upload.getProperty("storeFile"))
            storePassword = upload.getProperty("storePassword")
            keyAlias = upload.getProperty("keyAlias")
            keyPassword = upload.getProperty("storePassword")
        }
        buildTypes.getByName("release") { signingConfig = signingConfigs.getByName("upload") }
    }
    // "direct": same code, installed from the restaurant site. Keeps the key of the versions already installed.
    buildTypes.create("direct") {
        initWith(buildTypes.getByName("release"))
        signingConfig = signingConfigs.getByName("debug")
    }
    listOf("debug", "release").forEach { sourceSets.getByName(it).kotlin.directories.add("src/play/java") }
}

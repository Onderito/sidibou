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

android {
    namespace = "kitchen.sidibou.connect"
    compileSdk = 37
    buildFeatures { buildConfig = true }
    defaultConfig {
        applicationId = "kitchen.sidibou.connect"
        minSdk = 33
        targetSdk = 33
        versionCode = 8
        versionName = "0.8"
        // Local tests only: -Psite=http://10.0.2.2:3018
        val site = (findProperty("site") as String?) ?: "https://sidibou-flame.vercel.app"
        manifestPlaceholders["cleartext"] = (!site.startsWith("https://")).toString()
        buildConfigField("String", "SITE_URL", "\"$site\"")
        buildConfigField("String", "PROJECT_URL", publicValue("SUPABASE_URL", "https://[a-z0-9-]+[.]supabase[.]co/?"))
        buildConfigField("String", "PUBLIC_KEY", publicValue("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_[a-zA-Z0-9_-]+"))
    }
}

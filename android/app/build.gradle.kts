plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}
if (file("google-services.json").exists()) apply(plugin = "com.google.gms.google-services")
android {
    namespace = "com.orin.mobile"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.orin.mobile"
        minSdk = 26
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        targetSdk = 36
        versionCode = providers.gradleProperty("orinVersionCode").orElse("1").get().toInt()
        versionName = providers.gradleProperty("orinVersionName").orElse("1.0.0").get()
        require(versionCode in 1..2_100_000_000) { "orinVersionCode must be a valid Play version code." }
        val apiUrl = providers.gradleProperty("orinApiUrl").orElse("").get()
        require(
            apiUrl.isEmpty() ||
                apiUrl.matches(Regex("https://[A-Za-z0-9.:-]+/?")) ||
                apiUrl.matches(Regex("http://(127\\.0\\.0\\.1|localhost|10\\.0\\.2\\.2)(:\\d+)?/?")),
        ) {
            "orinApiUrl must be an HTTPS origin or local debug loopback."
        }
        buildConfigField("String", "ORIN_API_URL", "\"$apiUrl\"")
        val defaultWebUrl = if (providers.gradleProperty("orinUseEmulators").orNull == "true") "http://10.0.2.2:5173" else "https://orin-application.web.app"
        val webUrl = providers.gradleProperty("orinWebUrl").orElse(defaultWebUrl).get().trimEnd('/')
        buildConfigField("String", "ORIN_WEB_URL", "\"$webUrl\"")
    }
    val signingValues = listOf("ORIN_UPLOAD_KEYSTORE", "ORIN_UPLOAD_STORE_PASSWORD", "ORIN_UPLOAD_KEY_ALIAS", "ORIN_UPLOAD_KEY_PASSWORD")
        .map { providers.environmentVariable(it).orNull }
    require(signingValues.all { it.isNullOrBlank() } || signingValues.none { it.isNullOrBlank() }) {
        "Configure all four ORIN upload key variables, or omit all four for an unsigned build."
    }
    val releaseSigning = if (signingValues.none { it.isNullOrBlank() }) {
        signingConfigs.create("orinUpload") {
            storeFile = file(checkNotNull(signingValues[0]))
            storePassword = signingValues[1]
            keyAlias = signingValues[2]
            keyPassword = signingValues[3]
        }
    } else null
    buildTypes {
        debug {
            val useEmulators = providers.gradleProperty("orinUseEmulators").orNull == "true"
            buildConfigField("boolean", "USE_FIREBASE_EMULATORS", useEmulators.toString())
        }
        release {
            signingConfig = releaseSigning
            buildConfigField("boolean", "USE_FIREBASE_EMULATORS", "false")
        }
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui")
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation(platform("androidx.compose:compose-bom:2024.12.01"))
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.6.1")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
    implementation("androidx.activity:activity-compose:1.10.0")
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("com.journeyapps:zxing-android-embedded:4.3.0")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-firestore")
    implementation("com.google.firebase:firebase-storage")
    implementation("com.google.firebase:firebase-messaging")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")
}

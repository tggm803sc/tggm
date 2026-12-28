plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.tgg.maps"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.tgg.maps.aipreview"
        minSdk = 26
        targetSdk = 35
        versionCode = 3
        versionName = "2027.2.1-ai-preview"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    // Stable test signing for future APK updates. Keys are never committed:
    // set TGG_MAPS_KEYSTORE (path), TGG_MAPS_KEYSTORE_PASSWORD,
    // TGG_MAPS_KEY_ALIAS and TGG_MAPS_KEY_PASSWORD in the build environment.
    val stableKeystore = System.getenv("TGG_MAPS_KEYSTORE")?.trim().orEmpty()
    val useStableSigning = stableKeystore.isNotEmpty() && file(stableKeystore).isFile

    signingConfigs {
        if (useStableSigning) {
            create("stableTest") {
                storeFile = file(stableKeystore)
                storePassword = System.getenv("TGG_MAPS_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("TGG_MAPS_KEY_ALIAS")?.trim().orEmpty().ifEmpty { "tggmaps-test" }
                keyPassword = System.getenv("TGG_MAPS_KEY_PASSWORD") ?: System.getenv("TGG_MAPS_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
            if (useStableSigning) {
                signingConfig = signingConfigs.getByName("stableTest")
            }
        }
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
            if (useStableSigning) {
                signingConfig = signingConfigs.getByName("stableTest")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.10.01")
    implementation(composeBom)
    testImplementation(composeBom)
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("org.maplibre.gl:android-sdk:11.13.5")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("androidx.car.app:app:1.4.0")

    debugImplementation("androidx.compose.ui:ui-tooling")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
    testImplementation("com.squareup.okhttp3:mockwebserver:4.12.0")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.9.0")

    androidTestImplementation(composeBom)
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
    androidTestImplementation("androidx.test:runner:1.7.0")
    androidTestImplementation("androidx.test:rules:1.7.0")
    androidTestImplementation("androidx.test.uiautomator:uiautomator:2.4.1")
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}

plugins {
    id("com.android.application")
}

// Version name follows the desktop app's package.json; the code counts up
// with each build (the build job passes it).
val desktopVersion: String = run {
    val f = rootProject.file("../package.json")
    if (f.exists()) Regex("\"version\"\\s*:\\s*\"([^\"]+)\"").find(f.readText())?.groupValues?.get(1) ?: "0.1.0" else "0.1.0"
}
val buildNumber: Int = (project.findProperty("buildNumber") as String?)?.toIntOrNull() ?: 1

android {
    namespace = "com.yardbrowser.android"
    // The Firefox engine needs the Android 17 QPR2 SDK (37.2) to build
    // against; the app still runs on Android 8 and up.
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }

    defaultConfig {
        applicationId = "com.yardbrowser.android"
        minSdk = 26
        targetSdk = 36
        versionCode = buildNumber
        versionName = desktopVersion
    }

    signingConfigs {
        // Test builds share one key (kept in the repo on purpose), so a new
        // test build installs over the last one. It is not the Play key.
        getByName("debug") {
            storeFile = file("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
        // The Play upload key, given to the build job as secrets. Without it
        // the release build is left unsigned (debug builds always work).
        val ks = System.getenv("YARD_KEYSTORE_FILE")
        if (!ks.isNullOrBlank() && file(ks).exists()) {
            create("upload") {
                storeFile = file(ks)
                storePassword = System.getenv("YARD_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("YARD_KEY_ALIAS") ?: "upload"
                keyPassword = System.getenv("YARD_KEY_PASSWORD") ?: System.getenv("YARD_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            // R8 shrinks and obfuscates the code; Google Play asks for this.
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfigs.findByName("upload")?.let { signingConfig = it }
        }
        // The test build on the emulator and the android-test release: the same
        // optimised code as Google Play gets, signed with the shared test key.
        create("slim") {
            initWith(getByName("release"))
            applicationIdSuffix = ".test"
            versionNameSuffix = "-test"
            signingConfig = signingConfigs.getByName("debug")
            matchingFallbacks += "release"
        }
        debug {
            applicationIdSuffix = ".test"
            versionNameSuffix = "-test"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // One APK per phone type keeps each download small (Play makes its own
    // from the app bundle).
    splits {
        abi {
            isEnable = true
            reset()
            include("arm64-v8a", "armeabi-v7a", "x86_64")
            isUniversalApk = false
        }
    }

    packaging {
        resources.excludes += setOf("META-INF/*.kotlin_module")
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.fragment:fragment-ktx:1.8.5")
    implementation("androidx.biometric:biometric:1.1.0")
    implementation("org.mozilla.geckoview:geckoview:${project.property("geckoVersion")}")
}

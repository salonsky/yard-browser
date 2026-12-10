buildscript {
    repositories {
        google()
        mavenCentral()
    }
    dependencies {
        // The Firefox engine is built with this Kotlin version.
        classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:2.4.21")
    }
}

plugins {
    // Kotlin is built into the Android plugin from version 9.
    id("com.android.application") version "9.5.3" apply false
}

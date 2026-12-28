plugins {
    id("com.android.application")
}

android {
    namespace = "app.familydashboard.display"
    compileSdk = 34

    defaultConfig {
        applicationId = "app.familydashboard.display"
        // API 22 = Fire OS 5, the oldest Fire TV software this app supports.
        minSdk = 22
        // Kept at 30 (Fire OS 8 / Android 11) on purpose: this app is sideloaded,
        // and a lower target avoids background-start rules that do not help a kiosk.
        targetSdk = 30
        versionCode = 9
        versionName = "0.5.0"
    }

    // Release signing is optional. Set these environment variables to sign with
    // your own key; otherwise the build falls back to the local debug key, which
    // is fine for installing on your own devices.
    val keystorePath: String? = System.getenv("FD_KEYSTORE")
    if (keystorePath != null) {
        signingConfigs {
            create("release") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("FD_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("FD_KEY_ALIAS")
                keyPassword = System.getenv("FD_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = if (keystorePath != null) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }

    lint {
        // Google Play's target-SDK rule does not apply to a sideloaded app, and
        // the low targetSdk is intentional here.
        disable += "ExpiredTargetSdkVersion"
        abortOnError = false
    }
}

import com.android.apksig.ApkSigner
import com.android.apksig.ApkVerifier
import java.io.File
import java.security.KeyStore
import java.security.PrivateKey
import java.security.cert.X509Certificate
import java.util.Properties

buildscript {
    repositories {
        google()
        mavenCentral()
    }
    dependencies {
        classpath("com.android.tools.build:apksig:8.7.3")
    }
}

plugins {
    base
}

/*
 * Ethereal APK signing project (Gradle).
 *
 * The patched Among Us APK is produced by tools/inject_script.sh (objection).
 * This build signs it for both debug and release builds:
 *   - signDebugApk   : Android debug keystore (~/.android/debug.keystore, auto-created)
 *   - signReleaseApk : release keystore from environment variables or keystore.properties
 *   - verifyApk      : verifies the APK signature and prints signer fingerprints
 *
 * Credentials are never stored in the repository. Provide them via:
 *   - environment variables (used by CI / GitHub secrets):
 *       ETHEREAL_KEYSTORE_FILE, ETHEREAL_KEYSTORE_PASSWORD, ETHEREAL_KEY_ALIAS, ETHEREAL_KEY_PASSWORD
 *   - or an untracked keystore.properties file (see keystore.properties.example)
 *
 * Usage:
 *   gradle signDebugApk   -PinputApk=data/Ethereal-patched.apk -PoutputApk=data/Ethereal.apk
 *   gradle signReleaseApk -PinputApk=data/Ethereal-patched.apk -PoutputApk=data/Ethereal.apk
 *   gradle verifyApk      -Papk=data/Ethereal.apk
 */

val keystoreProperties = Properties().apply {
    val file = rootProject.file("keystore.properties")
    if (file.exists()) {
        file.inputStream().use { load(it) }
    }
}

fun secret(envName: String, propName: String): String? =
    providers.environmentVariable(envName).orNull?.takeIf { it.isNotBlank() }
        ?: keystoreProperties.getProperty(propName)?.takeIf { it.isNotBlank() }

fun inputApkFile(): File {
    val path = (project.findProperty("inputApk") as String?) ?: "data/Ethereal-patched.apk"
    return rootProject.file(path)
}

fun outputApkFile(defaultPath: String): File {
    val path = (project.findProperty("outputApk") as String?) ?: defaultPath
    return rootProject.file(path)
}

fun signApk(keystoreFile: File, storePassword: String, keyAlias: String, keyPassword: String, input: File, output: File) {
    if (!keystoreFile.exists()) {
        throw GradleException("Keystore not found: ${keystoreFile.absolutePath}")
    }
    if (!input.exists()) {
        throw GradleException("Input APK not found: ${input.absolutePath}")
    }

    output.parentFile?.mkdirs()

    val keyStore = KeyStore.getInstance(keystoreFile, storePassword.toCharArray())
    val privateKey = keyStore.getKey(keyAlias, keyPassword.toCharArray()) as? PrivateKey
        ?: throw GradleException("Private key '$keyAlias' not found in keystore ${keystoreFile.name}")
    val certificate = keyStore.getCertificate(keyAlias) as? X509Certificate
        ?: throw GradleException("Certificate '$keyAlias' not found in keystore ${keystoreFile.name}")

    val signerConfig = ApkSigner.SignerConfig.Builder(keyAlias, privateKey, listOf(certificate)).build()
    val signer = ApkSigner.Builder(listOf(signerConfig))
        .setInputApk(input)
        .setOutputApk(output)
        .setV1SigningEnabled(true)
        .setV2SigningEnabled(true)
        .setV3SigningEnabled(true)
        .build()

    signer.sign()
    println("Signed ${input.name} -> ${output.absolutePath} (alias: $keyAlias)")
}

fun ensureDebugKeystore(): File {
    val debugKeystore = File(System.getProperty("user.home"), ".android/debug.keystore")
    if (debugKeystore.exists()) return debugKeystore

    debugKeystore.parentFile?.mkdirs()
    println("Creating debug keystore at ${debugKeystore.absolutePath}")
    val args = listOf(
        "keytool", "-genkeypair", "-v",
        "-keystore", debugKeystore.absolutePath,
        "-storepass", "android",
        "-alias", "androiddebugkey",
        "-keypass", "android",
        "-keyalg", "RSA",
        "-keysize", "2048",
        "-validity", "10000",
        "-dname", "CN=Android Debug,O=Android,C=US"
    )
    val process = ProcessBuilder(args).inheritIO().start()
    if (process.waitFor() != 0) {
        throw GradleException("keytool failed to create the debug keystore")
    }
    return debugKeystore
}

tasks.register("signDebugApk") {
    group = "signing"
    description = "Signs the patched APK with the Android debug keystore"
    doLast {
        val keystore = ensureDebugKeystore()
        signApk(
            keystoreFile = keystore,
            storePassword = "android",
            keyAlias = "androiddebugkey",
            keyPassword = "android",
            input = inputApkFile(),
            output = outputApkFile("data/Ethereal.apk")
        )
    }
}

tasks.register("signReleaseApk") {
    group = "signing"
    description = "Signs the patched APK with the release keystore (environment variables or keystore.properties)"
    doLast {
        val keystorePath = secret("ETHEREAL_KEYSTORE_FILE", "keystoreFile")
            ?: throw GradleException(
                "Missing release keystore. Set ETHEREAL_KEYSTORE_FILE, ETHEREAL_KEYSTORE_PASSWORD, " +
                    "ETHEREAL_KEY_ALIAS and ETHEREAL_KEY_PASSWORD, or configure an untracked keystore.properties."
            )
        val storePassword = secret("ETHEREAL_KEYSTORE_PASSWORD", "storePassword")
            ?: throw GradleException("Missing release keystore password (ETHEREAL_KEYSTORE_PASSWORD / storePassword)")
        val keyAlias = secret("ETHEREAL_KEY_ALIAS", "keyAlias")
            ?: throw GradleException("Missing release key alias (ETHEREAL_KEY_ALIAS / keyAlias)")
        val keyPassword = secret("ETHEREAL_KEY_PASSWORD", "keyPassword") ?: storePassword

        signApk(
            keystoreFile = File(keystorePath),
            storePassword = storePassword,
            keyAlias = keyAlias,
            keyPassword = keyPassword,
            input = inputApkFile(),
            output = outputApkFile("data/Ethereal.apk")
        )
    }
}

tasks.register("verifyApk") {
    group = "signing"
    description = "Verifies the APK signature and prints signer certificate fingerprints"
    doLast {
        val apkPath = (project.findProperty("apk") as String?) ?: "data/Ethereal.apk"
        val apk = rootProject.file(apkPath)
        if (!apk.exists()) {
            throw GradleException("APK not found: ${apk.absolutePath}")
        }

        val result = ApkVerifier.Builder(apk).build().verify()
        if (!result.isVerified) {
            throw GradleException("APK signature verification failed for ${apk.name}: ${result.errors}")
        }

        println("APK signature verified: ${apk.name}")
        result.signerCertificates.forEachIndexed { index, certificate ->
            val digest = java.security.MessageDigest.getInstance("SHA-256").digest(certificate.encoded)
            val fingerprint = digest.joinToString(":") { "%02X".format(it) }
            println("Signer #${index + 1}: ${certificate.subjectX500Principal.name}")
            println("  SHA-256: $fingerprint")
        }
    }
}

/*
 * CanalCasa para Android TV / Google TV (televisores TCL, Hisense, Chromecast,
 * Fire TV con alguna vuelta más).
 *
 * Igual que el paquete de Tizen, esto NO empaqueta la aplicación: la
 * aplicación vive en el servidor. Esto es la cáscara que la abre a pantalla
 * completa, con su icono en la fila de aplicaciones del televisor y con el
 * mando funcionando como se espera.
 *
 * Todo lo que hay que cambiar antes de compilar está en
 * `app/src/main/res/values/strings.xml` (la dirección de la app).
 */
pluginManagement {
    repositories {
        google()
        // Copia de Maven Central que mantiene Google, delante de la original: a los servidores
        // de GitHub Actions esta les contesta a veces «demasiadas peticiones» y no compila.
        maven("https://maven-central.storage-download.googleapis.com/maven2/")
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositories {
        google()
        maven("https://maven-central.storage-download.googleapis.com/maven2/")
        mavenCentral()
    }
}

rootProject.name = "CanalCasa"
include(":app")

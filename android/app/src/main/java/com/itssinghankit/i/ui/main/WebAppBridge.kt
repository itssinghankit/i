package com.itssinghankit.i.ui.main

import android.webkit.JavascriptInterface
import com.itssinghankit.i.BuildConfig

/**
 * Functions the web app can call as window.Android.<name>().
 * Runs on a background thread; it only forwards to [Host] (the Activity), which talks to the ViewModel.
 */
class WebAppBridge(private val host: Host) {
    interface Host {
        fun isTrustedPage(): Boolean
        fun refreshWidget()
        fun setLightBars(light: Boolean)
        fun retryLoad()
        fun startGoogleSignIn()
        fun googleSignOut()
        fun saveSession(token: String)
        fun clearSession()
        fun saveThemeChoice(theme: String)
        fun setLongPressSelect(on: Boolean)
    }

    @JavascriptInterface fun appVersion(): String = BuildConfig.VERSION_NAME
    /** True in the debug (test) app: the page then doesn't count tab taps (only the real app does). */
    @JavascriptInterface fun isDebug(): Boolean = BuildConfig.DEBUG
    /**
     * Script page: false turns off Android's press-and-hold text selection (and its round magnifier, which popped
     * up while swiping boxes); true turns it back on when the page closes. Other pages keep normal copy / paste.
     */
    @JavascriptInterface fun setLongPressSelect(on: Boolean) = host.setLongPressSelect(on)
    @JavascriptInterface fun refreshWidget() = host.refreshWidget()
    /** Light page → dark status icons; dark page (sign-in) → white icons. */
    @JavascriptInterface fun setLightBars(light: Boolean) = host.setLightBars(light)
    /** "Retry" on the can't-load page. */
    @JavascriptInterface fun retry() = host.retryLoad()
    /** Opens the Google account sheet; the result goes back to window.onNativeGoogleCredential / onNativeGoogleError. */
    @JavascriptInterface fun googleSignIn() { if (host.isTrustedPage()) host.startGoogleSignIn() }
    @JavascriptInterface fun googleSignOut() = host.googleSignOut()
    /** Saves the login token for the widget. */
    @JavascriptInterface fun setSession(token: String) { if (host.isTrustedPage()) host.saveSession(token) }
    @JavascriptInterface fun clearSession() = host.clearSession()
    /** Light / dark choice from Account: "system", "light" or "dark". Repaints the widget and the app's background. */
    @JavascriptInterface fun setTheme(theme: String) = host.saveThemeChoice(theme)
}

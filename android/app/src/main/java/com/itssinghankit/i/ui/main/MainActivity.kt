package com.itssinghankit.i.ui.main

import android.animation.AnimatorSet
import android.animation.ObjectAnimator
import android.annotation.SuppressLint
import android.content.Intent
import android.content.res.Configuration
import android.os.Build
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.view.animation.AnticipateInterpolator
import android.net.ConnectivityManager
import android.net.Network
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.viewModels
import androidx.appcompat.app.AppCompatActivity
import androidx.core.animation.doOnEnd
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsAnimationCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.itssinghankit.i.BuildConfig
import com.itssinghankit.i.auth.GoogleSignInClient
import com.itssinghankit.i.ui.update.UpdateSheet
import com.itssinghankit.i.widget.TodayWidgetProvider
import com.itssinghankit.i.widget.WidgetPrefs
import kotlinx.coroutines.launch
import org.json.JSONObject

/**
 * The View in MVVM. The UI itself is the web app (React) in a WebView; this class only:
 *  - sets up the WebView, splash and full-screen layout,
 *  - draws [MainUiState] from [MainViewModel] (load URL, error page, update dialog),
 *  - reports page events back to the ViewModel,
 *  - hosts the JavaScript bridge ([WebAppBridge]).
 * Which server: BuildConfig.APP_URL (debug → I_DEV_URL, release → I_APP_URL, see app/build.gradle.kts).
 */
class MainActivity : AppCompatActivity(), WebAppBridge.Host {
    private val vm: MainViewModel by viewModels { MainViewModel.Factory }
    private lateinit var web: WebView
    private lateinit var root: FrameLayout
    @Volatile private var pageUrl = ""
    private var loadedId = 0L
    private var shownError: LoadError? = null
    private var updateSheet: UpdateSheet.Handle? = null
    private var installedFile: java.io.File? = null      // installer already opened for this download
    private var waitingForInstallPermission = false
    private var safe = floatArrayOf(0f, 0f, 0f, 0f) // status / gesture bar sizes in CSS px: top, bottom, left, right
    private var keyboard = 0f                          // on-screen keyboard height in CSS px (0 = closed)
    private lateinit var photos: PhotoPicker
    private var offline = false                        // the internet dropped; reload when it's back

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        setupSplash()
        super.onCreate(savedInstanceState)
        photos = PhotoPicker(this)

        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            setBackgroundColor(BG)
            overScrollMode = WebView.OVER_SCROLL_NEVER
            addJavascriptInterface(WebAppBridge(this@MainActivity), "Android")
            webViewClient = PageClient()
            // The page's "Take a photo" / "Choose from gallery" buttons (Learning from a photo).
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<android.net.Uri>>, params: FileChooserParams) =
                    photos.open(callback, params)
            }
        }
        // Plain full-screen container: every touch (scroll, drag handles, swipes) goes straight to the page.
        root = FrameLayout(this).apply {
            addView(web, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
            setBackgroundColor(BG)
        }
        setupFullScreen(root)
        setContentView(root)
        paintBackground()
        setLightBars(true)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { if (web.canGoBack()) web.goBack() else finish() }
        })

        observeViewModel()
        watchInternet()
        vm.start(intent?.getStringExtra(EXTRA_ROUTE))
        if (BuildConfig.DEBUG && intent?.getBooleanExtra(EXTRA_PREVIEW_UPDATE, false) == true) vm.previewUpdate()
        if (BuildConfig.DEBUG && intent?.getBooleanExtra(EXTRA_PIN_WIDGET, false) == true) {
            // Debug: Android's own "Add widget to home screen?" prompt, to test the widget without the launcher's picker.
            getSystemService(android.appwidget.AppWidgetManager::class.java).requestPinAppWidget(
                android.content.ComponentName(this, TodayWidgetProvider::class.java), null, null)
        }
    }

    /**
     * Opened without internet (the "can't load" page) and the internet comes back: load the app by itself.
     * Already loaded: tell the page to fetch fresh data (it also listens for the browser's own "online" event).
     * Only acts when going from offline to online, not on every network change.
     */
    private fun watchInternet() {
        val cm = getSystemService(ConnectivityManager::class.java) ?: return
        offline = cm.activeNetwork == null
        cm.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
            override fun onLost(network: Network) { offline = true }
            override fun onAvailable(network: Network) {
                if (!offline) return
                offline = false
                runOnUiThread {
                    if (vm.state.value.error != null) vm.retry()
                    else web.evaluateJavascript("window.iRefresh && window.iRefresh()", null)
                }
            }
        })
    }

    // ---------- draw the ViewModel's state ----------
    private fun observeViewModel() {
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                launch {
                    vm.state.collect { s ->
                        s.load?.let { if (it.id != loadedId && s.error == null) { loadedId = it.id; web.loadUrl(it.url) } }
                        if (s.error != null && s.error != shownError) {
                            web.loadDataWithBaseURL(null, LoadErrorPage.html(s.error.url, s.error.reason), "text/html", "utf-8", null)
                        }
                        shownError = s.error
                        s.update?.let { info ->
                            updateSheet = UpdateSheet.show(this@MainActivity, root, info) { onUpdateTapped(info) }
                            vm.updateShown()
                        }
                    }
                }
                launch {
                    vm.download.collect { d ->
                        updateSheet?.render(d)
                        if (d is DownloadState.Ready && d.apk != installedFile) { installedFile = d.apk; installApk(d.apk) }
                    }
                }
                launch {
                    vm.routes.collect { web.evaluateJavascript("location.hash=${JSONObject.quote(it)}", null) }
                }
                launch {
                    // The ViewModel asks: has the page drawn yet? ("booted" = something inside #root)
                    vm.bootChecks.collect { id ->
                        web.evaluateJavascript("(function(){var r=document.getElementById('root');return !!(r&&r.childElementCount)})()") { v ->
                            vm.onBootResult(id, v == "true")
                        }
                    }
                }
            }
        }
    }

    private inner class PageClient : WebViewClient() {
        override fun onPageFinished(view: WebView, url: String) {
            pageUrl = url; vm.onPageFinished(isAppPage = url.startsWith(BuildConfig.APP_URL)); pushSafeArea(); pushSystemDark()
        }
        override fun onPageCommitVisible(view: WebView, url: String) { pushSafeArea(); pushSystemDark() }
        override fun onReceivedError(view: WebView, req: WebResourceRequest, err: WebResourceError) {
            if (req.isForMainFrame) vm.onLoadFailed(req.url.toString(), err.description?.toString() ?: "Network error")
        }
        override fun onReceivedHttpError(view: WebView, req: WebResourceRequest, res: WebResourceResponse) {
            if (req.isForMainFrame && res.statusCode >= 400) vm.onLoadFailed(req.url.toString(), "Server error ${res.statusCode}")
        }
        // Links to other sites open in the browser, not inside the app.
        override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
            if (req.url.toString().startsWith(BuildConfig.APP_URL)) return false
            startActivity(Intent(Intent.ACTION_VIEW, req.url)); return true
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.getStringExtra(EXTRA_ROUTE)?.let { vm.openRoute(it) }
    }

    // ---------- in-app update ----------
    /** "Update now" (download), "Install" (open the installer again) or "Try again". */
    private fun onUpdateTapped(info: com.itssinghankit.i.data.model.UpdateInfo) {
        val d = vm.download.value
        when {
            d is DownloadState.Ready -> installApk(d.apk)
            !info.downloadUrl.endsWith(".apk") ->       // release has no APK file: only then use the browser
                startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(info.downloadUrl)))
            else -> vm.downloadUpdate(info)
        }
    }

    /**
     * Hands the downloaded APK to Android's installer ("Do you want to update this app?").
     * The first time, Android needs "Allow from this source" for i: we open that switch and continue in onResume.
     */
    private fun installApk(apk: java.io.File) {
        if (Build.VERSION.SDK_INT >= 26 && !packageManager.canRequestPackageInstalls()) {
            waitingForInstallPermission = true
            startActivity(Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, android.net.Uri.parse("package:$packageName")))
            return
        }
        val uri = androidx.core.content.FileProvider.getUriForFile(this, "$packageName.files", apk)
        startActivity(Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    override fun onResume() {
        super.onResume()
        if (waitingForInstallPermission) {
            waitingForInstallPermission = false
            val d = vm.download.value
            if (d is DownloadState.Ready && (Build.VERSION.SDK_INT < 26 || packageManager.canRequestPackageInstalls())) installApk(d.apk)
        }
        web.evaluateJavascript("window.iRefresh && window.iRefresh()", null)
    }

    // ---------- splash + full screen ----------
    private fun setupSplash() {
        val splash = installSplashScreen()
        val started = System.currentTimeMillis()
        // Stays up until the page has loaded (max 3 s), so you never see a blank screen.
        splash.setKeepOnScreenCondition { !vm.state.value.pageReady && System.currentTimeMillis() - started < SPLASH_MAX_MS }
        splash.setOnExitAnimationListener { view ->
            // Opened from the widget (not the app icon), Android shows the splash WITHOUT an icon,
            // and iconView throws. Then only fade the background out. (This crash made widget taps close the app.)
            val icon = runCatching { view.iconView }.getOrNull()
            AnimatorSet().apply {
                val fades = mutableListOf(ObjectAnimator.ofFloat(view.view, View.ALPHA, 1f, 0f))
                if (icon != null) fades += listOf(
                    ObjectAnimator.ofFloat(icon, View.SCALE_X, 1f, 1.6f),
                    ObjectAnimator.ofFloat(icon, View.SCALE_Y, 1f, 1.6f),
                    ObjectAnimator.ofFloat(icon, View.ALPHA, 1f, 0f),
                )
                playTogether(fades.toList())
                interpolator = AnticipateInterpolator(1.2f)
                duration = 420
                doOnEnd { view.remove(); setLightBars(true) } // the splash leaves white icons behind
                start()
            }
        }
    }

    /** Draw behind the status and gesture bars; the page gets the bar sizes as CSS margins (--safe-*). */
    private fun setupFullScreen(root: View) {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT
        if (android.os.Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
        ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val d = resources.displayMetrics.density
            safe = floatArrayOf(bars.top / d, bars.bottom / d, bars.left / d, bars.right / d)
            // The page keeps its full size when the keyboard opens (adjustNothing in the manifest), so nothing
            // re-lays out. The page only learns the keyboard height (--kb) and lifts the open sheet by that much.
            keyboard = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom / d
            if (!keyboardMoving) pushSafeArea()
            insets
        }
        // While the keyboard slides in or out, send its height on every frame, so the open sheet rides up
        // and down with it. (Before, the page only got the final height after the keyboard had finished,
        // then moved the sheet on its own: the keyboard covered the sheet first and the sheet jumped after.)
        ViewCompat.setWindowInsetsAnimationCallback(root, object : WindowInsetsAnimationCompat.Callback(DISPATCH_MODE_STOP) {
            override fun onPrepare(animation: WindowInsetsAnimationCompat) {
                if (animation.typeMask and WindowInsetsCompat.Type.ime() != 0) keyboardMoving = true
            }
            override fun onProgress(insets: WindowInsetsCompat, running: MutableList<WindowInsetsAnimationCompat>): WindowInsetsCompat {
                if (running.any { it.typeMask and WindowInsetsCompat.Type.ime() != 0 }) {
                    pushKeyboard(insets.getInsets(WindowInsetsCompat.Type.ime()).bottom / resources.displayMetrics.density)
                }
                return insets
            }
            override fun onEnd(animation: WindowInsetsAnimationCompat) {
                if (animation.typeMask and WindowInsetsCompat.Type.ime() == 0) return
                keyboardMoving = false
                ViewCompat.getRootWindowInsets(root)?.let { keyboard = it.getInsets(WindowInsetsCompat.Type.ime()).bottom / resources.displayMetrics.density }
                pushSafeArea()
            }
        })
    }

    private var keyboardMoving = false
    private var lastKbPushed = -1f

    /** One frame of the keyboard animation: only --kb changes. data-kb-live tells the page not to add its own animation. */
    private fun pushKeyboard(height: Float) {
        if (!::web.isInitialized || height == lastKbPushed) return
        lastKbPushed = height
        web.evaluateJavascript("(function(d){d.dataset.kbLive='1';d.style.setProperty('--kb','${height}px')})(document.documentElement)", null)
    }

    private fun pushSafeArea() {
        if (!::web.isInitialized) return
        val (t, b, l, r) = safe.toList()
        web.evaluateJavascript(
            "(function(s){s.setProperty('--safe-t','${t}px');s.setProperty('--safe-b','${b}px');" +
                "s.setProperty('--safe-l','${l}px');s.setProperty('--safe-r','${r}px');s.setProperty('--kb','${keyboard}px')})(document.documentElement.style)", null)
        lastKbPushed = keyboard
    }

    /** Sends a value into the page as a JavaScript string, safely quoted. */
    private fun callJs(fn: String, value: String?) {
        val arg = if (value == null) "null" else JSONObject.quote(value)
        runOnUiThread { web.evaluateJavascript("window.$fn && window.$fn($arg)", null) }
    }

    // ---------- WebAppBridge.Host (called from the page) ----------
    override fun isTrustedPage() = pageUrl.startsWith(BuildConfig.APP_URL)
    override fun refreshWidget() = TodayWidgetProvider.refreshAll(this)
    override fun setLightBars(light: Boolean) = runOnUiThread {
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = light
            isAppearanceLightNavigationBars = light
        }
    }
    override fun retryLoad() = runOnUiThread { vm.retry() }
    override fun startGoogleSignIn() {
        lifecycleScope.launch {
            when (val r = GoogleSignInClient.signIn(this@MainActivity)) {
                is GoogleSignInClient.Result.Success -> callJs("onNativeGoogleCredential", r.idToken)
                is GoogleSignInClient.Result.Failure -> callJs("onNativeGoogleError", r.message)
                GoogleSignInClient.Result.Cancelled -> callJs("onNativeGoogleError", null)
            }
        }
    }
    override fun googleSignOut() { lifecycleScope.launch { GoogleSignInClient.signOut(this@MainActivity) } }
    override fun saveSession(token: String) { vm.saveSession(token); refreshWidget() }
    override fun clearSession() { vm.clearSession(); refreshWidget() }
    override fun setLongPressSelect(on: Boolean) = runOnUiThread {
        // A long-click listener that "uses up" the long press stops the WebView from starting a text selection.
        web.setOnLongClickListener(if (on) null else View.OnLongClickListener { true })
        web.isLongClickable = on
        web.isHapticFeedbackEnabled = on
    }
    override fun saveThemeChoice(theme: String) {
        if (WidgetPrefs.setTheme(this, theme)) TodayWidgetProvider.rebuildAll(this)
        runOnUiThread { paintBackground() }
    }

    // ---------- light / dark ----------
    private fun systemDark() =
        (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

    /** Behind the page (seen for a moment while it loads): dark or light, matching the choice. */
    private fun paintBackground() {
        val t = WidgetPrefs.theme(this)
        val dark = t == "dark" || (t == "system" && systemDark())
        val c = if (dark) BG_DARK else BG
        web.setBackgroundColor(c); root.setBackgroundColor(c)
    }

    /** Tells the page whether the phone is in dark mode (for "Auto"). */
    private fun pushSystemDark() {
        web.evaluateJavascript("window.__iSystemDark=${systemDark()};window.iSetSystemDark&&window.iSetSystemDark(${systemDark()})", null)
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        pushSystemDark(); paintBackground()
    }

    companion object {
        const val EXTRA_ROUTE = "route"
        /** Debug builds only: `adb shell am start -n com.itssinghankit.i/.MainActivity --ez preview_update true` shows the update sheet. */
        const val EXTRA_PREVIEW_UPDATE = "preview_update"
        /** Debug builds only: `--ez pin_widget true` asks Android to add the widget to the home screen. */
        const val EXTRA_PIN_WIDGET = "pin_widget"
        private const val SPLASH_MAX_MS = 3000L
        private val BG = Color.parseColor("#F7F6FC")
        private val BG_DARK = Color.parseColor("#0F0E15")
    }
}

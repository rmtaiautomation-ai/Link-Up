package app.linkup.team

import android.Manifest
import android.annotation.SuppressLint
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Message
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessaging
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    companion object {
        const val ACTION_ANSWER_FROM_NOTIFICATION = "app.linkup.team.ACTION_ANSWER_FROM_NOTIFICATION"
        const val ACTION_OPEN_CALL_PROMPT = "app.linkup.team.ACTION_OPEN_CALL_PROMPT"
    }

    private lateinit var webView: WebView
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private var pendingWebPermissionRequest: PermissionRequest? = null

    private val initialPermissionsLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { /* Permissions requested on first launch */ }

    private val webAudioPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val req = pendingWebPermissionRequest
        pendingWebPermissionRequest = null
        if (req != null) {
            if (granted) {
                req.grant(req.resources)
            } else {
                req.deny()
            }
        }
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = fileUploadCallback
        fileUploadCallback = null
        if (callback != null) {
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
            callback.onReceiveValue(uris)
        }
    }

    private val tokenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val token = intent?.getStringExtra(CallPrefs.EXTRA_FCM_TOKEN) ?: return
            pushFcmTokenToWeb(token)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        IncomingCallService.ensureChannel(this)
        requestEssentialPermissions()

        val container = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#090F1D"))
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#090F1D"))
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }
        container.addView(webView)
        setContentView(container)

        configureWebView()

        ContextCompat.registerReceiver(
            this,
            tokenReceiver,
            IntentFilter(CallPrefs.ACTION_TOKEN_UPDATED),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )

        FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
            if (!token.isNullOrBlank()) {
                CallPrefs.saveFcmToken(this, token)
                pushFcmTokenToWeb(token)
            }
        }

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        moveTaskToBack(true)
                    }
                }
            }
        )

        val targetUrl = resolveTargetUrl(intent)
        webView.loadUrl(targetUrl)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)

        val callId = intent.getStringExtra(IncomingCallService.EXTRA_CALL_ID)
        if (intent.action == ACTION_ANSWER_FROM_NOTIFICATION && !callId.isNullOrBlank()) {
            IncomingCallService.stop(this, callId)
            dismissKeyguardIfNeeded()
            val currentUrl = webView.url ?: ""
            if (currentUrl.startsWith(BuildConfig.LINKUP_ORIGIN)) {
                val safeId = JSONObject.quote(callId)
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('linkup:native-call-action', { detail: { action: 'answer', callId: $safeId } }));",
                    null
                )
            } else {
                webView.loadUrl(resolveTargetUrl(intent))
            }
        } else if (intent.action == ACTION_OPEN_CALL_PROMPT && !callId.isNullOrBlank()) {
            dismissKeyguardIfNeeded()
            if (!(webView.url ?: "").startsWith(BuildConfig.LINKUP_ORIGIN)) {
                webView.loadUrl("${BuildConfig.LINKUP_ORIGIN}/chats")
            }
        }
    }

    private fun resolveTargetUrl(intent: Intent?): String {
        val callId = intent?.getStringExtra(IncomingCallService.EXTRA_CALL_ID)
        if (intent?.action == ACTION_ANSWER_FROM_NOTIFICATION && !callId.isNullOrBlank()) {
            IncomingCallService.stop(this, callId)
            dismissKeyguardIfNeeded()
            return "${BuildConfig.LINKUP_ORIGIN}/chats?nativeCallAction=answer&callId=${Uri.encode(callId)}"
        }
        return "${BuildConfig.LINKUP_ORIGIN}/chats"
    }

    private fun dismissKeyguardIfNeeded() {
        try {
            val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
            km?.requestDismissKeyguard(this, null)
        } catch (_: Exception) {
        }
    }

    private fun requestEssentialPermissions() {
        val needed = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
            != PackageManager.PERMISSION_GRANTED
        ) {
            needed.add(Manifest.permission.RECORD_AUDIO)
        }
        if (needed.isNotEmpty()) {
            initialPermissionsLauncher.launch(needed.toTypedArray())
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val cookieManager = CookieManager.getInstance()
        cookieManager.setAcceptCookie(true)
        cookieManager.setAcceptThirdPartyCookies(webView, true)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = true
            javaScriptCanOpenWindowsAutomatically = true
            setSupportMultipleWindows(true)
            cacheMode = WebSettings.LOAD_DEFAULT
            // Strip "; wv" so Google Sign-In & WebRTC treat this shell like mobile Chrome
            userAgentString = userAgentString.replace("; wv", "") + " LinkUpAndroid/1.0"
        }

        webView.addJavascriptInterface(LinkUpNativeBridge(), "LinkUpNative")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase() ?: return false
                if (scheme != "http" && scheme != "https") {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                    } catch (_: Exception) {
                    }
                    return true
                }
                val host = uri.host?.lowercase() ?: ""
                val appHost = Uri.parse(BuildConfig.LINKUP_ORIGIN).host?.lowercase() ?: ""
                // Keep LinkUp, Google Auth, Supabase Auth, and Daily.co inside the app WebView
                val keepInside = host == appHost ||
                    host.endsWith(".supabase.co") ||
                    host.endsWith(".google.com") ||
                    host.endsWith(".daily.co")
                if (!keepInside) {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                        return true
                    } catch (_: Exception) {
                    }
                }
                return false
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                CookieManager.getInstance().flush()
                val token = CallPrefs.getFcmToken(this@MainActivity)
                if (!token.isNullOrBlank()) {
                    pushFcmTokenToWeb(token)
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                runOnUiThread {
                    val wantsAudio = request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                    if (wantsAudio && ContextCompat.checkSelfPermission(
                            this@MainActivity,
                            Manifest.permission.RECORD_AUDIO
                        ) != PackageManager.PERMISSION_GRANTED
                    ) {
                        pendingWebPermissionRequest = request
                        webAudioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                    } else {
                        request.grant(request.resources)
                    }
                }
            }

            // Route window.open() (used when answering calls into /meetings/<id>) seamlessly
            // into the main WebView so Android never blocks call room navigation.
            override fun onCreateWindow(
                view: WebView?,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message?
            ): Boolean {
                val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false
                val tempWebView = WebView(this@MainActivity)
                tempWebView.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(
                        v: WebView?,
                        req: WebResourceRequest?
                    ): Boolean {
                        val target = req?.url?.toString()
                        if (!target.isNullOrBlank() && target != "about:blank") {
                            webView.loadUrl(target)
                        }
                        tempWebView.destroy()
                        return true
                    }
                }
                transport.webView = tempWebView
                resultMsg.sendToTarget()
                return true
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileUploadCallback?.onReceiveValue(null)
                fileUploadCallback = filePathCallback
                return try {
                    val chooserIntent = fileChooserParams?.createIntent()
                        ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                            addCategory(Intent.CATEGORY_OPENABLE)
                            type = "*/*"
                        }
                    fileChooserLauncher.launch(chooserIntent)
                    true
                } catch (_: Exception) {
                    fileUploadCallback = null
                    false
                }
            }
        }
    }

    private fun pushFcmTokenToWeb(token: String) {
        val safeToken = JSONObject.quote(token)
        webView.post {
            val currentUrl = webView.url ?: ""
            if (currentUrl.startsWith(BuildConfig.LINKUP_ORIGIN)) {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('linkup:fcm-token', { detail: $safeToken }));",
                    null
                )
            }
        }
    }

    override fun onPause() {
        CookieManager.getInstance().flush()
        super.onPause()
    }

    override fun onDestroy() {
        try {
            unregisterReceiver(tokenReceiver)
        } catch (_: Exception) {
        }
        webView.destroy()
        super.onDestroy()
    }

    inner class LinkUpNativeBridge {
        @JavascriptInterface
        fun isNativeAndroid(): Boolean = true

        @JavascriptInterface
        fun getFcmToken(): String = CallPrefs.getFcmToken(this@MainActivity) ?: ""

        @JavascriptInterface
        fun stopRinging(callId: String?) {
            IncomingCallService.stop(this@MainActivity, callId)
        }
    }
}

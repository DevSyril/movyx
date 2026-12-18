package com.devsyril.movyx

// Replaces the MainActivity that `tauri android init` generates (see .github/workflows/build.yml).
//
// 1. The generated one draws the app edge to edge, under the status and navigation bars:
//    the header ended up under the clock and icons. Here the app view is padded by the
//    system bars (and the keyboard when open), so its content always starts below them.
// 2. Video fullscreen: wry's WebChromeClient cancels every HTML fullscreen request
//    (onShowCustomView calls onCustomViewHidden at once), so the players' fullscreen
//    button did nothing. Its client is wrapped by one that really shows the video
//    fullscreen, in landscape, without system bars; everything else goes to wry's client.

import android.app.Activity
import android.content.pm.ActivityInfo
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.GeolocationPermissions
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    // The strips behind the bars match the app's black background, with light icons.
    window.decorView.setBackgroundColor(Color.BLACK)
    WindowCompat.getInsetsController(window, window.decorView).apply {
      isAppearanceLightStatusBars = false
      isAppearanceLightNavigationBars = false
    }

    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val bars = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or
          WindowInsetsCompat.Type.displayCutout() or
          WindowInsetsCompat.Type.ime()
      )
      view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
      WindowInsetsCompat.CONSUMED
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    // wry sets its WebChromeClient right after this hook, in the same main-thread task:
    // wrap it once that task is over.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    webView.post {
      val inner = webView.webChromeClient ?: return@post
      val fullscreen = FullscreenChromeClient(this, inner)
      webView.webChromeClient = fullscreen
      // Back leaves the fullscreen video first (added last, so it runs before other handlers).
      onBackPressedDispatcher.addCallback(this, fullscreen.backCallback)
    }
  }
}

private class FullscreenChromeClient(
  private val activity: Activity,
  private val inner: WebChromeClient,
) : WebChromeClient() {
  private var custom: View? = null
  private var customCallback: CustomViewCallback? = null
  private var savedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED

  val backCallback = object : OnBackPressedCallback(false) {
    override fun handleOnBackPressed() {
      onHideCustomView()
    }
  }

  override fun onShowCustomView(view: View, callback: CustomViewCallback) {
    if (custom != null) {
      callback.onCustomViewHidden()
      return
    }
    custom = view
    customCallback = callback
    view.setBackgroundColor(Color.BLACK)
    (activity.window.decorView as FrameLayout).addView(
      view,
      FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT),
    )
    WindowCompat.getInsetsController(activity.window, activity.window.decorView).apply {
      hide(WindowInsetsCompat.Type.systemBars())
      systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }
    savedOrientation = activity.requestedOrientation
    activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
    backCallback.isEnabled = true
  }

  override fun onHideCustomView() {
    val view = custom ?: return
    custom = null
    backCallback.isEnabled = false
    (activity.window.decorView as FrameLayout).removeView(view)
    WindowCompat.getInsetsController(activity.window, activity.window.decorView)
      .show(WindowInsetsCompat.Type.systemBars())
    activity.requestedOrientation = savedOrientation
    customCallback?.onCustomViewHidden()
    customCallback = null
  }

  // Everything else is wry's: permissions, dialogs, file picker, console, title.
  override fun onPermissionRequest(request: PermissionRequest) = inner.onPermissionRequest(request)

  override fun getDefaultVideoPoster(): Bitmap? = inner.defaultVideoPoster

  override fun onJsAlert(view: WebView, url: String, message: String, result: JsResult): Boolean =
    inner.onJsAlert(view, url, message, result)

  override fun onJsConfirm(view: WebView, url: String, message: String, result: JsResult): Boolean =
    inner.onJsConfirm(view, url, message, result)

  override fun onJsPrompt(
    view: WebView,
    url: String,
    message: String,
    defaultValue: String?,
    result: JsPromptResult,
  ): Boolean = inner.onJsPrompt(view, url, message, defaultValue, result)

  override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) =
    inner.onGeolocationPermissionsShowPrompt(origin, callback)

  override fun onShowFileChooser(
    webView: WebView,
    filePathCallback: ValueCallback<Array<Uri>>,
    fileChooserParams: FileChooserParams,
  ): Boolean = inner.onShowFileChooser(webView, filePathCallback, fileChooserParams)

  override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean = inner.onConsoleMessage(consoleMessage)

  override fun onReceivedTitle(view: WebView, title: String?) = inner.onReceivedTitle(view, title)

  override fun onProgressChanged(view: WebView, newProgress: Int) = inner.onProgressChanged(view, newProgress)
}

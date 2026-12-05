package com.itssinghankit.i.ui.main

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.provider.MediaStore
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import java.io.File

/**
 * Lets the page's photo buttons work in the app (a WebView can't open the camera or gallery by itself):
 *  - <input type="file" capture>  ("Take a photo")      → the phone's camera app; the photo is saved to cache/images
 *  - <input type="file">          ("Choose from gallery") → the phone's photo picker
 * Always answers the page (with the photo, or nothing if you cancel), otherwise the button would stop working.
 * No camera permission is needed: the camera app takes the photo and hands it back.
 * Create it in onCreate (Android needs result handlers registered before the screen starts).
 */
class PhotoPicker(private val activity: ComponentActivity) {
    private var pending: ValueCallback<Array<Uri>>? = null
    private var cameraFile: Uri? = null

    private val launcher = activity.registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val cb = pending ?: return@registerForActivityResult
        pending = null
        val picked: Uri? = when {
            result.resultCode != Activity.RESULT_OK -> null
            result.data?.data != null -> result.data?.data          // from the gallery
            else -> cameraFile                                       // from the camera (written to our file)
        }
        cb.onReceiveValue(picked?.let { arrayOf(it) })
        cameraFile = null
    }

    /** Called from the WebChromeClient's onShowFileChooser. Returns true: we will answer the callback. */
    fun open(callback: ValueCallback<Array<Uri>>, params: WebChromeClient.FileChooserParams): Boolean {
        pending?.onReceiveValue(null) // an older request never got an answer: close it
        pending = callback
        val intent = if (params.isCaptureEnabled) cameraIntent() else galleryIntent()
        try {
            launcher.launch(intent)
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(activity, if (params.isCaptureEnabled) "No camera app found" else "No photo picker found", Toast.LENGTH_SHORT).show()
            pending = null
            callback.onReceiveValue(null)
        }
        return true
    }

    private fun cameraIntent(): Intent {
        val dir = File(activity.cacheDir, "images").apply { mkdirs() }
        dir.listFiles()?.forEach { it.delete() } // only the latest photo is ever needed
        val file = File(dir, "photo-${System.currentTimeMillis()}.jpg")
        val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.files", file)
        cameraFile = uri
        return Intent(MediaStore.ACTION_IMAGE_CAPTURE)
            .putExtra(MediaStore.EXTRA_OUTPUT, uri)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }

    private fun galleryIntent(): Intent {
        cameraFile = null
        return Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE)
    }
}

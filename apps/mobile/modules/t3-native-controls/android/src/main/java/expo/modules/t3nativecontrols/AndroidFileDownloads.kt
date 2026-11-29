package expo.modules.t3nativecontrols

import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.webkit.MimeTypeMap
import androidx.annotation.RequiresApi
import expo.modules.kotlin.modules.ModuleDefinitionBuilder
import java.io.File
import java.util.Locale

internal fun ModuleDefinitionBuilder.defineAndroidFileDownloads(context: () -> Context?) {
  AsyncFunction("downloadToDownloads") { url: String, name: String, mimeType: String? ->
    check(Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      "Saving to Downloads needs Android 10 or later."
    }
    val activeContext = context() ?: error("The app is not active.")
    AndroidFileDownloads.enqueue(activeContext, url, name, mimeType)
  }
}

private object AndroidFileDownloads {
  @RequiresApi(Build.VERSION_CODES.Q)
  @Synchronized
  fun enqueue(context: Context, url: String, name: String, mimeType: String?) {
    val manager = context.getSystemService(DownloadManager::class.java)
      ?: error("Android's download manager is unavailable.")
    val directory = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
    val pending = pendingDownloadNames(manager)
    val filename = availableDownloadName(name) { it in pending || File(directory, it).exists() }
    val type = mimeType ?: MimeTypeMap.getSingleton()
      .getMimeTypeFromExtension(filename.substringAfterLast('.', "").lowercase(Locale.ROOT))
    val request = DownloadManager.Request(Uri.parse(url))
      .setTitle(filename)
      .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename)
      .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
    if (type != null) request.setMimeType(type)
    check(manager.enqueue(request) != -1L) { "Android could not start the download." }
  }

  private fun pendingDownloadNames(manager: DownloadManager): Set<String> {
    val query = DownloadManager.Query().setFilterByStatus(
      DownloadManager.STATUS_PENDING or
        DownloadManager.STATUS_RUNNING or
        DownloadManager.STATUS_PAUSED
    )
    return manager.query(query)?.use { downloads ->
      val title = downloads.getColumnIndexOrThrow(DownloadManager.COLUMN_TITLE)
      buildSet {
        while (downloads.moveToNext()) add(downloads.getString(title))
      }
    } ?: emptySet()
  }
}

private const val MAX_FILENAME_BYTES = 255
private val invalidFilenameCharacter = Regex("""[\x00-\x1f\x7f-\x9f\\/:*?"<>|]""")
private val filenameExtension = Regex("""\.[a-zA-Z0-9]{1,16}$""")

internal fun availableDownloadName(requested: String, isTaken: (String) -> Boolean): String {
  val name = requested.replace(invalidFilenameCharacter, "_")
    .trim()
    .trimEnd('.', ' ')
    .ifEmpty { "download" }
  val extension = filenameExtension.find(name)?.takeIf { it.range.first > 0 }?.value.orEmpty()
  val stem = name.removeSuffix(extension)
  return generateSequence(0) { it + 1 }.firstNotNullOf { index ->
    val suffix = if (index == 0) extension else " ($index)$extension"
    val candidate = truncateFilename(stem, MAX_FILENAME_BYTES - suffix.toByteArray().size) + suffix
    candidate.takeUnless(isTaken)
  }
}

private fun truncateFilename(name: String, maxBytes: Int): String {
  var end = name.length
  while (name.substring(0, end).toByteArray().size > maxBytes) {
    end -= Character.charCount(name.codePointBefore(end))
  }
  return name.substring(0, end)
}

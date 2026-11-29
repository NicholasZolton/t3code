package expo.modules.t3nativecontrols

import org.junit.Assert.assertEquals
import org.junit.Test

class AndroidFileDownloadsTest {
  @Test
  fun choosesAnotherNameWithoutReplacingAnExistingDownload() {
    val reserved = setOf("résumé.pdf", "résumé (1).pdf")
    assertEquals("résumé (2).pdf", availableDownloadName("résumé.pdf", reserved::contains))
  }

  @Test
  fun fitsAUnicodeFilenameAndItsCollisionSuffixIntoTheStorageLimit() {
    val full = "🙂".repeat(62) + ".pdf"
    assertEquals("🙂".repeat(61) + " (1).pdf", availableDownloadName(full) { it == full })
  }

  @Test
  fun keepsTheDownloadInsideTheDestinationDirectory() {
    assertEquals(".._report_.txt", availableDownloadName("../report?.txt") { false })
    assertEquals("download", availableDownloadName("..") { false })
  }
}

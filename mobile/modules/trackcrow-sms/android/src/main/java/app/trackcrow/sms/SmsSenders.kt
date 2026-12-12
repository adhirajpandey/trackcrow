package app.trackcrow.sms

object SmsSenders {
  // Keep aligned with the Kotak/HDFC debit parsers in src/common/sms-parser.ts.
  // Optional final suffix covers newer headers such as AD-HDFCBK-S.
  private val bankHeader = Regex("^(?:[A-Z]{2}-)?(KOTAKB|HDFCBK)(?:-[A-Z])?$", RegexOption.IGNORE_CASE)

  fun label(sender: String, testSender: String): String? {
    val bank = bankHeader.matchEntire(sender)?.groupValues?.get(1)
    if (bank != null) return bank.uppercase()
    // Throwaway spike only: one explicitly configured number permits controlled multipart tests.
    if (testSender.isNotEmpty() && sender == testSender) return "test"
    return null
  }
}

# TrackCrow Android

An Expo Android app for TrackCrow with four tabs: Overview, Transactions, Insights, and More. It files payments in Review and adds expenses by hand or from a bank message. Copy the message in your messages app, then tap Paste on the Bank message screen in Add expense. Apps that offer sharing can also send plain text to TrackCrow.

Both paths work without SMS permission. The app checks for codes, money in and possible duplicates, then sends spending alerts without a location and with message storage off. The server reads the payee and applies rules. With SMS permission, TrackCrow can also import new Kotak, HDFC and PNB bank SMS automatically. See [Android development setup](../docs/android.md) for the API dependency, queue behavior, permissions, and builds.

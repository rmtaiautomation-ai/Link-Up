package app.linkup.team

import android.content.Context
import java.util.Collections

object CallPrefs {
    private const val PREFS_NAME = "linkup_native_prefs"
    private const val KEY_FCM_TOKEN = "fcm_token"

    const val ACTION_TOKEN_UPDATED = "app.linkup.team.ACTION_FCM_TOKEN_UPDATED"
    const val EXTRA_FCM_TOKEN = "extra_fcm_token"

    // Short-lived set of recently ended call IDs so out-of-order FCM deliveries
    // never re-trigger ringing after an end_call / decline / answer signal.
    private val endedCallIds: MutableSet<String> =
        Collections.synchronizedSet( LinkedHashSet<String>() )

    fun markCallEnded(callId: String?) {
        if (callId.isNullOrBlank()) return
        synchronized(endedCallIds) {
            if (endedCallIds.size >= 64) {
                val first = endedCallIds.iterator().next()
                endedCallIds.remove(first)
            }
            endedCallIds.add(callId)
        }
    }

    fun isCallEnded(callId: String?): Boolean {
        if (callId.isNullOrBlank()) return false
        return endedCallIds.contains(callId)
    }

    fun saveFcmToken(context: Context, token: String) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_FCM_TOKEN, token)
            .apply()
    }

    fun getFcmToken(context: Context): String? {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_FCM_TOKEN, null)
    }
}

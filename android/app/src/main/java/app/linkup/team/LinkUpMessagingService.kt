package app.linkup.team

import android.content.Intent
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class LinkUpMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        CallPrefs.saveFcmToken(applicationContext, token)
        sendBroadcast(
            Intent(CallPrefs.ACTION_TOKEN_UPDATED).apply {
                setPackage(packageName)
                putExtra(CallPrefs.EXTRA_FCM_TOKEN, token)
            }
        )
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val data = message.data
        if (data.isEmpty()) return

        when (data["type"]) {
            "incoming_call" -> {
                val callId = data["callId"] ?: return
                if (CallPrefs.isCallEnded(callId)) return

                val expiresAt = data["expiresAt"]?.toLongOrNull()
                    ?: (System.currentTimeMillis() + 55_000L)
                if (expiresAt <= System.currentTimeMillis() + 1_500L) return

                val callerName = data["callerName"]?.takeIf { it.isNotBlank() } ?: "Someone"
                val meetingId = data["meetingId"] ?: ""
                val declineToken = data["declineToken"] ?: ""

                val serviceIntent = Intent(applicationContext, IncomingCallService::class.java).apply {
                    action = IncomingCallService.ACTION_START_RING
                    putExtra(IncomingCallService.EXTRA_CALL_ID, callId)
                    putExtra(IncomingCallService.EXTRA_MEETING_ID, meetingId)
                    putExtra(IncomingCallService.EXTRA_CALLER_NAME, callerName)
                    putExtra(IncomingCallService.EXTRA_EXPIRES_AT, expiresAt)
                    putExtra(IncomingCallService.EXTRA_DECLINE_TOKEN, declineToken)
                }
                try {
                    ContextCompat.startForegroundService(applicationContext, serviceIntent)
                } catch (_: Exception) {
                    // Fallback: show call notification directly if OEM restricts background FGS
                    IncomingCallService.showFallbackCallNotification(
                        applicationContext,
                        callId,
                        meetingId,
                        callerName,
                        declineToken
                    )
                }
            }

            "end_call" -> {
                val callId = data["callId"]
                CallPrefs.markCallEnded(callId)
                IncomingCallService.stop(applicationContext, callId)
            }
        }
    }
}

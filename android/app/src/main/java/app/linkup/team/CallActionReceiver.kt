package app.linkup.team

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

class CallActionReceiver : BroadcastReceiver() {

    companion object {
        const val ACTION_DECLINE_CALL = "app.linkup.team.ACTION_DECLINE_CALL"
    }

    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != ACTION_DECLINE_CALL) return

        val callId = intent.getStringExtra(IncomingCallService.EXTRA_CALL_ID) ?: return
        val declineToken = intent.getStringExtra(IncomingCallService.EXTRA_DECLINE_TOKEN) ?: ""

        // 1. Stop phone ringing & clear notification immediately
        IncomingCallService.stop(context, callId)

        if (declineToken.isBlank()) return

        // 2. Notify LinkUp backend so caller sees "Call declined" & PC stops ringing too
        val pendingResult = goAsync()
        thread {
            var conn: HttpURLConnection? = null
            try {
                val endpoint = URL("${BuildConfig.LINKUP_ORIGIN}/api/call-push/native-action")
                conn = (endpoint.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 5000
                    readTimeout = 5000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                }
                val payload = JSONObject().apply {
                    put("callId", callId)
                    put("action", "decline")
                    put("token", declineToken)
                }.toString()

                conn.outputStream.use { out ->
                    out.write(payload.toByteArray(Charsets.UTF_8))
                }
                conn.responseCode // Force execution
            } catch (_: Exception) {
            } finally {
                conn?.disconnect()
                pendingResult.finish()
            }
        }
    }
}

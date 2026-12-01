package app.linkup.team

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.core.app.NotificationCompat
import androidx.core.app.Person

class IncomingCallService : Service() {

    companion object {
        const val CHANNEL_ID = "linkup_incoming_calls_v1"
        const val NOTIFICATION_ID = 4102

        const val ACTION_START_RING = "app.linkup.team.ACTION_START_RING"
        const val ACTION_STOP_RING = "app.linkup.team.ACTION_STOP_RING"

        const val EXTRA_CALL_ID = "extra_call_id"
        const val EXTRA_MEETING_ID = "extra_meeting_id"
        const val EXTRA_CALLER_NAME = "extra_caller_name"
        const val EXTRA_EXPIRES_AT = "extra_expires_at"
        const val EXTRA_DECLINE_TOKEN = "extra_decline_token"

        @Volatile
        var activeCallId: String? = null
            private set

        fun stop(context: Context, callId: String? = null) {
            if (callId != null) {
                CallPrefs.markCallEnded(callId)
            }
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            if (callId == null || activeCallId == null || activeCallId == callId) {
                manager?.cancel(NOTIFICATION_ID)
                try {
                    context.stopService(Intent(context, IncomingCallService::class.java))
                } catch (_: Exception) {
                }
            }
        }

        fun ensureChannel(context: Context) {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
            if (manager.getNotificationChannel(CHANNEL_ID) != null) return
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Incoming LinkUp Calls",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Rings continuously for incoming LinkUp team and direct calls"
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                enableVibration(true)
                // Audio is looped directly via IncomingCallService MediaPlayer so there is no double chime
                setSound(null, null)
            }
            manager.createNotificationChannel(channel)
        }

        fun buildCallNotification(
            context: Context,
            callId: String,
            meetingId: String,
            callerName: String,
            declineToken: String
        ): Notification {
            ensureChannel(context)

            val answerIntent = Intent(context, MainActivity::class.java).apply {
                action = MainActivity.ACTION_ANSWER_FROM_NOTIFICATION
                putExtra(EXTRA_CALL_ID, callId)
                putExtra(EXTRA_MEETING_ID, meetingId)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val answerPendingIntent = PendingIntent.getActivity(
                context,
                callId.hashCode(),
                answerIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val openIntent = Intent(context, MainActivity::class.java).apply {
                action = MainActivity.ACTION_OPEN_CALL_PROMPT
                putExtra(EXTRA_CALL_ID, callId)
                putExtra(EXTRA_MEETING_ID, meetingId)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val fullScreenPendingIntent = PendingIntent.getActivity(
                context,
                callId.hashCode() + 1,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val declineIntent = Intent(context, CallActionReceiver::class.java).apply {
                action = CallActionReceiver.ACTION_DECLINE_CALL
                putExtra(EXTRA_CALL_ID, callId)
                putExtra(EXTRA_DECLINE_TOKEN, declineToken)
            }
            val declinePendingIntent = PendingIntent.getBroadcast(
                context,
                callId.hashCode() + 2,
                declineIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val caller = Person.Builder()
                .setName(callerName)
                .setImportant(true)
                .build()

            return NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_call_notif)
                .setContentTitle("Incoming LinkUp Call")
                .setContentText("$callerName is calling…")
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setContentIntent(fullScreenPendingIntent)
                .setFullScreenIntent(fullScreenPendingIntent, true)
                .setStyle(
                    NotificationCompat.CallStyle.forIncomingCall(
                        caller,
                        declinePendingIntent,
                        answerPendingIntent
                    )
                )
                .build()
        }

        fun showFallbackCallNotification(
            context: Context,
            callId: String,
            meetingId: String,
            callerName: String,
            declineToken: String
        ) {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
            val notification = buildCallNotification(context, callId, meetingId, callerName, declineToken)
            manager.notify(NOTIFICATION_ID, notification)
        }
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var timeoutRunnable: Runnable? = null
    private var mediaPlayer: MediaPlayer? = null
    private var audioFocusRequest: AudioFocusRequest? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP_RING) {
            stopRingingAndSelf()
            return START_NOT_STICKY
        }

        val callId = intent?.getStringExtra(EXTRA_CALL_ID)
        if (callId.isNullOrBlank() || CallPrefs.isCallEnded(callId)) {
            stopRingingAndSelf()
            return START_NOT_STICKY
        }

        val meetingId = intent.getStringExtra(EXTRA_MEETING_ID) ?: ""
        val callerName = intent.getStringExtra(EXTRA_CALLER_NAME) ?: "Someone"
        val declineToken = intent.getStringExtra(EXTRA_DECLINE_TOKEN) ?: ""
        val expiresAt = intent.getLongExtra(EXTRA_EXPIRES_AT, System.currentTimeMillis() + 55_000L)
        val remainingMs = (expiresAt - System.currentTimeMillis()).coerceIn(2_000L, 60_000L)

        activeCallId = callId
        val notification = buildCallNotification(this, callId, meetingId, callerName, declineToken)

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_PHONE_CALL
                )
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
        } catch (_: Exception) {
            showFallbackCallNotification(this, callId, meetingId, callerName, declineToken)
        }

        startLoopingMarimbaAndVibration()

        timeoutRunnable?.let { mainHandler.removeCallbacks(it) }
        val expireTask = Runnable {
            if (activeCallId == callId) {
                stopRingingAndSelf()
            }
        }
        timeoutRunnable = expireTask
        mainHandler.postDelayed(expireTask, remainingMs)

        return START_NOT_STICKY
    }

    private fun startLoopingMarimbaAndVibration() {
        val audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        val ringerMode = audioManager?.ringerMode ?: AudioManager.RINGER_MODE_NORMAL

        if (ringerMode != AudioManager.RINGER_MODE_SILENT) {
            try {
                val vibrator = getVibrator()
                if (vibrator?.hasVibrator() == true) {
                    val wave = VibrationEffect.createWaveform(longArrayOf(0, 600, 400, 600, 800), 0)
                    vibrator.vibrate(wave)
                }
            } catch (_: Exception) {
            }
        }

        if (ringerMode == AudioManager.RINGER_MODE_NORMAL && mediaPlayer == null) {
            try {
                val attrs = AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()

                val focusReq = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                    .setAudioAttributes(attrs)
                    .build()
                audioFocusRequest = focusReq
                audioManager?.requestAudioFocus(focusReq)

                val afd = resources.openRawResourceFd(R.raw.marimba_ringtone)
                mediaPlayer = MediaPlayer().apply {
                    setAudioAttributes(attrs)
                    setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                    afd.close()
                    isLooping = true
                    prepare()
                    start()
                }
            } catch (_: Exception) {
            }
        }
    }

    private fun getVibrator(): Vibrator? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
    }

    private fun stopMediaAndVibration() {
        timeoutRunnable?.let { mainHandler.removeCallbacks(it) }
        timeoutRunnable = null

        try {
            getVibrator()?.cancel()
        } catch (_: Exception) {
        }

        try {
            mediaPlayer?.let { mp ->
                if (mp.isPlaying) mp.stop()
                mp.release()
            }
        } catch (_: Exception) {
        } finally {
            mediaPlayer = null
        }

        try {
            val audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            audioFocusRequest?.let { audioManager?.abandonAudioFocusRequest(it) }
        } catch (_: Exception) {
        } finally {
            audioFocusRequest = null
        }
    }

    private fun stopRingingAndSelf() {
        activeCallId = null
        stopMediaAndVibration()
        try {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } catch (_: Exception) {
        }
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        manager?.cancel(NOTIFICATION_ID)
        stopSelf()
    }

    override fun onDestroy() {
        activeCallId = null
        stopMediaAndVibration()
        super.onDestroy()
    }
}

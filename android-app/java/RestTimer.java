package io.github.mrh808.liftlog;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import java.util.Arrays;
import java.util.List;

/**
 * The rest timer outside the web page: an ongoing notification that counts down, and an alarm that
 * replaces it with a "Rest is over" pop-up. Android draws the countdown and keeps the alarm, so
 * both work while the app is asleep or closed.
 */
final class RestTimer {

    static final String ACTION_OPEN = "io.github.mrh808.liftlog.REST_OPEN";
    static final String ACTION_END = "io.github.mrh808.liftlog.REST_END";
    static final String ACTION_LESS = "io.github.mrh808.liftlog.REST_LESS";
    static final String ACTION_MORE = "io.github.mrh808.liftlog.REST_MORE";
    static final String ACTION_SKIP = "io.github.mrh808.liftlog.REST_SKIP";

    // Android freezes a channel's sound and importance once created, so changing those needs a new id
    private static final String CHANNEL_RUNNING = "rest_running";
    private static final String CHANNEL_OVER = "rest_over_v2_"; // + sound name: one channel per sound
    private static final String CHANNEL_OVER_SILENT = "rest_over_app_open";
    /** File names in res/raw, after "rest_". The web app's src/lib/alarm.ts has the same list. */
    private static final List<String> SOUNDS = Arrays.asList("beep", "chime", "bell", "marimba", "watch", "soft");
    private static final int ID_RUNNING = 101;
    private static final int ID_OVER = 102;
    private static final int LAVENDER = 0xFFA898FF;

    private RestTimer() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("rest_timer", Context.MODE_PRIVATE);
    }

    /** When the running rest ends, or 0 when there is none. */
    static long endsAt(Context c) {
        return prefs(c).getLong("endsAt", 0);
    }

    private static String sound(Context c) {
        String s = prefs(c).getString("sound", "beep");
        return SOUNDS.contains(s) ? s : "beep";
    }

    /** Whether the phone's own volume settings let the pop-up be heard. */
    static boolean audible(Context c) {
        AudioManager am = c.getSystemService(AudioManager.class);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        createChannels(c);
        NotificationChannel over = nm.getNotificationChannel(CHANNEL_OVER + sound(c));
        return (
            NotificationManagerCompat.from(c).areNotificationsEnabled() &&
            am.getRingerMode() == AudioManager.RINGER_MODE_NORMAL &&
            am.getStreamVolume(AudioManager.STREAM_NOTIFICATION) > 0 &&
            nm.getCurrentInterruptionFilter() == NotificationManager.INTERRUPTION_FILTER_ALL &&
            over.getImportance() >= NotificationManager.IMPORTANCE_DEFAULT &&
            over.getSound() != null
        );
    }

    /** sound: one of SOUNDS, or null to keep the current one. */
    static void start(Context c, long endsAt, String sound) {
        if (sound != null) prefs(c).edit().putString("sound", sound).apply();
        if (endsAt <= System.currentTimeMillis()) {
            stop(c);
            return;
        }
        prefs(c).edit().putLong("endsAt", endsAt).apply();
        NotificationManagerCompat.from(c).cancel(ID_OVER);
        showRunning(c, endsAt);
        setAlarm(c, endsAt);
    }

    static void stop(Context c) {
        prefs(c).edit().remove("endsAt").apply();
        c.getSystemService(AlarmManager.class).cancel(broadcast(c, ACTION_END));
        NotificationManagerCompat.from(c).cancel(ID_RUNNING);
        NotificationManagerCompat.from(c).cancel(ID_OVER);
    }

    /** The alarm went off. */
    static void end(Context c) {
        long endsAt = endsAt(c);
        if (endsAt == 0) return; // skipped in the meantime
        if (endsAt > System.currentTimeMillis() + 500) {
            setAlarm(c, endsAt); // time was added in the meantime
            return;
        }
        prefs(c).edit().remove("endsAt").apply();
        NotificationManagerCompat.from(c).cancel(ID_RUNNING);
        notify(
            c,
            ID_OVER,
            base(c, RestTimerPlugin.visible ? CHANNEL_OVER_SILENT : CHANNEL_OVER + sound(c))
                .setContentTitle("Rest is over")
                .setContentText("Time for your next set 💪")
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setTimeoutAfter(10 * 60 * 1000)
                .build()
        );
    }

    private static void showRunning(Context c, long endsAt) {
        notify(
            c,
            ID_RUNNING,
            base(c, CHANNEL_RUNNING)
                .setContentTitle("Resting")
                .setContentText("Tap to open your workout")
                .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
                // Android itself ticks this down to endsAt
                .setWhen(endsAt)
                .setShowWhen(true)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                // Android 16+: also show the countdown as a chip in the status bar
                .setRequestPromotedOngoing(true)
                // safety net, so a late alarm never leaves a countdown running below zero for long
                .setTimeoutAfter(endsAt - System.currentTimeMillis() + 5000)
                .addAction(0, "-15 s", broadcast(c, ACTION_LESS))
                .addAction(0, "+15 s", broadcast(c, ACTION_MORE))
                .addAction(0, "Skip", broadcast(c, ACTION_SKIP))
                .build()
        );
    }

    private static NotificationCompat.Builder base(Context c, String channel) {
        createChannels(c);
        Intent open = new Intent(c, MainActivity.class)
            .setAction(ACTION_OPEN)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return new NotificationCompat.Builder(c, channel)
            .setSmallIcon(R.drawable.ic_stat_liftlog)
            .setColor(LAVENDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    }

    private static void notify(Context c, int id, Notification n) {
        if (
            Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return;
        NotificationManagerCompat.from(c).notify(id, n);
    }

    private static void createChannels(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);

        NotificationChannel running = new NotificationChannel(CHANNEL_RUNNING, "Rest countdown", NotificationManager.IMPORTANCE_LOW);
        running.setShowBadge(false);
        nm.createNotificationChannel(running);

        // only the chosen sound's channel, so the phone's settings don't list six of them
        for (NotificationChannel old : nm.getNotificationChannels()) {
            String id = old.getId();
            if (id.equals("rest_over_loud") || (id.startsWith(CHANNEL_OVER) && !id.equals(CHANNEL_OVER + sound(c)))) nm.deleteNotificationChannel(id);
        }

        long[] buzz = { 0, 300, 120, 300 };
        NotificationChannel over = new NotificationChannel(CHANNEL_OVER + sound(c), "Rest is over", NotificationManager.IMPORTANCE_HIGH);
        over.enableVibration(true);
        over.setVibrationPattern(buzz);
        over.setSound(
            Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + c.getPackageName() + "/raw/rest_" + sound(c)),
            new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
        );
        nm.createNotificationChannel(over);

        NotificationChannel silent = new NotificationChannel(
            CHANNEL_OVER_SILENT,
            "Rest is over (while the app is open)",
            NotificationManager.IMPORTANCE_HIGH
        );
        silent.setSound(null, null);
        silent.enableVibration(true);
        silent.setVibrationPattern(buzz);
        nm.createNotificationChannel(silent);
    }

    private static void setAlarm(Context c, long at) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent pi = broadcast(c, ACTION_END);
        if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
    }

    private static PendingIntent broadcast(Context c, String action) {
        Intent i = new Intent(c, RestReceiver.class).setAction(action).addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}

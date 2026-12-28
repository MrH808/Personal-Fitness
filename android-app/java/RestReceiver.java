package io.github.mrh808.liftlog;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Receives the end-of-rest alarm and the buttons on the countdown notification. */
public class RestReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context c, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;
        switch (action) {
            case RestTimer.ACTION_END:
                RestTimer.end(c);
                break;
            case RestTimer.ACTION_LESS:
                shift(c, -15000);
                break;
            case RestTimer.ACTION_MORE:
                shift(c, 15000);
                break;
            case RestTimer.ACTION_SKIP:
                RestTimer.stop(c);
                RestTimerPlugin.changed(0);
                break;
            default:
                break;
        }
    }

    private static void shift(Context c, long ms) {
        long endsAt = RestTimer.endsAt(c);
        if (endsAt == 0) return;
        RestTimer.start(c, endsAt + ms, null); // stops the timer when the new end is already past
        RestTimerPlugin.changed(RestTimer.endsAt(c));
    }
}

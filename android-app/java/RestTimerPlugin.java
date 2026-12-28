package io.github.mrh808.liftlog;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the web app start and stop the rest notification, and hear about its -15 / +15 / Skip buttons. */
@CapacitorPlugin(name = "RestTimer")
public class RestTimerPlugin extends Plugin {

    private static RestTimerPlugin instance;
    /** True while the app is on screen. The app beeps itself then, so the pop-up stays silent. */
    static volatile boolean visible = false;

    @Override
    public void load() {
        instance = this;
    }

    @Override
    protected void handleOnResume() {
        visible = true;
    }

    @Override
    protected void handleOnPause() {
        visible = false;
    }

    @Override
    protected void handleOnDestroy() {
        visible = false;
        if (instance == this) instance = null;
    }

    /** The countdown or the pop-up was tapped (also when that tap launched the app): go to the workout. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent == null || !RestTimer.ACTION_OPEN.equals(intent.getAction())) return;
        // reopening from the recent apps list repeats the old intent; that isn't a tap
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        notifyListeners("open", new JSObject(), true); // kept until the page listens
    }

    @PluginMethod
    public void start(PluginCall call) {
        // a millisecond timestamp arrives as a Long, which call.getDouble() ignores
        long endsAt = call.getData().optLong("endsAt", 0);
        if (endsAt == 0) {
            call.reject("endsAt is required");
            return;
        }
        RestTimer.start(getContext(), endsAt, call.getString("sound"));
        JSObject result = new JSObject();
        result.put("audible", RestTimer.audible(getContext()));
        call.resolve(result);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        RestTimer.stop(getContext());
        call.resolve();
    }

    /** A notification button changed the timer: endsAt is the new end, or 0 when skipped. */
    static void changed(long endsAt) {
        RestTimerPlugin p = instance;
        if (p == null) return;
        JSObject data = new JSObject();
        data.put("endsAt", endsAt);
        p.notifyListeners("change", data);
    }
}
